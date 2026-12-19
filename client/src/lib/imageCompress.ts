const COMPRESSIBLE_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const ALWAYS_CONVERT_TYPES = new Set(['image/heic', 'image/heif']);
const SIZE_THRESHOLD_BYTES = 1.2 * 1024 * 1024; // Compress any image over 1.2 MB
const MAX_DIMENSION_PX = 1800; // Crystal-clear for Driver's Licenses, QR codes, and GCash receipts
const JPEG_QUALITY = 0.84;

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

/**
 * Automatically shrinks large smartphone photos (e.g. 8MB–18MB) into a crisp,
 * readable JPEG (~250KB–600KB) in the browser so uploads never fail with "File is too large"
 * and finish quickly even on mobile data.
 */
export async function compressImageIfNeeded(file: File): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return file;
  const mime = (file.type || '').toLowerCase();
  if (!COMPRESSIBLE_IMAGE_TYPES.has(mime)) return file;
  if (!ALWAYS_CONVERT_TYPES.has(mime) && file.size <= SIZE_THRESHOLD_BYTES) return file;

  try {
    const img = await loadImageFromFile(file);
    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) return file;

    const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(w, h));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    // Fill white background in case source PNG had transparent edges
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', JPEG_QUALITY)
    );
    if (!blob || blob.size >= file.size) return file;

    const baseName = file.name.replace(/\.[^/.]+$/, '') || 'upload';
    return new File([blob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  } catch {
    // Graceful fallback: return original file untouched
    return file;
  }
}

/**
 * Clones a FormData instance while auto-compressing any large image File fields.
 */
export async function compressFormDataImages(formData: FormData): Promise<FormData> {
  const entries = Array.from(formData.entries());
  const hasLargeImage = entries.some(
    ([, val]) =>
      val instanceof File &&
      COMPRESSIBLE_IMAGE_TYPES.has((val.type || '').toLowerCase()) &&
      (ALWAYS_CONVERT_TYPES.has((val.type || '').toLowerCase()) || val.size > SIZE_THRESHOLD_BYTES)
  );
  if (!hasLargeImage) return formData;

  const next = new FormData();
  for (const [key, val] of entries) {
    if (val instanceof File) {
      const optimized = await compressImageIfNeeded(val);
      next.append(key, optimized, optimized.name);
    } else {
      next.append(key, val);
    }
  }
  return next;
}
