import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeSponsorMetrics, type Sponsor } from '../src/services/sponsor.service';
import { generateQuotationPdfBuffer, type Quotation } from '../src/services/quotation.service';
import { verifyDocumentLegitimacy } from '../src/services/ai-verification.service';

function makeSponsor(overrides: Partial<Sponsor> = {}): Sponsor {
  const now = Date.now();
  return {
    id: 'sp-test',
    businessName: 'Naga Coffee Roasters',
    category: 'FOOD',
    categoryLabel: 'Restaurants & Cafes',
    contactPerson: 'Ana Reyes',
    phone: '09171234567',
    email: 'ana@coffee.ph',
    placementSlot: 'Food & Cafe Slot',
    location: 'Naga City',
    monthlyFee: 3000,
    status: 'TRIAL_ACTIVE',
    trialStartsAt: new Date(now - 2 * 86400000).toISOString(),
    trialEndsAt: new Date(now + 12 * 86400000).toISOString(),
    paidUntil: null,
    isActiveOnWebsite: true,
    paymentHistory: [],
    createdAt: new Date(now - 2 * 86400000).toISOString(),
    updatedAt: new Date(now).toISOString(),
    ...overrides,
  };
}

describe('services/sponsor.service computeSponsorMetrics', () => {
  it('computes TRIAL_ACTIVE daysRemaining correctly', () => {
    const sp = computeSponsorMetrics(makeSponsor());
    assert.equal(sp.effectiveStatus, 'TRIAL_ACTIVE');
    assert.equal(sp.isExpired, false);
    assert.ok((sp.daysRemaining ?? 0) >= 11 && (sp.daysRemaining ?? 0) <= 13);
    assert.equal(sp.daysOverdue, 0);
  });

  it('computes TRIAL_EXPIRED and daysOverdue when trialEndsAt is in the past', () => {
    const sp = computeSponsorMetrics(
      makeSponsor({ trialEndsAt: new Date(Date.now() - 5 * 86400000).toISOString() }),
    );
    assert.equal(sp.effectiveStatus, 'TRIAL_EXPIRED');
    assert.equal(sp.isExpired, true);
    assert.equal(sp.daysRemaining, 0);
    assert.ok((sp.daysOverdue ?? 0) >= 5);
  });

  it('computes PAID_ACTIVE and PAID_EXPIRED accurately', () => {
    const active = computeSponsorMetrics(
      makeSponsor({ status: 'PAID_ACTIVE', paidUntil: new Date(Date.now() + 30 * 86400000).toISOString() }),
    );
    assert.equal(active.effectiveStatus, 'PAID_ACTIVE');
    assert.equal(active.isExpired, false);
    assert.equal(active.daysRemaining, 30);

    const lapsed = computeSponsorMetrics(
      makeSponsor({ status: 'PAID_ACTIVE', paidUntil: new Date(Date.now() - 3 * 86400000).toISOString() }),
    );
    assert.equal(lapsed.effectiveStatus, 'PAID_EXPIRED');
    assert.equal(lapsed.isExpired, true);
    assert.ok((lapsed.daysOverdue ?? 0) >= 3);
  });

  it('preserves PAUSED and CANCELLED statuses without overwriting', () => {
    assert.equal(computeSponsorMetrics(makeSponsor({ status: 'PAUSED' })).effectiveStatus, 'PAUSED');
    assert.equal(computeSponsorMetrics(makeSponsor({ status: 'CANCELLED' })).effectiveStatus, 'CANCELLED');
  });
});

describe('services/quotation.service generateQuotationPdfBuffer', () => {
  it('generates a valid PDF buffer with days multiplier and CC metadata', async () => {
    const quote: Quotation = {
      id: 'QT-2026-99999',
      templateType: 'STANDARD',
      customerName: 'Juan Dela Cruz',
      customerEmail: 'juan@example.com',
      ccEmail: 'finance@example.com',
      customerPhone: '09953827972',
      pickupLocation: 'Custoworks Garage, Naga City',
      dropoffLocation: 'Custoworks Garage, Naga City',
      vehicleName: 'Toyota Vios 2025 AT',
      rentalType: 'SELF_DRIVE',
      destinationName: 'Naga City & Camarines Sur',
      pickupDate: '2026-12-10T09:00:00.000Z',
      returnDate: '2026-12-13T09:00:00.000Z',
      durationLabel: '3 Days (72 Hours)',
      numberOfDays: 3,
      dailyRate: 1800,
      baseRate: 5400,
      driverFee: 0,
      deliveryFee: 300,
      discount: 200,
      securityDeposit: 1000,
      reservationFee: 1000,
      totalRentalAmount: 5500,
      balanceUponRelease: 4500,
      validUntil: '2026-12-20T09:00:00.000Z',
      inclusions: ['24/7 Bicol Roadside Assistance'],
      termsAndConditions: ['Valid Philippine Driver License required'],
      notes: 'Early morning turnover',
      status: 'DRAFT',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const buf = await generateQuotationPdfBuffer(quote);
    assert.ok(Buffer.isBuffer(buf));
    assert.ok(buf.length > 1000);
    assert.equal(buf.subarray(0, 5).toString(), '%PDF-');
  });
});

describe('services/ai-verification.service honest manual-review fallback', () => {
  it('returns honest MANUAL_REVIEW (never fake LEGIT) when GEMINI_API_KEY is not configured', async () => {
    const savedKey = process.env.GEMINI_API_KEY;
    const savedGoogleKey = process.env.GOOGLE_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;

    try {
      for (const code of ['LTMS_QR', 'DIGITAL_LICENSE', 'PHYSICAL_LICENSE', 'SECONDARY_ID', 'SELFIE_WITH_LICENSE']) {
        const res = await verifyDocumentLegitimacy('/nonexistent/sample-qr.jpg', 'image/jpeg', code, 'Juan Dela Cruz');
        assert.equal(res.engine, 'MANUAL_REVIEW_ONLY');
        assert.equal(res.verdict, 'MANUAL_REVIEW');
        assert.equal(res.recommendation, 'MANUAL_REVIEW');
        assert.equal(res.confidence, 0);
        assert.equal(res.extractedNumber, null);
      }
    } finally {
      if (savedKey) process.env.GEMINI_API_KEY = savedKey;
      if (savedGoogleKey) process.env.GOOGLE_API_KEY = savedGoogleKey;
    }
  });
});
