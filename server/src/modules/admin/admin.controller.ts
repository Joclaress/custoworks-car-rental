import type { Request, Response } from 'express';
import { prisma } from '../../lib/prisma';
import { getSettings, updateSettings } from '../../services/settings.service';
import { audit } from '../../services/audit.service';
import { paginate } from '../../lib/utils';
import { hashPassword } from '../auth/auth.service';
import { AppError } from '../../lib/errors';
import { invalidateCache } from '../../lib/cache';
import {
  getAllManualRevenues,
  addManualRevenue as addManualRevenueService,
  deleteManualRevenue as deleteManualRevenueService,
  getManualRevenueStatsForMonth,
} from '../../services/manual-revenue.service';

export async function getDashboardStats(_req: Request, res: Response) {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfDay = new Date(startOfDay.getTime() + 86_400_000);

  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const monthLabel = now.toLocaleString('en-US', { month: 'long', year: 'numeric' });

  const [
    todaysBookings,
    pendingReservations,
    confirmedBookings,
    ongoingRentals,
    completedRentals,
    pendingPayments,
    totalVehicles,
    activeRentalsCount,
    revenueInflow,
    revenueOutflow,
    thisMonthInflow,
    thisMonthOutflow,
    thisMonthBookingsCount,
    vehiclePayments,
    recentBookings,
    recentPayments,
  ] = await Promise.all([
    prisma.booking.count({
      where: { createdAt: { gte: startOfDay, lt: endOfDay } },
    }),
    prisma.booking.count({
      where: { status: { in: ['PENDING_PAYMENT', 'PAYMENT_VERIFICATION', 'PENDING_REQUIREMENTS', 'REQUIREMENTS_REVIEW'] } },
    }),
    prisma.booking.count({
      where: { status: 'CONFIRMED' },
    }),
    prisma.booking.count({
      where: { status: 'ONGOING' },
    }),
    prisma.booking.count({
      where: { status: 'COMPLETED' },
    }),
    prisma.payment.count({
      where: { status: 'PENDING_VERIFICATION' },
    }),
    prisma.vehicle.count({
      where: { deletedAt: null, isPublished: true },
    }),
    prisma.booking.count({
      where: { status: 'ONGOING' },
    }),
    // 7. All-time revenue inflows (rentals, reservations, additional charges, deposits)
    prisma.payment.aggregate({
      where: {
        status: 'APPROVED',
        type: { in: ['RESERVATION_FEE', 'RENTAL_BALANCE', 'ADDITIONAL_CHARGE', 'SECURITY_DEPOSIT'] },
      },
      _sum: { amount: true },
    }),
    // 8. All-time outflows / refunds (returned security deposits and refunds)
    prisma.payment.aggregate({
      where: {
        status: 'APPROVED',
        type: { in: ['SECURITY_DEPOSIT_REFUND', 'REFUND'] },
      },
      _sum: { amount: true },
    }),
    // 9. This month revenue inflows
    prisma.payment.aggregate({
      where: {
        status: 'APPROVED',
        type: { in: ['RESERVATION_FEE', 'RENTAL_BALANCE', 'ADDITIONAL_CHARGE', 'SECURITY_DEPOSIT'] },
        OR: [
          { paidAt: { gte: startOfMonth, lt: endOfMonth } },
          { paidAt: null, createdAt: { gte: startOfMonth, lt: endOfMonth } },
        ],
      },
      _sum: { amount: true },
    }),
    // 10. This month revenue outflows / refunds
    prisma.payment.aggregate({
      where: {
        status: 'APPROVED',
        type: { in: ['SECURITY_DEPOSIT_REFUND', 'REFUND'] },
        OR: [
          { paidAt: { gte: startOfMonth, lt: endOfMonth } },
          { paidAt: null, createdAt: { gte: startOfMonth, lt: endOfMonth } },
        ],
      },
      _sum: { amount: true },
    }),
    // 11. Bookings count this month
    prisma.booking.count({
      where: {
        createdAt: { gte: startOfMonth, lt: endOfMonth },
      },
    }),
    // 12. Vehicle payments (both inflows and refunds to reflect net rental revenue per vehicle)
    prisma.payment.findMany({
      where: {
        status: 'APPROVED',
        type: { in: ['RESERVATION_FEE', 'RENTAL_BALANCE', 'ADDITIONAL_CHARGE', 'SECURITY_DEPOSIT', 'SECURITY_DEPOSIT_REFUND', 'REFUND'] },
        OR: [
          { paidAt: { gte: startOfMonth, lt: endOfMonth } },
          { paidAt: null, createdAt: { gte: startOfMonth, lt: endOfMonth } },
        ],
      },
      select: {
        type: true,
        amount: true,
        booking: {
          select: {
            vehicleId: true,
            vehicle: {
              select: {
                id: true,
                name: true,
                plateNumber: true,
                category: true,
              },
            },
          },
        },
      },
    }),
    prisma.booking.findMany({
      take: 8,
      orderBy: { createdAt: 'desc' },
      include: {
        vehicle: { select: { name: true, plateNumber: true } },
        destination: { select: { name: true } },
      },
    }),
    prisma.payment.findMany({
      take: 8,
      orderBy: { createdAt: 'desc' },
      include: {
        paymentMethod: true,
        booking: { select: { reference: true, customerName: true } },
      },
    }),
  ]);

  const availableVehicles = Math.max(0, totalVehicles - activeRentalsCount);
  // Net revenue = Inflows (fees & balances) minus Outflows (refundable security deposit returns & refunds)
  const totalRevenue = Math.max(0, Number(revenueInflow._sum.amount || 0) - Number(revenueOutflow._sum.amount || 0));
  const thisMonthRevenue = Math.max(0, Number(thisMonthInflow._sum.amount || 0) - Number(thisMonthOutflow._sum.amount || 0));

  // Manual Trip Revenues (e.g. BIA airport pickup/drop, custom chauffeur bookings)
  const allManualRevenues = getAllManualRevenues();
  const allTimeManualGross = allManualRevenues.reduce((acc, r) => acc + (Number(r.grossAmount) || 0), 0);
  const manualStats = getManualRevenueStatsForMonth(now.getFullYear(), now.getMonth());
  const combinedThisMonthRevenue = thisMonthRevenue + manualStats.totalGross;
  const combinedTotalRevenue = totalRevenue + allTimeManualGross;

  // Group vehicle revenues (deducting deposit refunds so vehicle earnings reflect actual rental income)
  const vehicleRevMap = new Map<string, { id: string; name: string; plateNumber: string; category: string; totalRevenue: number; transactionCount: number }>();
  for (const vp of vehiclePayments) {
    const v = vp.booking?.vehicle;
    if (!v) continue;
    const existing = vehicleRevMap.get(v.id) || {
      id: v.id,
      name: v.name,
      plateNumber: v.plateNumber || '',
      category: String(v.category),
      totalRevenue: 0,
      transactionCount: 0,
    };
    const isOutflow = vp.type === 'SECURITY_DEPOSIT_REFUND' || vp.type === 'REFUND';
    const amt = Number(vp.amount);
    existing.totalRevenue += isOutflow ? -amt : amt;
    if (!isOutflow) {
      existing.transactionCount += 1;
    }
    vehicleRevMap.set(v.id, existing);
  }

  const revenueByVehicle = Array.from(vehicleRevMap.values()).sort((a, b) => b.totalRevenue - a.totalRevenue);

  res.json({
    stats: {
      todaysBookings,
      pendingReservations,
      confirmedBookings,
      ongoingRentals,
      completedRentals,
      pendingPayments,
      totalVehicles,
      availableVehicles,
      totalRevenue: combinedTotalRevenue,
      thisMonthRevenue: combinedThisMonthRevenue,
      onlineThisMonthRevenue: thisMonthRevenue,
      manualThisMonthRevenue: manualStats.totalGross,
      manualStats,
      thisMonthBookingsCount,
      monthLabel,
      revenueByVehicle,
    },
    recentBookings,
    recentPayments,
  });
}

// ----------------------------------------------------------------------------
// Manual Trip Revenue & Expense Logging (BIA Drops, Custom VIP Chauffeur)
// ----------------------------------------------------------------------------

export async function getManualRevenues(_req: Request, res: Response) {
  const revenues = getAllManualRevenues();
  const now = new Date();
  const stats = getManualRevenueStatsForMonth(now.getFullYear(), now.getMonth());
  res.json({ revenues, stats });
}

export async function addManualRevenue(req: Request, res: Response) {
  const entry = addManualRevenueService(req.body || {});
  const now = new Date();
  const stats = getManualRevenueStatsForMonth(now.getFullYear(), now.getMonth());
  res.status(201).json({ success: true, entry, stats });
}

export async function deleteManualRevenue(req: Request, res: Response) {
  const id = String(req.params.id);
  const success = deleteManualRevenueService(id);
  const now = new Date();
  const stats = getManualRevenueStatsForMonth(now.getFullYear(), now.getMonth());
  res.json({ success, stats });
}

export async function getAdminSettings(_req: Request, res: Response) {
  const settings = await getSettings();
  res.json({ settings });
}

export async function updateAdminSettings(req: Request, res: Response) {
  const updated = await updateSettings(req.body || {});
  await audit({ actorId: req.user!.id, action: 'settings.update', entityType: 'settings', req });
  res.json({ settings: updated });
}

export async function getAuditLogs(req: Request, res: Response) {
  const { skip, take, page, pageSize } = paginate({ page: req.query.page, pageSize: req.query.pageSize ?? 30 });

  const [total, logs] = await Promise.all([
    prisma.auditLog.count(),
    prisma.auditLog.findMany({
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: { select: { id: true, fullName: true, email: true, role: true } },
      },
    }),
  ]);

  res.json({
    logs,
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });
}

export async function getAdminNotifications(req: Request, res: Response) {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });
  res.json({ notifications });
}

export async function markNotificationRead(req: Request, res: Response) {
  const id = String(req.params.id);
  await prisma.notification.updateMany({
    where: { id, userId: req.user!.id },
    data: { readAt: new Date() },
  });
  res.json({ ok: true });
}

// ---------------------------------------------------------------------------
// Staff & Admin User Management
// ---------------------------------------------------------------------------

export async function getAdminUsers(_req: Request, res: Response) {
  const users = await prisma.user.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      role: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
    },
    orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
  });
  res.json({ users });
}

export async function createAdminUser(req: Request, res: Response) {
  const { email, password, fullName, phone, role } = req.body || {};

  if (!email || !password || !fullName) {
    throw AppError.badRequest('Email, password, and full name are required');
  }

  const cleanEmail = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw AppError.badRequest('Please enter a valid email address');
  }

  if (typeof password !== 'string' || password.length < 6) {
    throw AppError.badRequest('Password must be at least 6 characters');
  }

  if (role !== undefined && !['ADMIN', 'STAFF', 'CUSTOMER'].includes(role)) {
    throw AppError.badRequest('Role must be ADMIN, STAFF, or CUSTOMER');
  }
  const assignedRole = role || 'STAFF';

  const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
  if (existing) {
    throw AppError.conflict('A user with this email address already exists');
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      email: cleanEmail,
      passwordHash,
      fullName: String(fullName).trim(),
      phone: phone ? String(phone).trim() : null,
      role: assignedRole,
      isActive: true,
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  await audit({ actorId: req.user!.id, action: 'user.create_admin', entityType: 'user', entityId: user.id, req });
  res.status(201).json({ user });
}

export async function updateAdminUser(req: Request, res: Response) {
  const id = String(req.params.id);
  const { fullName, phone, role, isActive, password } = req.body || {};

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.deletedAt) {
    throw AppError.notFound('User not found');
  }

  // Prevent self-demotion or self-deactivation
  if (req.user!.id === id) {
    if (isActive === false) throw AppError.badRequest('You cannot deactivate your own account.');
    if (role && role !== 'ADMIN') throw AppError.badRequest('You cannot demote your own account.');
  }

  const data: Record<string, any> = {};
  if (fullName !== undefined) data.fullName = String(fullName).trim();
  if (phone !== undefined) data.phone = phone ? String(phone).trim() : null;
  if (role && ['ADMIN', 'STAFF', 'CUSTOMER'].includes(role)) data.role = role;
  if (typeof isActive === 'boolean') data.isActive = isActive;
  let shouldRevokeTokens = isActive === false;
  if (password !== undefined && password !== '') {
    if (typeof password !== 'string' || password.trim().length < 6) {
      throw AppError.badRequest('Password must be at least 6 characters');
    }
    data.passwordHash = await hashPassword(password.trim());
    shouldRevokeTokens = true;
  }

  const updated = await prisma.user.update({
    where: { id },
    data,
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
      lastLoginAt: true,
    },
  });

  if (shouldRevokeTokens) {
    await prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  await audit({ actorId: req.user!.id, action: 'user.update', entityType: 'user', entityId: id, req });
  res.json({ user: updated });
}

export async function deleteAdminUser(req: Request, res: Response) {
  const id = String(req.params.id);

  if (req.user!.id === id) {
    throw AppError.badRequest('You cannot delete your own account.');
  }

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.deletedAt) {
    throw AppError.notFound('User not found');
  }

  await prisma.user.update({
    where: { id },
    data: { isActive: false, deletedAt: new Date() },
  });

  await audit({ actorId: req.user!.id, action: 'user.delete', entityType: 'user', entityId: id, req });
  res.json({ success: true, message: 'User account removed.' });
}

export async function resetTestData(req: Request, res: Response) {
  await prisma.$transaction(async (tx) => {
    await tx.bookingStatusHistory.deleteMany({});
    await tx.bookingNote.deleteMany({});
    await tx.bookingFee.deleteMany({});
    await tx.requirementReview.deleteMany({});
    await tx.requirementDocument.deleteMany({});
    await tx.bookingRequirement.deleteMany({});
    await tx.rentalAgreement.deleteMany({});
    await tx.payment.deleteMany({});
    await tx.bookingRequest.deleteMany({});
    await tx.booking.deleteMany({});
    await tx.partnerApplication.deleteMany({});
    await tx.notification.deleteMany({});
    await tx.auditLog.deleteMany({});
    await tx.vehicleAvailability.deleteMany({});
  });

  invalidateCache();
  await audit({ actorId: req.user!.id, action: 'system.reset_data', entityType: 'system', entityId: 'all', req });

  res.json({ success: true, message: 'All sample/test transactional records have been purged.' });
}


