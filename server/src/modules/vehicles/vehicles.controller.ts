import type { Request, Response } from 'express';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../lib/errors';
import { parse } from '../../middleware/error';
import { paginate, slugify } from '../../lib/utils';
import { startingRates } from '../../services/pricing.service';
import { isModelAvailable, vehicleSchedule } from '../../services/availability.service';
import { saveFile, deleteFile } from '../../services/storage.service';
import { env } from '../../config/env';
import { getCached, setCached, invalidateCache } from '../../lib/cache';
import { createVehicleSchema, updateVehicleSchema, vehicleFilterSchema } from './vehicles.schema';

export async function listVehicles(req: Request, res: Response) {
  const query = parse(vehicleFilterSchema, req.query);
  const { skip, take, page, pageSize } = paginate(query);

  // If simple listing without real-time date filters, check memory cache
  const isCacheable = !query.availableFrom && !query.availableTo;
  const cacheKey = isCacheable ? `vehicles:list:${JSON.stringify(query)}` : null;
  if (cacheKey) {
    const cached = getCached<any>(cacheKey);
    if (cached) return res.json(cached);
  }

  const where: any = {
    deletedAt: null,
    isPublished: true,
  };

  if (query.category) where.category = query.category;
  if (query.transmission) where.transmission = query.transmission;
  if (query.rentalType === 'SELF_DRIVE') where.allowSelfDrive = true;
  if (query.rentalType === 'WITH_DRIVER') where.allowWithDriver = true;
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { make: { contains: query.search, mode: 'insensitive' } },
      { model: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const hasDateFilter = Boolean(query.availableFrom && query.availableTo);
  if (hasDateFilter) {
    const from = new Date(query.availableFrom!);
    const to = new Date(query.availableTo!);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || !(to > from)) {
      throw AppError.badRequest('availableTo must be after availableFrom');
    }
  }

  const [dbTotal, vehicles] = await Promise.all([
    prisma.vehicle.count({ where }),
    prisma.vehicle.findMany({
      where,
      ...(hasDateFilter ? {} : { skip, take }),
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      include: {
        images: { orderBy: { isPrimary: 'desc' } },
      },
    }),
  ]);

  let filteredVehicles = vehicles;
  let total = dbTotal;
  if (hasDateFilter) {
    const from = new Date(query.availableFrom!);
    const to = new Date(query.availableTo!);
    const availabilityChecks = await Promise.all(
      vehicles.map(async (v) => {
        const available = await isModelAvailable(v.id, v.model, from, to);
        return { v, available };
      })
    );
    const allAvailable = availabilityChecks.filter((c) => c.available).map((c) => c.v);
    total = allAvailable.length;
    filteredVehicles = allAvailable.slice(skip, skip + take);
  }

  const vehicleIds = filteredVehicles.map((v) => v.id);
  const ratesMap = await startingRates(vehicleIds);

  const allFleet = await prisma.vehicle.findMany({
    where: { deletedAt: null },
    select: { id: true, model: true, status: true },
  });

  const result = filteredVehicles.map((v) => {
    const siblings = v.model ? allFleet.filter((f) => f.model === v.model) : [];
    const fleetCount = siblings.length || 1;
    const availableFleetCount = siblings.filter((s) => s.status === 'AVAILABLE').length || (v.status === 'AVAILABLE' ? 1 : 0);

    return {
      ...v,
      fleetCount,
      availableFleetCount,
      startingRates: ratesMap[v.id] || { SELF_DRIVE: null, WITH_DRIVER: null, SELF_DRIVE_12: null, WITH_DRIVER_12: null },
    };
  });

  const payload = {
    data: result,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };

  if (cacheKey) {
    setCached(cacheKey, payload, 300); // 5 min TTL
  }

  res.json(payload);
}

export async function getVehicleBySlug(req: Request, res: Response) {
  const slug = String(req.params.slug);
  const cacheKey = `vehicle:slug:${slug}`;
  const cached = getCached<any>(cacheKey);
  if (cached) return res.json(cached);

  const vehicle = await prisma.vehicle.findFirst({
    where: { slug, deletedAt: null, isPublished: true },
    include: {
      images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
      rates: {
        where: { isPublished: true, amount: { not: null } },
        include: { destination: true },
        orderBy: [{ destination: { sortOrder: 'asc' } }, { duration: 'asc' }],
      },
    },
  });

  if (!vehicle) throw AppError.notFound('Vehicle not found');

  const [startingRate] = Object.values(await startingRates([vehicle.id]));

  // Pre-fetch calendar events for instant single-trip load
  let calendarEvents: any[] = [];
  try {
    const startDate = new Date(Date.now() - 30 * 86_400_000);
    const endDate = new Date(Date.now() + 90 * 86_400_000);
    const siblingVehicles = vehicle.model
      ? await prisma.vehicle.findMany({ where: { model: vehicle.model, deletedAt: null } })
      : [vehicle];

    calendarEvents = (
      await Promise.all(
        siblingVehicles.map(async (v) => {
          const evs = await vehicleSchedule(v.id, startDate, endDate);
          return evs.map((e) => ({
            ...e,
            resourceId: v.id,
            extendedProps: {
              vehicleName: v.name,
              model: v.model,
              plateNumber: v.plateNumber,
            },
          }));
        })
      )
    ).flat();
  } catch (err) {
    console.error('Failed to pre-fetch calendar events for vehicle:', err);
  }

  const payload = {
    vehicle: {
      ...vehicle,
      startingRates: startingRate,
      calendarEvents,
    },
  };

  setCached(cacheKey, payload, 180); // 3 min TTL
  res.json(payload);
}

export async function adminListVehicles(req: Request, res: Response) {
  const vehicles = await prisma.vehicle.findMany({
    where: { deletedAt: null },
    include: {
      images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
      _count: {
        select: { bookings: true, rates: true },
      },
    },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
  });

  const categoryRank: Record<string, number> = { SEDAN: 1, SUV_MPV: 2, VAN: 3 };
  const unitNum = (name: string) => {
    const m = name.match(/unit\s*#?\s*(\d+)/i);
    return m ? Number(m[1]) : 1;
  };
  const sortedVehicles = [...vehicles].sort((a, b) => {
    const catDiff = (categoryRank[a.category] ?? 99) - (categoryRank[b.category] ?? 99);
    if (catDiff !== 0) return catDiff;
    const seatDiff = (a.seats || 0) - (b.seats || 0);
    if (seatDiff !== 0) return seatDiff;
    const mA = (a.model || a.name).replace(/\s*\(Unit\s*#?\d+\)\s*$/i, '').trim().toLowerCase();
    const mB = (b.model || b.name).replace(/\s*\(Unit\s*#?\d+\)\s*$/i, '').trim().toLowerCase();
    const mCmp = mA.localeCompare(mB);
    if (mCmp !== 0) return mCmp;
    const uDiff = unitNum(a.name) - unitNum(b.name);
    if (uDiff !== 0) return uDiff;
    return a.name.localeCompare(b.name, undefined, { numeric: true });
  });

  const ratesMap = await startingRates(sortedVehicles.map((v) => v.id));

  res.json({
    vehicles: sortedVehicles.map((v) => ({
      ...v,
      startingRates: ratesMap[v.id],
    })),
  });
}

export async function createVehicle(req: Request, res: Response) {
  const data = parse(createVehicleSchema, req.body);
  let baseSlug = slugify(data.name);
  let slug = baseSlug;
  let counter = 1;

  while (await prisma.vehicle.findUnique({ where: { slug } })) {
    slug = `${baseSlug}-${counter++}`;
  }

  const vehicle = await prisma.vehicle.create({
    data: {
      ...data,
      slug,
    },
    include: { images: true },
  });

  invalidateCache();
  res.status(201).json({ vehicle });
}

export async function updateVehicle(req: Request, res: Response) {
  const id = String(req.params.id);
  const data = parse(updateVehicleSchema, req.body);

  const existing = await prisma.vehicle.findFirst({ where: { id, deletedAt: null } });
  if (!existing) throw AppError.notFound('Vehicle not found');

  const updated = await prisma.vehicle.update({
    where: { id },
    data,
    include: { images: true },
  });

  invalidateCache();
  res.json({ vehicle: updated });
}

export async function deleteVehicle(req: Request, res: Response) {
  const id = String(req.params.id);
  const existing = await prisma.vehicle.findFirst({ where: { id, deletedAt: null } });
  if (!existing) throw AppError.notFound('Vehicle not found');

  await prisma.vehicle.update({
    where: { id },
    data: { deletedAt: new Date(), isPublished: false },
  });

  invalidateCache();
  res.json({ ok: true, message: 'Vehicle deleted' });
}

export async function uploadVehiclePhoto(req: Request, res: Response) {
  const id = String(req.params.id);
  const file = req.file;
  if (!file) throw AppError.badRequest('No image file uploaded');

  const vehicle = await prisma.vehicle.findFirst({ where: { id, deletedAt: null } });
  if (!vehicle) throw AppError.notFound('Vehicle not found');

  const stored = await saveFile(file, { folder: `vehicles/${id}`, visibility: 'public' });
  const hasPrimary = await prisma.vehicleImage.findFirst({ where: { vehicleId: id, isPrimary: true } });

  const image = await prisma.vehicleImage.create({
    data: {
      vehicleId: id,
      url: stored.url || '',
      storageKey: stored.key,
      isPrimary: !hasPrimary,
    },
  });

  invalidateCache();
  res.status(201).json({ image });
}

export async function deleteVehiclePhoto(req: Request, res: Response) {
  const id = String(req.params.id);
  const imageId = String(req.params.imageId);
  const img = await prisma.vehicleImage.findFirst({ where: { id: imageId, vehicleId: id } });
  if (!img) throw AppError.notFound('Image not found');

  if (img.storageKey) {
    await deleteFile(env.STORAGE_DRIVER, img.storageKey, 'public');
  }

  await prisma.vehicleImage.delete({ where: { id: imageId } });

  if (img.isPrimary) {
    const next = await prisma.vehicleImage.findFirst({ where: { vehicleId: id }, orderBy: { sortOrder: 'asc' } });
    if (next) await prisma.vehicleImage.update({ where: { id: next.id }, data: { isPrimary: true } });
  }

  invalidateCache();
  res.json({ ok: true });
}

export async function setPrimaryPhoto(req: Request, res: Response) {
  const id = String(req.params.id);
  const imageId = String(req.params.imageId);
  await prisma.$transaction(async (tx) => {
    await tx.vehicleImage.updateMany({ where: { vehicleId: id }, data: { isPrimary: false } });
    await tx.vehicleImage.update({ where: { id: imageId, vehicleId: id }, data: { isPrimary: true } });
  });

  invalidateCache();
  res.json({ ok: true });
}

export async function cloneVehicleUnits(req: Request, res: Response) {
  const id = String(req.params.id);
  const rawCount = Number(req.body?.count);
  const count = Number.isFinite(rawCount) ? Math.floor(rawCount) : 1;
  if (count < 1 || count > 20) {
    throw AppError.badRequest('Please enter between 1 and 20 units to add.');
  }

  const plateNumbersInput: string[] = Array.isArray(req.body?.plateNumbers)
    ? req.body.plateNumbers.map((p: unknown) => String(p || '').trim())
    : [];

  const source = await prisma.vehicle.findFirst({
    where: { id, deletedAt: null },
    include: {
      images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
      rates: true,
    },
  });
  if (!source) throw AppError.notFound('Source vehicle not found');

  const modelKey = source.model || source.name;
  const existingSiblings = await prisma.vehicle.findMany({
    where: { model: modelKey, deletedAt: null },
    select: { id: true, name: true, plateNumber: true },
  });

  const baseName = source.name.replace(/\s*\(Unit\s*#?\d+\)\s*$/i, '').trim();
  const basePlate = (source.plateNumber || slugify(modelKey).slice(0, 4).toUpperCase())
    .replace(/-U\d+$/i, '')
    .trim();
  const startingIndex = existingSiblings.length + 1;

  const createdVehicles = await prisma.$transaction(async (tx) => {
    const list: any[] = [];
    for (let i = 0; i < count; i++) {
      const unitNumber = startingIndex + i;
      const unitName = `${baseName} (Unit #${unitNumber})`;
      const customPlate = plateNumbersInput[i];
      const plateNumber = customPlate || `${basePlate}-U${unitNumber}`;

      let baseSlug = slugify(`${baseName}-unit-${unitNumber}`);
      let slug = baseSlug;
      let suffix = 1;
      while (await tx.vehicle.findUnique({ where: { slug } })) {
        slug = `${baseSlug}-${suffix++}`;
      }

      const cloned = await tx.vehicle.create({
        data: {
          name: unitName,
          slug,
          category: source.category,
          make: source.make,
          model: modelKey,
          year: source.year,
          transmission: source.transmission,
          fuelType: source.fuelType,
          seats: source.seats,
          plateNumber,
          color: source.color,
          description: source.description,
          features: source.features,
          allowSelfDrive: source.allowSelfDrive,
          allowWithDriver: source.allowWithDriver,
          status: 'AVAILABLE',
          isPublished: false, // Extra sibling unit: stays in auto-pool so public website shows 1 clean model card
          sortOrder: source.sortOrder,
        },
      });

      if (source.images.length > 0) {
        await tx.vehicleImage.createMany({
          data: source.images.map((img) => ({
            vehicleId: cloned.id,
            url: img.url,
            storageKey: null, // Don't share storageKey so deleting a clone won't delete original file
            isPrimary: img.isPrimary,
            sortOrder: img.sortOrder,
          })),
        });
      }

      if (source.rates.length > 0) {
        await tx.vehicleRate.createMany({
          data: source.rates.map((r) => ({
            vehicleId: cloned.id,
            destinationId: r.destinationId,
            rentalType: r.rentalType,
            duration: r.duration,
            pricingUnit: r.pricingUnit,
            amount: r.amount,
            isPublished: r.isPublished,
            notes: r.notes,
          })),
        });
      }

      list.push(cloned);
    }
    return list;
  });

  invalidateCache();
  res.status(201).json({
    createdCount: createdVehicles.length,
    totalModelUnits: existingSiblings.length + createdVehicles.length,
    vehicles: createdVehicles,
  });
}
