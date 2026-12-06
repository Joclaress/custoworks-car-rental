import { z } from 'zod';
import { VehicleCategory, Transmission, VehicleStatus } from '@prisma/client';

export const vehicleFilterSchema = z.object({
  category: z.nativeEnum(VehicleCategory).optional(),
  transmission: z.nativeEnum(Transmission).optional(),
  rentalType: z.enum(['SELF_DRIVE', 'WITH_DRIVER']).optional(),
  search: z.string().trim().optional(),
  availableFrom: z.string().datetime({ offset: true }).optional(),
  availableTo: z.string().datetime({ offset: true }).optional(),
  page: z.coerce.number().min(1).default(1),
  pageSize: z.coerce.number().min(1).max(100).default(20),
});

const baseVehicleShape = {
  name: z.string().trim().min(2).max(100),
  category: z.nativeEnum(VehicleCategory),
  make: z.string().trim().min(1).max(50),
  model: z.string().trim().min(1).max(50),
  year: z.coerce.number().int().min(1990).max(2035).optional().nullable(),
  transmission: z.nativeEnum(Transmission),
  seats: z.coerce.number().int().min(1).max(30),
  fuelType: z.string().trim().max(30).optional().nullable(),
  color: z.string().trim().max(30).optional().nullable(),
  plateNumber: z.string().trim().max(20).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  features: z.array(z.string().trim()),
  allowSelfDrive: z.boolean(),
  allowWithDriver: z.boolean(),
  status: z.nativeEnum(VehicleStatus),
  isPublished: z.boolean(),
  isFeatured: z.boolean(),
  sortOrder: z.coerce.number().int(),
};

export const createVehicleSchema = z.object({
  ...baseVehicleShape,
  features: baseVehicleShape.features.default([]),
  allowSelfDrive: baseVehicleShape.allowSelfDrive.default(true),
  allowWithDriver: baseVehicleShape.allowWithDriver.default(true),
  status: baseVehicleShape.status.default(VehicleStatus.AVAILABLE),
  isPublished: baseVehicleShape.isPublished.default(true),
  isFeatured: baseVehicleShape.isFeatured.default(false),
  sortOrder: baseVehicleShape.sortOrder.default(0),
});

export const updateVehicleSchema = z.object(baseVehicleShape).partial();

