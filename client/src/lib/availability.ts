export interface FleetUnitLike {
  id: string;
  name: string;
  model?: string | null;
  status?: string;
  fleetCount?: number;
  availableFleetCount?: number;
}

export interface CalendarEventLike {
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
    vehicleName?: string;
    model?: string;
    plateNumber?: string;
    customerName?: string;
    reference?: string;
    reason?: string;
  };
}

export interface DurationPreset {
  hours: number;
  label: string;
  shortLabel: string;
}

export const DURATION_PRESETS: DurationPreset[] = [
  { hours: 12, label: '12 Hours', shortLabel: '12 hrs' },
  { hours: 24, label: '1 Day (24h)', shortLabel: '1 Day' },
  { hours: 48, label: '2 Days', shortLabel: '2 Days' },
  { hours: 72, label: '3 Days', shortLabel: '3 Days' },
  { hours: 96, label: '4 Days', shortLabel: '4 Days' },
  { hours: 120, label: '5 Days', shortLabel: '5 Days' },
  { hours: 168, label: '1 Week (7 Days)', shortLabel: '7 Days' },
  { hours: 360, label: '15 Days', shortLabel: '15 Days' },
  { hours: 720, label: '1 Month', shortLabel: '1 Month' },
];

export const QUICK_PICKUP_HOURS: Array<{ hour: number; label: string }> = [
  { hour: 7, label: '7:00 AM' },
  { hour: 8, label: '8:00 AM' },
  { hour: 9, label: '9:00 AM' },
  { hour: 12, label: '12:00 PM' },
  { hour: 13, label: '1:00 PM' },
  { hour: 15, label: '3:00 PM' },
  { hour: 17, label: '5:00 PM' },
  { hour: 19, label: '7:00 PM' },
];

export function getVehicleModelKey(name?: string | null, model?: string | null): string {
  const combined = `${name || ''} ${model || ''}`.toLowerCase();
  if (combined.includes('mirage')) return 'mirage';
  if (combined.includes('vios')) return 'vios';
  if (combined.includes('xpander')) return 'xpander';
  if (combined.includes('innova')) return 'innova';
  if (combined.includes('nv350') || combined.includes('urvan')) return 'urvan';
  return combined.trim();
}

export function isActiveCalendarEvent(ev: CalendarEventLike): boolean {
  const state = (ev.state || ev.extendedProps?.state || '').toUpperCase();
  const status = (ev.extendedProps?.status || '').toUpperCase();
  if (
    state === 'RETURNED' ||
    state === 'COMPLETED' ||
    state === 'CANCELLED' ||
    status === 'COMPLETED' ||
    status === 'CANCELLED' ||
    status === 'REJECTED' ||
    status === 'EXPIRED'
  ) {
    return false;
  }
  return true;
}

export function computeExactDurationHours(pickup: Date, returnDate: Date): number {
  const diffMs = returnDate.getTime() - pickup.getTime();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 0;
  return diffMs / 3_600_000;
}

export function computeReturnFromDuration(pickup: Date, durationHours: number): Date {
  const safeHours = Number.isFinite(durationHours) && durationHours > 0 ? durationHours : 24;
  return new Date(pickup.getTime() + safeHours * 3_600_000);
}

export function matchDurationPresetHours(pickup: Date, returnDate: Date): number | null {
  const exact = computeExactDurationHours(pickup, returnDate);
  if (exact <= 0) return null;
  const matched = DURATION_PRESETS.find((p) => Math.abs(exact - p.hours) < 0.05);
  return matched ? matched.hours : null;
}

export function formatDurationBadge(pickup: Date, returnDate: Date): string {
  const exact = computeExactDurationHours(pickup, returnDate);
  if (exact <= 0) return 'Invalid schedule';
  const roundedHours = Math.round(exact * 10) / 10;
  if (Math.abs(roundedHours - 12) < 0.1) return '12 Hours';
  if (roundedHours < 24) {
    const h = Math.round(roundedHours);
    return `${h} Hour${h === 1 ? '' : 's'}`;
  }
  const wholeDays = Math.floor(roundedHours / 24);
  const remHours = Math.round(roundedHours - wholeDays * 24);
  if (remHours === 0) {
    return `${wholeDays} Day${wholeDays === 1 ? '' : 's'} (${wholeDays * 24}h)`;
  }
  return `${wholeDays}d ${remHours}h`;
}

export function formatShortDateTime(d: Date, now: Date = new Date()): string {
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const isTomorrow =
    d.getFullYear() === tomorrow.getFullYear() &&
    d.getMonth() === tomorrow.getMonth() &&
    d.getDate() === tomorrow.getDate();

  const timeStr = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  if (sameDay) return `Today, ${timeStr}`;
  if (isTomorrow) return `Tomorrow, ${timeStr}`;

  const dateStr = d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  return `${dateStr}, ${timeStr}`;
}

export interface ModelAvailabilityResult {
  isAvailable: boolean;
  availableCount: number;
  totalCount: number;
  bookedCount: number;
  /** Earliest date & time a unit of this model is free for the FULL requested duration */
  nextFreeAt: Date | null;
  /** Earliest date & time a unit of this model is free for a 12-hour trip (only set if earlier than nextFreeAt) */
  nextFree12hAt: Date | null;
}

function unitMatchesEvent(unitId: string, modelKey: string, ev: CalendarEventLike, matchingUnitIds: Set<string>): boolean {
  if (ev.resourceId) {
    return ev.resourceId === unitId;
  }
  // Fallback when event has no resourceId (single-unit legacy events)
  const evKey = getVehicleModelKey(ev.extendedProps?.vehicleName || ev.title, ev.extendedProps?.model);
  return evKey === modelKey && matchingUnitIds.size === 1;
}

function findEarliestFreeStart(
  activeUnitIds: string[],
  modelKey: string,
  parsedEvents: Array<{ ev: CalendarEventLike; startMs: number; endMs: number }>,
  durationMs: number,
  searchFromMs: number
): Date | null {
  if (activeUnitIds.length === 0 || durationMs <= 0) return null;
  const matchingUnitIds = new Set(activeUnitIds);

  // Candidate starts: searchFromMs, plus every active event end >= searchFromMs (sorted ascending)
  const candidateTimes = new Set<number>([searchFromMs]);
  for (const item of parsedEvents) {
    if (item.endMs >= searchFromMs) {
      candidateTimes.add(item.endMs);
    }
  }
  const sortedCandidates = Array.from(candidateTimes).sort((a, b) => a - b);

  for (const candStart of sortedCandidates) {
    const candEnd = candStart + durationMs;
    const anyUnitFree = activeUnitIds.some((uid) => {
      const hasClash = parsedEvents.some(
        ({ ev, startMs, endMs }) =>
          unitMatchesEvent(uid, modelKey, ev, matchingUnitIds) &&
          startMs < candEnd &&
          endMs > candStart
      );
      return !hasClash;
    });
    if (anyUnitFree) {
      return new Date(candStart);
    }
  }

  return null;
}

/**
 * Computes exact timestamp-level availability across all physical units of a vehicle model,
 * matching backend PostgreSQL tstzrange('[)') half-open overlap semantics:
 *   evStart < returnDate && evEnd > pickup
 *
 * Also computes the exact next available date & time (`nextFreeAt`) so users never have to guess.
 */
export function checkModelAvailability(
  vehicle: FleetUnitLike,
  fleetUnits: FleetUnitLike[],
  events: CalendarEventLike[],
  pickup: Date | null,
  returnDate: Date | null,
  now: Date = new Date()
): ModelAvailabilityResult {
  if (!vehicle || !vehicle.id) {
    return { isAvailable: false, availableCount: 0, totalCount: 0, bookedCount: 0, nextFreeAt: null, nextFree12hAt: null };
  }

  const modelKey = getVehicleModelKey(vehicle.name, vehicle.model);
  const matchingUnits =
    fleetUnits.length > 0
      ? fleetUnits.filter((u) => u.id === vehicle.id || getVehicleModelKey(u.name, u.model) === modelKey)
      : [vehicle];

  const activeUnits = matchingUnits.filter((u) => !u.status || u.status === 'AVAILABLE');
  const totalCount =
    fleetUnits.length > 0
      ? matchingUnits.length
      : Number(vehicle.fleetCount) || matchingUnits.length || 1;

  if (!pickup || !returnDate || Number.isNaN(pickup.getTime()) || Number.isNaN(returnDate.getTime()) || !(returnDate > pickup)) {
    const avail = activeUnits.length;
    return {
      isAvailable: avail > 0,
      availableCount: avail,
      totalCount,
      bookedCount: Math.max(0, totalCount - avail),
      nextFreeAt: null,
      nextFree12hAt: null,
    };
  }

  const matchingUnitIds = new Set(matchingUnits.map((u) => u.id));
  const parsedModelEvents: Array<{ ev: CalendarEventLike; startMs: number; endMs: number }> = [];

  for (const ev of events) {
    if (!isActiveCalendarEvent(ev)) continue;
    const s = new Date(ev.start).getTime();
    const e = new Date(ev.end).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || !(e > s)) continue;

    const belongs =
      (ev.resourceId && matchingUnitIds.has(ev.resourceId)) ||
      getVehicleModelKey(ev.extendedProps?.vehicleName || ev.title, ev.extendedProps?.model) === modelKey;

    if (belongs) {
      parsedModelEvents.push({ ev, startMs: s, endMs: e });
    }
  }

  const pMs = pickup.getTime();
  const rMs = returnDate.getTime();
  const activeUnitIds = activeUnits.map((u) => u.id);

  // Check per physical unit using exact half-open interval overlap [pMs, rMs)
  let freeUnitsCount = 0;
  for (const uid of activeUnitIds) {
    const hasClash = parsedModelEvents.some(
      ({ ev, startMs, endMs }) =>
        unitMatchesEvent(uid, modelKey, ev, matchingUnitIds) &&
        startMs < rMs &&
        endMs > pMs
    );
    if (!hasClash) freeUnitsCount += 1;
  }

  const isAvailable = freeUnitsCount > 0;
  let nextFreeAt: Date | null = null;
  let nextFree12hAt: Date | null = null;

  if (!isAvailable && activeUnitIds.length > 0) {
    const durationMs = rMs - pMs;
    // Start searching from max(now, pickup) so we never suggest a time already in the past
    const searchFromMs = Math.max(now.getTime(), pMs);
    nextFreeAt = findEarliestFreeStart(activeUnitIds, modelKey, parsedModelEvents, durationMs, searchFromMs);

    // If user requested > 12h (e.g. 24h) and a 12-hour slot opens EARLIER (e.g. today at 1:00 PM or tomorrow 9:00 AM), show it too!
    const twelveHoursMs = 12 * 3_600_000;
    if (durationMs > twelveHoursMs + 60_000) {
      const cand12h = findEarliestFreeStart(activeUnitIds, modelKey, parsedModelEvents, twelveHoursMs, searchFromMs);
      if (cand12h && (!nextFreeAt || cand12h.getTime() < nextFreeAt.getTime() - 60_000)) {
        nextFree12hAt = cand12h;
      }
    }
  }

  return {
    isAvailable,
    availableCount: freeUnitsCount,
    totalCount,
    bookedCount: Math.max(0, totalCount - freeUnitsCount),
    nextFreeAt,
    nextFree12hAt,
  };
}

/**
 * For a specific calendar day, checks whether any unit of a model (or whole fleet)
 * becomes free later that same day after a return (e.g., Clara returns Mirage #1 at 1:00 PM).
 */
export function getSameDayFreeAfter(
  date: Date,
  activeUnits: FleetUnitLike[],
  events: CalendarEventLike[],
  now: Date = new Date()
): Date | null {
  if (activeUnits.length === 0) return null;
  const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0).getTime();
  const dayEnd = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999).getTime();
  const latestReasonablePickup = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 22, 0, 0, 0).getTime();
  const minAllowed = Math.max(dayStart, now.getTime());

  let earliest: number | null = null;
  const activeUnitIds = new Set(activeUnits.map((u) => u.id));

  for (const unit of activeUnits) {
    const unitKey = getVehicleModelKey(unit.name, unit.model);
    const unitEvents = events
      .filter((ev) => {
        if (!isActiveCalendarEvent(ev)) return false;
        return unitMatchesEvent(unit.id, unitKey, ev, activeUnitIds);
      })
      .map((ev) => ({ startMs: new Date(ev.start).getTime(), endMs: new Date(ev.end).getTime() }))
      .filter((e) => !Number.isNaN(e.startMs) && !Number.isNaN(e.endMs) && e.endMs > e.startMs);

    // Events touching this day
    const dayTouching = unitEvents.filter((e) => e.startMs <= dayEnd && e.endMs > dayStart);
    if (dayTouching.length === 0) {
      // Completely free all day (already counted as available)
      continue;
    }

    // Check every event ending on this day before 10:00 PM
    for (const ev of dayTouching) {
      if (ev.endMs > dayStart && ev.endMs <= latestReasonablePickup) {
        const candStart = Math.max(ev.endMs, minAllowed);
        // Must have at least 4 hours free after return before any next event on the same unit
        const minGapEnd = candStart + 4 * 3_600_000;
        const blockedRightAfter = unitEvents.some((other) => other.startMs < minGapEnd && other.endMs > candStart);
        if (!blockedRightAfter && candStart <= latestReasonablePickup) {
          if (earliest === null || candStart < earliest) {
            earliest = candStart;
          }
        }
      }
    }
  }

  return earliest !== null ? new Date(earliest) : null;
}
