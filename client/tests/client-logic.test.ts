import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { formatPeso, formatDate, getStatusColor, getStatusLabel, sortVehiclesAscending } from '../src/lib/utils.ts';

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
