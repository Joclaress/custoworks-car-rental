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
  onDeleteMaintenanceBlock?: (blockId: string, label: string) => void;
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
  onDeleteMaintenanceBlock,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('TIMELINE');
  const [timelineStart, setTimelineStart] = useState<Date>(() => startOfDay(new Date()));
  const [timelineDaysCount, setTimelineDaysCount] = useState<7 | 14>(7);
  const [currentMonth, setCurrentMonth] = useState<Date>(() => startOfMonth(new Date()));
  const [selectedDay, setSelectedDay] = useState<Date>(() => startOfDay(new Date()));
  const [mobileDayFilter, setMobileDayFilter] = useState<'ALL' | 'AVAILABLE' | 'ONGOING' | 'BOOKED'>('ALL');
  const [selectedModelFilter, setSelectedModelFilter] = useState<string>('ALL');
  const [showFreeOnly, setShowFreeOnly] = useState<boolean>(false);

  const getModelGroupLabel = (v: Vehicle) => {
    const raw = (v.model || v.name || 'Other').replace(/\s*\(Unit\s*#?\d+\)\s*$/i, '').trim();
    const low = raw.toLowerCase();
    if (low.includes('mirage')) return 'Mirage G4';
    if (low.includes('vios')) return 'Vios 2025';
    if (low.includes('xpander')) return 'Xpander';
    if (low.includes('innova')) return 'Innova';
    if (low.includes('nv350') || low.includes('urvan')) return 'NV350 Van';
    return raw;
  };

  // Compact, zero-truncation display label so Unit #1/#2/#3/#4 are ALWAYS clearly readable
  const formatShortUnitName = (v: Vehicle) => {
    const group = getModelGroupLabel(v);
    const siblings = vehicles.filter((other) => getModelGroupLabel(other) === group);
    const match = (v.name || '').match(/unit\s*#?\s*(\d+)/i);
    if (match) return `${group} · Unit #${match[1]}`;
    if (siblings.length > 1) return `${group} · Unit #1`;
    return `${group} ${v.transmission || ''}`.trim();
  };

  const baseVehicles = useMemo(() => {
    let list = vehicles;
    if (selectedVehicleId) {
      list = list.filter((v) => v.id === selectedVehicleId);
    }
    if (selectedModelFilter !== 'ALL') {
      list = list.filter((v) => getModelGroupLabel(v) === selectedModelFilter);
    }
    return list;
  }, [vehicles, selectedVehicleId, selectedModelFilter]);

  const activeEvents = useMemo(() => {
    return events.filter((ev) => {
      const status = ev.extendedProps?.status;
      const state = ev.state || ev.extendedProps?.state;
      if (state === 'RETURNED' || (status && INACTIVE_STATUSES.includes(status))) return false;
      return true;
    });
  }, [events]);

  const completedEvents = useMemo(() => {
    return events.filter((ev) => {
      const status = ev.extendedProps?.status;
      const state = ev.state || ev.extendedProps?.state;
      return status === 'COMPLETED' || state === 'RETURNED';
    });
  }, [events]);

  const getEventVehicleId = (ev: AdminCalendarEvent) => ev.resourceId || ev.extendedProps?.vehicleId || '';

  const isMaintenanceEvent = (ev: AdminCalendarEvent) =>
    ev.extendedProps?.type === 'BLOCK' ||
    (ev.state || ev.extendedProps?.state) === 'MAINTENANCE';

  const isOngoingEvent = (ev: AdminCalendarEvent) =>
    ev.extendedProps?.status === 'ONGOING' ||
    ev.state === 'ONGOING' ||
    ev.extendedProps?.state === 'ONGOING';

  const isCompletedEvent = (ev: AdminCalendarEvent) =>
    ev.extendedProps?.status === 'COMPLETED' ||
    ev.state === 'RETURNED' ||
    ev.extendedProps?.state === 'RETURNED';

  const isPendingApprovalEvent = (ev: AdminCalendarEvent) => {
    const status = ev.extendedProps?.status || ev.state || '';
    return [
      'DRAFT',
      'PENDING',
      'PENDING_PAYMENT',
      'PAYMENT_VERIFICATION',
      'PENDING_REQUIREMENTS',
      'REQUIREMENTS_REVIEW',
    ].includes(status);
  };

  // Completed ("Returned") events on a day — displayed in Teal without blocking availability!
  const getVehicleDayCompletedEvents = (vehicle: Vehicle, day: Date) => {
    const dStart = startOfDay(day);
    return completedEvents
      .filter((ev) => {
        if (getEventVehicleId(ev) !== vehicle.id) return false;
        const s = startOfDay(new Date(ev.start));
        const e = startOfDay(new Date(ev.end));
        return dStart >= s && dStart <= e;
      })
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
  };

  // Find ALL active events for a specific vehicle on a specific calendar day, sorted chronologically.
  // Deduplicates overlapping maintenance blocks so a car never shows stacked duplicate "Scheduled Maintenance" bars.
  const getVehicleDayEvents = (vehicle: Vehicle, day: Date) => {
    const dStart = startOfDay(day);
    const matched = activeEvents
      .filter((ev) => {
        if (getEventVehicleId(ev) !== vehicle.id) return false;
        const s = startOfDay(new Date(ev.start));
        const e = startOfDay(new Date(ev.end));
        if (dStart >= s && dStart <= e) return true;
        if (isToday(day) && (ev.extendedProps?.status === 'ONGOING' || ev.state === 'ONGOING')) return true;
        return false;
      })
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

    const bookings = matched.filter((ev) => !isMaintenanceEvent(ev));
    const maints = matched.filter(isMaintenanceEvent);
    if (bookings.length > 0) return bookings;
    return maints.length > 0 ? [maints[0]] : [];
  };

  // Answers in 1 glance: "Free Now?" or "Free Dec 26, 9:00 AM?" for every single vehicle!
  const getVehicleNextFreeBadge = (vehicle: Vehicle) => {
    if (vehicle.status === 'MAINTENANCE' || vehicle.status === 'UNAVAILABLE') {
      return { tone: 'amber' as const, text: 'In Maintenance' };
    }
    const now = new Date();
    const vehEvents = activeEvents
      .filter((ev) => getEventVehicleId(ev) === vehicle.id)
      .map((ev) => ({
        ev,
        start: new Date(ev.start),
        end: new Date(ev.end),
      }))
      .filter((x) => !Number.isNaN(x.start.getTime()) && !Number.isNaN(x.end.getTime()) && x.end.getTime() > now.getTime())
      .sort((a, b) => a.start.getTime() - b.start.getTime());

    // Check if currently busy (any event whose start <= now < end)
    let cursor = now;
    let busyNow = false;
    let busyKind: 'ONGOING' | 'MAINTENANCE' | 'BOOKED' = 'BOOKED';

    for (const item of vehEvents) {
      if (item.start.getTime() <= cursor.getTime() + 60 * 60_000) {
        if (!busyNow) {
          busyNow = true;
          busyKind = isOngoingEvent(item.ev)
            ? 'ONGOING'
            : isMaintenanceEvent(item.ev)
            ? 'MAINTENANCE'
            : 'BOOKED';
        }
        if (item.end.getTime() > cursor.getTime()) {
          cursor = item.end;
        }
      } else {
        break;
      }
    }

    if (!busyNow) {
      const nextEv = vehEvents[0];
      if (!nextEv) return { tone: 'emerald' as const, text: 'Free Now' };
      const sameDay = isSameDay(nextEv.start, now);
      return {
        tone: 'emerald' as const,
        text: sameDay
          ? `Free until ${format(nextEv.start, 'h:mm a')}`
          : `Free until ${format(nextEv.start, 'MMM d')}`,
      };
    }

    const freeWhen = isToday(cursor)
      ? `Free today ${format(cursor, 'h:mm a')}`
      : `Free ${format(cursor, 'MMM d, h:mm a')}`;
    if (busyKind === 'ONGOING') return { tone: 'purple' as const, text: `On Road · ${freeWhen}` };
    if (busyKind === 'MAINTENANCE') return { tone: 'amber' as const, text: `Maint · Free ${format(cursor, 'MMM d')}` };
    return { tone: 'rose' as const, text: freeWhen };
  };

  // Filter rows when "Free Only" toggle is active (checks selectedDay availability including return-day availability)
  const visibleVehicles = useMemo(() => {
    if (!showFreeOnly) return baseVehicles;
    return baseVehicles.filter((v) => {
      if (v.status === 'MAINTENANCE' || v.status === 'UNAVAILABLE') return false;
      const dayEvs = getVehicleDayEvents(v, selectedDay);
      if (dayEvs.length === 0) return true;
      // Also consider a unit free later that day if its last event ends on selectedDay (and isn't maintenance)
      const lastEv = dayEvs[dayEvs.length - 1];
      return !isMaintenanceEvent(lastEv) && isSameDay(new Date(lastEv.end), selectedDay);
    });
  }, [baseVehicles, showFreeOnly, selectedDay, activeEvents]);

  // Model-grouped availability summary for the selected date ("What's Available on [selectedDay]?")
  const selectedDayModelSummary = useMemo(() => {
    const groups = Array.from(new Set(vehicles.map(getModelGroupLabel)));
    return groups.map((group) => {
      const units = vehicles.filter((v) => getModelGroupLabel(v) === group);
      let freeAllDay = 0;
      let freeAfterReturn = 0;
      let nextFreeHint: string | null = null;

      units.forEach((v) => {
        if (v.status === 'MAINTENANCE' || v.status === 'UNAVAILABLE') return;
        const dayEvs = getVehicleDayEvents(v, selectedDay);
        if (dayEvs.length === 0) {
          freeAllDay++;
        } else {
          const lastEv = dayEvs[dayEvs.length - 1];
          if (!isMaintenanceEvent(lastEv) && isSameDay(new Date(lastEv.end), selectedDay)) {
            freeAfterReturn++;
          }
        }
      });

      if (freeAllDay === 0 && freeAfterReturn === 0) {
        // Find earliest next free across units of this model
        const badges = units.map((v) => getVehicleNextFreeBadge(v));
        const firstFreeText = badges.find((b) => b.text.includes('Free'))?.text;
        nextFreeHint = firstFreeText || 'Full';
      }

      return {
        group,
        total: units.length,
        freeAllDay,
        freeAfterReturn,
        nextFreeHint,
      };
    });
  }, [vehicles, selectedDay, activeEvents]);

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

  const getEventTone = (ev: AdminCalendarEvent, day?: Date) => {
    if (isMaintenanceEvent(ev)) {
      return {
        key: 'MAINTENANCE' as const,
        bar: 'bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/30',
        pill: 'bg-amber-500/20 border-amber-400/40 text-amber-200',
        card: 'bg-amber-500/10 border-amber-500/35 hover:bg-amber-500/20',
        dot: 'bg-amber-400',
        badge: 'Maint',
        timeText: 'text-amber-200',
        isOngoing: false,
      };
    }

    if (isCompletedEvent(ev)) {
      return {
        key: 'RETURNED' as const,
        bar: 'bg-teal-600/30 border-teal-400/55 text-teal-100 hover:bg-teal-600/45',
        pill: 'bg-teal-500/20 border-teal-400/45 text-teal-200',
        card: 'bg-teal-500/10 border-teal-500/35 hover:bg-teal-500/20',
        dot: 'bg-teal-400',
        badge: '✓ Returned',
        timeText: 'text-teal-200',
        isOngoing: false,
      };
    }

    const nowMs = Date.now();
    const evEnd = new Date(ev.end);
    const isReturnOnThisDay = Boolean(day && !Number.isNaN(evEnd.getTime()) && isSameDay(evEnd, day));
    const isOverdueNow = isOngoingEvent(ev) && !Number.isNaN(evEnd.getTime()) && evEnd.getTime() <= nowMs;

    // 1. Overdue Ongoing Return -> Vivid Red alert
    if (isOverdueNow && (!day || isToday(day) || isReturnOnThisDay)) {
      return {
        key: 'OVERDUE' as const,
        bar: 'bg-rose-600 border-rose-300 text-white hover:bg-rose-500 shadow-sm shadow-rose-600/30 ring-1 ring-rose-300/70',
        pill: 'bg-rose-500/30 border-rose-400/60 text-rose-100',
        card: 'bg-rose-500/20 border-rose-400/50 hover:bg-rose-500/25',
        dot: 'bg-rose-500',
        badge: '⚠ Overdue Return',
        timeText: 'text-rose-100',
        isOngoing: true,
      };
    }

    // 2. Return Day (any active booking returning on this date!) -> Distinct Orange
    if (isReturnOnThisDay) {
      return {
        key: 'RETURNING' as const,
        bar: 'bg-orange-500/90 border-orange-300/80 text-white hover:bg-orange-400 shadow-sm shadow-orange-500/25',
        pill: 'bg-orange-500/25 border-orange-400/50 text-orange-100',
        card: 'bg-orange-500/15 border-orange-400/45 hover:bg-orange-500/25',
        dot: 'bg-orange-400',
        badge: 'Return Day',
        timeText: 'text-orange-100',
        isOngoing: isOngoingEvent(ev),
      };
    }

    // 3. Ongoing / Out on the Road -> Distinct Purple
    if (isOngoingEvent(ev)) {
      return {
        key: 'ONGOING' as const,
        bar: 'bg-purple-600/90 border-purple-400/75 text-white hover:bg-purple-500 shadow-sm shadow-purple-600/25',
        pill: 'bg-purple-500/25 border-purple-400/45 text-purple-100',
        card: 'bg-purple-500/15 border-purple-400/45 hover:bg-purple-500/25',
        dot: 'bg-purple-400',
        badge: 'Ongoing · On Road',
        timeText: 'text-purple-100',
        isOngoing: true,
      };
    }

    // 4. Pending Approval / Hold -> Distinct Pink/Fuchsia
    if (isPendingApprovalEvent(ev)) {
      return {
        key: 'PENDING' as const,
        bar: 'bg-pink-600/85 border-pink-400/70 text-white hover:bg-pink-500 shadow-sm shadow-pink-600/20',
        pill: 'bg-pink-500/25 border-pink-400/45 text-pink-100',
        card: 'bg-pink-500/15 border-pink-400/40 hover:bg-pink-500/25',
        dot: 'bg-pink-400',
        badge: 'Pending Approval',
        timeText: 'text-pink-100',
        isOngoing: false,
      };
    }

    // 5. Confirmed Booked / Pick-up -> Crisp Blue
    return {
      key: 'BOOKED' as const,
      bar: 'bg-blue-600/90 border-blue-400/70 text-white hover:bg-blue-500 shadow-sm shadow-blue-600/25',
      pill: 'bg-blue-500/25 border-blue-400/45 text-blue-100',
      card: 'bg-blue-500/15 border-blue-400/40 hover:bg-blue-500/25',
      dot: 'bg-blue-400',
      badge: 'Booked',
      timeText: 'text-blue-100',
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
    if (!ev) return;
    if (isMaintenanceEvent(ev)) {
      const rawBlockId = (ev as any).blockId || (ev.id && String(ev.id).startsWith('block-') ? String(ev.id).replace(/^block-/, '') : '');
      if (rawBlockId && onDeleteMaintenanceBlock) {
        onDeleteMaintenanceBlock(rawBlockId, `${ev.extendedProps?.vehicleName || 'Unit'} — ${ev.extendedProps?.reason || 'Maintenance'}`);
      }
      return;
    }
    if (!onOpenBookingById) return;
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

          {/* Free Only Quick Filter Toggle */}
          <button
            type="button"
            onClick={() => setShowFreeOnly((v) => !v)}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold border transition-all ${
              showFreeOnly
                ? 'bg-emerald-600 text-white border-emerald-400 shadow-sm shadow-emerald-600/25'
                : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{showFreeOnly ? 'Showing Free Only ✓' : 'Show Free Only'}</span>
          </button>

          {/* Vehicle Filter Dropdown */}
          {onSelectVehicleId && (
            <select
              value={selectedVehicleId}
              onChange={(e) => {
                onSelectVehicleId(e.target.value);
                if (e.target.value) setSelectedModelFilter('ALL');
              }}
              className="w-full sm:w-auto bg-slate-900 border border-slate-700/90 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-blue-500 sm:max-w-[220px]"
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

      {/* INSTANT "WHAT'S AVAILABLE ON [SELECTED DAY]" MODEL SUMMARY BAR */}
      <div className="px-3.5 sm:px-5 py-3 bg-[#090f1d] border-b border-slate-800/90 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-white">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Available on {isToday(selectedDay) ? `Today (${format(selectedDay, 'MMM d')})` : format(selectedDay, 'EEE, MMM d')}:
            </span>
            <span className="text-[11px] text-slate-400 hidden sm:inline">
              Tap any date column below to check another day, or tap a car model to filter
            </span>
          </div>
          {selectedModelFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedModelFilter('ALL')}
              className="text-[11px] font-bold text-blue-400 hover:underline"
            >
              Show All Models ✕
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto admin-scroll pb-0.5">
          {selectedDayModelSummary.map((m) => {
            const active = selectedModelFilter === m.group;
            const hasFree = m.freeAllDay > 0 || m.freeAfterReturn > 0;
            return (
              <button
                key={m.group}
                type="button"
                onClick={() => setSelectedModelFilter(active ? 'ALL' : m.group)}
                className={`shrink-0 rounded-xl border px-3 py-2 text-left transition-all flex items-center gap-2.5 ${
                  active
                    ? 'bg-blue-600/25 border-blue-400 ring-1 ring-blue-400/40'
                    : hasFree
                    ? 'bg-emerald-500/[0.07] border-emerald-500/30 hover:border-emerald-400/60'
                    : 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div>
                  <p className="text-[11px] font-extrabold text-white leading-tight">{m.group}</p>
                  <p
                    className={`text-[10px] font-bold mt-0.5 ${
                      m.freeAllDay > 0
                        ? 'text-emerald-300'
                        : m.freeAfterReturn > 0
                        ? 'text-amber-300'
                        : 'text-slate-400'
                    }`}
                  >
                    {m.freeAllDay > 0
                      ? `${m.freeAllDay}/${m.total} Free${m.freeAfterReturn > 0 ? ` (+${m.freeAfterReturn} after ret)` : ''}`
                      : m.freeAfterReturn > 0
                      ? `${m.freeAfterReturn} Free after return`
                      : m.nextFreeHint}
                  </p>
                </div>
              </button>
            );
          })}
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
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[10px] sm:text-[11px] font-semibold text-slate-300">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-emerald-500/40 border border-emerald-400" /> Free
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-blue-500" /> Booked
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-purple-500" /> Ongoing
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-orange-500" /> Return Day
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-teal-400" /> Returned
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-pink-500" /> Pending
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-rose-500" /> Overdue
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-amber-400" /> Maint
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
                          ? 'bg-blue-600 text-white border-blue-400'
                          : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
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
                      const completedList = getVehicleDayCompletedEvents(vehicle, selectedDay);
                      const hasReturnToday = bookingList.some((ev) => isSameDay(new Date(ev.end), selectedDay));
                      return (
                        <div
                          key={vehicle.id}
                          className={`rounded-xl border p-3 flex flex-col gap-2 ${
                            kind === 'AVAILABLE'
                              ? 'bg-emerald-500/[0.06] border-emerald-500/25'
                              : hasReturnToday
                              ? 'bg-orange-500/[0.12] border-orange-400/45'
                              : kind === 'ONGOING'
                              ? 'bg-purple-500/[0.12] border-purple-500/40'
                              : kind === 'MAINTENANCE'
                              ? 'bg-amber-500/[0.08] border-amber-500/30'
                              : 'bg-blue-500/[0.10] border-blue-500/35'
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
                                const tone = getEventTone(ev, selectedDay);
                                const timeHint = getTurnoverTimeLabel(ev, selectedDay);
                                return (
                                  <div
                                    key={`${vehicle.id}-${ev.id || idx}`}
                                    className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 ${tone.card}`}
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className={`w-2 h-2 rounded-full shrink-0 ${tone.dot}`} />
                                        <p className="text-[11px] font-bold text-white truncate">
                                          {ev.extendedProps?.customerName || tone.badge}
                                          {ev.extendedProps?.reference ? ` · #${ev.extendedProps.reference}` : ''}
                                        </p>
                                        <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full border ${tone.pill}`}>
                                          {tone.badge}
                                        </span>
                                      </div>
                                      {timeHint && (
                                        <p className={`text-[10px] font-semibold mt-0.5 ${tone.timeText}`}>{timeHint}</p>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => openBookingFromEvent(ev)}
                                      className="shrink-0 font-bold text-[11px] px-3 py-1.5 rounded-lg border bg-slate-900/90 hover:bg-slate-800 text-white border-slate-700"
                                    >
                                      View
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Show Completed / Returned bookings in Teal (doesn't block booking!) */}
                          {completedList.length > 0 && (
                            <div className="space-y-1.5">
                              {completedList.map((ev, idx) => (
                                <div
                                  key={`${vehicle.id}-done-${ev.id || idx}`}
                                  className="rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 bg-teal-500/15 border-teal-400/40"
                                >
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-bold text-teal-100 truncate">
                                      ✓ Returned · {ev.extendedProps?.customerName || 'Client'}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => openBookingFromEvent(ev)}
                                    className="shrink-0 font-bold text-[10px] px-2.5 py-1 rounded-lg bg-teal-600/40 hover:bg-teal-600/60 text-teal-100 border border-teal-400/40"
                                  >
                                    Record
                                  </button>
                                </div>
                              ))}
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
                    const nextFree = getVehicleNextFreeBadge(vehicle);
                    const shortName = formatShortUnitName(vehicle);
                    return (
                      <tr key={vehicle.id} className="hover:bg-slate-900/40 transition-colors">
                        {/* Sticky Vehicle Column: Clear Unit # + Instant "Next Free" Answer */}
                        <td className="sticky left-0 z-10 bg-[#0e1525] px-2.5 sm:px-3.5 py-2.5 sm:py-3 border-r border-slate-800 align-middle">
                          <div className="flex items-start gap-2 min-w-0">
                            <div
                              className={`hidden sm:flex w-8 h-8 rounded-lg border items-center justify-center shrink-0 mt-0.5 ${
                                nextFree.tone === 'emerald'
                                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                                  : nextFree.tone === 'purple'
                                  ? 'bg-purple-500/15 border-purple-500/30 text-purple-400'
                                  : nextFree.tone === 'amber'
                                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                                  : 'bg-blue-500/15 border-blue-500/30 text-blue-400'
                              }`}
                            >
                              <Car className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-[11px] sm:text-xs font-extrabold text-white truncate max-w-[116px] sm:max-w-[160px]" title={vehicle.name}>
                                {shortName}
                              </p>
                              <p className="text-[9px] sm:text-[10px] font-mono text-slate-400 truncate max-w-[116px] sm:max-w-[160px]">
                                {vehicle.plateNumber || 'No Plate'}
                              </p>
                              <span
                                className={`inline-block text-[9px] sm:text-[10px] font-extrabold px-1.5 py-0.5 rounded-md truncate max-w-[116px] sm:max-w-[162px] ${
                                  nextFree.tone === 'emerald'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : nextFree.tone === 'purple'
                                    ? 'bg-purple-500/20 text-purple-200'
                                    : nextFree.tone === 'amber'
                                    ? 'bg-amber-500/15 text-amber-300'
                                    : 'bg-blue-500/20 text-blue-200'
                                }`}
                              >
                                {nextFree.text}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Day Cells */}
                        {timelineDays.map((day) => {
                          const dayEvents = getVehicleDayEvents(vehicle, day);
                          const completedOnDay = getVehicleDayCompletedEvents(vehicle, day);
                          const isPast = isBefore(day, startOfDay(new Date()));
                          const today = isToday(day);

                          if (dayEvents.length > 0) {
                            const isTurnover = dayEvents.length > 1;
                            const lastEv = dayEvents[dayEvents.length - 1];
                            const lastEvEnd = new Date(lastEv.end);
                            // Show "+ Free after <return time>" when a booking returns on this day and nothing follows yet
                            const canBookAfterReturn =
                              !isPast &&
                              !isPermMaint &&
                              !isMaintenanceEvent(lastEv) &&
                              isSameDay(lastEvEnd, day) &&
                              lastEvEnd.getHours() < 21;
                            return (
                              <td
                                key={day.toISOString()}
                                className={`p-1.5 border-r border-slate-800/60 align-middle ${
                                  today ? 'bg-blue-500/[0.05]' : ''
                                }`}
                              >
                                <div className="flex flex-col gap-1">
                                  {dayEvents.map((ev, evIdx) => {
                                    const tone = getEventTone(ev, day);
                                    const label = getEventLabel(ev);
                                    const timeHint = getTurnoverTimeLabel(ev, day);
                                    return (
                                      <button
                                        key={`${ev.id || ev.extendedProps?.reference || evIdx}`}
                                        type="button"
                                        onClick={() => {
                                          setSelectedDay(day);
                                          openBookingFromEvent(ev);
                                        }}
                                        title={`${label} [${tone.badge}] (${format(new Date(ev.start), 'MMM d h:mm a')} → ${format(
                                          new Date(ev.end),
                                          'MMM d h:mm a'
                                        )})`}
                                        className={`w-full rounded-xl border px-2 ${
                                          isTurnover || canBookAfterReturn ? 'py-1' : 'py-1.5'
                                        } text-left transition-all flex flex-col gap-0.5 ${tone.bar}`}
                                      >
                                        <span className="text-[11px] font-extrabold truncate leading-tight">
                                          {label}
                                        </span>
                                        <span className={`text-[9px] font-bold truncate ${tone.timeText}`}>
                                          {timeHint || tone.badge}
                                        </span>
                                      </button>
                                    );
                                  })}

                                  {canBookAfterReturn && onQuickBook && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedDay(day);
                                        onQuickBook(vehicle.id, lastEvEnd);
                                      }}
                                      title={`Book ${shortName} starting after return at ${format(lastEvEnd, 'h:mm a')}`}
                                      className="w-full rounded-lg border border-dashed border-emerald-500/45 bg-emerald-500/[0.08] hover:bg-emerald-500/20 text-emerald-300 px-1.5 py-1 text-[9px] font-extrabold text-center transition-colors truncate"
                                    >
                                      + Free after {format(lastEvEnd, 'h:mm a')}
                                    </button>
                                  )}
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
                              <div className="flex flex-col gap-1">
                                {completedOnDay.slice(0, 1).map((ev, idx) => {
                                  const tone = getEventTone(ev, day);
                                  const label = getEventLabel(ev);
                                  return (
                                    <button
                                      key={`done-${ev.id || idx}`}
                                      type="button"
                                      onClick={() => {
                                        setSelectedDay(day);
                                        openBookingFromEvent(ev);
                                      }}
                                      title={`Returned / Completed: ${label}`}
                                      className={`w-full rounded-xl border px-2 py-1 text-left transition-all flex flex-col gap-0.5 ${tone.bar}`}
                                    >
                                      <span className="text-[10px] font-extrabold truncate leading-tight">
                                        {label}
                                      </span>
                                      <span className="text-[9px] font-bold text-teal-200 truncate">
                                        ✓ Returned
                                      </span>
                                    </button>
                                  );
                                })}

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
                                  className={`w-full rounded-xl border ${
                                    completedOnDay.length > 0 ? 'py-1' : 'py-2.5'
                                  } px-2 text-center transition-all group ${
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
                              </div>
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
                    {/* Date Number + Availability Pill (stacked cleanly on narrow phones so cells never collide) */}
                    <div className="flex flex-col sm:flex-row items-center sm:justify-between gap-1 w-full">
                      <span
                        className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 ${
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
                          className={`text-[9px] sm:text-[10px] font-extrabold px-1 sm:px-1.5 py-0.5 rounded-full leading-none tabular-nums ${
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

                    {/* Desktop: Show up to 3 crisp color-coded pills (Blue=Booked, Purple=Ongoing, Orange=Return, Pink=Pending, Red=Overdue) */}
                    <div className="hidden sm:flex flex-col gap-1 w-full mt-1">
                      {summary.allDayBookings.slice(0, 3).map(({ key, vehicle, kind, event }) => {
                        const tone = getEventTone(event, day);
                        const tLabel = getTurnoverTimeLabel(event, day);
                        return (
                          <div
                            key={key}
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border truncate ${tone.pill}`}
                          >
                            {kind === 'ONGOING' ? '● ' : ''}
                            {event?.extendedProps?.customerName || tone.badge}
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
                      {summary.allDayBookings.some((b) => isSameDay(new Date(b.event.end), day)) && (
                        <span className="w-2 h-2 rounded-full bg-orange-400" />
                      )}
                      {summary.booked.length > 0 && <span className="w-2 h-2 rounded-full bg-blue-400" />}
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

              {/* Booked / Returning Units on Selected Day */}
              {selectedDaySummary.reservedBookings.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                    <CalendarIcon className="w-3.5 h-3.5" /> Booked & Returning ({selectedDaySummary.reservedBookings.length})
                  </p>
                  {selectedDaySummary.reservedBookings.map(({ key, vehicle, event }) => {
                    const tone = getEventTone(event, selectedDay);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => openBookingFromEvent(event)}
                        className={`w-full text-left border rounded-xl p-3 space-y-1 transition-colors ${tone.card}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-white truncate">{vehicle.name}</span>
                          <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full border shrink-0 ${tone.pill}`}>
                            {tone.badge}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-100 truncate">
                          {event?.extendedProps?.customerName || 'Reserved'}{' '}
                          {event?.extendedProps?.reference ? `· #${event.extendedProps.reference}` : ''}
                        </p>
                        {event?.start && event?.end && (
                          <p className={`text-[11px] flex items-center gap-1 ${tone.timeText}`}>
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>
                              {format(new Date(event.start), 'MMM d, h:mm a')} →{' '}
                              {format(new Date(event.end), 'MMM d, h:mm a')}
                            </span>
                          </p>
                        )}
                      </button>
                    );
                  })}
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
