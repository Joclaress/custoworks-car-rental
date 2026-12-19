import React, { useMemo, useState } from 'react';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isBefore,
  isSameDay,
  isSameMonth,
  isToday,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from 'date-fns';
import {
  Calendar as CalendarIcon,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  GanttChart,
  LayoutGrid,
  List,
  Plus,
  Wrench,
  XCircle,
} from 'lucide-react';
import { Vehicle } from '../../types';

interface AdminCalendarEvent {
  id?: string;
  start: string | Date;
  end: string | Date;
  state?: string;
  resourceId?: string;
  title?: string;
  extendedProps?: {
    type?: string;
    status?: string;
    state?: string;
    vehicleId?: string;
    vehicleName?: string;
    model?: string;
    plateNumber?: string;
    customerName?: string;
    reference?: string;
    reason?: string;
    bookingId?: string;
  };
}

interface AdminFleetCalendarProps {
  events: AdminCalendarEvent[];
  vehicles: Vehicle[];
  selectedVehicleId?: string;
  onSelectVehicleId?: (id: string) => void;
  onQuickBook?: (vehicleId: string, date: Date) => void;
  onOpenBookingById?: (bookingId: string) => void;
}

type ViewMode = 'TIMELINE' | 'DAY_LIST' | 'MONTH';

const INACTIVE_STATUSES = ['COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED'];

export const AdminFleetCalendar: React.FC<AdminFleetCalendarProps> = ({
  events,
  vehicles,
  selectedVehicleId = '',
  onSelectVehicleId,
  onQuickBook,
  onOpenBookingById,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('TIMELINE');
  const [timelineStart, setTimelineStart] = useState<Date>(() => startOfDay(new Date()));
  const [timelineDaysCount, setTimelineDaysCount] = useState<7 | 14>(7);
  const [currentMonth, setCurrentMonth] = useState<Date>(() => startOfMonth(new Date()));
  const [selectedDay, setSelectedDay] = useState<Date>(() => startOfDay(new Date()));
  const [mobileDayFilter, setMobileDayFilter] = useState<'ALL' | 'AVAILABLE' | 'ONGOING' | 'BOOKED'>('ALL');

  const visibleVehicles = useMemo(() => {
    if (selectedVehicleId) {
      return vehicles.filter((v) => v.id === selectedVehicleId);
    }
    return vehicles;
  }, [vehicles, selectedVehicleId]);

  const activeEvents = useMemo(() => {
    return events.filter((ev) => {
      const status = ev.extendedProps?.status;
      const state = ev.state || ev.extendedProps?.state;
      if (state === 'RETURNED' || (status && INACTIVE_STATUSES.includes(status))) return false;
      return true;
    });
  }, [events]);

  const getEventVehicleId = (ev: AdminCalendarEvent) => ev.resourceId || ev.extendedProps?.vehicleId || '';

  const isMaintenanceEvent = (ev: AdminCalendarEvent) =>
    ev.extendedProps?.type === 'BLOCK' ||
    (ev.state || ev.extendedProps?.state) === 'MAINTENANCE';

  // Find ALL active events for a specific vehicle on a specific calendar day, sorted chronologically
  const getVehicleDayEvents = (vehicle: Vehicle, day: Date) => {
    const dStart = startOfDay(day);
    return activeEvents
      .filter((ev) => {
        if (getEventVehicleId(ev) !== vehicle.id) return false;
        const s = startOfDay(new Date(ev.start));
        const e = startOfDay(new Date(ev.end));
        if (dStart >= s && dStart <= e) return true;
        if (isToday(day) && (ev.extendedProps?.status === 'ONGOING' || ev.state === 'ONGOING')) return true;
        return false;
      })
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
  };

  const getReturnUrgency = (ev: AdminCalendarEvent): 'OVERDUE' | 'DUE_SOON' | 'RETURNING_TODAY' | null => {
    if (isMaintenanceEvent(ev)) return null;
    const now = new Date();
    const endDt = new Date(ev.end);
    if (Number.isNaN(endDt.getTime())) return null;
    const msLeft = endDt.getTime() - now.getTime();
    if (isOngoingEvent(ev) && msLeft <= 0) return 'OVERDUE';
    if (msLeft > 0 && msLeft <= 4 * 3_600_000) return 'DUE_SOON';
    if (isToday(endDt)) return 'RETURNING_TODAY';
    return null;
  };

  const getTurnoverTimeLabel = (ev: AdminCalendarEvent, day: Date) => {
    if (isMaintenanceEvent(ev)) return 'Maint';
    const startDt = new Date(ev.start);
    const endDt = new Date(ev.end);
    if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) return null;
    const startsToday = isSameDay(startDt, day);
    const endsToday = isSameDay(endDt, day);
    const ongoing = isOngoingEvent(ev);

    if (isToday(day) && ongoing && endDt.getTime() <= Date.now()) {
      return `⚠ Overdue · ${format(endDt, 'h:mm a')}`;
    }
    if (startsToday && endsToday) return `${format(startDt, 'h:mm a')}–${format(endDt, 'h:mm a')}`;
    if (endsToday) return `↩ Ret ${format(endDt, 'h:mm a')}`;
    if (startsToday) return `${ongoing ? 'Out' : 'Pick'} ${format(startDt, 'h:mm a')}`;
    return `↩ ${format(endDt, 'MMM d, h:mm a')}`;
  };

  // All bookings returning today or currently overdue (for the top quick alert bar)
  const returningSoonAlerts = useMemo(() => {
    return activeEvents
      .filter((ev) => !isMaintenanceEvent(ev))
      .map((ev) => {
        const urgency = getReturnUrgency(ev);
        const vehicle = visibleVehicles.find((v) => v.id === getEventVehicleId(ev));
        return { ev, urgency, vehicle };
      })
      .filter((item) => item.urgency !== null && item.vehicle)
      .sort((a, b) => new Date(a.ev.end).getTime() - new Date(b.ev.end).getTime());
  }, [activeEvents, visibleVehicles]);

  const isOngoingEvent = (ev: AdminCalendarEvent) =>
    ev.extendedProps?.status === 'ONGOING' ||
    ev.state === 'ONGOING' ||
    ev.extendedProps?.state === 'ONGOING';

  // Summary for any single day across visible vehicles (preserves ALL back-to-back same-day bookings!)
  const getDaySummary = (day: Date) => {
    const unitStatuses = visibleVehicles.map((vehicle) => {
      const dayEvents = getVehicleDayEvents(vehicle, day);
      const bookingEvents = dayEvents.filter((ev) => !isMaintenanceEvent(ev));
      const maintEvents = dayEvents.filter(isMaintenanceEvent);
      const hasOngoing = bookingEvents.some(isOngoingEvent);
      const isPermMaint = vehicle.status === 'MAINTENANCE' || vehicle.status === 'UNAVAILABLE';

      if (hasOngoing) {
        return { vehicle, kind: 'ONGOING' as const, event: bookingEvents[0], events: dayEvents };
      }
      if (bookingEvents.length > 0) {
        return { vehicle, kind: 'BOOKED' as const, event: bookingEvents[0], events: dayEvents };
      }
      if (maintEvents.length > 0 || isPermMaint) {
        return { vehicle, kind: 'MAINTENANCE' as const, event: maintEvents[0], events: dayEvents };
      }
      return { vehicle, kind: 'AVAILABLE' as const, event: undefined, events: [] as AdminCalendarEvent[] };
    });

    const available = unitStatuses.filter((u) => u.kind === 'AVAILABLE');
    const ongoing = unitStatuses.filter((u) => u.kind === 'ONGOING');
    const booked = unitStatuses.filter((u) => u.kind === 'BOOKED');
    const maintenance = unitStatuses.filter((u) => u.kind === 'MAINTENANCE');

    // Flat per-booking lists so back-to-back turnovers (e.g. Return AM + Pickup PM) NEVER hide each other!
    const allDayBookings = visibleVehicles.flatMap((vehicle) =>
      getVehicleDayEvents(vehicle, day)
        .filter((ev) => !isMaintenanceEvent(ev))
        .map((event) => ({
          key: `${vehicle.id}-${event.id || event.extendedProps?.reference || event.start}`,
          vehicle,
          kind: isOngoingEvent(event) ? ('ONGOING' as const) : ('BOOKED' as const),
          event,
        }))
    );
    const ongoingBookings = allDayBookings.filter((b) => b.kind === 'ONGOING');
    const reservedBookings = allDayBookings.filter((b) => b.kind === 'BOOKED');

    return {
      unitStatuses,
      available,
      ongoing,
      booked,
      maintenance,
      allDayBookings,
      ongoingBookings,
      reservedBookings,
      total: unitStatuses.length,
    };
  };

  // Timeline days array
  const timelineDays = useMemo(
    () => Array.from({ length: timelineDaysCount }, (_, idx) => addDays(timelineStart, idx)),
    [timelineStart, timelineDaysCount]
  );

  // Month grid days array
  const monthDays = useMemo(() => {
    const mStart = startOfMonth(currentMonth);
    const mEnd = endOfMonth(mStart);
    const gridStart = startOfWeek(mStart);
    const gridEnd = endOfWeek(mEnd);
    const list: Date[] = [];
    let d = gridStart;
    while (d <= gridEnd) {
      list.push(d);
      d = addDays(d, 1);
    }
    return list;
  }, [currentMonth]);

  const selectedDaySummary = useMemo(() => getDaySummary(selectedDay), [selectedDay, visibleVehicles, activeEvents]);

  const getEventTone = (ev: AdminCalendarEvent) => {
    if (isMaintenanceEvent(ev)) {
      return {
        bar: 'bg-amber-500/20 border-amber-500/40 text-amber-200 hover:bg-amber-500/30',
        dot: 'bg-amber-400',
        badge: 'Maint',
      };
    }
    const status = ev.extendedProps?.status || ev.state || '';
    if (status === 'ONGOING') {
      return {
        bar: 'bg-purple-600/85 border-purple-400/70 text-white hover:bg-purple-500 shadow-sm shadow-purple-600/25',
        dot: 'bg-purple-400',
        badge: 'On the Road',
        isOngoing: true,
      };
    }
    if (status === 'CONFIRMED' || status === 'RESERVED') {
      return {
        bar: 'bg-rose-600/80 border-rose-400/50 text-white hover:bg-rose-500',
        dot: 'bg-rose-400',
        badge: 'Booked',
        isOngoing: false,
      };
    }
    return {
      bar: 'bg-sky-600/75 border-sky-400/50 text-white hover:bg-sky-500',
      dot: 'bg-sky-400',
      badge: 'Hold',
      isOngoing: false,
    };
  };

  const getEventLabel = (ev: AdminCalendarEvent) => {
    if (isMaintenanceEvent(ev)) {
      return ev.extendedProps?.reason || 'Maintenance';
    }
    return ev.extendedProps?.customerName || ev.title || 'Booked';
  };

  const openBookingFromEvent = (ev?: AdminCalendarEvent) => {
    if (!ev || isMaintenanceEvent(ev) || !onOpenBookingById) return;
    const rawId = ev.extendedProps?.bookingId || (ev.id && !String(ev.id).startsWith('block-') ? ev.id : '');
    if (rawId) onOpenBookingById(String(rawId).replace(/^booking-/, ''));
  };

  return (
    <div className="bg-[#0e1525] border border-slate-800/90 rounded-2xl overflow-hidden shadow-xl">
      {/* Top Toolbar: View Switcher + Filter + Date Navigation */}
      <div className="px-4 sm:px-5 py-4 bg-[#0b1220] border-b border-slate-800/90 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Toggle (Works on Mobile & Desktop) */}
          <div className="inline-flex items-center bg-slate-900 border border-slate-800 rounded-xl p-1 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setViewMode('TIMELINE')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'TIMELINE'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <GanttChart className="w-3.5 h-3.5 shrink-0" />
              <span>Timeline</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('DAY_LIST')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'DAY_LIST'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5 shrink-0" />
              <span>Day List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('MONTH')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'MONTH'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span>Month</span>
            </button>
          </div>

          {/* Vehicle Filter Dropdown */}
          {onSelectVehicleId && (
            <select
              value={selectedVehicleId}
              onChange={(e) => onSelectVehicleId(e.target.value)}
              className="w-full sm:w-auto bg-slate-900 border border-slate-700/90 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-blue-500 sm:max-w-[240px]"
            >
              <option value="">All Fleet Units ({vehicles.length})</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} {v.plateNumber ? `(${v.plateNumber})` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Date Range Navigation */}
        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2">
          {viewMode === 'TIMELINE' || viewMode === 'DAY_LIST' ? (
            <>
              <div className="inline-flex items-center bg-slate-900 border border-slate-800 rounded-xl p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setTimelineDaysCount(7)}
                  className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                    timelineDaysCount === 7 ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  7 Days
                </button>
                <button
                  type="button"
                  onClick={() => setTimelineDaysCount(14)}
                  className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                    timelineDaysCount === 14 ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  14 Days
                </button>
              </div>

              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTimelineStart((d) => subDays(d, timelineDaysCount))}
                  className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition-colors"
                  title="Previous days"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const today = startOfDay(new Date());
                    setTimelineStart(today);
                    setSelectedDay(today);
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-white transition-colors"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setTimelineStart((d) => addDays(d, timelineDaysCount))}
                  className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition-colors"
                  title="Next days"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition-colors"
                title="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-extrabold text-white min-w-[140px] text-center">
                {format(currentMonth, 'MMMM yyyy')}
              </span>
              <button
                type="button"
                onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition-colors"
                title="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const today = startOfDay(new Date());
                  setCurrentMonth(startOfMonth(today));
                  setSelectedDay(today);
                }}
                className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-white transition-colors ml-1"
              >
                Today
              </button>
            </div>
          )}
        </div>
      </div>

      {/* RETURNING TODAY / OVERDUE QUICK ALERT BANNER */}
      {returningSoonAlerts.length > 0 && (
        <div className="px-3.5 sm:px-5 py-2.5 bg-amber-500/10 border-b border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-amber-200 shrink-0">
            <Clock className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Returning Today / Due ({returningSoonAlerts.length}):
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {returningSoonAlerts.map(({ ev, urgency, vehicle }, idx) => (
              <button
                key={`${ev.id || idx}`}
                type="button"
                onClick={() => openBookingFromEvent(ev)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                  urgency === 'OVERDUE'
                    ? 'bg-rose-600/30 hover:bg-rose-600/45 border-rose-400/60 text-rose-100'
                    : urgency === 'DUE_SOON'
                    ? 'bg-amber-500/25 hover:bg-amber-500/35 border-amber-400/60 text-amber-100'
                    : 'bg-slate-900/90 hover:bg-slate-800 border-amber-500/35 text-amber-200'
                }`}
              >
                <span>
                  {urgency === 'OVERDUE' ? '⚠ Overdue' : urgency === 'DUE_SOON' ? '⏰ Due Soon' : '↩'}
                </span>
                <span className="text-white">{vehicle?.name}</span>
                <span className="opacity-80">({ev.extendedProps?.customerName || 'Client'})</span>
                <span className="font-mono text-amber-300">{format(new Date(ev.end), 'h:mm a')}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 1 & 2: FLEET TIMELINE GRID (MOBILE+DESKTOP) & DAY LIST VIEW  */}
      {/* ================================================================= */}
      {(viewMode === 'TIMELINE' || viewMode === 'DAY_LIST') && (
        <div className="space-y-0">
          {/* Range Label + Legend */}
          <div className="px-3.5 sm:px-5 py-2.5 bg-slate-950/50 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-slate-300 flex items-center gap-1.5">
              <CalendarIcon className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>
                {format(timelineDays[0], 'MMM d')} – {format(timelineDays[timelineDays.length - 1], 'MMM d, yyyy')}
              </span>
              <span className="text-slate-500 font-normal hidden sm:inline">
                · Tap any green Free cell to book that unit immediately
              </span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-[10px] sm:text-[11px] font-semibold text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-emerald-500/40 border border-emerald-400" /> Free
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-rose-500" /> Booked
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-purple-500" /> On Road
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-amber-500" /> Maint
              </span>
            </div>
          </div>

          {visibleVehicles.length === 0 ? (
            <div className="p-10 text-center text-slate-400 text-xs">No vehicles found.</div>
          ) : viewMode === 'DAY_LIST' ? (
            /* DAY LIST VIEW (1-THUMB MOBILE & DESKTOP CARDS) */
            <div className="p-3.5 sm:p-5 space-y-3.5">
                {/* Swipeable Day Selector Strip */}
                <div className="flex items-center gap-1.5 overflow-x-auto admin-scroll pb-1">
                  {timelineDays.map((day) => {
                    const today = isToday(day);
                    const isSel = isSameDay(day, selectedDay);
                    const summary = getDaySummary(day);
                    return (
                      <button
                        key={day.toISOString()}
                        type="button"
                        onClick={() => setSelectedDay(day)}
                        className={`shrink-0 min-w-[66px] rounded-xl border px-2 py-2 flex flex-col items-center gap-0.5 transition-all ${
                          isSel
                            ? 'bg-blue-600 border-blue-400 text-white shadow-md shadow-blue-600/25'
                            : today
                            ? 'bg-blue-500/15 border-blue-500/40 text-blue-200'
                            : 'bg-slate-900 border-slate-800 text-slate-300'
                        }`}
                      >
                        <span className="text-[10px] font-bold uppercase opacity-85">
                          {today ? 'Today' : format(day, 'EEE')}
                        </span>
                        <span className="text-sm font-black leading-none">{format(day, 'd')}</span>
                        <span
                          className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-full mt-0.5 ${
                            isSel
                              ? 'bg-white/20 text-white'
                              : summary.available.length > 0
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {summary.available.length}/{summary.total}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Day Header + Filter Pills */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p className="text-xs font-extrabold text-white">
                    {format(selectedDay, 'EEEE, MMM d')}
                  </p>
                  <div className="inline-flex items-center gap-1 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setMobileDayFilter('ALL')}
                      className={`px-2.5 py-1 rounded-lg border ${
                        mobileDayFilter === 'ALL'
                          ? 'bg-blue-600 text-white border-blue-500'
                          : 'bg-slate-900 text-slate-300 border-slate-800'
                      }`}
                    >
                      All ({selectedDaySummary.total})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileDayFilter('AVAILABLE')}
                      className={`px-2.5 py-1 rounded-lg border ${
                        mobileDayFilter === 'AVAILABLE'
                          ? 'bg-emerald-600 text-white border-emerald-500'
                          : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                      }`}
                    >
                      Free ({selectedDaySummary.available.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileDayFilter('ONGOING')}
                      className={`px-2.5 py-1 rounded-lg border ${
                        mobileDayFilter === 'ONGOING'
                          ? 'bg-purple-600 text-white border-purple-500'
                          : 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                      }`}
                    >
                      On Road ({selectedDaySummary.ongoing.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileDayFilter('BOOKED')}
                      className={`px-2.5 py-1 rounded-lg border ${
                        mobileDayFilter === 'BOOKED'
                          ? 'bg-rose-600 text-white border-rose-500'
                          : 'bg-rose-500/10 text-rose-300 border-rose-500/25'
                      }`}
                    >
                      Booked ({selectedDaySummary.booked.length + selectedDaySummary.maintenance.length})
                    </button>
                  </div>
                </div>

                {/* Full-Width Mobile Unit Cards for Selected Day */}
                <div className="space-y-2">
                  {selectedDaySummary.unitStatuses
                    .filter((u) => {
                      if (mobileDayFilter === 'AVAILABLE') return u.kind === 'AVAILABLE';
                      if (mobileDayFilter === 'ONGOING') return u.kind === 'ONGOING';
                      if (mobileDayFilter === 'BOOKED') return u.kind === 'BOOKED' || u.kind === 'MAINTENANCE';
                      return true;
                    })
                    .map(({ vehicle, kind, event, events: unitEvents }) => {
                      const isPast = isBefore(selectedDay, startOfDay(new Date()));
                      const bookingList = unitEvents.filter((ev) => !isMaintenanceEvent(ev));
                      return (
                        <div
                          key={vehicle.id}
                          className={`rounded-xl border p-3 flex flex-col gap-2 ${
                            kind === 'AVAILABLE'
                              ? 'bg-emerald-500/[0.06] border-emerald-500/25'
                              : kind === 'ONGOING'
                              ? 'bg-purple-500/[0.12] border-purple-500/40'
                              : kind === 'MAINTENANCE'
                              ? 'bg-amber-500/[0.08] border-amber-500/30'
                              : 'bg-rose-500/[0.08] border-rose-500/30'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-extrabold text-white truncate">{vehicle.name}</p>
                                {kind === 'ONGOING' && (
                                  <span className="shrink-0 inline-flex items-center gap-1 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-purple-500/30 text-purple-200 border border-purple-400/40">
                                    <span className="w-1.5 h-1.5 rounded-full bg-purple-300 animate-pulse" /> On Road
                                  </span>
                                )}
                                {bookingList.length > 1 && (
                                  <span className="shrink-0 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-amber-500/25 text-amber-200 border border-amber-400/40">
                                    {bookingList.length} Trips Today
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] font-mono text-slate-400">
                                {vehicle.plateNumber || 'No Plate'} · {vehicle.transmission}
                              </p>
                              {kind === 'MAINTENANCE' && (
                                <p className="text-[11px] font-semibold text-amber-200 mt-1 truncate">
                                  {event?.extendedProps?.reason || 'Maintenance'}
                                </p>
                              )}
                            </div>

                            {kind === 'AVAILABLE' ? (
                              <button
                                type="button"
                                disabled={isPast}
                                onClick={() => !isPast && onQuickBook && onQuickBook(vehicle.id, selectedDay)}
                                className="shrink-0 inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-extrabold text-xs px-3.5 py-2 rounded-xl"
                              >
                                <Plus className="w-3.5 h-3.5" /> Book
                              </button>
                            ) : kind === 'MAINTENANCE' ? (
                              <span className="shrink-0 text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                Maint
                              </span>
                            ) : null}
                          </div>

                          {/* Render ALL bookings on this unit for the selected day (supports back-to-back turnovers!) */}
                          {bookingList.length > 0 && (
                            <div className="space-y-1.5">
                              {bookingList.map((ev, idx) => {
                                const ongoing = isOngoingEvent(ev);
                                const timeHint = getTurnoverTimeLabel(ev, selectedDay);
                                return (
                                  <div
                                    key={`${vehicle.id}-${ev.id || idx}`}
                                    className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 ${
                                      ongoing
                                        ? 'bg-purple-500/20 border-purple-400/40'
                                        : 'bg-slate-950/60 border-rose-500/30'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <p className={`text-[11px] font-bold truncate ${ongoing ? 'text-purple-100' : 'text-rose-100'}`}>
                                        {ev.extendedProps?.customerName || (ongoing ? 'On the Road' : 'Booked')}
                                        {ev.extendedProps?.reference ? ` · #${ev.extendedProps.reference}` : ''}
                                      </p>
                                      {timeHint && (
                                        <p className="text-[10px] text-slate-300 font-semibold">{timeHint}</p>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => openBookingFromEvent(ev)}
                                      className={`shrink-0 font-bold text-[11px] px-3 py-1.5 rounded-lg border ${
                                        ongoing
                                          ? 'bg-purple-600 hover:bg-purple-500 text-white border-purple-400/50'
                                          : 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700'
                                      }`}
                                    >
                                      View
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
          ) : (
            /* FLEET TIMELINE GANTT MATRIX — WORKS ON BOTH MOBILE (SWIPEABLE) AND DESKTOP */
            <div>
              <div className="md:hidden px-3.5 py-1.5 bg-blue-500/10 border-b border-blue-500/20 text-[10px] font-bold text-blue-300 flex items-center justify-between">
                <span>Swipe dates left / right →</span>
                <button
                  type="button"
                  onClick={() => setViewMode('DAY_LIST')}
                  className="underline text-white"
                >
                  Switch to Day List
                </button>
              </div>
              <div className="overflow-x-auto admin-scroll">
                <table className="w-full border-collapse min-w-[660px] sm:min-w-[740px]">
                <thead>
                  <tr className="bg-[#0b1220] border-b border-slate-800">
                    <th className="sticky left-0 z-20 bg-[#0b1220] text-left px-2.5 sm:px-4 py-2.5 sm:py-3 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-slate-400 border-r border-slate-800 w-[132px] min-w-[126px] sm:w-[210px] sm:min-w-[190px]">
                      Unit ({visibleVehicles.length})
                    </th>
                    {timelineDays.map((day) => {
                      const today = isToday(day);
                      const isSel = isSameDay(day, selectedDay);
                      const summary = getDaySummary(day);
                      return (
                        <th
                          key={day.toISOString()}
                          onClick={() => setSelectedDay(day)}
                          className={`px-1.5 sm:px-2 py-2 sm:py-2.5 text-center border-r border-slate-800/60 cursor-pointer transition-colors min-w-[82px] sm:min-w-[92px] ${
                            today
                              ? 'bg-blue-600/15'
                              : isSel
                              ? 'bg-slate-800/70'
                              : 'hover:bg-slate-800/40'
                          }`}
                        >
                          <div className="flex flex-col items-center gap-0.5">
                            <span
                              className={`text-[10px] font-bold uppercase ${
                                today ? 'text-blue-400' : 'text-slate-400'
                              }`}
                            >
                              {today ? 'Today' : format(day, 'EEE')}
                            </span>
                            <span
                              className={`text-xs font-extrabold ${
                                today ? 'text-white' : 'text-slate-200'
                              }`}
                            >
                              {format(day, 'MMM d')}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                                summary.available.length > 0
                                  ? 'text-emerald-300 bg-emerald-500/15'
                                  : 'text-rose-300 bg-rose-500/15'
                              }`}
                            >
                              {summary.available.length}/{summary.total} free
                            </span>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {visibleVehicles.map((vehicle) => {
                    const isPermMaint = vehicle.status === 'MAINTENANCE' || vehicle.status === 'UNAVAILABLE';
                    return (
                      <tr key={vehicle.id} className="hover:bg-slate-900/40 transition-colors">
                        {/* Sticky Vehicle Column (Compact on Mobile, Spacious on Desktop) */}
                        <td className="sticky left-0 z-10 bg-[#0e1525] px-2.5 sm:px-4 py-2.5 sm:py-3 border-r border-slate-800 align-middle">
                          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                            <div className="hidden sm:flex w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 text-blue-400 items-center justify-center shrink-0">
                              <Car className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[11px] sm:text-xs font-extrabold text-white truncate max-w-[112px] sm:max-w-[140px]" title={vehicle.name}>
                                {vehicle.name}
                              </p>
                              <p className="text-[9px] sm:text-[10px] font-mono text-slate-400 truncate max-w-[112px] sm:max-w-[140px]">
                                {vehicle.plateNumber || 'No Plate'} · {vehicle.transmission}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Day Cells */}
                        {timelineDays.map((day) => {
                          const dayEvents = getVehicleDayEvents(vehicle, day);
                          const isPast = isBefore(day, startOfDay(new Date()));
                          const today = isToday(day);

                          if (dayEvents.length > 0) {
                            const isTurnover = dayEvents.length > 1;
                            return (
                              <td
                                key={day.toISOString()}
                                className={`p-1.5 border-r border-slate-800/60 align-middle ${
                                  today ? 'bg-blue-500/[0.05]' : ''
                                }`}
                              >
                                <div className="flex flex-col gap-1">
                                  {dayEvents.map((ev, evIdx) => {
                                    const tone = getEventTone(ev);
                                    const label = getEventLabel(ev);
                                    const timeHint = getTurnoverTimeLabel(ev, day);
                                    const isReturnDay = !isMaintenanceEvent(ev) && isSameDay(new Date(ev.end), day);
                                    const isOverdueToday =
                                      isToday(day) && isOngoingEvent(ev) && new Date(ev.end).getTime() <= Date.now();
                                    return (
                                      <button
                                        key={`${ev.id || ev.extendedProps?.reference || evIdx}`}
                                        type="button"
                                        onClick={() => {
                                          setSelectedDay(day);
                                          if (!isMaintenanceEvent(ev)) openBookingFromEvent(ev);
                                        }}
                                        title={`${label} (${format(new Date(ev.start), 'MMM d h:mm a')} → ${format(
                                          new Date(ev.end),
                                          'MMM d h:mm a'
                                        )})`}
                                        className={`w-full rounded-xl border px-2 ${
                                          isTurnover ? 'py-1' : 'py-1.5'
                                        } text-left transition-all flex flex-col gap-0.5 ${tone.bar} ${
                                          isOverdueToday
                                            ? 'ring-2 ring-amber-400'
                                            : isReturnDay
                                            ? 'ring-1 ring-amber-300/60'
                                            : ''
                                        }`}
                                      >
                                        <span className="text-[11px] font-extrabold truncate leading-tight">
                                          {label}
                                        </span>
                                        <span
                                          className={`text-[9px] font-bold truncate ${
                                            isOverdueToday || isReturnDay ? 'text-amber-200' : 'opacity-90'
                                          }`}
                                        >
                                          {timeHint || tone.badge}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </td>
                            );
                          }

                          if (isPermMaint) {
                            return (
                              <td
                                key={day.toISOString()}
                                className="p-1.5 border-r border-slate-800/60 align-middle"
                              >
                                <div className="w-full rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 px-2 py-2 text-center text-[10px] font-bold">
                                  Maint
                                </div>
                              </td>
                            );
                          }

                          return (
                            <td
                              key={day.toISOString()}
                              className={`p-1.5 border-r border-slate-800/60 align-middle ${
                                today ? 'bg-blue-500/[0.05]' : ''
                              }`}
                            >
                              <button
                                type="button"
                                disabled={isPast}
                                onClick={() => {
                                  setSelectedDay(day);
                                  if (!isPast && onQuickBook) onQuickBook(vehicle.id, day);
                                }}
                                title={
                                  isPast
                                    ? 'Past date'
                                    : `Click to book ${vehicle.name} on ${format(day, 'MMM d, yyyy')}`
                                }
                                className={`w-full rounded-xl border py-2.5 px-2 text-center transition-all group ${
                                  isPast
                                    ? 'border-slate-800/40 bg-slate-900/30 text-slate-600 cursor-not-allowed'
                                    : 'border-emerald-500/25 bg-emerald-500/[0.07] hover:bg-emerald-500/20 hover:border-emerald-400/60 text-emerald-300 cursor-pointer'
                                }`}
                              >
                                <span className="text-[11px] font-bold inline-flex items-center justify-center gap-1">
                                  {!isPast && <Plus className="w-3 h-3 opacity-60 group-hover:opacity-100" />}
                                  <span>{isPast ? '—' : 'Free'}</span>
                                </span>
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 2: CLEAN DARK MONTH VIEW + LIVE DAY INSPECTOR PANEL          */}
      {/* ================================================================= */}
      {viewMode === 'MONTH' && (
        <div className="grid grid-cols-1 xl:grid-cols-12">
          {/* Month Grid */}
          <div className="xl:col-span-8 border-b xl:border-b-0 xl:border-r border-slate-800/90">
            {/* Weekdays */}
            <div className="grid grid-cols-7 bg-[#0b1220] border-b border-slate-800 text-center text-[11px] font-bold text-slate-400 py-2">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            {/* Day Cells */}
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-800/70">
              {monthDays.map((day) => {
                const inMonth = isSameMonth(day, currentMonth);
                const today = isToday(day);
                const isSelected = isSameDay(day, selectedDay);
                const isPast = isBefore(day, startOfDay(new Date()));
                const summary = getDaySummary(day);

                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`min-h-[72px] sm:min-h-[104px] p-1.5 sm:p-2 text-left flex flex-col justify-between transition-all ${
                      !inMonth ? 'opacity-30 bg-slate-950/60' : isPast ? 'bg-slate-950/40' : 'bg-[#0e1525]'
                    } ${
                      isSelected
                        ? 'ring-2 ring-inset ring-blue-500 bg-blue-600/10'
                        : 'hover:bg-slate-800/50'
                    }`}
                  >
                    {/* Date Number + Availability Pill */}
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span
                        className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center ${
                          today
                            ? 'bg-blue-600 text-white'
                            : isSelected
                            ? 'bg-white text-slate-950'
                            : 'text-slate-200'
                        }`}
                      >
                        {format(day, 'd')}
                      </span>

                      {inMonth && summary.total > 0 && (
                        <span
                          className={`text-[9px] sm:text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
                            summary.available.length === summary.total
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : summary.available.length > 0
                              ? 'bg-blue-500/15 text-blue-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {summary.available.length}/{summary.total}
                        </span>
                      )}
                    </div>

                    {/* Desktop: Show up to 3 crisp booking/on-road pills WITH TIME */}
                    <div className="hidden sm:flex flex-col gap-1 w-full mt-1">
                      {summary.allDayBookings.slice(0, 3).map(({ key, vehicle, kind, event }) => {
                        const tLabel = getTurnoverTimeLabel(event, day);
                        return (
                          <div
                            key={key}
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border truncate ${
                              kind === 'ONGOING'
                                ? 'bg-purple-500/25 border-purple-400/40 text-purple-200'
                                : 'bg-rose-500/20 border-rose-500/30 text-rose-200'
                            }`}
                          >
                            {kind === 'ONGOING' ? '● ' : ''}
                            {event?.extendedProps?.customerName || (kind === 'ONGOING' ? 'On Road' : 'Booked')}
                            {tLabel ? ` · ${tLabel}` : ` · ${vehicle.model || vehicle.name}`}
                          </div>
                        );
                      })}
                      {summary.allDayBookings.length === 0 && summary.maintenance.length > 0 && (
                        <div className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-200 truncate">
                          {summary.maintenance.length} Maintenance
                        </div>
                      )}
                      {summary.allDayBookings.length > 3 && (
                        <span className="text-[9px] font-bold text-blue-400 pl-0.5">
                          +{summary.allDayBookings.length - 3} more active
                        </span>
                      )}
                    </div>

                    {/* Mobile: Compact color-coded dots */}
                    <div className="sm:hidden flex items-center justify-center gap-1 mt-1">
                      {summary.ongoing.length > 0 && <span className="w-2 h-2 rounded-full bg-purple-400" />}
                      {summary.booked.length > 0 && <span className="w-2 h-2 rounded-full bg-rose-400" />}
                      {summary.maintenance.length > 0 && <span className="w-2 h-2 rounded-full bg-amber-400" />}
                      {summary.available.length > 0 && <span className="w-2 h-2 rounded-full bg-emerald-400" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right / Bottom Day Inspector */}
          <div className="xl:col-span-4 bg-[#0b1220] p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-blue-400">
                    Selected Day Details
                  </p>
                  <h4 className="text-base font-extrabold text-white mt-0.5">
                    {format(selectedDay, 'EEEE, MMM d, yyyy')}
                  </h4>
                </div>
                <span
                  className={`text-xs font-extrabold px-2.5 py-1 rounded-full border shrink-0 ${
                    selectedDaySummary.available.length > 0
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  }`}
                >
                  {selectedDaySummary.available.length} of {selectedDaySummary.total} Free
                </span>
              </div>

              {/* On the Road Units on Selected Day */}
              {selectedDaySummary.ongoingBookings.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-400 animate-pulse" /> On the Road ({selectedDaySummary.ongoingBookings.length})
                  </p>
                  {selectedDaySummary.ongoingBookings.map(({ key, vehicle, event }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => openBookingFromEvent(event)}
                      className="w-full text-left bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/40 rounded-xl p-3 space-y-1 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-white truncate">{vehicle.name}</span>
                        <span className="text-[10px] font-mono text-purple-300 shrink-0">{vehicle.plateNumber}</span>
                      </div>
                      <p className="text-xs font-bold text-purple-200 truncate">
                        {event?.extendedProps?.customerName || 'Out on Road'}{' '}
                        {event?.extendedProps?.reference ? `· #${event.extendedProps.reference}` : ''}
                      </p>
                      {event?.start && event?.end && (
                        <p className="text-[11px] text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>
                            {format(new Date(event.start), 'MMM d, h:mm a')} →{' '}
                            {format(new Date(event.end), 'MMM d, h:mm a')}
                          </span>
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {/* Booked Units on Selected Day */}
              {selectedDaySummary.reservedBookings.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                    <XCircle className="w-3.5 h-3.5" /> Booked / Reserved ({selectedDaySummary.reservedBookings.length})
                  </p>
                  {selectedDaySummary.reservedBookings.map(({ key, vehicle, event }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => openBookingFromEvent(event)}
                      className="w-full text-left bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/30 rounded-xl p-3 space-y-1 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-white truncate">{vehicle.name}</span>
                        <span className="text-[10px] font-mono text-rose-300 shrink-0">{vehicle.plateNumber}</span>
                      </div>
                      <p className="text-xs font-bold text-rose-200 truncate">
                        {event?.extendedProps?.customerName || 'Reserved'}{' '}
                        {event?.extendedProps?.reference ? `· #${event.extendedProps.reference}` : ''}
                      </p>
                      {event?.start && event?.end && (
                        <p className="text-[11px] text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>
                            {format(new Date(event.start), 'MMM d, h:mm a')} →{' '}
                            {format(new Date(event.end), 'MMM d, h:mm a')}
                          </span>
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {/* Maintenance Units */}
              {selectedDaySummary.maintenance.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5" /> Maintenance ({selectedDaySummary.maintenance.length})
                  </p>
                  {selectedDaySummary.maintenance.map(({ vehicle, event }) => (
                    <div
                      key={vehicle.id}
                      className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-xs space-y-0.5"
                    >
                      <p className="font-extrabold text-white">{vehicle.name}</p>
                      <p className="text-[11px] text-amber-200/80">
                        {event?.extendedProps?.reason || 'Scheduled Maintenance'}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Available Units */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Available Units ({selectedDaySummary.available.length})
                </p>
                {selectedDaySummary.available.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-900/60 border border-slate-800 rounded-xl p-3">
                    All units are occupied on this date.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-[260px] overflow-y-auto admin-scroll pr-1">
                    {selectedDaySummary.available.map(({ vehicle }) => (
                      <div
                        key={vehicle.id}
                        className="bg-emerald-500/[0.06] border border-emerald-500/25 rounded-xl p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{vehicle.name}</p>
                          <p className="text-[10px] font-mono text-slate-400">{vehicle.plateNumber || 'Ready'}</p>
                        </div>
                        {onQuickBook && !isBefore(selectedDay, startOfDay(new Date())) && (
                          <button
                            type="button"
                            onClick={() => onQuickBook(vehicle.id, selectedDay)}
                            className="shrink-0 inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] px-3 py-1.5 rounded-lg transition-colors"
                          >
                            <Plus className="w-3 h-3" /> Book
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
