import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { formatPeso, formatDate, getStatusColor, getStatusLabel, sortVehiclesAscending } from '../src/lib/utils.ts';
import {
  checkModelAvailability,
  computeExactDurationHours,
  computeReturnFromDuration,
  formatDurationBadge,
  getSameDayFreeAfter,
  matchDurationPresetHours,
} from '../src/lib/availability.ts';

describe('client/src/lib/utils', () => {
  it('formatPeso handles numbers, numeric strings, null, undefined, and NaN safely', () => {
    assert.ok(formatPeso(2500).includes('2,500.00'));
    assert.ok(formatPeso('1000').includes('1,000.00'));
    assert.equal(formatPeso(null), '₱0.00');
    assert.equal(formatPeso(undefined), '₱0.00');
    assert.equal(formatPeso('not-a-number'), '₱0.00');
  });

  it('formatDate handles valid dates, empty strings, and invalid dates without throwing', () => {
    const formatted = formatDate('2026-12-10T09:00:00.000Z');
    assert.ok(formatted.includes('2026'));
    assert.equal(formatDate(''), '-');
    assert.equal(formatDate('invalid-date'), '-');
  });

  it('getStatusColor maps all booking & requirement statuses', () => {
    assert.ok(getStatusColor('CONFIRMED').includes('emerald'));
    assert.ok(getStatusColor('APPROVED').includes('emerald'));
    assert.ok(getStatusColor('ONGOING').includes('blue'));
    assert.ok(getStatusColor('PENDING_PAYMENT').includes('amber'));
    assert.ok(getStatusColor('CANCELLED').includes('rose'));
    assert.ok(getStatusColor('REUPLOAD_REQUESTED').includes('orange'));
    assert.ok(getStatusColor('UNKNOWN_STATE').includes('slate'));
  });

  it('getStatusLabel formats underscore-separated statuses safely', () => {
    assert.equal(getStatusLabel('PENDING_PAYMENT'), 'PENDING PAYMENT');
    assert.equal(getStatusLabel('REQUIREMENTS_REVIEW'), 'REQUIREMENTS REVIEW');
    assert.equal(getStatusLabel(undefined as any), '');
  });

  it('sortVehiclesAscending groups Mirage #1-#5 together and orders Sedan -> Xpander -> Innova -> Van', () => {
    const shuffled = [
      { name: 'Nissan NV350 Urvan MT', category: 'VAN', seats: 15, model: 'NV350 Urvan' },
      { name: 'Mitsubishi Mirage G4 AT (Unit #4)', category: 'SEDAN', seats: 5, model: 'Mirage G4' },
      { name: 'Toyota Innova AT', category: 'SUV_MPV', seats: 8, model: 'Innova' },
      { name: 'Mitsubishi Mirage G4 AT (Unit #2)', category: 'SEDAN', seats: 5, model: 'Mirage G4' },
      { name: 'Toyota Vios 2025 AT', category: 'SEDAN', seats: 5, model: 'Vios' },
      { name: 'Mitsubishi Xpander AT', category: 'SUV_MPV', seats: 7, model: 'Xpander' },
      { name: 'Mitsubishi Mirage G4 AT (Unit #5)', category: 'SEDAN', seats: 5, model: 'Mirage G4' },
      { name: 'Mitsubishi Mirage G4 AT', category: 'SEDAN', seats: 5, model: 'Mirage G4' },
      { name: 'Mitsubishi Mirage G4 AT (Unit #3)', category: 'SEDAN', seats: 5, model: 'Mirage G4' },
    ];
    const sorted = sortVehiclesAscending(shuffled).map((v) => v.name);
    assert.deepEqual(sorted, [
      'Mitsubishi Mirage G4 AT',
      'Mitsubishi Mirage G4 AT (Unit #2)',
      'Mitsubishi Mirage G4 AT (Unit #3)',
      'Mitsubishi Mirage G4 AT (Unit #4)',
      'Mitsubishi Mirage G4 AT (Unit #5)',
      'Toyota Vios 2025 AT',
      'Mitsubishi Xpander AT',
      'Toyota Innova AT',
      'Nissan NV350 Urvan MT',
    ]);
  });
});

describe('client/src/lib/availability', () => {
  it('computes exact 12h and 24h return times preserving exact pick-up hour & minute', () => {
    const p9am = new Date('2026-12-28T09:00:00+08:00');
    const r24 = computeReturnFromDuration(p9am, 24);
    assert.equal(r24.toISOString(), new Date('2026-12-29T09:00:00+08:00').toISOString());
    assert.equal(matchDurationPresetHours(p9am, r24), 24);
    assert.equal(formatDurationBadge(p9am, r24), '1 Day (24h)');

    const r12 = computeReturnFromDuration(p9am, 12);
    assert.equal(r12.toISOString(), new Date('2026-12-28T21:00:00+08:00').toISOString());
    assert.equal(matchDurationPresetHours(p9am, r12), 12);
    assert.equal(formatDurationBadge(p9am, r12), '12 Hours');

    // Regression: Dec 28 9:01 PM -> Dec 29 9:00 AM is ~12h, NEVER 24h!
    const p901pm = new Date('2026-12-28T21:01:00+08:00');
    const rNext9am = new Date('2026-12-29T09:00:00+08:00');
    assert.notEqual(matchDurationPresetHours(p901pm, rNext9am), 24);
    assert.ok(computeExactDurationHours(p901pm, rNext9am) < 12.1);
  });

  it('allows booking right at 1:00 PM return boundary and reports exact nextFreeAt when earlier time is full', () => {
    const mirageUnits = [
      { id: 'u1', name: 'Mitsubishi Mirage G4 AT', model: 'Mirage G4', status: 'AVAILABLE' },
      { id: 'u2', name: 'Mitsubishi Mirage G4 AT (Unit #2)', model: 'Mirage G4', status: 'AVAILABLE' },
      { id: 'u3', name: 'Mitsubishi Mirage G4 AT (Unit #3)', model: 'Mirage G4', status: 'AVAILABLE' },
      { id: 'u4', name: 'Mitsubishi Mirage G4 AT (Unit #4)', model: 'Mirage G4', status: 'AVAILABLE' },
    ];
    const events = [
      { resourceId: 'u1', start: '2026-12-27T13:00:00+08:00', end: '2026-12-28T13:00:00+08:00', state: 'ONGOING' },
      { resourceId: 'u2', start: '2026-12-26T16:00:00+08:00', end: '2026-12-28T16:00:00+08:00', state: 'ONGOING' },
      { resourceId: 'u3', start: '2026-12-27T16:00:00+08:00', end: '2026-12-29T16:00:00+08:00', state: 'RESERVED' },
      { resourceId: 'u4', start: '2026-12-19T09:00:00+08:00', end: '2026-12-31T09:00:00+08:00', state: 'ONGOING' },
    ];
    const now = new Date('2026-12-28T12:00:00+08:00');

    // Booking at 12:30 PM -> 24h clashes with all 4 units, and reports exact nextFreeAt = Dec 28 1:00 PM!
    const before1pm = checkModelAvailability(
      mirageUnits[0],
      mirageUnits,
      events,
      new Date('2026-12-28T12:30:00+08:00'),
      new Date('2026-12-29T12:30:00+08:00'),
      now
    );
    assert.equal(before1pm.isAvailable, false);
    assert.equal(before1pm.nextFreeAt?.toISOString(), new Date('2026-12-28T13:00:00+08:00').toISOString());

    // Booking right at 1:00 PM -> 24h is AVAILABLE on Unit #1!
    const at1pm = checkModelAvailability(
      mirageUnits[0],
      mirageUnits,
      events,
      new Date('2026-12-28T13:00:00+08:00'),
      new Date('2026-12-29T13:00:00+08:00'),
      now
    );
    assert.equal(at1pm.isAvailable, true);
    assert.equal(at1pm.availableCount, 1);

    // Same-day calendar helper also surfaces Dec 28 1:00 PM instead of marking Dec 28 as Full!
    const freeAfter = getSameDayFreeAfter(new Date('2026-12-28T00:00:00+08:00'), mirageUnits, events, now);
    assert.equal(freeAfter?.toISOString(), new Date('2026-12-28T13:00:00+08:00').toISOString());
  });
});
