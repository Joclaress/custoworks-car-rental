import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TRANSITIONS,
  TERMINAL,
  transition,
  requirementSummary,
  bookingFinancials,
  confirmationBlockers,
} from '../src/services/booking.service';
import { AppError } from '../src/lib/errors';
import { getAdminNotifyRecipients, OWNER_NOTIFY_EMAIL } from '../src/services/notification.service';

describe('services/booking.service – State Machine & Rules', () => {
  it('enforces valid state transitions and rejects terminal/illegal transitions', async () => {
    const history: any[] = [];
    const mockTx: any = {
      booking: {
        update: async ({ where, data }: any) => ({ id: where.id, ...data }),
      },
      bookingStatusHistory: {
        create: async ({ data }: any) => {
          history.push(data);
          return data;
        },
      },
    };

    const next = await transition(mockTx, { id: 'b-1', status: 'DRAFT' }, 'PENDING_PAYMENT', 'user-1', 'Submitted');
    assert.equal(next.status, 'PENDING_PAYMENT');
    assert.equal(history.length, 1);
    assert.equal(history[0].fromStatus, 'DRAFT');
    assert.equal(history[0].toStatus, 'PENDING_PAYMENT');

    // Illegal jump DRAFT -> CONFIRMED must throw 409 INVALID_TRANSITION
    await assert.rejects(
      () => transition(mockTx, { id: 'b-1', status: 'DRAFT' }, 'CONFIRMED', 'admin-1'),
      (err: any) => err instanceof AppError && err.statusCode === 409 && err.code === 'INVALID_TRANSITION',
    );

    // Every terminal state has 0 outbound transitions
    for (const st of TERMINAL) {
      assert.deepEqual(TRANSITIONS[st], [], `Terminal status ${st} should have no outgoing transitions`);
    }
  });

  it('requirementSummary evaluates required vs optional documents properly', async () => {
    const tx: any = {
      bookingRequirement: {
        findMany: async () => [
          { name: 'Driver License', isRequired: true, status: 'APPROVED' },
          { name: 'Secondary ID', isRequired: true, status: 'SUBMITTED' },
          { name: 'LTMS QR Code', isRequired: false, status: 'NOT_SUBMITTED' },
        ],
      },
    };
    const s = await requirementSummary(tx, 'b-1');
    assert.equal(s.allSubmitted, true);
    assert.equal(s.allApproved, false);
    assert.deepEqual(s.missing, []);
  });

  it('bookingFinancials separates reservation fee, rental payments, refunds, and security deposit', async () => {
    const tx: any = {
      payment: {
        findMany: async () => [
          { type: 'RESERVATION_FEE', amount: 1000, status: 'APPROVED' },
          { type: 'RENTAL_BALANCE', amount: 2500, status: 'APPROVED' },
          { type: 'SECURITY_DEPOSIT', amount: 1000, status: 'APPROVED' },
          { type: 'SECURITY_DEPOSIT_REFUND', amount: 300, status: 'APPROVED' },
        ],
      },
    };

    const fin = await bookingFinancials(tx, { id: 'b-1', totalAmount: 4000 as any });
    assert.equal(fin.totalAmount, 4000);
    assert.equal(fin.reservationFeePaid, 1000);
    assert.equal(fin.rentalPaymentsPaid, 2500);
    assert.equal(fin.balanceDue, 1500); // 4000 - 2500 (reservation fee is separate deposit)
    assert.deepEqual(fin.securityDeposit, { collected: 1000, refunded: 300, held: 700 });
  });

  it('confirmationBlockers reports all unmet prerequisites cleanly', async () => {
    const tx: any = {
      payment: { findFirst: async () => null },
      bookingRequirement: {
        findMany: async () => [{ name: 'Physical License', isRequired: true, status: 'SUBMITTED' }],
      },
    };

    const blockers = await confirmationBlockers(tx, { id: 'b-1', status: 'PENDING_PAYMENT' } as any);
    assert.equal(blockers.length, 3);
    assert.ok(blockers.some((b) => b.includes('REQUIREMENTS_REVIEW')));
    assert.ok(blockers.some((b) => b.includes('Reservation fee')));
    assert.ok(blockers.some((b) => b.includes('Not all required documents')));

    const txReady: any = {
      payment: { findFirst: async () => ({ id: 'pay-1' }) },
      bookingRequirement: {
        findMany: async () => [{ name: 'Physical License', isRequired: true, status: 'APPROVED' }],
      },
    };
    const readyBlockers = await confirmationBlockers(txReady, { id: 'b-1', status: 'REQUIREMENTS_REVIEW' } as any);
    assert.deepEqual(readyBlockers, []);
  });

  it('getAdminNotifyRecipients always guarantees custoworks1@gmail.com receives booking alerts', () => {
    assert.deepEqual(getAdminNotifyRecipients(''), [OWNER_NOTIFY_EMAIL]);
    assert.deepEqual(getAdminNotifyRecipients('custoworks1@gmail.com'), ['custoworks1@gmail.com']);
    assert.deepEqual(getAdminNotifyRecipients('staff@example.com, custoworks1@gmail.com'), [
      'staff@example.com',
      'custoworks1@gmail.com',
    ]);
    assert.deepEqual(getAdminNotifyRecipients('dispatcher@example.com'), [
      'custoworks1@gmail.com',
      'dispatcher@example.com',
    ]);
  });
});
