import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { v2 as cloudinary } from 'cloudinary';
import { env, isProd } from '../config/env';
import { prisma } from '../lib/prisma';
import { assertFileSignature } from '../middleware/upload';

/**
 * Storage abstraction.
 *  - visibility "public": vehicle photos, payment QR codes (served via URL)
 *  - visibility "private": IDs, licenses, selfies, payment receipts. NEVER exposed
 *    via public URL; streamed through authenticated endpoints only.
 *
 * When Cloudinary is not configured, files are persisted in PostgreSQL (`stored_files`)
 * in addition to local disk cache so Render Free-tier container restarts/sleeps NEVER wipe
 * uploaded IDs, GCash receipts, QR codes, or vehicle photos.
 */
export interface StoredFile {
  provider: 'local' | 'cloudinary' | 'db';
  key: string;
  url?: string;
}

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const localRoot = path.resolve(process.cwd(), env.LOCAL_UPLOAD_DIR);
export const localPublicDir = path.join(localRoot, 'public');
const localPrivateDir = path.join(localRoot, 'private');

if (env.STORAGE_DRIVER === 'cloudinary') {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

let tableEnsured = false;
async function ensureStoredFilesTable() {
  if (tableEnsured) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS stored_files (
      storage_key TEXT PRIMARY KEY,
      visibility TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      data BYTEA NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  tableEnsured = true;
}

function getPublicApiBase(): string {
  const configured = (env.API_URL || '').replace(/\/+$/, '');
  if (isProd && (!configured || configured.includes('localhost') || configured.includes('127.0.0.1'))) {
    return 'https://custoworks-car-rental.onrender.com';
  }
  return configured || 'http://localhost:4000';
}

export async function saveFile(
  file: { buffer: Buffer; mimetype: string },
  opts: { folder: string; visibility: 'public' | 'private' },
): Promise<StoredFile> {
  assertFileSignature(file.buffer, file.mimetype);
  const id = crypto.randomUUID();
  const ext = EXT[file.mimetype] ?? 'bin';

  if (env.STORAGE_DRIVER === 'cloudinary') {
    const result = await new Promise<{ public_id: string; secure_url: string; format?: string }>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          {
            folder: `${env.CLOUDINARY_FOLDER}/${opts.visibility}/${opts.folder}`,
            public_id: id,
            resource_type: 'image', // images and PDFs
            type: opts.visibility === 'private' ? 'authenticated' : 'upload',
          },
          (err, res) => (err || !res ? reject(err) : resolve(res as never)),
        )
        .end(file.buffer);
    });
    return {
      provider: 'cloudinary',
      key: `${result.public_id}.${result.format ?? ext}`,
      url: opts.visibility === 'public' ? result.secure_url : undefined,
    };
  }

  const baseDir = opts.visibility === 'public' ? localPublicDir : localPrivateDir;
  const rel = path.posix.join(opts.folder, `${id}.${ext}`);
  const dbKey = `${opts.visibility}/${rel}`;
  const publicUrl = opts.visibility === 'public' ? `${getPublicApiBase()}/uploads/public/${rel}` : undefined;

  // Persist in PostgreSQL so uploads survive Render restarts/deploys permanently
  let persistedInDb = false;
  try {
    await ensureStoredFilesTable();
    await prisma.$executeRaw`
      INSERT INTO stored_files (storage_key, visibility, mime_type, size_bytes, data)
      VALUES (${dbKey}, ${opts.visibility}, ${file.mimetype}, ${file.buffer.length}, ${file.buffer})
      ON CONFLICT (storage_key) DO UPDATE
      SET mime_type = EXCLUDED.mime_type, size_bytes = EXCLUDED.size_bytes, data = EXCLUDED.data
    `;
    persistedInDb = true;
  } catch (err) {
    console.warn('Could not persist file in PostgreSQL stored_files, falling back to local disk:', err);
  }

  // Also write to local disk as fast cache
  try {
    const abs = path.join(baseDir, rel);
    await fs.promises.mkdir(path.dirname(abs), { recursive: true });
    await fs.promises.writeFile(abs, file.buffer);
  } catch (err) {
    if (!persistedInDb) throw err;
  }

  return {
    provider: persistedInDb ? 'db' : 'local',
    key: rel,
    url: publicUrl,
  };
}

async function readFromDb(visibility: 'public' | 'private', key: string): Promise<{ data: Buffer; mimeType: string } | null> {
  try {
    await ensureStoredFilesTable();
    const dbKey = `${visibility}/${key}`;
    const rows = await prisma.$queryRaw<Array<{ data: Buffer; mime_type: string }>>`
      SELECT data, mime_type FROM stored_files WHERE storage_key = ${dbKey} LIMIT 1
    `;
    if (!rows.length || !rows[0]?.data) return null;
    const raw = rows[0].data;
    const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw as any);
    return { data: buf, mimeType: rows[0].mime_type };
  } catch {
    return null;
  }
}

/** Loads a private file buffer from local cache or Neon PostgreSQL `stored_files` (for AI Vision scanning). */
export async function readPrivateFileBuffer(key: string): Promise<{ data: Buffer; mimeType: string } | null> {
  const abs = path.resolve(localPrivateDir, key);
  if (abs.startsWith(localPrivateDir) && fs.existsSync(abs)) {
    try {
      const data = await fs.promises.readFile(abs);
      const ext = path.extname(key).toLowerCase();
      const mimeType =
        ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.pdf' ? 'application/pdf' : 'image/jpeg';
      return { data, mimeType };
    } catch {
      /* fall through to DB */
    }
  }
  return readFromDb('private', key);
}

/** Express fallback for GET /uploads/public/* when local disk cache was cleared by a container restart. */
export async function servePublicDbFallback(req: Request, res: Response, next: NextFunction) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const rel = decodeURIComponent(req.path || '').replace(/^\/+/, '');
  if (!rel || rel.includes('..')) return next();

  const stored = await readFromDb('public', rel);
  if (!stored) return next();

  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.type(stored.mimeType);
  res.setHeader('Content-Length', stored.data.length);
  return res.send(stored.data);
}

/** Streams a private file to an (already authorised) response. */
export async function sendPrivateFile(
  res: Response,
  provider: string,
  key: string,
  mime?: string | null,
  download = false,
) {
  if (provider === 'cloudinary') {
    const dot = key.lastIndexOf('.');
    const publicId = key.slice(0, dot);
    const format = key.slice(dot + 1);
    const url = cloudinary.utils.private_download_url(publicId, format, {
      type: 'authenticated',
      resource_type: 'image',
      expires_at: Math.floor(Date.now() / 1000) + 120, // 2-minute signed URL
    });
    return res.redirect(302, url);
  }

  const disposition = download ? 'attachment' : 'inline';

  // 1. Check fast local disk cache first
  const abs = path.resolve(localPrivateDir, key);
  if (abs.startsWith(localPrivateDir) && fs.existsSync(abs)) {
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `${disposition}; filename="${path.basename(key)}"`);
    if (mime) res.type(mime);
    const stat = await fs.promises.stat(abs);
    res.setHeader('Content-Length', stat.size);
    const stream = fs.createReadStream(abs);
    return stream.pipe(res);
  }

  // 2. Load persistently from PostgreSQL `stored_files` (survives Render restarts!)
  const stored = await readFromDb('private', key);
  if (stored) {
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `${disposition}; filename="${path.basename(key)}"`);
    res.type(mime || stored.mimeType);
    res.setHeader('Content-Length', stored.data.length);
    return res.send(stored.data);
  }

  // 3. Fallback notice for older pre-persistence files cleared by a prior server restart
  res.status(200);
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'no-cache, no-store');
  return res.send(`<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420" fill="none">
  <rect width="640" height="420" fill="#0f172a" rx="16"/>
  <rect x="24" y="24" width="592" height="372" fill="#1e293b" rx="12" stroke="#334155" stroke-width="2" stroke-dasharray="8 8"/>
  <circle cx="320" cy="140" r="48" fill="#334155"/>
  <path d="M305 130h30v26h-30zM318 108h4v16h-4z" fill="#94a3b8"/>
  <text x="320" y="222" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="bold" fill="#f8fafc" text-anchor="middle">Older Upload Unavailable</text>
  <text x="320" y="254" font-family="system-ui, -apple-system, sans-serif" font-size="13" fill="#94a3b8" text-anchor="middle">This older photo was cleared before persistent cloud storage was enabled.</text>
  <text x="320" y="284" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="600" fill="#38bdf8" text-anchor="middle">Please re-upload once — all new uploads are now saved permanently.</text>
</svg>`);
}

export async function deleteFile(provider: string, key: string, visibility: 'public' | 'private') {
  try {
    if (provider === 'cloudinary') {
      const publicId = key.slice(0, key.lastIndexOf('.'));
      await cloudinary.uploader.destroy(publicId, {
        resource_type: 'image',
        type: visibility === 'private' ? 'authenticated' : 'upload',
      });
      return;
    }
    try {
      await ensureStoredFilesTable();
      const dbKey = `${visibility}/${key}`;
      await prisma.$executeRaw`DELETE FROM stored_files WHERE storage_key = ${dbKey}`;
    } catch {
      /* best effort */
    }
    const abs = path.resolve(visibility === 'public' ? localPublicDir : localPrivateDir, key);
    await fs.promises.unlink(abs);
  } catch {
    /* best effort */
  }
}

