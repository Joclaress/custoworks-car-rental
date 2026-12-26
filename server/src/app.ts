import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import path from 'node:path';
import { env, isProd } from './config/env';
import { globalLimiter } from './middleware/rateLimit';
import { errorHandler, notFoundHandler } from './middleware/error';
import { localPublicDir, servePublicDbFallback } from './services/storage.service';
import { prisma } from './lib/prisma';

import { authRoutes } from './modules/auth/auth.routes';
import { vehicleRoutes } from './modules/vehicles/vehicles.routes';
import { pricingRoutes } from './modules/pricing/pricing.routes';
import { bookingRoutes } from './modules/bookings/bookings.routes';
import { paymentRoutes } from './modules/payments/payments.routes';
import { requirementRoutes } from './modules/requirements/requirements.routes';
import { calendarRoutes } from './modules/calendar/calendar.routes';
import { adminRoutes } from './modules/admin/admin.routes';
import { fileRoutes } from './modules/files/files.routes';
import { contactRoutes } from './modules/contact/contact.routes';
import { partnerRoutes } from './modules/partners/partners.routes';
import { sponsorRoutes } from './modules/sponsors/sponsors.routes';

export const app = express();

app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (
        origin === env.CLIENT_URL ||
        origin === 'https://custoworkscarrental.online' ||
        origin === 'https://www.custoworkscarrental.online' ||
        origin.endsWith('.vercel.app') ||
        origin.endsWith('.onrender.com') ||
        origin.includes('localhost') ||
        origin.includes('127.0.0.1')
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(morgan(isProd ? 'combined' : 'dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(globalLimiter);

// Public uploads folder (vehicle photos, public QR codes) with persistent PostgreSQL fallback
app.use('/uploads/public', express.static(localPublicDir), servePublicDbFallback);

// Health check endpoint (lightweight by default so platform/uptime probes never wake Neon Postgres;
// pass ?db=1 to actively test database connectivity).
app.get('/api/health', async (req, res) => {
  const checkDb = req.query.db === '1' || req.query.db === 'true';
  if (!checkDb) {
    return res.status(200).json({
      status: 'ok',
      service: 'Custoworks Car Rental API',
      timestamp: new Date().toISOString(),
    });
  }

  let dbStatus = 'disconnected';
  let dbError: string | null = null;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = 'connected';
  } catch (err: any) {
    dbError = err.message || 'Unable to connect to database';
  }

  const isHealthy = dbStatus === 'connected';
  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'ok' : 'database_disconnected',
    database: dbStatus,
    ...(isProd ? {} : { dbError }),
    service: 'Custoworks Car Rental API',
    timestamp: new Date().toISOString(),
  });
});

// Mount modules
app.use('/api/auth', authRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/pricing', pricingRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/requirements', requirementRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/partners', partnerRoutes);
app.use('/api/sponsors', sponsorRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

