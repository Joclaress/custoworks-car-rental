import React, { useMemo, useState } from 'react';
import {
  Clock,
  CheckCircle2,
  KeyRound,
  Car,
  Search,
  Calendar,
  Phone,
  ArrowRight,
  Plane,
  Trash2,
  MessageSquare,
  RotateCcw,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { Booking } from '../../types';
import { formatDate, formatPeso } from '../../lib/utils';
import { StatusBadge } from '../StatusBadge';
import { AdminDailyDispatchSchedule } from './AdminDailyDispatchSchedule';

type PipelineStage = 'NEEDS_APPROVAL' | 'READY_PICKUP' | 'ONGOING' | 'COMPLETED' | 'TODAY_DISPATCH';

interface AdminBookingPipelineProps {
  bookings: Booking[];
  bookingSearch: string;
  onChangeSearch: (q: string) => void;
  onSearchSubmit: () => void;
  getBookingFinancials: (b: Booking) => { totalAmount: number; balanceDue: number; isBalancePaid: boolean };
  onProcessBooking: (booking: Booking) => void;
  onOpenRelease: (booking: Booking) => void;
  onOpenComplete: (booking: Booking) => void;
  onOpenDispatchGc: (booking: Booking) => void;
  onDeleteBooking: (id: string, ref: string) => void;
  onRefreshParent: () => void;
  initialStage?: PipelineStage;
}

const APPROVAL_STATUSES = [
  'DRAFT',
  'PENDING_PAYMENT',
  'PAYMENT_VERIFICATION',
  'PENDING_REQUIREMENTS',
  'REQUIREMENTS_REVIEW',
];

const ARCHIVE_STATUSES = ['COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED'];

export const AdminBookingPipeline: React.FC<AdminBookingPipelineProps> = ({
  bookings,
  bookingSearch,
  onChangeSearch,
  onSearchSubmit,
  getBookingFinancials,
  onProcessBooking,
  onOpenRelease,
  onOpenComplete,
  onOpenDispatchGc,
  onDeleteBooking,
  onRefreshParent,
  initialStage,
}) => {
  const counts = useMemo(
    () => ({
      needsApproval: bookings.filter((b) => APPROVAL_STATUSES.includes(b.status)).length,
      readyPickup: bookings.filter((b) => b.status === 'CONFIRMED').length,
      ongoing: bookings.filter((b) => b.status === 'ONGOING').length,
      completed: bookings.filter((b) => ARCHIVE_STATUSES.includes(b.status)).length,
    }),
    [bookings]
  );

  const [stage, setStage] = useState<PipelineStage>(() => {
    if (initialStage) return initialStage;
    return 'NEEDS_APPROVAL';
  });
  const [transfersOnly, setTransfersOnly] = useState(false);

  const endedOngoing = useMemo(
    () => bookings.filter((b) => b.status === 'ONGOING' && new Date() >= new Date(b.returnAt)),
    [bookings]
  );

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (stage === 'NEEDS_APPROVAL' && !APPROVAL_STATUSES.includes(b.status)) return false;
      if (stage === 'READY_PICKUP' && b.status !== 'CONFIRMED') return false;
      if (stage === 'ONGOING' && b.status !== 'ONGOING') return false;
      if (stage === 'COMPLETED' && !ARCHIVE_STATUSES.includes(b.status)) return false;

      if (transfersOnly) {
        const isTransfer =
          b.destination?.slug?.includes('airport') || Boolean(b.deliveryAddress && b.deliveryAddress.includes('➔'));
        if (!isTransfer) return false;
      }
      return true;
    });
  }, [bookings, stage, transfersOnly]);

  const getNextStepHint = (b: Booking) => {
    if (b.status === 'PAYMENT_VERIFICATION') return 'Check GCash / Bank receipt & Approve';
    if (b.status === 'PENDING_PAYMENT' || b.status === 'DRAFT') return 'Waiting for ₱1,000 receipt (or confirm manually)';
    if (b.status === 'REQUIREMENTS_REVIEW' || b.status === 'PENDING_REQUIREMENTS')
      return 'Check IDs & Click Confirm Booking';
    if (b.status === 'CONFIRMED') return 'Ready for pickup — collect balance & release keys';
    if (b.status === 'ONGOING') {
      return new Date() >= new Date(b.returnAt)
        ? 'Return time reached — inspect car & refund ₱1,000'
        : 'Currently out on road';
    }
    return 'Archived booking';
  };

  const stages: Array<{
    id: PipelineStage;
    stepLabel: string;
    title: string;
    count?: number;
    tone: string;
    activeTone: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'NEEDS_APPROVAL',
      stepLabel: 'Step 1',
      title: 'Needs Approval',
      count: counts.needsApproval,
      tone: 'border-amber-500/25 bg-amber-500/[0.05] text-amber-300',
      activeTone: 'border-amber-400 bg-amber-500/20 text-white ring-1 ring-amber-400/40',
      icon: Clock,
    },
    {
      id: 'READY_PICKUP',
      stepLabel: 'Step 2',
      title: 'Ready for Pickup',
      count: counts.readyPickup,
      tone: 'border-blue-500/25 bg-blue-500/[0.05] text-blue-300',
      activeTone: 'border-blue-400 bg-blue-600/25 text-white ring-1 ring-blue-400/40',
      icon: KeyRound,
    },
    {
      id: 'ONGOING',
      stepLabel: 'Step 3',
      title: 'Out on Road',
      count: counts.ongoing,
      tone: 'border-indigo-500/25 bg-indigo-500/[0.05] text-indigo-300',
      activeTone: 'border-indigo-400 bg-indigo-600/25 text-white ring-1 ring-indigo-400/40',
      icon: Car,
    },
    {
      id: 'COMPLETED',
      stepLabel: 'Step 4',
      title: 'Done / History',
      count: counts.completed,
      tone: 'border-slate-800 bg-slate-900/60 text-slate-300',
      activeTone: 'border-emerald-400/60 bg-emerald-600/20 text-white ring-1 ring-emerald-400/30',
      icon: CheckCircle2,
    },
    {
      id: 'TODAY_DISPATCH',
      stepLabel: 'Daily',
      title: "Today's Dispatch",
      tone: 'border-slate-800 bg-slate-900/60 text-slate-300',
      activeTone: 'border-sky-400/60 bg-sky-600/20 text-white ring-1 ring-sky-400/30',
      icon: Calendar,
    },
  ];

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Urgent Overdue Return Alert */}
      {endedOngoing.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/35 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-amber-200 text-xs sm:text-sm">
                {endedOngoing.length} Vehicle{endedOngoing.length === 1 ? '' : 's'} Due for Return Now
              </h4>
              <p className="text-[11px] sm:text-xs text-amber-200/75 mt-0.5">
                Inspect vehicle, refund ₱1,000 deposit, and click Complete so the car is free again.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {endedOngoing.slice(0, 2).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onOpenComplete(b)}
                className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Return #{b.reference}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Clean 4-Step Pipeline Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {stages.map((s) => {
          const Icon = s.icon;
          const active = stage === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStage(s.id)}
              className={`rounded-2xl border p-3.5 text-left transition-all flex flex-col justify-between gap-2 ${
                s.id === 'TODAY_DISPATCH' ? 'col-span-2 sm:col-span-1' : ''
              } ${active ? s.activeTone : `${s.tone} hover:border-slate-600`}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-80">{s.stepLabel}</span>
                {s.count !== undefined ? (
                  <span
                    className={`text-xs font-black px-2 py-0.5 rounded-full tabular-nums ${
                      active ? 'bg-white text-slate-950' : 'bg-slate-950/60 text-white'
                    }`}
                  >
                    {s.count}
                  </span>
                ) : (
                  <Icon className="w-4 h-4 opacity-80" />
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-xs sm:text-sm font-extrabold truncate">{s.title}</span>
              </div>
            </button>
          );
        })}
      </div>

      {stage === 'TODAY_DISPATCH' ? (
        <AdminDailyDispatchSchedule
          onOpenBookingModal={onProcessBooking}
          onOpenReleaseModal={onOpenRelease}
          onRefreshParent={onRefreshParent}
        />
      ) : (
        <>
          {/* Compact Search & Transfer Filter */}
          <div className="bg-[#0e1525] p-3.5 rounded-2xl border border-slate-800/90 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search customer name, phone, or ref #..."
                value={bookingSearch}
                onChange={(e) => onChangeSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && onSearchSubmit()}
                className="w-full bg-slate-900 border border-slate-700/80 text-white placeholder-slate-500 rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTransfersOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl border transition-all ${
                  transfersOnly
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-900 text-amber-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                <Plane className="w-3.5 h-3.5" />
                <span>Transfers Only</span>
              </button>
              <span className="text-xs text-slate-400 font-medium px-1">
                {filteredBookings.length} booking{filteredBookings.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          {/* Clean Single-Action Booking Cards (Works identically great on Mobile & Desktop!) */}
          {filteredBookings.length === 0 ? (
            <div className="bg-[#0e1525] border border-slate-800/90 rounded-2xl p-10 text-center space-y-2">
              <CheckCircle2 className="w-9 h-9 text-emerald-400/70 mx-auto" />
              <h3 className="text-sm font-bold text-white">No bookings in this step</h3>
              <p className="text-xs text-slate-400">
                {stage === 'NEEDS_APPROVAL'
                  ? 'All new bookings have been reviewed! Check "2. Ready for Pickup" or "3. Out on Road".'
                  : 'Switch to another step above to view other reservations.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredBookings.map((b) => {
                const fin = getBookingFinancials(b);
                const isOverdue = b.status === 'ONGOING' && new Date() >= new Date(b.returnAt);

                return (
                  <div
                    key={b.id}
                    className={`bg-[#0e1525] border rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${
                      isOverdue
                        ? 'border-amber-500/50 bg-amber-500/[0.04]'
                        : stage === 'NEEDS_APPROVAL'
                        ? 'border-amber-500/30 hover:border-amber-400/50'
                        : 'border-slate-800/90 hover:border-slate-700'
                    }`}
                  >
                    {/* Card Top: Ref + Status + Total */}
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-extrabold text-blue-400">#{b.reference}</span>
                            <StatusBadge status={b.status} />
                          </div>
                          <h4 className="text-sm sm:text-base font-extrabold text-white mt-1 truncate">
                            {b.customerName}
                          </h4>
                          <a
                            href={`tel:${b.customerPhone}`}
                            className="inline-flex items-center gap-1 text-xs font-mono text-slate-400 hover:text-blue-400 mt-0.5"
                          >
                            <Phone className="w-3 h-3" /> {b.customerPhone}
                          </a>
                          {(b.pricingBreakdown as any)?.customerFacebook && (
                            <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 mt-0.5 ml-2">
                              <MessageSquare className="w-3 h-3 text-sky-400 shrink-0" />
                              <span className="truncate max-w-[180px]">FB: {(b.pricingBreakdown as any).customerFacebook}</span>
                            </p>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-base sm:text-lg font-extrabold text-white tabular-nums">
                            {formatPeso(fin.totalAmount)}
                          </p>
                          <p
                            className={`text-[11px] font-bold ${
                              fin.isBalancePaid ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {fin.isBalancePaid ? 'Paid in Full' : `Bal: ${formatPeso(fin.balanceDue)}`}
                          </p>
                        </div>
                      </div>

                      {/* Vehicle & Schedule */}
                      <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white flex items-center gap-1.5 truncate">
                            <Car className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                            <span className="truncate">{b.vehicle?.name || 'Vehicle'}</span>
                          </span>
                          <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                            {b.rentalType === 'WITH_DRIVER' ? 'With Driver' : 'Self-Drive'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-300 text-[11px]">
                          <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="truncate">
                            {formatDate(b.pickupAt, false)} → {formatDate(b.returnAt, false)}
                          </span>
                        </div>
                        <p className="text-[11px] text-teal-300 font-semibold truncate">
                          📍 Route: {(b.pricingBreakdown as any)?.exactRoute || b.deliveryAddress || b.destination?.name || 'Naga City'}
                        </p>
                      </div>

                      {/* Plain-English "What to do next" pill */}
                      <div className="flex items-center gap-2 text-[11px] font-semibold text-blue-300 bg-blue-500/10 border border-blue-500/20 rounded-xl px-3 py-2">
                        <Sparkles className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        <span>Next: {getNextStepHint(b)}</span>
                      </div>
                    </div>

                    {/* ONE Primary Action Button + Clean Secondary Buttons */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
                      {APPROVAL_STATUSES.includes(b.status) && (
                        <button
                          type="button"
                          onClick={() => onProcessBooking(b)}
                          className="w-full sm:w-auto sm:flex-1 inline-flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs py-2.5 px-4 rounded-xl transition-colors"
                        >
                          <span>Review Payment & Approve</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {b.status === 'CONFIRMED' && (
                        <button
                          type="button"
                          onClick={() => onOpenRelease(b)}
                          className="w-full sm:w-auto sm:flex-1 inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs py-2.5 px-4 rounded-xl transition-colors"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Release Car & Collect Balance</span>
                        </button>
                      )}

                      {b.status === 'ONGOING' && (
                        <button
                          type="button"
                          onClick={() => onOpenComplete(b)}
                          className={`w-full sm:w-auto sm:flex-1 inline-flex items-center justify-center gap-2 font-extrabold text-xs py-2.5 px-4 rounded-xl transition-colors ${
                            isOverdue
                              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Return Car & Refund ₱1,000</span>
                        </button>
                      )}

                      {ARCHIVE_STATUSES.includes(b.status) && (
                        <button
                          type="button"
                          onClick={() => onProcessBooking(b)}
                          className="w-full sm:w-auto sm:flex-1 inline-flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs py-2.5 px-4 rounded-xl transition-colors"
                        >
                          <span>View Summary</span>
                        </button>
                      )}

                      {!ARCHIVE_STATUSES.includes(b.status) && (
                        <button
                          type="button"
                          onClick={() => onProcessBooking(b)}
                          className="flex-1 sm:flex-none bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs py-2.5 px-3 rounded-xl transition-colors"
                          title="Open full booking details"
                        >
                          Details
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenDispatchGc(b)}
                        className="bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/25 p-2.5 rounded-xl transition-colors"
                        title="Copy for Driver / Partner GC"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteBooking(b.id, b.reference)}
                        className="bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-slate-700 p-2.5 rounded-xl transition-colors"
                        title="Delete booking"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
