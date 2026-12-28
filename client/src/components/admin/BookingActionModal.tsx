import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import {
  X,
  CheckCircle2,
  XCircle,
  Clock,
  Phone,
  Mail,
  Car,
  Calendar,
  Receipt,
  FileCheck2,
  KeyRound,
  RotateCcw,
  ExternalLink,
  AlertCircle,
  RefreshCw,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  CalendarClock,
  Save,
  Upload,
  Download,
  FolderPlus,
} from 'lucide-react';
import { api } from '../../lib/api';
import { Booking, Vehicle } from '../../types';
import { formatPeso, formatDate } from '../../lib/utils';
import { StatusBadge } from '../StatusBadge';

interface BookingActionModalProps {
  bookingId: string | null;
  vehicles?: Vehicle[];
  onClose: () => void;
  onUpdated: () => Promise<void> | void;
  onOpenRelease: (booking: Booking) => void;
  onOpenComplete: (booking: Booking) => void;
  onOpenDispatchGc: (booking: Booking) => void;
}

const toLocalDateTimeInput = (value?: string | Date | null) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return format(d, "yyyy-MM-dd'T'HH:mm");
};

export const BookingActionModal: React.FC<BookingActionModalProps> = ({
  bookingId,
  vehicles = [],
  onClose,
  onUpdated,
  onOpenRelease,
  onOpenComplete,
  onOpenDispatchGc,
}) => {
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [booking, setBooking] = useState<any>(null);
  const [financials, setFinancials] = useState<any>(null);
  const [blockers, setBlockers] = useState<string[]>([]);

  // Inline Edit Schedule / Change Unit State
  const [editingSchedule, setEditingSchedule] = useState(false);
  const [editVehicleId, setEditVehicleId] = useState('');
  const [editPickupAt, setEditPickupAt] = useState('');
  const [editReturnAt, setEditReturnAt] = useState('');
  const [editTotalAmount, setEditTotalAmount] = useState('');
  const [aiResults, setAiResults] = useState<Record<string, any>>({});

  const loadBookingDetails = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ booking: any; financials: any; confirmationBlockers: string[] }>(
        `/bookings/${id}`,
        { forceRefresh: true }
      );
      setBooking(res.booking);
      setFinancials(res.financials);
      setBlockers(res.confirmationBlockers || []);
      setEditVehicleId(res.booking?.vehicleId || res.booking?.vehicle?.id || '');
      setEditPickupAt(toLocalDateTimeInput(res.booking?.pickupAt));
      setEditReturnAt(toLocalDateTimeInput(res.booking?.returnAt));
      setEditTotalAmount(
        res.booking?.totalAmount !== undefined && res.booking?.totalAmount !== null
          ? String(Number(res.booking.totalAmount))
          : ''
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to load booking details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (bookingId) {
      setSuccessMsg(null);
      setEditingSchedule(false);
      setAiResults({});
      loadBookingDetails(bookingId);
    } else {
      setBooking(null);
      setEditingSchedule(false);
      setAiResults({});
    }
  }, [bookingId]);

  const handleSaveScheduleAndUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking?.id) return;
    if (!editPickupAt || !editReturnAt) {
      setError('Please enter both pick-up and return date & time.');
      return;
    }
    const pDate = new Date(editPickupAt);
    const rDate = new Date(editReturnAt);
    if (!(rDate > pDate)) {
      setError('Return date & time must be after pick-up date & time.');
      return;
    }

    setBusyAction('reschedule');
    setError(null);
    try {
      await api.post('/calendar/admin/reschedule-drag', {
        bookingId: booking.id,
        vehicleId: editVehicleId || booking.vehicleId,
        pickupAt: pDate.toISOString(),
        returnAt: rDate.toISOString(),
        totalAmount: editTotalAmount !== '' ? Number(editTotalAmount) : undefined,
      });
      setEditingSchedule(false);
      await refreshAll('Schedule & vehicle unit updated! Calendar has been updated live.');
    } catch (err: any) {
      setError(err?.message || 'Failed to update schedule or unit. Check for overlapping bookings.');
    } finally {
      setBusyAction(null);
    }
  };

  if (!bookingId) return null;

  const refreshAll = async (message?: string) => {
    if (message) setSuccessMsg(message);
    if (bookingId) await loadBookingDetails(bookingId);
    await onUpdated();
  };

  const handleApprovePayment = async (paymentId: string) => {
    setBusyAction(`pay-approve-${paymentId}`);
    setError(null);
    try {
      await api.post(`/payments/${paymentId}/approve`);
      await refreshAll('Payment approved! Next: check IDs below and click Confirm Booking.');
    } catch (err: any) {
      setError(err?.message || 'Failed to approve payment.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRejectPayment = async (paymentId: string) => {
    const reason = window.prompt('Reason for rejecting payment receipt (shown to customer):', 'Receipt could not be verified. Please re-upload a clear screenshot.');
    if (!reason) return;
    setBusyAction(`pay-reject-${paymentId}`);
    setError(null);
    try {
      await api.post(`/payments/${paymentId}/reject`, { reason });
      await refreshAll('Payment rejected. Customer has been notified to re-upload.');
    } catch (err: any) {
      setError(err?.message || 'Failed to reject payment.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReviewReq = async (reqId: string, action: 'APPROVE' | 'REQUEST_REUPLOAD') => {
    let reason: string | undefined;
    if (action === 'REQUEST_REUPLOAD') {
      const input = window.prompt('Reason for rejecting document:', 'Blurry or incomplete photo. Please re-upload a clear copy.');
      if (!input) return;
      reason = input;
    }
    setBusyAction(`req-${reqId}`);
    setError(null);
    try {
      await api.post(`/requirements/${reqId}/review`, { action, reason });
      await refreshAll(action === 'APPROVE' ? 'Document approved!' : 'Document rejected — customer notified to re-upload.');
    } catch (err: any) {
      setError(err?.message || 'Failed to review requirement.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStaffUploadReq = async (reqId: string, reqName: string, file?: File | null) => {
    if (!file || !booking?.id) return;
    setBusyAction(`upload-${reqId}`);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      await api.post(`/requirements/booking/${booking.id}/upload/${reqId}`, fd);
      await refreshAll(`Saved "${reqName}" permanently to cloud records!`);
    } catch (err: any) {
      setError(err?.message || `Failed to upload photo for ${reqName}.`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleEnableIdSlots = async () => {
    if (!booking?.id) return;
    setBusyAction('ensure-slots');
    setError(null);
    try {
      await api.post(`/requirements/booking/${booking.id}/ensure-slots`);
      await refreshAll('ID photo upload slots added! You can now attach Driver’s License & ID photos.');
    } catch (err: any) {
      setError(err?.message || 'Failed to initialize ID photo slots.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAiScanReq = async (reqId: string) => {
    setBusyAction(`ai-${reqId}`);
    setError(null);
    try {
      const res = await api.post<{ aiVerification: any }>(`/requirements/${reqId}/ai-verify`);
      if (res?.aiVerification) {
        setAiResults((prev) => ({ ...prev, [reqId]: res.aiVerification }));
      }
    } catch (err: any) {
      setError(err?.message || 'AI ID scan could not be completed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirm = async (forceOverride = false) => {
    if (
      forceOverride &&
      !window.confirm(
        'Confirm this booking now?\n\nUse this when you already verified the customer’s payment & IDs via Messenger, phone, or in person.'
      )
    ) {
      return;
    }
    setBusyAction('confirm');
    setError(null);
    try {
      await api.post(`/bookings/${booking.id}/confirm`, forceOverride ? { forceOverride: true } : {});
      await refreshAll('Booking CONFIRMED! It is now in "2. Ready for Pickup".');
    } catch (err: any) {
      setError(err?.message || 'Could not confirm booking.');
    } finally {
      setBusyAction(null);
    }
  };

  // Compute current step (1=Payment, 2=IDs/Confirm, 3=Release, 4=Return, 5=Done)
  const payments: any[] = booking?.payments || [];
  const requirements: any[] = booking?.requirements || [];
  const hasApprovedReservation = payments.some((p) => p.type === 'RESERVATION_FEE' && p.status === 'APPROVED');
  const pendingPayments = payments.filter((p) => p.status === 'PENDING_VERIFICATION');

  const currentStep = !booking
    ? 1
    : booking.status === 'COMPLETED'
    ? 5
    : booking.status === 'ONGOING'
    ? 4
    : booking.status === 'CONFIRMED'
    ? 3
    : hasApprovedReservation
    ? 2
    : 1;

  const isTerminal = booking && ['COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED'].includes(booking.status);

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/85 backdrop-blur-sm flex flex-col justify-end sm:justify-center sm:items-center p-0 sm:p-4">
      <div className="bg-[#0e1525] border border-slate-800 rounded-t-3xl sm:rounded-3xl w-full max-w-3xl max-h-[92dvh] sm:max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Sticky Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-[#0b1220] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-xs font-extrabold text-blue-400 bg-blue-500/15 border border-blue-500/25 px-2.5 py-0.5 rounded-lg">
                #{booking?.reference || '...'}
              </span>
              {booking && <StatusBadge status={booking.status} />}
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-white truncate mt-1">
              {booking ? `${booking.customerName} — ${booking.vehicle?.name || 'Vehicle'}` : 'Loading booking...'}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto admin-scroll p-4 sm:p-6 space-y-5">
          {loading && !booking ? (
            <div className="py-16 text-center text-slate-400 text-xs">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto text-blue-400 mb-2" />
              Loading booking details...
            </div>
          ) : booking ? (
            <>
              {/* Feedback Banners */}
              {successMsg && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 text-xs text-emerald-300 flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}
              {error && (
                <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3 text-xs text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* 4-Step Visual Progress Track */}
              {!isTerminal && (
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2 bg-[#0b1220] border border-slate-800 rounded-2xl p-2 sm:p-3">
                  {[
                    { num: 1, label: 'Payment', icon: Receipt },
                    { num: 2, label: 'IDs & Confirm', icon: FileCheck2 },
                    { num: 3, label: 'Release', icon: KeyRound },
                    { num: 4, label: 'Return', icon: RotateCcw },
                  ].map((s) => {
                    const done = currentStep > s.num;
                    const active = currentStep === s.num;
                    const Icon = s.icon;
                    return (
                      <div
                        key={s.num}
                        className={`rounded-xl p-1.5 sm:p-2 text-center border transition-all ${
                          done
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                            : active
                            ? 'bg-blue-600/20 border-blue-500/50 text-white'
                            : 'bg-slate-900/50 border-slate-800/80 text-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-center gap-1 mb-0.5">
                          {done ? <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-400" /> : <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                          <span className="text-[9px] sm:text-[10px] font-extrabold">Step {s.num}</span>
                        </div>
                        <p className="text-[9px] sm:text-[11px] font-bold truncate">{s.label}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Quick Trip & Contact Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#0b1220] border border-slate-800 rounded-2xl p-4 text-xs">
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Customer & Contact</p>
                  <p className="font-bold text-white text-sm">{booking.customerName}</p>
                  <div className="flex flex-wrap items-center gap-3 text-slate-300">
                    <a href={`tel:${booking.customerPhone}`} className="inline-flex items-center gap-1 text-blue-400 hover:underline font-mono font-semibold">
                      <Phone className="w-3 h-3" /> {booking.customerPhone}
                    </a>
                    <a href={`mailto:${booking.customerEmail}`} className="inline-flex items-center gap-1 text-slate-300 hover:text-white truncate max-w-[200px]">
                      <Mail className="w-3 h-3" /> {booking.customerEmail}
                    </a>
                  </div>
                  {(booking.pricingBreakdown as any)?.customerFacebook && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-300 bg-sky-500/15 border border-sky-500/30 px-2.5 py-1 rounded-lg">
                        <MessageSquare className="w-3 h-3 text-sky-400 shrink-0" />
                        <span>FB / Messenger: {(booking.pricingBreakdown as any).customerFacebook}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(String((booking.pricingBreakdown as any).customerFacebook));
                          setSuccessMsg(`Copied FB name "${(booking.pricingBreakdown as any).customerFacebook}" — you can paste it in Messenger search.`);
                        }}
                        className="text-[10px] font-bold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-1 rounded-lg transition-colors"
                      >
                        Copy FB Name
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Trip & Balance</p>
                    {!isTerminal && (
                      <button
                        type="button"
                        onClick={() => setEditingSchedule((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-300 hover:text-white bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 px-2.5 py-1 rounded-lg transition-colors"
                      >
                        <CalendarClock className="w-3 h-3" />
                        <span>{editingSchedule ? 'Cancel Edit' : 'Edit Schedule / Unit'}</span>
                      </button>
                    )}
                  </div>
                  <p className="font-bold text-white flex items-center gap-1.5">
                    <Car className="w-3.5 h-3.5 text-blue-400" />
                    {booking.vehicle?.name} ({booking.rentalType === 'WITH_DRIVER' ? 'With Driver' : 'Self-Drive'})
                  </p>
                  <p className="text-slate-300 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    {formatDate(booking.pickupAt, true)} → {formatDate(booking.returnAt, true)}
                  </p>
                  {((booking.pricingBreakdown as any)?.exactRoute || booking.destination?.name) && (
                    <p className="text-teal-300 font-semibold text-[11px]">
                      📍 Route: {(booking.pricingBreakdown as any)?.exactRoute || booking.destination?.name}
                      {(booking.pricingBreakdown as any)?.exactRoute && booking.destination?.name
                        ? ` (${booking.destination.name})`
                        : ''}
                    </p>
                  )}
                  <p className="text-emerald-400 font-extrabold">
                    Total: {formatPeso(booking.totalAmount)} · Balance Due: {formatPeso(financials?.balanceDue ?? booking.totalAmount)}
                  </p>
                </div>
              </div>

              {/* INLINE EDIT SCHEDULE & CHANGE UNIT PANEL */}
              {!isTerminal && editingSchedule && (
                <form
                  onSubmit={handleSaveScheduleAndUnit}
                  className="rounded-2xl border border-blue-500/40 bg-blue-500/[0.08] p-4 space-y-3 text-xs animate-fadeIn"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-extrabold text-white flex items-center gap-1.5 text-xs sm:text-sm">
                      <CalendarClock className="w-4 h-4 text-blue-400" />
                      <span>Change Assigned Unit or Reschedule Dates</span>
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1">
                        Assigned Vehicle Unit
                      </label>
                      <select
                        value={editVehicleId}
                        onChange={(e) => setEditVehicleId(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                      >
                        {vehicles.length > 0 ? (
                          vehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name} {v.plateNumber ? `(${v.plateNumber})` : ''}
                            </option>
                          ))
                        ) : (
                          <option value={booking.vehicleId}>{booking.vehicle?.name}</option>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1">
                        Pick-up Date & Time
                      </label>
                      <input
                        type="datetime-local"
                        required
                        value={editPickupAt}
                        onChange={(e) => setEditPickupAt(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1">
                        Return Date & Time
                      </label>
                      <input
                        type="datetime-local"
                        required
                        value={editReturnAt}
                        onChange={(e) => setEditReturnAt(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1">
                        Total Rental Amount (₱) — optional if extending days or changing car
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={editTotalAmount}
                        onChange={(e) => setEditTotalAmount(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingSchedule(false)}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busyAction !== null}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-extrabold text-xs shadow-md shadow-blue-600/25"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{busyAction === 'reschedule' ? 'Saving...' : 'Save Schedule & Unit'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* ============================================================ */}
              {/* STEP 1: PAYMENT VERIFICATION (ALL RIGHT HERE!)               */}
              {/* ============================================================ */}
              <div
                className={`rounded-2xl border p-4 space-y-3 ${
                  currentStep === 1
                    ? 'bg-amber-500/[0.06] border-amber-500/40'
                    : 'bg-[#0b1220] border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`w-6 h-6 rounded-lg text-xs font-extrabold flex items-center justify-center ${
                      hasApprovedReservation ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                    }`}>
                      {hasApprovedReservation ? '✓' : '1'}
                    </span>
                    <div>
                      <h4 className="text-xs sm:text-sm font-extrabold text-white">
                        Step 1: Verify ₱1,000 Reservation Payment
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {hasApprovedReservation
                          ? 'Reservation payment is verified and approved.'
                          : pendingPayments.length > 0
                          ? 'Check the uploaded receipt in your GCash / BDO / UnionBank app, then click Approve.'
                          : 'Customer has not uploaded a receipt yet (or sent it via Messenger).'}
                      </p>
                    </div>
                  </div>
                </div>

                {payments.length > 0 && (
                  <div className="space-y-2.5">
                    {payments.map((p: any) => (
                      <div
                        key={p.id}
                        className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 text-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-white">{formatPeso(p.amount)}</span>
                            <span className="text-slate-400">· {p.paymentMethod?.name || p.type}</span>
                            <StatusBadge status={p.status} />
                          </div>
                          <p className="text-[11px] font-mono text-blue-300">
                            Ref #: {p.referenceNumber || 'N/A'}
                          </p>
                          {p.proofStorageKey && (
                            <div className="pt-1 space-y-1.5">
                              <a
                                href={api.getFileUrl(`/files/payments/${p.id}/proof`)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block w-fit"
                              >
                                <img
                                  src={api.getFileUrl(`/files/payments/${p.id}/proof`)}
                                  alt="Payment receipt"
                                  onError={(e) => {
                                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                                  }}
                                  className="max-h-36 w-auto rounded-lg border border-slate-700 bg-slate-950 object-contain"
                                />
                              </a>
                              <div className="flex flex-wrap items-center gap-3">
                                <a
                                  href={api.getFileUrl(`/files/payments/${p.id}/proof`)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-400 hover:underline"
                                >
                                  <ExternalLink className="w-3 h-3" /> Open Full Receipt
                                </a>
                                <a
                                  href={api.getFileUrl(`/files/payments/${p.id}/proof?download=1`)}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 hover:underline"
                                >
                                  <Download className="w-3 h-3" /> Save Copy
                                </a>
                              </div>
                            </div>
                          )}
                        </div>

                        {p.status === 'PENDING_VERIFICATION' && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => handleApprovePayment(p.id)}
                              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-4 py-2 rounded-xl transition-colors"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{busyAction === `pay-approve-${p.id}` ? 'Approving...' : 'Approve Payment'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => handleRejectPayment(p.id)}
                              className="inline-flex items-center justify-center gap-1 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-bold text-xs px-3 py-2 rounded-xl transition-colors"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* ============================================================ */}
              {/* STEP 2: DRIVER IDs, ARCHIVE RECORDS & CONFIRM BOOKING        */}
              {/* ============================================================ */}
              <div
                className={`rounded-2xl border p-4 space-y-3 ${
                  !isTerminal && currentStep === 2
                    ? 'bg-blue-500/[0.08] border-blue-500/40'
                    : 'bg-[#0b1220] border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`w-6 h-6 rounded-lg text-xs font-extrabold flex items-center justify-center ${
                      currentStep > 2 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-blue-500/20 text-blue-300'
                    }`}>
                      {currentStep > 2 ? '✓' : '2'}
                    </span>
                    <div>
                      <h4 className="text-xs sm:text-sm font-extrabold text-white">
                        Step 2: Customer IDs & Document Records
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {currentStep > 2
                          ? 'You can upload, replace, or download ID photos anytime — saved permanently in the cloud database.'
                          : booking.rentalType === 'WITH_DRIVER'
                          ? 'With-Driver trip — no license required! You can still attach ID photos for records if needed.'
                          : 'Approve uploaded IDs below, upload photos from Messenger/camera, or confirm directly.'}
                      </p>
                    </div>
                  </div>
                </div>

                {requirements.length > 0 ? (
                  <div className="space-y-2">
                    {requirements.map((req: any) => {
                      const latestDoc = req.documents?.[0];
                      const isUploadingThis = busyAction === `upload-${req.id}`;
                      const isScanningThis = busyAction === `ai-${req.id}`;
                      const aiScan = aiResults[req.id];
                      return (
                        <div
                          key={req.id}
                          className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-white">{req.name}</span>
                              <span className="text-[10px] text-slate-400">
                                {req.isRequired ? '(Required)' : '(Optional)'}
                              </span>
                              <StatusBadge status={req.status} />
                            </div>
                            {latestDoc ? (
                              <div className="pt-1 space-y-1.5">
                                <a
                                  href={api.getFileUrl(`/files/requirements/${latestDoc.id}`)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="block w-fit"
                                >
                                  <img
                                    src={api.getFileUrl(`/files/requirements/${latestDoc.id}`)}
                                    alt={req.name}
                                    onError={(e) => {
                                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                                    }}
                                    className="max-h-32 w-auto rounded-lg border border-slate-700 bg-slate-950 object-contain"
                                  />
                                </a>
                                <div className="flex flex-wrap items-center gap-3">
                                  <a
                                    href={api.getFileUrl(`/files/requirements/${latestDoc.id}`)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-400 hover:underline"
                                  >
                                    <ExternalLink className="w-3 h-3" /> Open Full ID
                                  </a>
                                  <a
                                    href={api.getFileUrl(`/files/requirements/${latestDoc.id}?download=1`)}
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 hover:underline"
                                  >
                                    <Download className="w-3 h-3" /> Save Copy
                                  </a>
                                  <button
                                    type="button"
                                    disabled={busyAction !== null}
                                    onClick={() => handleAiScanReq(req.id)}
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:text-amber-200 disabled:opacity-50"
                                  >
                                    <Sparkles className="w-3 h-3" />
                                    <span>{isScanningThis ? 'Scanning...' : 'Scan ID with AI'}</span>
                                  </button>
                                </div>

                                {aiScan && (
                                  <div
                                    className={`mt-2 p-2.5 rounded-lg border text-[11px] space-y-1 ${
                                      aiScan.engine === 'GEMINI_VISION' && aiScan.verdict === 'LEGIT' && !aiScan.tamperingDetected && !aiScan.isExpired
                                        ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                                        : aiScan.engine === 'GEMINI_VISION'
                                        ? 'bg-rose-500/10 border-rose-500/40 text-rose-200'
                                        : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                                    }`}
                                  >
                                    <p className="font-extrabold">
                                      {aiScan.engine === 'GEMINI_VISION'
                                        ? aiScan.verdict === 'LEGIT'
                                          ? `✓ Gemini AI: Looks Authentic (${aiScan.confidence}%)`
                                          : `⚠ Gemini AI: ${aiScan.verdict} (${aiScan.confidence}%)`
                                        : '⚠ Manual Review Required (AI Key Not Configured)'}
                                    </p>
                                    <p className="text-[10px] opacity-90 leading-snug">{aiScan.analysisSummary}</p>
                                    {aiScan.engine === 'GEMINI_VISION' && (aiScan.extractedName || aiScan.extractedExpiry) && (
                                      <p className="text-[10px] font-mono opacity-90">
                                        {aiScan.extractedName ? `Name: ${aiScan.extractedName}${aiScan.nameMatchesCustomer ? ' ✓' : ' (Mismatch!)'}` : ''}
                                        {aiScan.extractedName && aiScan.extractedExpiry ? ' · ' : ''}
                                        {aiScan.extractedExpiry ? `Exp: ${aiScan.extractedExpiry}${aiScan.isExpired ? ' (EXPIRED!)' : ''}` : ''}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-500 block">No photo uploaded yet</span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <label
                              className={`inline-flex items-center justify-center gap-1.5 cursor-pointer bg-slate-800 hover:bg-slate-700 text-blue-300 hover:text-white border border-slate-700 font-bold text-[11px] px-3 py-2 sm:py-1.5 rounded-lg transition-colors ${
                                busyAction !== null ? 'opacity-50 pointer-events-none' : ''
                              }`}
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>
                                {isUploadingThis
                                  ? 'Uploading...'
                                  : latestDoc
                                  ? 'Upload / Replace Photo'
                                  : 'Upload Photo'}
                              </span>
                              <input
                                type="file"
                                accept="image/*,.pdf"
                                className="hidden"
                                disabled={busyAction !== null}
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  if (f) handleStaffUploadReq(req.id, req.name, f);
                                }}
                              />
                            </label>

                            {latestDoc && req.status !== 'APPROVED' && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyAction !== null}
                                  onClick={() => handleReviewReq(req.id, 'APPROVE')}
                                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] px-3 py-2 sm:py-1.5 rounded-lg transition-colors"
                                >
                                  ✓ Approve ID
                                </button>
                                <button
                                  type="button"
                                  disabled={busyAction !== null}
                                  onClick={() => handleReviewReq(req.id, 'REQUEST_REUPLOAD')}
                                  className="bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-bold text-[11px] px-3 py-2 sm:py-1.5 rounded-lg transition-colors"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-slate-900/70 border border-dashed border-slate-700 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-slate-200">No ID photo slots on this manual booking yet</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Click the button to attach Driver’s License, Secondary ID, or Selfie photos permanently to this booking.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleEnableIdSlots}
                      className="inline-flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs px-3.5 py-2 rounded-xl shrink-0"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                      <span>{busyAction === 'ensure-slots' ? 'Adding...' : '+ Add ID Photo Slots'}</span>
                    </button>
                  </div>
                )}

                {/* Confirm Buttons (when not yet CONFIRMED / ONGOING / TERMINAL) */}
                {!isTerminal && currentStep <= 2 && (
                  <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    {blockers.length === 0 ? (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleConfirm(false)}
                        className="flex-1 inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs py-3 px-4 rounded-xl shadow-md shadow-emerald-600/20 transition-all"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>{busyAction === 'confirm' ? 'Confirming...' : '✓ Confirm Booking Now (Move to Ready for Pickup)'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleConfirm(true)}
                        className="flex-1 inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs py-3 px-4 rounded-xl transition-all"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>
                          {busyAction === 'confirm'
                            ? 'Confirming...'
                            : 'Confirm Booking Now (Verified via Messenger / In-Person)'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* ============================================================ */}
              {/* STEP 3 & 4: PICKUP RELEASE OR RETURN COMPLETION              */}
              {/* ============================================================ */}
              {booking.status === 'CONFIRMED' && (
                <div className="rounded-2xl border border-blue-500/40 bg-blue-500/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-extrabold text-white">Step 3: Ready for Vehicle Release</h4>
                    <p className="text-xs text-slate-300 mt-0.5">
                      When customer arrives, collect remaining balance ({formatPeso(financials?.balanceDue ?? booking.totalAmount)}) and hand over the keys.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRelease(booking);
                    }}
                    className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs px-5 py-3 rounded-xl shadow-md shrink-0"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>Release Car & Collect Balance</span>
                  </button>
                </div>
              )}

              {booking.status === 'ONGOING' && (
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-extrabold text-white">Step 4: Return Car & Refund ₱1,000 Deposit</h4>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Inspect car cleanliness & fuel gauge, refund ₱1,000 security deposit, and close this rental.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenComplete(booking);
                    }}
                    className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs px-5 py-3 rounded-xl shadow-md shrink-0"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Return & Complete Rental</span>
                  </button>
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Modal Footer */}
        {booking && (
          <div className="px-4 sm:px-5 py-3.5 safe-area-pb border-t border-slate-800 bg-[#0b1220] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDispatchGc(booking);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 px-3.5 py-2 rounded-xl transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Copy for Driver / Partner GC</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-colors"
            >
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
