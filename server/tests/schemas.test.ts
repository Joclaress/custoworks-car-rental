import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { registerSchema, loginSchema, phoneSchema, profileSchema } from '../src/modules/auth/auth.schema';
import { draftBookingSchema, updateDraftSchema, requestActionSchema } from '../src/modules/bookings/bookings.schema';
import { quoteQuerySchema, updateRateMatrixSchema, destinationSchema, updateDestinationSchema, updateAdditionalFeeSchema, promotionSchema, updatePromotionSchema } from '../src/modules/pricing/pricing.schema';
import { submitPaymentSchema, recordPaymentSchema, updatePaymentMethodSchema } from '../src/modules/payments/payments.schema';
import { createVehicleSchema, updateVehicleSchema } from '../src/modules/vehicles/vehicles.schema';
import { updateRequirementTypeSchema } from '../src/modules/requirements/requirements.schema';

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';

describe('Auth Schemas', () => {
  it('validates Philippine mobile formats', () => {
    assert.equal(phoneSchema.safeParse('09953827972').success, true);
    assert.equal(phoneSchema.safeParse('0995 382 7972').success, true);
    assert.equal(phoneSchema.safeParse('+639953827972').success, true);
    assert.equal(phoneSchema.safeParse('63995-382-7972').success, true);
    assert.equal(phoneSchema.safeParse('12345').success, false);
    assert.equal(phoneSchema.safeParse('08123456789').success, false);
  });

  it('enforces strong password and lowercase email on register', () => {
    const ok = registerSchema.safeParse({
      fullName: 'Juan Dela Cruz',
      email: '  JUAN@Example.COM ',
      phone: '09953827972',
      password: 'Password1',
    });
    assert.equal(ok.success, true);
    if (ok.success) assert.equal(ok.data.email, 'juan@example.com');

    assert.equal(
      registerSchema.safeParse({ fullName: 'Juan', email: 'a@b.com', phone: '09953827972', password: 'onlyletters' }).success,
      false,
    );
    assert.equal(
      registerSchema.safeParse({ fullName: 'Juan', email: 'a@b.com', phone: '09953827972', password: '12345678' }).success,
      false,
    );
  });

  it('accepts nullable optional profile fields', () => {
    const res = profileSchema.safeParse({
      fullName: 'Maria Clara',
      emergencyContactName: null,
      emergencyContactPhone: null,
    });
    assert.equal(res.success, true);
  });

  it('validates loginSchema', () => {
    assert.equal(loginSchema.safeParse({ email: 'ADMIN@CUSTOWORKS.PH', password: 'x' }).success, true);
    assert.equal(loginSchema.safeParse({ email: 'bad-email', password: 'x' }).success, false);
  });
});

describe('Booking Schemas (Critical regression tests)', () => {
  it('accepts draft booking when optional emergency contact fields are null or omitted AND deliveryAddress is provided', () => {
    const res = draftBookingSchema.safeParse({
      vehicleId: UUID_1,
      destinationId: UUID_2,
      rentalType: 'SELF_DRIVE',
      pickupAt: '2026-12-10T09:00:00.000Z',
      returnAt: '2026-12-11T09:00:00.000Z',
      pickupMethod: 'DELIVERY',
      deliveryZoneId: UUID_1,
      deliveryAddress: 'Villa Caceres Hotel, Naga City',
      customer: {
        customerName: 'Juan Dela Cruz',
        customerEmail: 'juan@example.com',
        customerPhone: '09953827972',
        customerAddress: 'Naga City',
        emergencyContactName: null,
        emergencyContactPhone: null,
        purpose: 'Vacation',
      },
    });
    assert.equal(res.success, true, `Expected draftBookingSchema to pass, got: ${!res.success ? JSON.stringify(res.error.issues) : ''}`);
    if (res.success) {
      assert.equal(res.data.deliveryAddress, 'Villa Caceres Hotel, Naga City');
    }
  });

  it('accepts updateDraftSchema with partial fields', () => {
    const res = updateDraftSchema.safeParse({
      deliveryAddress: 'SM City Naga',
      customer: { emergencyContactName: null, emergencyContactPhone: null },
    });
    assert.equal(res.success, true, `Expected updateDraftSchema to pass, got: ${!res.success ? JSON.stringify(res.error.issues) : ''}`);
  });

  it('validates customer reschedule/cancellation request schema', () => {
    assert.equal(requestActionSchema.safeParse({ type: 'CANCELLATION', reason: 'Flight cancelled by airline', requestedPickupAt: null, requestedReturnAt: null }).success, true);
    assert.equal(requestActionSchema.safeParse({ type: 'CANCELLATION', reason: 'no' }).success, false);
  });
});

describe('Pricing Schemas (Critical regression tests)', () => {
  it('parses unliMileage="false" query string as boolean false (NOT true!)', () => {
    const res = quoteQuerySchema.safeParse({
      vehicleId: UUID_1,
      destinationId: UUID_2,
      rentalType: 'SELF_DRIVE',
      pickupAt: '2026-12-10T09:00:00.000Z',
      returnAt: '2026-12-11T09:00:00.000Z',
      unliMileage: 'false',
    });
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.unliMileage, false, 'Query string "false" must coerce to false, not true!');
    }
  });

  it('preserves null amount in updateRateMatrixSchema instead of coercing null to 0', () => {
    const res = updateRateMatrixSchema.safeParse({
      rates: [
        {
          destinationId: UUID_1,
          rentalType: 'SELF_DRIVE',
          duration: 'HOURS_24',
          pricingUnit: 'PER_DAY',
          amount: null,
          isPublished: false,
        },
      ],
    });
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.rates[0].amount, null, 'amount: null must stay null, not become 0!');
    }
  });

  it('validates destination and promotion schemas', () => {
    assert.equal(destinationSchema.safeParse({ name: 'Naga City' }).success, true);
    assert.equal(
      promotionSchema.safeParse({ name: 'Holiday Sale', discountType: 'PERCENT', value: 10 }).success,
      true,
    );
  });
});

describe('Payment & Vehicle Schemas', () => {
  it('validates submitPaymentSchema and recordPaymentSchema', () => {
    assert.equal(
      submitPaymentSchema.safeParse({ paymentMethodId: UUID_1, referenceNumber: 'GC12345678' }).success,
      true,
    );
    assert.equal(
      submitPaymentSchema.safeParse({ paymentMethodId: UUID_1, referenceNumber: '12' }).success,
      false,
    );
    assert.equal(
      recordPaymentSchema.safeParse({
        bookingId: UUID_1,
        paymentMethodId: UUID_2,
        type: 'RENTAL_BALANCE',
        amount: 2000,
      }).success,
      true,
    );
    assert.equal(
      recordPaymentSchema.safeParse({
        bookingId: UUID_1,
        paymentMethodId: UUID_2,
        type: 'RENTAL_BALANCE',
        amount: -100,
      }).success,
      false,
    );
  });

  it('validates createVehicleSchema', () => {
    assert.equal(
      createVehicleSchema.safeParse({
        name: 'Mitsubishi Mirage G4 AT',
        category: 'SEDAN',
        make: 'Mitsubishi',
        model: 'Mirage G4',
        transmission: 'AT',
        seats: 5,
      }).success,
      true,
    );
  });
});

describe('PATCH Partial Schemas (No default injection regression tests)', () => {
  it('updateVehicleSchema does not overwrite omitted fields with defaults', () => {
    const parsed = updateVehicleSchema.parse({ color: 'Red' });
    assert.deepEqual(parsed, { color: 'Red' });
  });

  it('updateDraftSchema does not reset pickupMethod to OFFICE when omitted', () => {
    const parsed = updateDraftSchema.parse({ deliveryAddress: 'SM City Naga' });
    assert.deepEqual(parsed, { deliveryAddress: 'SM City Naga' });
    assert.equal('pickupMethod' in parsed, false);
  });

  it('updateAdditionalFeeSchema, updateDestinationSchema, updatePromotionSchema do not inject defaults', () => {
    assert.deepEqual(updateAdditionalFeeSchema.parse({ amount: 500 }), { amount: 500 });
    assert.deepEqual(updateDestinationSchema.parse({ name: 'Naga Metro' }), { name: 'Naga Metro' });
    assert.deepEqual(updatePromotionSchema.parse({ value: 15 }), { value: 15 });
  });

  it('updatePaymentMethodSchema and updateRequirementTypeSchema do not inject defaults', () => {
    assert.deepEqual(updatePaymentMethodSchema.parse({ accountNumber: '09953827972' }), { accountNumber: '09953827972' });
    assert.deepEqual(updateRequirementTypeSchema.parse({ name: 'Physical Driver License' }), { name: 'Physical Driver License' });
  });
});
