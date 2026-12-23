import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../lib/errors';
import { calendarState, lockAndAssertAvailable, vehicleSchedule } from '../../services/availability.service';
import { rescheduleBooking } from '../../services/booking.service';
import { computeDuration } from '../../services/pricing.service';
import { makeReference } from '../../lib/utils';
import { hashPassword } from '../auth/auth.service';
import { audit } from '../../services/audit.service';
import { notifyBooking } from '../../services/notification.service';
import { invalidateCache } from '../../lib/cache';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_BOOKING_STATUSES = [
  'DRAFT', 'PENDING_PAYMENT', 'PAYMENT_VERIFICATION', 'PENDING_REQUIREMENTS',
  'REQUIREMENTS_REVIEW', 'CONFIRMED', 'ONGOING', 'COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED',
];

export async function getVehiclePublicCalendar(req: Request, res: Response) {
  const vehicleId = String(req.params.vehicleId || 'all');
  const { from, to } = req.query;

  const startDate = from ? new Date(String(from)) : new Date(Date.now() - 30 * 86_400_000);
  const endDate = to ? new Date(String(to)) : new Date(Date.now() + 90 * 86_400_000);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw AppError.badRequest('Invalid from/to date query parameter');
  }

  let targetVehicles: any[] = [];
  if (vehicleId === 'all') {
    targetVehicles = await prisma.vehicle.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, model: true, plateNumber: true, category: true, status: true },
    });
  } else {
    if (!UUID_RE.test(vehicleId)) throw AppError.notFound('Vehicle not found');
    const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, deletedAt: null } });
    targetVehicles = vehicle?.model
      ? await prisma.vehicle.findMany({ where: { model: vehicle.model, deletedAt: null } })
      : vehicle
      ? [vehicle]
      : [];
  }

  const allEvents = (
    await Promise.all(
      targetVehicles.map(async (v) => {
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

  res.json({ events: allEvents, vehicles: targetVehicles });
}

export async function getAdminCalendarEvents(req: Request, res: Response) {
  const { vehicleId, status, from, to } = req.query;

  const startDate = from ? new Date(String(from)) : new Date(Date.now() - 30 * 86_400_000);
  const endDate = to ? new Date(String(to)) : new Date(Date.now() + 90 * 86_400_000);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw AppError.badRequest('Invalid from/to date query parameter');
  }

  const bookingWhere: any = {
    pickupAt: { lt: endDate },
    returnAt: { gt: startDate },
  };

  if (vehicleId) {
    if (!UUID_RE.test(String(vehicleId))) throw AppError.badRequest('Invalid vehicleId');
    bookingWhere.vehicleId = String(vehicleId);
  }
  if (status) {
    const s = String(status);
    if (!VALID_BOOKING_STATUSES.includes(s)) throw AppError.badRequest(`Invalid booking status: ${s}`);
    bookingWhere.status = s;
  } else {
    bookingWhere.status = { notIn: ['CANCELLED', 'REJECTED', 'EXPIRED'] };
  }

  const [bookings, blocks, vehicles] = await Promise.all([
    prisma.booking.findMany({
      where: bookingWhere,
      include: {
        vehicle: { select: { id: true, name: true, plateNumber: true, category: true, model: true } },
        destination: { select: { name: true } },
      },
      orderBy: { pickupAt: 'asc' },
    }),
    prisma.vehicleAvailability.findMany({
      where: {
        deletedAt: null,
        startAt: { lt: endDate },
        endAt: { gt: startDate },
        ...(vehicleId ? { vehicleId: String(vehicleId) } : {}),
      },
      include: {
        vehicle: { select: { id: true, name: true, plateNumber: true } },
      },
    }),
    prisma.vehicle.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, plateNumber: true, category: true, model: true },
    }),
  ]);

  const bookingEvents = bookings.map((b) => {
    const state = calendarState(b.status);
    let color = '#eab308'; // Yellow = Pending
    if (b.status === 'CONFIRMED') color = '#ef4444'; // Red = Reserved/Confirmed
    else if (b.status === 'ONGOING') color = '#2563eb'; // Blue = Ongoing Rental
    else if (b.status === 'COMPLETED') color = '#10b981'; // Green = Returned/Completed

    return {
      id: `booking-${b.id}`,
      bookingId: b.id,
      state,
      title: `${b.vehicle.name} - ${b.customerName} (${b.reference})`,
      start: b.pickupAt,
      end: b.returnAt,
      resourceId: b.vehicleId,
      backgroundColor: color,
      borderColor: color,
      textColor: '#ffffff',
      extendedProps: {
        type: 'BOOKING',
        status: b.status,
        state,
        reference: b.reference,
        customerName: b.customerName,
        customerPhone: b.customerPhone,
        destination: b.destination?.name || 'Local Destination',
        rentalType: b.rentalType,
        totalAmount: b.totalAmount,
        vehicleName: b.vehicle.name,
        model: b.vehicle.model,
        plateNumber: b.vehicle.plateNumber,
      },
    };
  });

  const blockEvents = blocks.map((bl) => ({
    id: `block-${bl.id}`,
    blockId: bl.id,
    state: 'MAINTENANCE',
    title: `[${bl.type}] ${bl.vehicle.name} - ${bl.reason || 'Unavailable'}`,
    start: bl.startAt,
    end: bl.endAt,
    resourceId: bl.vehicleId,
    backgroundColor: '#6b7280', // Gray = Maintenance
    borderColor: '#6b7280',
    textColor: '#ffffff',
    extendedProps: {
      type: 'BLOCK',
      blockType: bl.type,
      reason: bl.reason,
      vehicleName: bl.vehicle.name,
    },
  }));

  res.json({
    events: [...bookingEvents, ...blockEvents],
    resources: vehicles.map((v) => ({
      id: v.id,
      title: `${v.name} ${v.plateNumber ? `(${v.plateNumber})` : ''}`,
      category: v.category,
    })),
  });
}

export async function createMaintenanceBlock(req: Request, res: Response) {
  const { vehicleId, type = 'MAINTENANCE', startAt, endAt, reason } = req.body || {};
  if (!vehicleId || !startAt || !endAt) {
    throw AppError.badRequest('vehicleId, startAt, and endAt are required');
  }

  const start = new Date(startAt);
  const end = new Date(endAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || !(end > start)) {
    throw AppError.badRequest('endAt must be a valid date after startAt');
  }

  const clash = await prisma.booking.findFirst({
    where: {
      vehicleId,
      status: { in: ['CONFIRMED', 'ONGOING', 'REQUIREMENTS_REVIEW', 'PAYMENT_VERIFICATION', 'PENDING_PAYMENT', 'PENDING_REQUIREMENTS'] },
      pickupAt: { lt: end },
      returnAt: { gt: start },
    },
  });
  if (clash) {
    throw AppError.conflict('Cannot block vehicle: active booking exists during this time period', 'CONFLICT');
  }

  const block = await prisma.vehicleAvailability.create({
    data: {
      vehicleId,
      type: type === 'BLOCKED' ? 'BLOCKED' : 'MAINTENANCE',
      startAt: start,
      endAt: end,
      reason,
      createdById: req.user!.id,
    },
    include: { vehicle: true },
  });

  invalidateCache();
  await audit({ actorId: req.user!.id, action: 'availability.block_created', entityType: 'vehicle_availability', entityId: block.id, req });
  res.status(201).json({ block });
}

export async function deleteMaintenanceBlock(req: Request, res: Response) {
  const id = String(req.params.id);
  const block = await prisma.vehicleAvailability.findUnique({ where: { id } });
  if (!block) throw AppError.notFound('Block not found');

  await prisma.vehicleAvailability.update({
    where: { id },
    data: { deletedAt: new Date() },
  });

  invalidateCache();
  await audit({ actorId: req.user!.id, action: 'availability.block_deleted', entityType: 'vehicle_availability', entityId: id, req });
  res.json({ ok: true });
}

export async function adminDragReschedule(req: Request, res: Response) {
  const { bookingId, pickupAt, returnAt, vehicleId, totalAmount } = req.body || {};
  if (!bookingId || !pickupAt || !returnAt) {
    throw AppError.badRequest('bookingId, pickupAt, and returnAt are required');
  }

  const parsedTotal =
    totalAmount !== undefined && totalAmount !== null && String(totalAmount).trim() !== ''
      ? Number(totalAmount)
      : undefined;

  const result = await rescheduleBooking(req.user!.id, bookingId, new Date(pickupAt), new Date(returnAt), {
    reprice: false,
    vehicleId: typeof vehicleId === 'string' && vehicleId.trim() ? vehicleId.trim() : undefined,
    totalAmount: Number.isFinite(parsedTotal) ? parsedTotal : undefined,
  });

  invalidateCache();

  await audit({
    actorId: req.user!.id,
    action: 'calendar.drag_rescheduled',
    entityType: 'booking',
    entityId: bookingId,
    before: result.before,
    after: result.after,
    req,
  });

  notifyBooking('BOOKING_RESCHEDULED', bookingId).catch((err) =>
    console.warn('Reschedule customer notification failed:', err)
  );
  res.json({ booking: result.after });
}

/**
 * Staff / Admin Manual Calendar Booking:
 * Adds a walk-in, phone, or Facebook Messenger reservation directly onto the
 * live calendar (and Bookings / Dispatch Schedule) so available vs. booked units
 * stay 100% accurate across Admin and Public availability calendars.
 */
export async function createAdminManualBooking(req: Request, res: Response) {
  const {
    vehicleId,
    pickupAt,
    returnAt,
    customerName,
    customerPhone,
    customerEmail,
    rentalType = 'SELF_DRIVE',
    destinationId,
    totalAmount = 0,
    reservationFee = 1000,
    status = 'CONFIRMED',
    notes,
  } = req.body || {};

  if (!vehicleId || !UUID_RE.test(String(vehicleId))) {
    throw AppError.badRequest('Please select a valid vehicle');
  }
  if (!pickupAt || !returnAt) {
    throw AppError.badRequest('Pick-up and return date/time are required');
  }
  const cleanName = String(customerName || '').trim();
  if (!cleanName) {
    throw AppError.badRequest('Customer name is required');
  }

  const pickup = new Date(pickupAt);
  const ret = new Date(returnAt);
  if (Number.isNaN(pickup.getTime()) || Number.isNaN(ret.getTime()) || !(ret > pickup)) {
    throw AppError.badRequest('Return date/time must be after pick-up date/time');
  }

  const normalizedRentalType = rentalType === 'WITH_DRIVER' ? 'WITH_DRIVER' : 'SELF_DRIVE';
  const allowedStatuses = ['CONFIRMED', 'ONGOING', 'PENDING_PAYMENT'] as const;
  const normalizedStatus = (allowedStatuses as readonly string[]).includes(String(status))
    ? (String(status) as (typeof allowedStatuses)[number])
    : 'CONFIRMED';

  const parsedTotal = Math.max(0, Number(totalAmount) || 0);
  const parsedResFee = Math.max(0, Number(reservationFee) || 0);

  const vehicle = await prisma.vehicle.findFirst({ where: { id: String(vehicleId), deletedAt: null } });
  if (!vehicle) throw AppError.notFound('Vehicle not found');

  let targetDest = destinationId && UUID_RE.test(String(destinationId))
    ? await prisma.destination.findFirst({ where: { id: String(destinationId), deletedAt: null } })
    : null;
  if (!targetDest) {
    targetDest = await prisma.destination.findFirst({
      where: {
        deletedAt: null,
        isActive: true,
        OR: [{ slug: 'naga-city' }, { name: { contains: 'Naga City', mode: 'insensitive' } }],
      },
    });
  }
  if (!targetDest) {
    targetDest = await prisma.destination.findFirst({ where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } });
  }
  if (!targetDest) throw AppError.badRequest('No destination configured in system');

  const cleanPhone = String(customerPhone || '').trim() || 'Walk-in / Messenger';
  const rawEmail = String(customerEmail || '').trim().toLowerCase();
  const effectiveEmail =
    rawEmail && rawEmail.includes('@')
      ? rawEmail
      : `manual-${Date.now()}-${crypto.randomBytes(3).toString('hex')}@custoworks.ph`;

  let customerUser = await prisma.user.findFirst({ where: { email: effectiveEmail } });
  if (!customerUser) {
    const passwordHash = await hashPassword(crypto.randomUUID());
    customerUser = await prisma.user.create({
      data: {
        email: effectiveEmail,
        fullName: cleanName,
        phone: cleanPhone,
        role: 'CUSTOMER',
        passwordHash,
      },
    });
  }

  const { rentalHours, rentalDays } = computeDuration(pickup, ret);
  const ratePlan =
    rentalHours <= 12
      ? 'HOURS_12'
      : rentalDays >= 30
      ? 'MONTHLY'
      : rentalDays >= 7
      ? 'WEEKLY'
      : 'HOURS_24';

  const now = new Date();
  const reference = makeReference('CW');

  const booking = await prisma.$transaction(async (tx) => {
    const assignedVehicle = await lockAndAssertAvailable(tx, {
      vehicleId: vehicle.id,
      pickupAt: pickup,
      returnAt: ret,
    });

    const activeReqTypes = await tx.requirementType.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });

    const created = await tx.booking.create({
      data: {
        reference,
        customerId: customerUser!.id,
        vehicleId: assignedVehicle.id,
        destinationId: targetDest!.id,
        rentalType: normalizedRentalType,
        pickupAt: pickup,
        returnAt: ret,
        status: normalizedStatus,
        customerName: cleanName,
        customerEmail: effectiveEmail,
        customerPhone: cleanPhone,
        purpose: notes ? String(notes).trim() : 'Manual / Walk-in Booking (Added via Admin Calendar)',
        pickupMethod: 'OFFICE',
        ratePlan,
        rentalDays,
        rentalHours,
        rentalFee: parsedTotal,
        totalAmount: parsedTotal,
        reservationFee: parsedResFee,
        pricingBreakdown: {
          source: 'ADMIN_MANUAL_CALENDAR',
          ratePlan,
          rentalDays,
          rentalHours,
          totalAmount: parsedTotal,
          reservationFee: parsedResFee,
          notes: notes ? String(notes).trim() : null,
        },
        submittedAt: now,
        confirmedAt: normalizedStatus === 'CONFIRMED' || normalizedStatus === 'ONGOING' ? now : null,
        releasedAt: normalizedStatus === 'ONGOING' ? now : null,
        ...(activeReqTypes.length > 0
          ? {
              requirements: {
                create: activeReqTypes.map((rt) => ({
                  requirementTypeId: rt.id,
                  name: rt.name,
                  isRequired: rt.isRequired,
                  status: 'NOT_SUBMITTED' as const,
                })),
              },
            }
          : {}),
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: normalizedStatus,
            actorId: req.user!.id,
            note: `Manual booking added via Admin Calendar${notes ? `: ${String(notes).trim()}` : ''}`,
          },
        },
        ...(notes && String(notes).trim()
          ? {
              notes: {
                create: {
                  authorId: req.user!.id,
                  body: String(notes).trim(),
                  isInternal: true,
                },
              },
            }
          : {}),
      },
      include: {
        vehicle: { select: { id: true, name: true, plateNumber: true, category: true, model: true } },
        destination: { select: { id: true, name: true } },
      },
    });

    return created;
  });

  invalidateCache();
  await audit({
    actorId: req.user!.id,
    action: 'booking.admin_manual_create',
    entityType: 'booking',
    entityId: booking.id,
    details: { reference: booking.reference, vehicleId: booking.vehicleId, status: booking.status },
    req,
  });

  res.status(201).json({ booking });
}

