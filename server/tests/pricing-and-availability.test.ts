import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeDuration, calculateQuote } from '../src/services/pricing.service';
import { calendarState, ACTIVE_STATUSES, expireStaleHolds, lockAndAssertAvailable } from '../src/services/availability.service';
import { AppError } from '../src/lib/errors';

function makeMockDb(overrides: Record<string, any> = {}) {
  const defaultVehicle = {
    id: 'veh-1',
    name: 'Mitsubishi Mirage G4 AT',
    model: 'Mirage G4',
    allowSelfDrive: true,
    allowWithDriver: true,
    status: 'AVAILABLE',
    isPublished: true,
    deletedAt: null,
  };
  const defaultDest = {
    id: 'dest-1',
    name: 'Naga City',
    slug: 'naga-city',
    isActive: true,
    deletedAt: null,
  };
  const defaultRates = [
    { id: 'r12', vehicleId: 'veh-1', destinationId: 'dest-1', rentalType: 'SELF_DRIVE', duration: 'HOURS_12', pricingUnit: 'FLAT', amount: 1500, isPublished: true },
    { id: 'r24', vehicleId: 'veh-1', destinationId: 'dest-1', rentalType: 'SELF_DRIVE', duration: 'HOURS_24', pricingUnit: 'PER_DAY', amount: 2000, isPublished: true },
    { id: 'rW', vehicleId: 'veh-1', destinationId: 'dest-1', rentalType: 'SELF_DRIVE', duration: 'WEEKLY', pricingUnit: 'PER_DAY', amount: 1700, isPublished: true },
    { id: 'rM', vehicleId: 'veh-1', destinationId: 'dest-1', rentalType: 'SELF_DRIVE', duration: 'MONTHLY', pricingUnit: 'PER_DAY', amount: 1400, isPublished: true },
    { id: 'rU', vehicleId: 'veh-1', destinationId: 'dest-1', rentalType: 'SELF_DRIVE', duration: 'MONTHLY_UNLI', pricingUnit: 'FLAT', amount: 45000, isPublished: true },
  ];

  return {
    setting: { findMany: async () => [] },
    vehicle: {
      findFirst: async () => ('vehicle' in overrides ? overrides.vehicle : defaultVehicle),
      findMany: async () => overrides.siblings ?? [],
    },
    destination: {
      findFirst: async () => ('destination' in overrides ? overrides.destination : defaultDest),
    },
    vehicleRate: {
      findMany: async () => ('rates' in overrides ? overrides.rates : defaultRates),
    },
    additionalFee: {
      findFirst: async () => overrides.deliveryZone ?? null,
      findMany: async (args: any) => {
        if (args?.where?.type === 'DELIVERY_SURCHARGE') return overrides.surcharges ?? [];
        if (args?.where?.type === 'OTHER') return overrides.otherFees ?? [];
        return [];
      },
    },
    promotion: {
      findFirst: async () => overrides.codePromo ?? null,
      findMany: async () => overrides.autoPromos ?? [],
    },
    booking: {
      findMany: async () => overrides.staleHolds ?? [],
      findFirst: async (args: any) => (overrides.bookingFindFirst ? overrides.bookingFindFirst(args) : null),
      updateMany: async (args: any) => {
        if (overrides.onUpdateMany) overrides.onUpdateMany(args);
        return { count: (overrides.staleHolds ?? []).length };
      },
    },
    bookingStatusHistory: {
      createMany: async (args: any) => {
        if (overrides.onHistoryCreateMany) overrides.onHistoryCreateMany(args);
        return { count: 0 };
      },
    },
    vehicleAvailability: {
      findFirst: async (args: any) => (overrides.blockFindFirst ? overrides.blockFindFirst(args) : null),
    },
    $executeRaw: async () => 1,
  } as any;
}

describe('services/pricing.service', () => {
  it('computeDuration rounds partial hours up and computes rental days correctly', () => {
    const p = new Date('2026-12-10T09:00:00Z');
    assert.deepEqual(computeDuration(p, new Date('2026-12-10T21:00:00Z')), { rentalHours: 12, rentalDays: 1 });
    assert.deepEqual(computeDuration(p, new Date('2026-12-11T09:00:00Z')), { rentalHours: 24, rentalDays: 1 });
    assert.deepEqual(computeDuration(p, new Date('2026-12-11T09:01:00Z')), { rentalHours: 25, rentalDays: 2 });
    assert.deepEqual(computeDuration(p, new Date('2026-12-17T09:00:00Z')), { rentalHours: 168, rentalDays: 7 });
  });

  it('selects HOURS_12 plan for <= 12 hours when cheaper than HOURS_24', async () => {
    const db = makeMockDb();
    const q = await calculateQuote(
      {
        vehicleId: 'veh-1',
        destinationId: 'dest-1',
        rentalType: 'SELF_DRIVE',
        pickupAt: new Date('2026-12-10T08:00:00Z'),
        returnAt: new Date('2026-12-10T20:00:00Z'),
      },
      db,
    );
    assert.equal(q.ratePlan, 'HOURS_12');
    assert.equal(q.rentalFee, 1500);
    assert.equal(q.totalAmount, 1500);
    assert.equal(q.carwashFee, 0);
    assert.equal(q.reservationFee, 1000);
    assert.equal(q.balanceDue, 1500); // reservation fee doubles as refundable security deposit
  });

  it('selects HOURS_24 for 3-day rental, WEEKLY for 7-day rental, MONTHLY for 30-day rental', async () => {
    const db = makeMockDb();

    const q3 = await calculateQuote(
      {
        vehicleId: 'veh-1',
        destinationId: 'dest-1',
        rentalType: 'SELF_DRIVE',
        pickupAt: new Date('2026-12-10T09:00:00Z'),
        returnAt: new Date('2026-12-13T09:00:00Z'),
      },
      db,
    );
    assert.equal(q3.ratePlan, 'HOURS_24');
    assert.equal(q3.rentalDays, 3);
    assert.equal(q3.rentalFee, 6000);

    const q7 = await calculateQuote(
      {
        vehicleId: 'veh-1',
        destinationId: 'dest-1',
        rentalType: 'SELF_DRIVE',
        pickupAt: new Date('2026-12-10T09:00:00Z'),
        returnAt: new Date('2026-12-17T09:00:00Z'),
      },
      db,
    );
    assert.equal(q7.ratePlan, 'WEEKLY');
    assert.equal(q7.rentalFee, 1700 * 7);

    const q30 = await calculateQuote(
      {
        vehicleId: 'veh-1',
        destinationId: 'dest-1',
        rentalType: 'SELF_DRIVE',
        pickupAt: new Date('2026-12-10T09:00:00Z'),
        returnAt: new Date('2027-01-09T09:00:00Z'),
      },
      db,
    );
    assert.equal(q30.ratePlan, 'MONTHLY');
    assert.equal(q30.rentalFee, 1400 * 30);
  });

  it('computes MONTHLY_UNLI prorated flat rate for 30+ days and rejects < 30 days', async () => {
    const db = makeMockDb();
    await assert.rejects(
      () =>
        calculateQuote(
          {
            vehicleId: 'veh-1',
            destinationId: 'dest-1',
            rentalType: 'SELF_DRIVE',
            pickupAt: new Date('2026-12-10T09:00:00Z'),
            returnAt: new Date('2026-12-15T09:00:00Z'),
            unliMileage: true,
          },
          db,
        ),
      (err: any) => err instanceof AppError && err.statusCode === 400,
    );

    const q30 = await calculateQuote(
      {
        vehicleId: 'veh-1',
        destinationId: 'dest-1',
        rentalType: 'SELF_DRIVE',
        pickupAt: new Date('2026-12-10T09:00:00Z'),
        returnAt: new Date('2027-01-09T09:00:00Z'),
        unliMileage: true,
      },
      db,
    );
    assert.equal(q30.ratePlan, 'MONTHLY_UNLI');
    assert.equal(q30.rentalFee, 45000);
  });

  it('adds delivery zone fee, surcharges, and applies percentage promo discount accurately', async () => {
    const db = makeMockDb({
      deliveryZone: { id: 'zone-1', type: 'DELIVERY', name: 'Naga Metro Delivery', amount: 300 },
      surcharges: [{ id: 'sur-1', type: 'DELIVERY_SURCHARGE', name: 'Late Night Handover', amount: 200 }],
      codePromo: { id: 'p-1', name: '10% Off', code: 'SAVE10', discountType: 'PERCENT', value: 10 },
    });

    const q = await calculateQuote(
      {
        vehicleId: 'veh-1',
        destinationId: 'dest-1',
        rentalType: 'SELF_DRIVE',
        pickupAt: new Date('2026-12-10T09:00:00Z'),
        returnAt: new Date('2026-12-12T09:00:00Z'), // 2 days * 2000 = 4000
        pickupMethod: 'DELIVERY',
        deliveryZoneId: 'zone-1',
        surchargeIds: ['sur-1'],
        promoCode: 'SAVE10',
      },
      db,
    );

    assert.equal(q.rentalFee, 4000);
    assert.equal(q.deliveryFee, 500);
    assert.equal(q.discount, 400); // 10% of 4000
    assert.equal(q.totalAmount, 4100);
  });

  it('rejects returnAt <= pickupAt, disallowed rental type, and missing deliveryZoneId on DELIVERY', async () => {
    const db = makeMockDb({ vehicle: { id: 'veh-van', name: 'NV350 Urvan', allowSelfDrive: false, allowWithDriver: true } });

    await assert.rejects(
      () =>
        calculateQuote(
          {
            vehicleId: 'veh-van',
            destinationId: 'dest-1',
            rentalType: 'WITH_DRIVER',
            pickupAt: new Date('2026-12-10T09:00:00Z'),
            returnAt: new Date('2026-12-10T09:00:00Z'),
          },
          db,
        ),
      (err: any) => err instanceof AppError && err.statusCode === 400,
    );

    await assert.rejects(
      () =>
        calculateQuote(
          {
            vehicleId: 'veh-van',
            destinationId: 'dest-1',
            rentalType: 'SELF_DRIVE',
            pickupAt: new Date('2026-12-10T09:00:00Z'),
            returnAt: new Date('2026-12-11T09:00:00Z'),
          },
          db,
        ),
      (err: any) => err instanceof AppError && err.statusCode === 400 && err.message.includes('self-drive'),
    );

    const dbNormal = makeMockDb();
    await assert.rejects(
      () =>
        calculateQuote(
          {
            vehicleId: 'veh-1',
            destinationId: 'dest-1',
            rentalType: 'SELF_DRIVE',
            pickupAt: new Date('2026-12-10T09:00:00Z'),
            returnAt: new Date('2026-12-11T09:00:00Z'),
            pickupMethod: 'DELIVERY',
          },
          dbNormal,
        ),
      (err: any) => err instanceof AppError && err.statusCode === 400 && err.message.includes('delivery area'),
    );
  });
});

describe('services/availability.service', () => {
  it('maps booking statuses to public calendar states', () => {
    assert.deepEqual(ACTIVE_STATUSES, ['CONFIRMED', 'ONGOING']);
    assert.equal(calendarState('CONFIRMED'), 'RESERVED');
    assert.equal(calendarState('ONGOING'), 'ONGOING');
    assert.equal(calendarState('COMPLETED'), 'RETURNED');
    assert.equal(calendarState('DRAFT'), 'PENDING');
    assert.equal(calendarState('PENDING_PAYMENT'), 'PENDING');
  });

  it('expires stale holds and records status history', async () => {
    let updatedWhere: any = null;
    let historyData: any = null;
    const db = makeMockDb({
      staleHolds: [
        { id: 'b-1', status: 'DRAFT' },
        { id: 'b-2', status: 'PENDING_PAYMENT' },
      ],
      onUpdateMany: (args: any) => (updatedWhere = args),
      onHistoryCreateMany: (args: any) => (historyData = args.data),
    });

    const expired = await expireStaleHolds(db);
    assert.equal(expired.length, 2);
    assert.deepEqual(updatedWhere.where.id.in, ['b-1', 'b-2']);
    assert.equal(historyData.length, 2);
    assert.equal(historyData[0].toStatus, 'EXPIRED');
  });

  it('lockAndAssertAvailable transparently fails over to an available sibling unit of the same model', async () => {
    const db = makeMockDb({
      siblings: [{ id: 'veh-2', name: 'Mirage Unit 2', model: 'Mirage G4', status: 'AVAILABLE', isPublished: true }],
      bookingFindFirst: (args: any) => (args.where.vehicleId === 'veh-1' ? { id: 'existing-booking' } : null),
    });

    const input = {
      vehicleId: 'veh-1',
      pickupAt: new Date('2026-12-10T09:00:00Z'),
      returnAt: new Date('2026-12-11T09:00:00Z'),
    };
    const assigned = await lockAndAssertAvailable(db, input);
    assert.equal(assigned.id, 'veh-2');
    assert.equal(input.vehicleId, 'veh-2');
  });

  it('lockAndAssertAvailable throws 409 CONFLICT when all fleet units are booked', async () => {
    const db = makeMockDb({
      siblings: [{ id: 'veh-2', name: 'Mirage Unit 2', model: 'Mirage G4', status: 'AVAILABLE', isPublished: true }],
      bookingFindFirst: () => ({ id: 'clash' }),
    });

    await assert.rejects(
      () =>
        lockAndAssertAvailable(db, {
          vehicleId: 'veh-1',
          pickupAt: new Date('2026-12-10T09:00:00Z'),
          returnAt: new Date('2026-12-11T09:00:00Z'),
        }),
      (err: any) => err instanceof AppError && err.statusCode === 409 && err.code === 'VEHICLE_UNAVAILABLE',
    );
  });
});
