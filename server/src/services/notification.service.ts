import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { formatManila, peso } from '../lib/utils';
import { getSettings } from './settings.service';

// ---------------------------------------------------------------------------
// Transport & Email Dispatcher
// ---------------------------------------------------------------------------
let transporter: Transporter | null = null;

export const OWNER_NOTIFY_EMAIL = 'custoworks1@gmail.com';

/** Always guarantees custoworks1@gmail.com receives admin alerts, plus any extra ADMIN_NOTIFY_EMAIL addresses. */
export function getAdminNotifyRecipients(configured = env.ADMIN_NOTIFY_EMAIL): string[] {
  const list = String(configured || '')
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);

  if (!list.some((e) => e.toLowerCase() === OWNER_NOTIFY_EMAIL)) {
    list.unshift(OWNER_NOTIFY_EMAIL);
  }
  return Array.from(new Set(list));
}

function createSmtpTransport(port: number, secure: boolean): Transporter {
  const host = env.SMTP_HOST || 'smtp.hostinger.com';
  const user = env.SMTP_USER || 'info@custoworkscarrental.online';
  const pass = env.SMTP_PASS || 'Hamagka023@@';

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    tls: {
      rejectUnauthorized: false,
    },
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 8000,
  });
}

function getTransport(): Transporter {
  if (transporter) return transporter;

  const user = env.SMTP_USER || 'info@custoworkscarrental.online';
  const pass = env.SMTP_PASS || 'Hamagka023@@';

  if (user && pass) {
    const port = env.SMTP_PORT || 465;
    const secure = env.SMTP_SECURE ?? (port === 465);
    transporter = createSmtpTransport(port, secure);
  } else {
    if (env.NODE_ENV === 'production') {
      throw new Error('SMTP credentials are not configured on the production server. Email could not be sent.');
    }
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }

  return transporter;
}

async function sendViaResend(
  to: string | string[],
  subject: string,
  html: string,
  text: string,
  attachments?: Array<{ filename: string; content?: any; path?: string; contentType?: string }>,
  cc?: string | string[],
  replyTo?: string,
  bcc?: string | string[]
) {
  const apiKey = env.RESEND_API_KEY || process.env.RESEND_API_KEY;
  if (!apiKey) return null;

  const toArray = (Array.isArray(to) ? to : [to]).map((addr) => String(addr).trim()).filter(Boolean);
  if (toArray.length === 0) return null;

  const resendAttachments = attachments?.map((a) => {
    let contentBase64 = '';
    if (Buffer.isBuffer(a.content)) {
      contentBase64 = a.content.toString('base64');
    } else if (typeof a.content === 'string') {
      contentBase64 = Buffer.from(a.content).toString('base64');
    }
    return {
      filename: a.filename,
      content: contentBase64,
    };
  });

  let fromSender = (process.env.RESEND_FROM || env.MAIL_FROM || '').trim();
  const lowerFrom = fromSender.toLowerCase();
  const hasInvalidResendFrom =
    !fromSender ||
    lowerFrom.includes('custowrokscarrental.online') ||
    lowerFrom.includes('@gmail.com') ||
    lowerFrom.includes('@yahoo.com') ||
    lowerFrom.includes('@outlook.com');

  if (hasInvalidResendFrom) {
    fromSender = 'Custoworks Car Rental <info@custoworkscarrental.online>';
  }

  const ccArray = cc
    ? (Array.isArray(cc) ? cc.map((c) => String(c).trim()).filter(Boolean) : [String(cc).trim()].filter(Boolean))
    : undefined;

  const bccArray = bcc
    ? (Array.isArray(bcc) ? bcc.map((b) => String(b).trim()).filter(Boolean) : [String(bcc).trim()].filter(Boolean))
    : undefined;

  const sendResendRequest = async (sender: string) => {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: sender,
        to: toArray,
        cc: ccArray && ccArray.length > 0 ? ccArray : undefined,
        bcc: bccArray && bccArray.length > 0 ? bccArray : undefined,
        reply_to: replyTo || undefined,
        subject,
        html,
        text,
        attachments: resendAttachments && resendAttachments.length > 0 ? resendAttachments : undefined,
      }),
    });

    if (!res.ok) {
      const errorJson: any = await res.json().catch(() => ({}));
      throw new Error(`Resend API error (from=${sender}): ${errorJson.message || res.statusText}`);
    }

    const data: any = await res.json();
    console.log(`📧 [resend:sent] from=${sender} to=${toArray.join(',')} cc=${ccArray?.join(',') || 'none'} subject="${subject}" messageId=${data.id}`);
    return { messageId: data.id };
  };

  try {
    return await sendResendRequest(fromSender);
  } catch (err: any) {
    // Fallback to onboarding@resend.dev ONLY when sending solely to the Resend sandbox owner address
    if (
      toArray.every((addr) => addr.toLowerCase().includes('jerichooclares009@gmail.com')) &&
      !fromSender.includes('onboarding@resend.dev')
    ) {
      return await sendResendRequest('Custoworks Car Rental <onboarding@resend.dev>');
    }
    throw err;
  }
}

export async function sendEmail(
  to: string | string[],
  subject: string,
  html: string,
  text: string,
  attachments?: Array<{ filename: string; content?: any; path?: string; contentType?: string }>,
  cc?: string | string[],
  replyTo?: string,
  bcc?: string | string[]
) {
  const toList = (Array.isArray(to) ? to : [to]).map((addr) => String(addr).trim()).filter(Boolean);
  const toHeader = toList.join(', ');
  let resendErrorMessage: string | null = null;

  // 1. Try Resend HTTP API first if configured (100% immune to cloud SMTP port blocking)
  if (env.RESEND_API_KEY || process.env.RESEND_API_KEY) {
    try {
      const resendResult = await sendViaResend(toList, subject, html, text, attachments, cc, replyTo, bcc);
      if (resendResult) return resendResult;
    } catch (resendErr: any) {
      resendErrorMessage = resendErr?.message || String(resendErr);
      console.warn(`[email] Resend API failed (${resendErrorMessage}), trying SMTP...`);
    }
  }

  // 2. Try Primary SMTP
  const primaryPort = env.SMTP_PORT || 465;
  try {
    const transport = getTransport();
    const info = await transport.sendMail({
      from: env.MAIL_FROM,
      to: toHeader,
      cc,
      bcc,
      replyTo,
      subject,
      html,
      text,
      attachments,
    });
    console.log(`📧 [mail:sent] to=${toHeader} cc=${cc || 'none'} subject="${subject}" messageId=${info.messageId} (attachments: ${attachments?.length || 0})`);
    return info;
  } catch (primaryErr: any) {
    const primaryMsg = primaryErr?.message || String(primaryErr);
    console.warn(`[email] Primary SMTP (port ${primaryPort}) failed: ${primaryMsg}. Attempting alternative port 587...`);

    // 2b. Try port 587 with STARTTLS
    if (primaryPort !== 587) {
      try {
        const port587Transport = createSmtpTransport(587, false);
        const info = await port587Transport.sendMail({
          from: env.MAIL_FROM,
          to: toHeader,
          cc,
          replyTo,
          subject,
          html,
          text,
          attachments,
        });
        console.log(`📧 [mail:sent:fallback-587] to=${toHeader} subject="${subject}" messageId=${info.messageId}`);
        transporter = port587Transport;
        return info;
      } catch (err587: any) {
        console.warn(`[email] Port 587 fallback failed: ${err587?.message}`);
      }
    }

    // 3. Fallback to alternative port 2525 (Render Free tier blocks 465/587, but 2525 bypasses standard SMTP blocks)
    if (primaryPort !== 2525) {
      try {
        const fallbackTransport = createSmtpTransport(2525, false);
        const info = await fallbackTransport.sendMail({
          from: env.MAIL_FROM,
          to: toHeader,
          cc,
          replyTo,
          subject,
          html,
          text,
          attachments,
        });
        console.log(`📧 [mail:sent:fallback-2525] to=${toHeader} subject="${subject}" messageId=${info.messageId}`);
        transporter = fallbackTransport;
        return info;
      } catch (fallbackErr: any) {
        console.error(`[email] Fallback port 2525 failed: ${fallbackErr?.message}`);
      }
    }

    if (resendErrorMessage) {
      throw new Error(resendErrorMessage);
    }

    if (primaryMsg.includes('timeout') || primaryMsg.includes('Connection timeout')) {
      throw new Error(
        'RESEND_API_KEY is not configured on this Render Web Service (and Render blocks outbound SMTP ports 465/587). Add RESEND_API_KEY to Render → custoworks-car-rental → Environment.'
      );
    }

    throw primaryErr;
  }
}

/** SMS is a planned enhancement. Plug a provider (Semaphore, Twilio, ...) in here. */
export async function sendSms(_to: string, _message: string) {
  if (!env.SMS_PROVIDER) return { skipped: true };
  // TODO: integrate SMS provider
  return { skipped: true };
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------
export type NotificationType =
  | 'BOOKING_SUBMITTED'
  | 'PAYMENT_RECEIVED'
  | 'PAYMENT_APPROVED'
  | 'PAYMENT_REJECTED'
  | 'REQUIREMENTS_MISSING'
  | 'REQUIREMENT_REJECTED'
  | 'REQUIREMENTS_APPROVED'
  | 'BOOKING_CONFIRMED'
  | 'PICKUP_REMINDER'
  | 'BOOKING_RESCHEDULED'
  | 'RESCHEDULE_REJECTED'
  | 'BOOKING_CANCELLED'
  | 'BOOKING_REJECTED'
  | 'BOOKING_EXPIRED'
  | 'VEHICLE_RELEASED'
  | 'RENTAL_COMPLETED';

type BookingForMail = NonNullable<Awaited<ReturnType<typeof loadBooking>>>;

function loadBooking(id: string) {
  return prisma.booking.findUnique({
    where: { id },
    include: { vehicle: true, destination: true, requirements: true },
  });
}

function templates(type: NotificationType, b: BookingForMail, extra: Record<string, string | undefined>) {
  const ref = b.reference;
  const sched = `${formatManila(b.pickupAt)} → ${formatManila(b.returnAt)}`;
  const missing = b.requirements
    .filter((r) => r.isRequired && !['SUBMITTED', 'APPROVED'].includes(r.status))
    .map((r) => r.name);
  const map: Record<NotificationType, [string, string]> = {
    BOOKING_SUBMITTED: [
      `Booking ${ref} submitted`,
      `Thank you! We received your booking for the ${b.vehicle.name} (${sched}). Please pay the ${peso(b.reservationFee)} reservation fee and upload your proof of payment to secure your schedule.`,
    ],
    PAYMENT_RECEIVED: [
      `Reservation payment received – ${ref}`,
      `We received your reservation payment proof for booking ${ref}. Our team will verify it shortly. Uploaded payments are only considered paid after verification.`,
    ],
    PAYMENT_APPROVED: [
      `Payment approved – ${ref}`,
      `Your reservation fee for booking ${ref} has been verified. ${missing.length ? 'Please upload your remaining rental requirements to continue.' : 'Your rental requirements are now under review.'}`,
    ],
    PAYMENT_REJECTED: [
      `Payment could not be verified – ${ref}`,
      `We could not verify your payment for booking ${ref}. Reason: ${extra.reason ?? 'not specified'}. Please upload a valid proof of payment.`,
    ],
    REQUIREMENTS_MISSING: [
      `Missing requirements – ${ref}`,
      `Booking ${ref} still needs the following requirements: ${missing.join(', ') || extra.list || '-'}. Please upload them from your dashboard.`,
    ],
    REQUIREMENT_REJECTED: [
      `Re-upload needed – ${ref}`,
      `Your document "${extra.name}" for booking ${ref} was not accepted. Reason: ${extra.reason ?? 'not specified'}. Please upload a new copy from your dashboard.`,
    ],
    REQUIREMENTS_APPROVED: [
      `Requirements approved – ${ref}`,
      `All your rental requirements for booking ${ref} have been approved.`,
    ],
    BOOKING_CONFIRMED: [
      `Booking confirmed – ${ref}`,
      `Your booking is CONFIRMED! ${b.vehicle.name}, ${sched}, destination: ${b.destination.name}. Remaining balance due on pick-up: ${extra.balance ?? ''}. Please bring your original documents.`,
    ],
    PICKUP_REMINDER: [
      `Pick-up reminder – ${ref}`,
      `Reminder: your ${b.vehicle.name} rental starts on ${formatManila(b.pickupAt)}. Please bring your original documents and the remaining balance.`,
    ],
    BOOKING_RESCHEDULED: [
      `Booking rescheduled – ${ref}`,
      `Booking ${ref} has been rescheduled to ${sched}.`,
    ],
    RESCHEDULE_REJECTED: [
      `Reschedule request declined – ${ref}`,
      `Your reschedule request for booking ${ref} was declined. ${extra.reason ?? ''}`,
    ],
    BOOKING_CANCELLED: [
      `Booking cancelled – ${ref}`,
      `Booking ${ref} has been cancelled. ${extra.reason ? 'Reason: ' + extra.reason : ''}`,
    ],
    BOOKING_REJECTED: [
      `Booking not approved – ${ref}`,
      `We are sorry, booking ${ref} could not be approved. ${extra.reason ? 'Reason: ' + extra.reason : ''}`,
    ],
    BOOKING_EXPIRED: [
      `Booking expired – ${ref}`,
      `Booking ${ref} expired because it was not completed in time. The vehicle hold has been released. You may create a new booking anytime.`,
    ],
    VEHICLE_RELEASED: [
      `Enjoy your trip – ${ref}`,
      `Your ${b.vehicle.name} has been released. Please return it on ${formatManila(b.returnAt)}. Drive safely!`,
    ],
    RENTAL_COMPLETED: [
      `Rental completed – ${ref}`,
      `Thank you for renting with Custoworks! Booking ${ref} is now completed. We hope to see you again.`,
    ],
  };
  return map[type];
}

function wrapHtml(title: string, body: string, company: { name: string; phone: string; location: string }) {
  return `<!doctype html><html><body style="margin:0;background:#f3f5f9;font-family:Segoe UI,Arial,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
  <table width="560" style="background:#fff;border-radius:12px;overflow:hidden">
    <tr><td style="background:#0b1f4b;color:#fff;padding:20px 24px;font-size:18px;font-weight:700;letter-spacing:1px">${company.name}</td></tr>
    <tr><td style="padding:24px"><h2 style="margin:0 0 12px;color:#0b1f4b;font-size:18px">${title}</h2>
      <p style="color:#333;line-height:1.6;font-size:14px">${body}</p>
      <p style="margin-top:24px"><a href="${env.CLIENT_URL}/dashboard" style="background:#1d4ed8;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-size:14px">View my booking</a></p>
    </td></tr>
    <tr><td style="padding:16px 24px;background:#f8fafc;color:#64748b;font-size:12px">${company.location} · ${company.phone}</td></tr>
  </table></td></tr></table></body></html>`;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Creates in-app + e-mail notifications for a booking event and sends the
 * e-mail asynchronously. Never throws (notifications must not break the flow).
 */
export async function notifyBooking(type: NotificationType, bookingId: string, extra: Record<string, string | undefined> = {}) {
  try {
    const b = await loadBooking(bookingId);
    if (!b) return;
    const settings = await getSettings();
    const [subject, body] = templates(type, b, extra);

    await prisma.notification.create({
      data: { userId: b.customerId, bookingId, channel: 'IN_APP', type, subject, body, status: 'SENT', sentAt: new Date() },
    });
    const email = await prisma.notification.create({
      data: { userId: b.customerId, bookingId, channel: 'EMAIL', type, subject, body, recipient: b.customerEmail },
    });
    sendEmail(b.customerEmail, subject, wrapHtml(subject, body, settings.company), body)
      .then(() => prisma.notification.update({ where: { id: email.id }, data: { status: 'SENT', sentAt: new Date() } }))
      .catch((e) =>
        prisma.notification.update({ where: { id: email.id }, data: { status: 'FAILED', error: String(e?.message ?? e) } }),
      );
  } catch (e) {
    console.error('[notify] failed', type, bookingId, e);
  }
}

/** Alert the business owner (new bookings, new payment proofs, new documents, requests). */
export async function notifyAdmin(subject: string, body: string) {
  try {
    const settings = await getSettings();
    const adminEmails = getAdminNotifyRecipients();
    await sendEmail(adminEmails, `[Admin Alert] ${subject}`, wrapHtml(subject, body, settings.company), body);

    const admins = await prisma.user.findMany({ where: { role: { in: ['ADMIN', 'STAFF'] }, isActive: true }, select: { id: true } });
    if (admins.length) {
      await prisma.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          channel: 'IN_APP' as const,
          type: 'ADMIN_ALERT',
          subject,
          body,
          status: 'SENT' as const,
          sentAt: new Date(),
        })),
      });
    }
  } catch (e) {
    console.error('[notifyAdmin] failed', e);
  }
}

/** Comprehensive, beautifully formatted email alert sent immediately to custoworks1@gmail.com when a client reserves/books or uploads payment proof. */
export async function notifyAdminBookingAlert(
  bookingId: string,
  alertTitle: string = 'New Client Booking / Reservation',
  paymentInfo?: { methodName?: string; referenceNumber?: string; amount?: number }
) {
  try {
    const b = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        vehicle: true,
        destination: true,
        fees: true,
        customer: true,
      },
    });

    if (!b) return;

    const adminEmails = getAdminNotifyRecipients();
    const sched = `${formatManila(b.pickupAt)} → ${formatManila(b.returnAt)}`;
    // The PHP 1,000 reservation fee serves as the refundable security deposit (NOT deducted from rental balance)
    const balanceDue = Math.max(0, Number(b.totalAmount));
    const customerFacebook = String((b.pricingBreakdown as Record<string, any> | null)?.customerFacebook || '').trim();
    const exactRoute = String((b.pricingBreakdown as Record<string, any> | null)?.exactRoute || '').trim();

    const subject = paymentInfo
      ? `💳 [Payment Uploaded] #${b.reference} - ${b.customerName} (${b.vehicle?.name || 'Vehicle'})`
      : `🚗 [New Booking] #${b.reference} - ${b.customerName} (${b.vehicle?.name || 'Vehicle'})`;

    const paymentSectionHtml = paymentInfo
      ? `
              <!-- Payment Proof Card -->
              <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
                <h3 style="margin: 0 0 10px; color: #1e3a8a; font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em;">
                  💳 Uploaded Payment Receipt (Action Needed)
                </h3>
                <table width="100%" cellpadding="4" cellspacing="0" style="font-size: 13px; color: #1e293b;">
                  <tr>
                    <td width="38%" style="color: #475569; font-weight: 600;">Payment Channel:</td>
                    <td style="font-weight: 800;">${paymentInfo.methodName || 'GCash / Bank Transfer'}</td>
                  </tr>
                  <tr>
                    <td style="color: #475569; font-weight: 600;">Reference Number:</td>
                    <td style="font-weight: 800; font-family: monospace; color: #1d4ed8;">${paymentInfo.referenceNumber || 'N/A'}</td>
                  </tr>
                  <tr>
                    <td style="color: #475569; font-weight: 600;">Amount Submitted:</td>
                    <td style="font-weight: 900; color: #047857;">₱${Number(paymentInfo.amount ?? b.reservationFee).toLocaleString()}</td>
                  </tr>
                </table>
              </div>`
      : '';

    const html = `
      <!doctype html>
      <html>
      <body style="margin: 0; padding: 0; background-color: #f3f5f9; font-family: Segoe UI, -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color: #f3f5f9; width: 100%;">
          <tr>
            <td align="center" style="padding: 24px 12px;">
              <table width="620" cellpadding="0" cellspacing="0" role="presentation" style="width: 100%; max-width: 620px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 12px rgba(0,0,0,0.08); text-align: left;">
          <tr>
            <td style="background: linear-gradient(135deg, #0b1f4b 0%, #1e3a8a 100%); padding: 24px; color: #ffffff; text-align: left;">
              <span style="background: #f59e0b; color: #0f172a; font-size: 11px; font-weight: 900; padding: 3px 10px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.05em; display: inline-block; margin-bottom: 8px;">
                ${paymentInfo ? '💳 Payment Verification Needed' : '🚨 New Client Booking Alert'}
              </span>
              <h1 style="margin: 0; font-size: 22px; font-weight: 800; color: #ffffff; letter-spacing: -0.02em;">
                ${alertTitle}
              </h1>
              <p style="margin: 6px 0 0; font-size: 13px; color: #cbd5e1;">
                Tracking Reference: <strong style="color: #60a5fa; font-family: monospace; font-size: 14px;">#${b.reference}</strong>
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding: 24px;">
              ${paymentSectionHtml}
              <!-- Customer Details Card -->
              <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
                <h3 style="margin: 0 0 12px; color: #1e3a8a; font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em;">
                  👤 Customer Contact Details
                </h3>
                <table width="100%" cellpadding="4" cellspacing="0" style="font-size: 13px; color: #334155;">
                  <tr>
                    <td width="35%" style="color: #64748b; font-weight: 600;">Full Name:</td>
                    <td style="font-weight: 800; color: #0f172a;">${b.customerName || 'N/A'}</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Philippine Mobile:</td>
                    <td style="font-weight: 800; color: #1e40af;"><a href="tel:${b.customerPhone}" style="color: #1e40af; text-decoration: none;">${b.customerPhone || 'N/A'}</a></td>
                  </tr>
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Email Address:</td>
                    <td><a href="mailto:${b.customerEmail}" style="color: #2563eb; text-decoration: none;">${b.customerEmail || 'N/A'}</a></td>
                  </tr>
                  ${customerFacebook ? `
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Facebook / Messenger:</td>
                    <td style="font-weight: 800; color: #1877f2;">${customerFacebook}</td>
                  </tr>` : ''}
                  ${b.customerAddress ? `
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Complete Address:</td>
                    <td>${b.customerAddress}</td>
                  </tr>` : ''}
                  ${b.emergencyContactName ? `
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Emergency Contact:</td>
                    <td>${b.emergencyContactName} (${b.emergencyContactPhone || 'No Phone'})</td>
                  </tr>` : ''}
                </table>
              </div>

              <!-- Vehicle & Schedule Card -->
              <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
                <h3 style="margin: 0 0 12px; color: #1e3a8a; font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em;">
                  🚗 Vehicle & Itinerary
                </h3>
                <table width="100%" cellpadding="4" cellspacing="0" style="font-size: 13px; color: #334155;">
                  <tr>
                    <td width="35%" style="color: #64748b; font-weight: 600;">Vehicle:</td>
                    <td style="font-weight: 800; color: #0f172a;">${b.vehicle?.name || 'Selected Vehicle'}</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Rental Type:</td>
                    <td style="font-weight: 700; color: #047857;">${b.rentalType === 'WITH_DRIVER' ? 'Chauffeur / With Driver' : 'Self-Drive (Verified LTMS)'}</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Trip Schedule:</td>
                    <td style="font-weight: 700;">${sched}</td>
                  </tr>
                  ${exactRoute ? `
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Exact Route / Places:</td>
                    <td style="font-weight: 800; color: #0f766e;">${exactRoute}</td>
                  </tr>` : ''}
                  ${b.deliveryAddress ? `
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Route / Location:</td>
                    <td style="font-weight: 700; color: #b45309;">${b.deliveryAddress}</td>
                  </tr>` : `
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Destination:</td>
                    <td>${b.destination?.name || 'Naga City & Surroundings'}</td>
                  </tr>`}
                  ${b.purpose ? `
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Purpose:</td>
                    <td>${b.purpose}</td>
                  </tr>` : ''}
                </table>
              </div>

              <!-- Financials Card -->
              <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 16px; margin-bottom: 24px;">
                <table width="100%" cellpadding="4" cellspacing="0" style="font-size: 14px;">
                  <tr>
                    <td style="color: #065f46; font-weight: 700;">Total Rental Amount:</td>
                    <td style="text-align: right; font-weight: 900; font-size: 18px; color: #047857;">₱${Number(b.totalAmount).toLocaleString()}</td>
                  </tr>
                  <tr>
                    <td style="color: #065f46; font-weight: 600; font-size: 12px;">Reservation Fee (Refundable Security Deposit):</td>
                    <td style="text-align: right; font-weight: 800; font-size: 14px; color: #0f172a;">₱${Number(b.reservationFee).toLocaleString()}</td>
                  </tr>
                  <tr>
                    <td style="color: #065f46; font-weight: 700; font-size: 13px;">Balance Due on Release (Full Rental):</td>
                    <td style="text-align: right; font-weight: 900; font-size: 16px; color: #1e3a8a;">₱${balanceDue.toLocaleString()}</td>
                  </tr>
                  <tr>
                    <td colspan="2" style="color: #047857; font-size: 11px; padding-top: 4px;">
                      * The ₱${Number(b.reservationFee).toLocaleString()} reservation fee is held as a refundable security deposit (not deducted from rental balance) and returned upon clean vehicle return.
                    </td>
                  </tr>
                </table>
              </div>

              <!-- Admin Action CTA Button -->
              <div style="text-align: center; margin-bottom: 12px;">
                <a href="${env.CLIENT_URL}/admin" style="display: inline-block; background: #1d4ed8; color: #ffffff; font-weight: 800; font-size: 14px; padding: 14px 28px; border-radius: 12px; text-decoration: none; box-shadow: 0 4px 10px rgba(29, 78, 216, 0.3);">
                  Open Booking in Admin Dashboard →
                </a>
              </div>
            </td>
          </tr>

          <tr>
            <td style="background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px 24px; text-align: center; font-size: 11px; color: #64748b;">
              <strong>Custoworks Car Rental Services</strong> · Carnation St. CBD II Brgy. Triangulo (Beside SM), Naga City<br />
              Hotlines: 0961 722 5326 / 0995 382 7972 · custoworks1@gmail.com
            </td>
          </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `;

    const paymentText = paymentInfo
      ? `\nPayment Method: ${paymentInfo.methodName || 'GCash/Bank'}\nPayment Ref #: ${paymentInfo.referenceNumber || 'N/A'}\nAmount Submitted: ₱${Number(paymentInfo.amount ?? b.reservationFee).toLocaleString()}\n`
      : '';

    const text = `🚨 ${alertTitle.toUpperCase()}: #${b.reference}\n${paymentText}\nCustomer: ${b.customerName} (${b.customerPhone}, ${b.customerEmail})${customerFacebook ? `\nFacebook / Messenger: ${customerFacebook}` : ''}\nVehicle: ${b.vehicle?.name}\nRental Type: ${b.rentalType}\nSchedule: ${sched}\nDestination Tier: ${b.destination?.name || 'Naga City'}${exactRoute ? `\nExact Route / Places: ${exactRoute}` : ''}${b.deliveryAddress ? `\nMeetup / Delivery Address: ${b.deliveryAddress}` : ''}\nTotal: ₱${Number(b.totalAmount).toLocaleString()} (Reservation: ₱${Number(b.reservationFee).toLocaleString()} | Balance: ₱${balanceDue.toLocaleString()})\n\nOpen Admin Panel: ${env.CLIENT_URL}/admin`;

    await sendEmail(adminEmails, subject, html, text, undefined, undefined, b.customerEmail || undefined);
    console.log(`📧 [Admin Alert] Dispatched booking email to ${adminEmails.join(',')} for ref=${b.reference}`);

    // Also record in-app notification for active ADMIN/STAFF users
    const admins = await prisma.user.findMany({ where: { role: { in: ['ADMIN', 'STAFF'] }, isActive: true }, select: { id: true } });
    if (admins.length) {
      await prisma.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          bookingId: b.id,
          channel: 'IN_APP' as const,
          type: 'ADMIN_ALERT',
          subject,
          body: text,
          status: 'SENT' as const,
          sentAt: new Date(),
        })),
      });
    }
  } catch (err) {
    console.error('Failed to notify admin of new booking:', err);
  }
}

/** Comprehensive email alert sent to custoworks1@gmail.com when someone submits a Tie-Up Partner Fleet Application. */
export async function notifyAdminPartnerApplicationAlert(app: any) {
  try {
    const adminEmails = getAdminNotifyRecipients();
    const vehicleDesc = `${app.year} ${app.vehicleMake} ${app.vehicleModel} (${app.category || 'Vehicle'})`;
    const subject = `🤝 [New Tie-Up Fleet Partner Application] ${app.fullName} - ${vehicleDesc}`;

    const html = `
      <!doctype html>
      <html>
      <body style="margin: 0; padding: 0; background-color: #f3f5f9; font-family: Segoe UI, -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color: #f3f5f9; width: 100%;">
          <tr>
            <td align="center" style="padding: 24px 12px;">
              <table width="620" cellpadding="0" cellspacing="0" role="presentation" style="width: 100%; max-width: 620px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 12px rgba(0,0,0,0.08); text-align: left;">
          <tr>
            <td style="background: linear-gradient(135deg, #064e3b 0%, #047857 100%); padding: 24px; color: #ffffff; text-align: left;">
              <span style="background: #10b981; color: #064e3b; font-size: 11px; font-weight: 900; padding: 3px 10px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.05em; display: inline-block; margin-bottom: 8px;">
                🤝 New Fleet Partner Application
              </span>
              <h1 style="margin: 0; font-size: 22px; font-weight: 800; color: #ffffff; letter-spacing: -0.02em;">
                Tie-Up Fleet Partner Application Submitted
              </h1>
              <p style="margin: 6px 0 0; font-size: 13px; color: #a7f3d0;">
                Applicant: <strong style="color: #ffffff; font-size: 14px;">${app.fullName}</strong> (${app.city || 'Naga City'})
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding: 24px;">
              <!-- Partner & Vehicle Details Card -->
              <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
                <h3 style="margin: 0 0 12px; font-size: 14px; font-weight: 700; color: #1e293b; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px;">
                  Vehicle Information
                </h3>
                <table width="100%" cellpadding="4" cellspacing="0" style="font-size: 13px; color: #334155;">
                  <tr>
                    <td width="150" style="color: #64748b; font-weight: 600;">Vehicle:</td>
                    <td style="font-weight: 800; color: #047857;">${vehicleDesc}</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Transmission:</td>
                    <td><strong>${app.transmission === 'AT' ? 'Automatic (AT)' : 'Manual (MT)'}</strong></td>
                  </tr>
                  ${app.plateNumber ? `<tr><td style="color: #64748b; font-weight: 600;">Plate Number:</td><td><strong>${app.plateNumber}</strong></td></tr>` : ''}
                  ${app.color ? `<tr><td style="color: #64748b; font-weight: 600;">Color:</td><td>${app.color}</td></tr>` : ''}
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Rental Preference:</td>
                    <td>${app.rentalTypePreference === 'WITH_DRIVER' ? 'With Driver Only' : 'Self-Drive (LTMS Verified)'}</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Revenue Split:</td>
                    <td><strong>80% Partner Net / 20% Custoworks Fee</strong></td>
                  </tr>
                </table>
              </div>

              <!-- Contact Card -->
              <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
                <h3 style="margin: 0 0 12px; font-size: 14px; font-weight: 700; color: #1e3a8a; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid #dbeafe; padding-bottom: 8px;">
                  Partner Contact Details
                </h3>
                <table width="100%" cellpadding="4" cellspacing="0" style="font-size: 13px; color: #334155;">
                  <tr>
                    <td width="150" style="color: #64748b; font-weight: 600;">Phone / Mobile:</td>
                    <td><a href="tel:${app.phone}" style="color: #2563eb; font-weight: 800; text-decoration: none;">${app.phone}</a></td>
                  </tr>
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Email:</td>
                    <td><a href="mailto:${app.email}" style="color: #2563eb; text-decoration: none;">${app.email}</a></td>
                  </tr>
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Location:</td>
                    <td>${app.city || 'Naga City, Camarines Sur'}</td>
                  </tr>
                  ${app.notes ? `<tr><td style="color: #64748b; font-weight: 600;">Notes / Remarks:</td><td>${app.notes}</td></tr>` : ''}
                </table>
              </div>

              <!-- Admin Action CTA Button -->
              <div style="text-align: center; margin-bottom: 12px;">
                <a href="${env.CLIENT_URL}/admin" style="display: inline-block; background: #047857; color: #ffffff; font-weight: 800; font-size: 14px; padding: 14px 28px; border-radius: 12px; text-decoration: none; box-shadow: 0 4px 10px rgba(4, 120, 87, 0.3);">
                  View Partner in Admin Dashboard →
                </a>
              </div>
            </td>
          </tr>

          <tr>
            <td style="background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px 24px; text-align: center; font-size: 11px; color: #64748b;">
              <strong>Custoworks Car Rental Services</strong> · Carnation St. CBD II Brgy. Triangulo (Beside SM), Naga City<br />
              Tie-Up Fleet Partnership Program · custoworks1@gmail.com
            </td>
          </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `;

    const text = `🤝 NEW TIE-UP FLEET PARTNER APPLICATION\n\nApplicant: ${app.fullName}\nPhone: ${app.phone}\nEmail: ${app.email}\nCity: ${app.city}\nVehicle: ${vehicleDesc}\nTransmission: ${app.transmission}\nPlate: ${app.plateNumber || 'N/A'}\nSplit: 80% Partner / 20% Custoworks\n\nOpen Admin Panel: ${env.CLIENT_URL}/admin`;

    await sendEmail(adminEmails, subject, html, text, undefined, undefined, app.email || undefined);
    console.log(`📧 [Admin Alert] Dispatched partner application email to ${adminEmails.join(',')} for applicant=${app.fullName}`);
  } catch (err) {
    console.error('Failed to notify admin of new partner application:', err);
  }
}

/** Email alert sent to custoworks1@gmail.com when a local business submits a Direct Sponsor Banner Application (14-day trial). */
export async function notifyAdminSponsorApplicationAlert(sponsor: any) {
  try {
    const adminEmails = getAdminNotifyRecipients();
    const subject = `📢 [New Sponsor Banner Application] ${sponsor.businessName} (14-Day Free Trial)`;

    const html = `
      <!doctype html>
      <html>
      <body style="margin: 0; background-color: #f1f5f9; font-family: Segoe UI, -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif; padding: 24px;">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 620px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 12px rgba(0,0,0,0.08);">
          <tr>
            <td style="background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); padding: 24px; color: #ffffff; text-align: left;">
              <span style="background: #fbbf24; color: #78350f; font-size: 11px; font-weight: 900; padding: 3px 10px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.05em; display: inline-block; margin-bottom: 8px;">
                📢 14-Day Free Trial Banner Application
              </span>
              <h1 style="margin: 0; font-size: 22px; font-weight: 800; color: #ffffff; letter-spacing: -0.02em;">
                New Direct Sponsor Application
              </h1>
              <p style="margin: 6px 0 0; font-size: 13px; color: #bfdbfe;">
                Business: <strong style="color: #ffffff; font-size: 14px;">${sponsor.businessName}</strong> (${sponsor.categoryLabel || sponsor.category})
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding: 24px;">
              <!-- Trial Details -->
              <div style="background: #fef3c7; border: 1px solid #fde68a; border-radius: 12px; padding: 14px; margin-bottom: 20px; color: #78350f; font-size: 13px;">
                <strong>🎁 14-Day Free Trial Activated:</strong> Walang bayad upfront.<br />
                Pagkatapos ng 14 days, buwanang bayad ay <strong>₱3,000 / month</strong> (GCash / Maya / Bank Transfer / Cash).
              </div>

              <!-- Sponsor Contact Card -->
              <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 20px;">
                <h3 style="margin: 0 0 12px; font-size: 14px; font-weight: 700; color: #1e293b; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px;">
                  Sponsor & Contact Information
                </h3>
                <table width="100%" cellpadding="4" cellspacing="0" style="font-size: 13px; color: #334155;">
                  <tr>
                    <td width="150" style="color: #64748b; font-weight: 600;">Business Name:</td>
                    <td style="font-weight: 800; color: #1e3a8a;">${sponsor.businessName}</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Target Slot:</td>
                    <td style="font-weight: 700;">${sponsor.placementSlot}</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Contact Person:</td>
                    <td style="font-weight: 700;">${sponsor.contactPerson}</td>
                  </tr>
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Mobile / Viber:</td>
                    <td><strong style="color: #047857; font-size: 14px;">${sponsor.phone}</strong></td>
                  </tr>
                  <tr>
                    <td style="color: #64748b; font-weight: 600;">Email:</td>
                    <td>${sponsor.email ? `<a href="mailto:${sponsor.email}" style="color: #2563eb; text-decoration: none;">${sponsor.email}</a>` : 'Not provided'}</td>
                  </tr>
                  ${sponsor.proposedPerk ? `<tr><td style="color: #64748b; font-weight: 600;">Special Renter Perk:</td><td style="color: #059669; font-weight: 700;">${sponsor.proposedPerk}</td></tr>` : ''}
                  ${sponsor.websiteUrl ? `<tr><td style="color: #64748b; font-weight: 600;">Website / FB Link:</td><td><a href="${sponsor.websiteUrl}" target="_blank" style="color: #2563eb;">${sponsor.websiteUrl}</a></td></tr>` : ''}
                  ${sponsor.imageUrl ? `
                  <tr>
                    <td style="color: #64748b; font-weight: 600; vertical-align: top;">Attached Photo:</td>
                    <td>
                      <a href="${sponsor.imageUrl}" target="_blank" style="display: inline-block;">
                        <img src="${sponsor.imageUrl}" alt="${sponsor.businessName}" style="max-width: 240px; max-height: 140px; border-radius: 8px; border: 1px solid #cbd5e1; object-fit: cover; display: block;" />
                        <span style="font-size: 11px; color: #2563eb; display: block; margin-top: 4px;">🔍 View full-size photo</span>
                      </a>
                    </td>
                  </tr>` : ''}
                  ${sponsor.notes ? `<tr><td style="color: #64748b; font-weight: 600;">Notes:</td><td>${sponsor.notes}</td></tr>` : ''}
                </table>
              </div>

              <!-- Admin Action CTA Button -->
              <div style="text-align: center; margin-bottom: 12px;">
                <a href="${env.CLIENT_URL}/admin" style="display: inline-block; background: #1e3a8a; color: #ffffff; font-weight: 800; font-size: 14px; padding: 14px 28px; border-radius: 12px; text-decoration: none; box-shadow: 0 4px 10px rgba(30, 58, 138, 0.3);">
                  Open Admin Panel (Sponsors & Ads Tab) →
                </a>
              </div>
            </td>
          </tr>

          <tr>
            <td style="background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px 24px; text-align: center; font-size: 11px; color: #64748b;">
              <strong>Custoworks Car Rental Services</strong> · Carnation St. CBD II Brgy. Triangulo (Beside SM), Naga City<br />
              Local Sponsor Placement Program · custoworks1@gmail.com
            </td>
          </tr>
        </table>
      </body>
      </html>
    `;

    const text = `📢 NEW SPONSOR BANNER APPLICATION (14-Day Free Trial)\n\nBusiness: ${sponsor.businessName}\nSlot: ${sponsor.placementSlot}\nContact Person: ${sponsor.contactPerson}\nPhone: ${sponsor.phone}\nEmail: ${sponsor.email || 'N/A'}\nPerk: ${sponsor.proposedPerk || 'None'}\nLink: ${sponsor.websiteUrl || 'None'}\n\nOpen Admin Panel: ${env.CLIENT_URL}/admin`;

    await sendEmail(adminEmails, subject, html, text, undefined, undefined, sponsor.email || undefined);
    console.log(`📧 [Admin Alert] Dispatched sponsor application email to ${adminEmails.join(',')} for business=${sponsor.businessName}`);
  } catch (err) {
    console.error('Failed to notify admin of new sponsor application:', err);
  }
}

