import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  toCents,
  fromCents,
  peso,
  randomCode,
  makeReference,
  sha256,
  cleanWin1252,
  slugify,
  compact,
  paginate,
} from '../src/lib/utils';
import { getCached, setCached, invalidateCache } from '../src/lib/cache';
import { AppError } from '../src/lib/errors';
import { parse, isOverlapViolation, isDuplicatePaymentViolation } from '../src/middleware/error';
import { assertFileSignature } from '../src/middleware/upload';
import { z } from 'zod';

describe('lib/utils', () => {
  it('converts pesos to cents and back without floating point drift', () => {
    assert.equal(toCents(19.99), 1999);
    assert.equal(toCents('2500.50'), 250050);
    assert.equal(toCents(null), 0);
    assert.equal(toCents(undefined), 0);
    assert.equal(fromCents(1999), 19.99);
    assert.equal(fromCents(0), 0);
    assert.equal(fromCents(100050), 1000.5);
  });

  it('formats Philippine peso currency string', () => {
    const formatted = peso(2500);
    assert.ok(formatted.startsWith('₱'));
    assert.ok(formatted.includes('2,500.00'));
  });

  it('generates readable references with prefix and date', () => {
    const ref = makeReference('CW', new Date('2026-12-06T00:00:00Z'));
    assert.match(ref, /^CW-261206-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/);
    const code = randomCode(8);
    assert.equal(code.length, 8);
    assert.doesNotMatch(code, /[01IO]/);
  });

  it('computes deterministic sha256 hashes', () => {
    assert.equal(sha256('custoworks'), sha256('custoworks'));
    assert.equal(sha256('custoworks').length, 64);
    assert.notEqual(sha256('a'), sha256('b'));
  });

  it('sanitizes Win1252 / smart quotes / peso symbol for PDF compatibility', () => {
    assert.equal(cleanWin1252(null), '');
    assert.equal(cleanWin1252('₱1,000 “quoted” ‘single’ \uFFFD'), 'PHP 1,000 "quoted" \'single\' ');
  });

  it('slugifies strings cleanly', () => {
    assert.equal(slugify('Bicol International Airport (BIA / Daraga)'), 'bicol-international-airport-bia-daraga');
    assert.equal(slugify('  ---Naga City!!---  '), 'naga-city');
  });

  it('compacts objects by removing undefined keys only', () => {
    assert.deepEqual(compact({ a: 1, b: undefined, c: null, d: '', e: false }), {
      a: 1,
      c: null,
      d: '',
      e: false,
    });
  });

  it('paginates safely with clamping, integer flooring, and Infinity protection', () => {
    assert.deepEqual(paginate({}), { skip: 0, take: 20, page: 1, pageSize: 20 });
    assert.deepEqual(paginate({ page: 3, pageSize: 10 }), { skip: 20, take: 10, page: 3, pageSize: 10 });
    assert.deepEqual(paginate({ page: -5, pageSize: 999 }), { skip: 0, take: 100, page: 1, pageSize: 100 });
    assert.deepEqual(paginate({ page: 'abc', pageSize: 0 }), { skip: 0, take: 20, page: 1, pageSize: 20 });
    assert.deepEqual(paginate({ page: '1.9', pageSize: '10.7' }), { skip: 0, take: 10, page: 1, pageSize: 10 });
    assert.deepEqual(paginate({ page: Infinity, pageSize: Infinity }), { skip: 0, take: 20, page: 1, pageSize: 20 });
  });
});

describe('lib/cache', () => {
  beforeEach(() => {
    invalidateCache();
  });

  it('stores, retrieves, and invalidates by prefix or all', () => {
    setCached('pricing:a', { v: 1 }, 60);
    setCached('pricing:b', { v: 2 }, 60);
    setCached('vehicles:1', { v: 3 }, 60);

    assert.deepEqual(getCached('pricing:a'), { v: 1 });
    invalidateCache('pricing:');
    assert.equal(getCached('pricing:a'), null);
    assert.equal(getCached('pricing:b'), null);
    assert.deepEqual(getCached('vehicles:1'), { v: 3 });

    invalidateCache();
    assert.equal(getCached('vehicles:1'), null);
  });

  it('expires entries past TTL and caps unbounded growth', () => {
    setCached('expired:key', 'hello', -1);
    assert.equal(getCached('expired:key'), null);
    for (let i = 0; i < 600; i++) {
      setCached(`flood:${i}`, i, 60);
    }
    // Oldest entries should have been evicted while latest remain
    assert.equal(getCached('flood:0'), null);
    assert.equal(getCached('flood:599'), 599);
  });
});

describe('lib/errors & middleware/error', () => {
  it('constructs typed AppError helpers with expected status codes', () => {
    assert.equal(AppError.badRequest().statusCode, 400);
    assert.equal(AppError.unauthorized().statusCode, 401);
    assert.equal(AppError.forbidden().statusCode, 403);
    assert.equal(AppError.notFound().statusCode, 404);
    assert.equal(AppError.conflict('dup').statusCode, 409);
    assert.equal(AppError.unprocessable('bad').statusCode, 422);
  });

  it('parse() returns typed data on valid input and throws 422 AppError on invalid input', () => {
    const schema = z.object({ phone: z.string().regex(/^09\d{9}$/), email: z.string().email() });
    assert.deepEqual(parse(schema, { phone: '09953827972', email: 'a@b.com' }), {
      phone: '09953827972',
      email: 'a@b.com',
    });

    assert.throws(
      () => parse(schema, { phone: '1234', email: 'a@b.com' }),
      (err: any) => err instanceof AppError && err.statusCode === 422 && err.message.includes('Philippine mobile number'),
    );
  });

  it('detects PostgreSQL overlap and duplicate payment constraint violations', () => {
    assert.equal(isOverlapViolation(new Error('duplicate key violates constraint bookings_no_overlap')), true);
    assert.equal(isOverlapViolation(new Error('SQLSTATE 23P01')), true);
    assert.equal(isOverlapViolation(new Error('other error')), false);

    assert.equal(isDuplicatePaymentViolation(new Error('payments_one_live_reservation_fee')), true);
    assert.equal(isDuplicatePaymentViolation(new Error('payments_unique_live_reference')), true);
    assert.equal(isDuplicatePaymentViolation(new Error('other')), false);
  });
});

describe('middleware/upload assertFileSignature', () => {
  it('accepts valid JPEG, PNG, WEBP, and PDF magic bytes', () => {
    assert.doesNotThrow(() => assertFileSignature(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), 'image/jpeg'));
    assert.doesNotThrow(() => assertFileSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png'));
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]);
    assert.doesNotThrow(() => assertFileSignature(webp, 'image/webp'));
    assert.doesNotThrow(() => assertFileSignature(Buffer.from('%PDF-1.7\n'), 'application/pdf'));
  });

  it('rejects spoofed files whose content does not match declared MIME type', () => {
    const fakeExe = Buffer.from('MZ\x90\x00This is an executable');
    assert.throws(
      () => assertFileSignature(fakeExe, 'image/jpeg'),
      (err: any) => err instanceof AppError && err.statusCode === 400,
    );
    assert.throws(
      () => assertFileSignature(Buffer.from('<html>not pdf</html>'), 'application/pdf'),
      (err: any) => err instanceof AppError && err.statusCode === 400,
    );
  });
});
