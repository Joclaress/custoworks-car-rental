import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Prisma } from '@prisma/client';
import { app } from '../src/app';
import { errorHandler } from '../src/middleware/error';

let server: http.Server;
let baseUrl: string;

describe('HTTP Security, CORS & Middleware Integration Tests', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind ephemeral port');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('blocks unauthenticated access to all /api/contact/admin/* routes with 401', async () => {
    const endpoints: Array<{ method: string; path: string; body?: any }> = [
      { method: 'GET', path: '/api/contact/admin/inquiries' },
      { method: 'PATCH', path: '/api/contact/admin/inquiries/INQ-1/status', body: { status: 'RESOLVED' } },
      { method: 'GET', path: '/api/contact/admin/templates' },
      { method: 'GET', path: '/api/contact/admin/quotations' },
      { method: 'POST', path: '/api/contact/admin/quotations', body: { customerName: 'X', customerEmail: 'x@y.com', vehicleName: 'Vios' } },
      { method: 'DELETE', path: '/api/contact/admin/quotations/QT-1' },
      { method: 'GET', path: '/api/contact/admin/quotations/QT-1/pdf' },
      { method: 'POST', path: '/api/contact/admin/quotations/QT-1/send', body: { customerEmail: 'victim@example.com' } },
      { method: 'POST', path: '/api/calendar/admin/manual-booking', body: { customerName: 'Test' } },
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep.path}`, {
        method: ep.method,
        headers: ep.body ? { 'Content-Type': 'application/json' } : undefined,
        body: ep.body ? JSON.stringify(ep.body) : undefined,
      });
      assert.equal(res.status, 401, `Expected 401 for unauthenticated ${ep.method} ${ep.path}, got ${res.status}`);
    }
  });

  it('rejects untrusted CORS origins and allows custoworkscarrental.online', async () => {
    const evilRes = await fetch(`${baseUrl}/api/contact/info`, {
      headers: { Origin: 'https://evil-attacker.example' },
    });
    assert.equal(evilRes.headers.get('access-control-allow-origin'), null);

    const okRes = await fetch(`${baseUrl}/api/contact/info`, {
      headers: { Origin: 'https://custoworkscarrental.online' },
    });
    assert.equal(okRes.headers.get('access-control-allow-origin'), 'https://custoworkscarrental.online');
  });

  it('returns 404/400 (not 500) on malformed UUID or invalid date query params in public calendar', async () => {
    const badIdRes = await fetch(`${baseUrl}/api/calendar/vehicle/not-a-valid-uuid`);
    assert.equal(badIdRes.status, 404);

    const badDateRes = await fetch(`${baseUrl}/api/calendar/fleet?from=not-a-date`);
    assert.equal(badDateRes.status, 400);
  });

  it('returns 404 on unknown routes', async () => {
    const res = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(res.status, 404);
  });

  it('errorHandler maps overlap Prisma error -> 409, P2023 -> 400, entity.too.large -> 413', () => {
    const capture = (err: unknown) => {
      let status = 0;
      let payload: any = null;
      const res: any = {
        status(s: number) {
          status = s;
          return this;
        },
        json(b: any) {
          payload = b;
          return this;
        },
      };
      const req: any = { method: 'POST', originalUrl: '/api/test' };
      errorHandler(err, req, res, () => {});
      return { status, payload };
    };

    const overlapErr = new Prisma.PrismaClientKnownRequestError(
      'Raw query failed. Code: 23P01 bookings_no_overlap',
      { code: 'P2010', clientVersion: '6.19.3' },
    );
    const rOverlap = capture(overlapErr);
    assert.equal(rOverlap.status, 409);
    assert.equal(rOverlap.payload.error.code, 'VEHICLE_UNAVAILABLE');

    const badUuidErr = new Prisma.PrismaClientKnownRequestError(
      'Inconsistent column data: Error creating UUID',
      { code: 'P2023', clientVersion: '6.19.3' },
    );
    const rUuid = capture(badUuidErr);
    assert.equal(rUuid.status, 400);
    assert.equal(rUuid.payload.error.code, 'INVALID_ID');

    const tooLarge = capture({ type: 'entity.too.large' });
    assert.equal(tooLarge.status, 413);
    assert.equal(tooLarge.payload.error.code, 'PAYLOAD_TOO_LARGE');
  });
});
