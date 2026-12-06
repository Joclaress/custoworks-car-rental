import { z } from 'zod';
import { RentalType, RateDuration, PricingUnit, FeeType, VehicleCategory, DiscountType } from '@prisma/client';

const queryBoolean = z.preprocess((v) => {
  if (v === undefined || v === null || v === '') return undefined;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') {
    const lower = v.trim().toLowerCase();
    if (lower === 'true' || lower === '1') return true;
    if (lower === 'false' || lower === '0') return false;
  }
  return Boolean(v);
}, z.boolean().optional());

export const quoteQuerySchema = z.object({
  vehicleId: z.string().uuid(),
  destinationId: z.string().uuid(),
  rentalType: z.nativeEnum(RentalType),
  pickupAt: z.string().datetime({ offset: true }),
  returnAt: z.string().datetime({ offset: true }),
  pickupMethod: z.enum(['OFFICE', 'DELIVERY']).default('OFFICE'),
  deliveryZoneId: z.string().uuid().optional().nullable(),
  surchargeIds: z.union([z.array(z.string().uuid()), z.string().uuid().transform((v) => [v])]).optional(),
  promoCode: z.string().trim().optional().nullable(),
  unliMileage: queryBoolean,
});

export const updateRateMatrixSchema = z.object({
  rates: z.array(
    z.object({
      id: z.string().uuid().optional(),
      destinationId: z.string().uuid(),
      rentalType: z.nativeEnum(RentalType),
      duration: z.nativeEnum(RateDuration),
      pricingUnit: z.nativeEnum(PricingUnit).default(PricingUnit.PER_DAY),
      amount: z.preprocess((v) => (v === null || v === '' ? null : v), z.coerce.number().min(0).nullable().optional()),
      isPublished: z.boolean().default(false),
      notes: z.string().trim().max(300).optional().nullable(),
    })
  ),
});

const destinationBase = {
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional().nullable(),
  sortOrder: z.coerce.number().int(),
  isActive: z.boolean(),
};

export const destinationSchema = z.object({
  ...destinationBase,
  sortOrder: destinationBase.sortOrder.default(0),
  isActive: destinationBase.isActive.default(true),
});

export const updateDestinationSchema = z.object(destinationBase).partial();

const additionalFeeBase = {
  code: z.string().trim().min(2).max(80).optional(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).optional().nullable(),
  type: z.nativeEnum(FeeType),
  amount: z.coerce.number().min(0),
  vehicleCategory: z.nativeEnum(VehicleCategory).optional().nullable(),
  isActive: z.boolean(),
  sortOrder: z.coerce.number().int(),
};

export const additionalFeeSchema = z.object({
  ...additionalFeeBase,
  type: additionalFeeBase.type.default(FeeType.OTHER),
  isActive: additionalFeeBase.isActive.default(true),
  sortOrder: additionalFeeBase.sortOrder.default(0),
});

export const updateAdditionalFeeSchema = z.object(additionalFeeBase).partial();

const promotionBase = {
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().max(30).optional().nullable(),
  description: z.string().trim().max(300).optional().nullable(),
  discountType: z.nativeEnum(DiscountType),
  value: z.coerce.number().min(0),
  vehicleId: z.string().uuid().optional().nullable(),
  rentalType: z.nativeEnum(RentalType).optional().nullable(),
  minDays: z.coerce.number().int().min(1).optional().nullable(),
  startsAt: z.string().datetime({ offset: true }).optional().nullable(),
  endsAt: z.string().datetime({ offset: true }).optional().nullable(),
  autoApply: z.boolean(),
  isActive: z.boolean(),
};

export const promotionSchema = z.object({
  ...promotionBase,
  autoApply: promotionBase.autoApply.default(false),
  isActive: promotionBase.isActive.default(true),
});

export const updatePromotionSchema = z.object(promotionBase).partial();

