import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { formatPeso, formatDate, getStatusColor, getStatusLabel } from '../src/lib/utils.ts';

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
});
