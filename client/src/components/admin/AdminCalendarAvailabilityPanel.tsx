import React, { useEffect, useMemo, useState } from 'react';
import { format, addDays, nextSaturday } from 'date-fns';
import {
  Calendar,
  Car,
  CheckCircle2,
  XCircle,
  Plus,
  X,
  Clock,
  User,
  Phone,
  DollarSign,
  AlertCircle,
  Wrench,
  CopyPlus,
} from 'lucide-react';
import { api, clearClientCache } from '../../lib/api';
import { Destination, Vehicle } from '../../types';

interface AdminCalendarAvailabilityPanelProps {
  vehicles: Vehicle[];
  destinations: Destination[];
  calendarEvents: any[];
  onBookingCreated: () => Promise<void> | void;
  onVehiclesUpdated?: () => Promise<void> | void;
  onOpenBlockModal: () => void;
  quickBookTrigger?: { vehicleId: string; date: Date; key: number } | null;
}

const toLocalInput = (d: Date) => format(d, "yyyy-MM-dd'T'HH:mm");

export const AdminCalendarAvailabilityPanel: React.FC<AdminCalendarAvailabilityPanelProps> = ({
  vehicles,
  destinations,
  calendarEvents,
  onBookingCreated,
  onVehiclesUpdated,
  onOpenBlockModal,
  quickBookTrigger,
}) => {
  const defaultStart = useMemo(() => {
    const d = new Date();
    d.setMinutes(0, 0, 0);
    return d;
  }, []);
  const defaultEnd = useMemo(() => addDays(defaultStart, 1), [defaultStart]);

  // Availability checker window
  const [checkStart, setCheckStart] = useState<string>(toLocalInput(defaultStart));
  const [checkEnd, setCheckEnd] = useState<string>(toLocalInput(defaultEnd));
  const [availabilityFilter, setAvailabilityFilter] = useState<'ALL' | 'AVAILABLE' | 'ON_ROAD' | 'UNAVAILABLE'>('ALL');

  // Manual Booking Modal state
  const [manualModalOpen, setManualModalOpen] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Add Extra Fleet Units (Clone Sibling Units) Modal state
  const [cloneSourceVehicle, setCloneSourceVehicle] = useState<Vehicle | null>(null);
  const [cloneCount, setCloneCount] = useState<number>(4);
  const [clonePlatesText, setClonePlatesText] = useState<string>('');
  const [cloning, setCloning] = useState<boolean>(false);
  const [cloneError, setCloneError] = useState<string | null>(null);

  const openCloneModal = (source?: Vehicle) => {
    const target = source || vehicles.find((v) => v.isPublished !== false) || vehicles[0] || null;
    if (!target) return;
    const sameModelCount = vehicles.filter((v) => (v.model || v.name) === (target.model || target.name)).length;
    setCloneSourceVehicle(target);
    setCloneCount(sameModelCount === 1 ? 4 : 1);
    setClonePlatesText('');
    setCloneError(null);
  };

  const handleSubmitCloneUnits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneSourceVehicle) return;
    setCloneError(null);
    setCloning(true);
    try {
      const plateNumbers = clonePlatesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const res = await api.post<{ createdCount: number; totalModelUnits: number }>(
        `/vehicles/${cloneSourceVehicle.id}/clone-units`,
        { count: cloneCount, plateNumbers }
      );
      clearClientCache();
      setCloneSourceVehicle(null);
      setSuccessBanner(
        `Added ${res.createdCount} more ${cloneSourceVehicle.model || cloneSourceVehicle.name} unit${
          res.createdCount === 1 ? '' : 's'
        } (${res.totalModelUnits} total in fleet). You can now book any available unit!`
      );
      if (onVehiclesUpdated) await onVehiclesUpdated();
      await onBookingCreated();
    } catch (err: any) {
      setCloneError(err?.message || 'Failed to add extra fleet units.');
    } finally {
      setCloning(false);
    }
  };

  const [form, setForm] = useState({
    vehicleId: '',
    pickupAt: toLocalInput(defaultStart),
    returnAt: toLocalInput(defaultEnd),
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    rentalType: 'SELF_DRIVE' as 'SELF_DRIVE' | 'WITH_DRIVER',
    destinationId: '',
    totalAmount: '2000',
    reservationFee: '1000',
    status: 'CONFIRMED' as 'CONFIRMED' | 'ONGOING' | 'PENDING_PAYMENT',
    notes: '',
  });

  // Helper: find active overlapping events for a vehicle & window
  const getOverlappingEvents = (vehicleId: string, startStr: string, endStr: string) => {
    const start = new Date(startStr);
    const end = new Date(endStr);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || !(end > start)) return [];

    return calendarEvents.filter((ev) => {
      if (ev.resourceId !== vehicleId) return false;
      const evState = ev.state || ev.extendedProps?.state;
      const evStatus = ev.extendedProps?.status;
      if (
        evState === 'RETURNED' ||
        evStatus === 'COMPLETED' ||
        evStatus === 'CANCELLED' ||
        evStatus === 'REJECTED' ||
        evStatus === 'EXPIRED'
      ) {
        return false;
      }
      const evStart = new Date(ev.start);
      const evEnd = new Date(ev.end);
      if (Number.isNaN(evStart.getTime()) || Number.isNaN(evEnd.getTime())) return false;
      return evStart < end && evEnd > start;
    });
  };

  // Compute live fleet availability for the checker date window
  const fleetAvailability = useMemo(() => {
    return vehicles.map((v) => {
      const conflicts = getOverlappingEvents(v.id, checkStart, checkEnd);
      const isOngoing = conflicts.some(
        (c) => c.extendedProps?.status === 'ONGOING' || c.state === 'ONGOING' || c.extendedProps?.state === 'ONGOING'
      );
      const isMaintenance =
        !isOngoing &&
        (v.status === 'MAINTENANCE' || conflicts.some((c) => c.extendedProps?.type === 'BLOCK' || c.state === 'MAINTENANCE'));
      const isAvailable = conflicts.length === 0 && v.status !== 'MAINTENANCE';
      return {
        vehicle: v,
        isAvailable,
        isOngoing,
        isMaintenance,
        conflicts,
      };
    });
  }, [vehicles, calendarEvents, checkStart, checkEnd]);

  const availableCount = fleetAvailability.filter((x) => x.isAvailable).length;
  const onRoadCount = fleetAvailability.filter((x) => x.isOngoing).length;
  const bookedBlockedCount = fleetAvailability.filter((x) => !x.isAvailable && !x.isOngoing).length;

  const visibleUnits = fleetAvailability.filter((x) => {
    if (availabilityFilter === 'AVAILABLE') return x.isAvailable;
    if (availabilityFilter === 'ON_ROAD') return x.isOngoing;
    if (availabilityFilter === 'UNAVAILABLE') return !x.isAvailable && !x.isOngoing;
    return true;
  });

  const applyPreset = (preset: 'TODAY' | 'TOMORROW' | '3DAYS' | 'WEEKEND') => {
    const now = new Date();
    let s = new Date(now);
    s.setHours(9, 0, 0, 0);
    let e = addDays(s, 1);

    if (preset === 'TODAY') {
      s = new Date();
      s.setMinutes(0, 0, 0);
      e = addDays(s, 1);
    } else if (preset === 'TOMORROW') {
      s = addDays(new Date(), 1);
      s.setHours(9, 0, 0, 0);
      e = addDays(s, 1);
    } else if (preset === '3DAYS') {
      s = addDays(new Date(), 1);
      s.setHours(9, 0, 0, 0);
      e = addDays(s, 3);
    } else if (preset === 'WEEKEND') {
      s = nextSaturday(new Date());
      s.setHours(8, 0, 0, 0);
      e = addDays(s, 2);
      e.setHours(18, 0, 0, 0);
    }

    setCheckStart(toLocalInput(s));
    setCheckEnd(toLocalInput(e));
  };

  const openManualModal = (prefillVehicleId?: string, prefillStart?: Date) => {
    const firstAvail = fleetAvailability.find((x) => x.isAvailable)?.vehicle.id || vehicles[0]?.id || '';
    const defaultDest =
      destinations.find((d) => d.slug === 'naga-city')?.id || destinations[0]?.id || '';

    let startStr = checkStart;
    let endStr = checkEnd;
    if (prefillStart) {
      const s = new Date(prefillStart);
      if (s.getHours() === 0 && s.getMinutes() === 0) {
        s.setHours(9, 0, 0, 0);
      }
      const e = addDays(s, 1);
      startStr = toLocalInput(s);
      endStr = toLocalInput(e);
      setCheckStart(startStr);
      setCheckEnd(endStr);
    }

    setForm({
      vehicleId: prefillVehicleId || firstAvail,
      pickupAt: startStr,
      returnAt: endStr,
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      rentalType: 'SELF_DRIVE',
      destinationId: defaultDest,
      totalAmount: '2000',
      reservationFee: '1000',
      status: 'CONFIRMED',
      notes: '',
    });
    setFormError(null);
    setManualModalOpen(true);
  };

  useEffect(() => {
    if (quickBookTrigger) {
      openManualModal(quickBookTrigger.vehicleId, quickBookTrigger.date);
    }
  }, [quickBookTrigger?.key]);

  const handleSubmitManualBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.vehicleId) return setFormError('Please select a vehicle unit.');
    if (!form.customerName.trim()) return setFormError('Please enter the customer name.');
    const p = new Date(form.pickupAt);
    const r = new Date(form.returnAt);
    if (Number.isNaN(p.getTime()) || Number.isNaN(r.getTime()) || !(r > p)) {
      return setFormError('Return date/time must be after pick-up date/time.');
    }

    setSubmitting(true);
    try {
      const res = await api.post<{ booking: any }>('/calendar/admin/manual-booking', {
        vehicleId: form.vehicleId,
        pickupAt: p.toISOString(),
        returnAt: r.toISOString(),
        customerName: form.customerName.trim(),
        customerPhone: form.customerPhone.trim(),
        customerEmail: form.customerEmail.trim() || undefined,
        rentalType: form.rentalType,
        destinationId: form.destinationId || undefined,
        totalAmount: Number(form.totalAmount) || 0,
        reservationFee: Number(form.reservationFee) || 0,
        status: form.status,
        notes: form.notes.trim() || undefined,
      });

      clearClientCache();
      setManualModalOpen(false);
      setSuccessBanner(
        `Added manual booking #${res.booking?.reference} for ${form.customerName.trim()} on ${res.booking?.vehicle?.name || 'vehicle'}. Calendar & public availability updated!`
      );
      await onBookingCreated();
    } catch (err: any) {
      setFormError(err?.message || 'Failed to add manual booking. This unit may already be booked on those dates.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {successBanner && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3.5 flex items-start justify-between gap-3 text-xs text-emerald-300">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span className="font-medium leading-relaxed">{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-300 hover:text-white p-0.5 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Available Units Checker + Quick Actions */}
      <div className="bg-[#0e1525] border border-slate-800/90 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-slate-800/80">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
              <Car className="w-4.5 h-4.5 text-emerald-400 shrink-0" />
              <span>Live Unit Availability & Manual Calendar Booking</span>
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              Pick dates to instantly see which cars are free vs. booked, or log a walk-in / Messenger booking onto the calendar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openManualModal()}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm shadow-emerald-600/25 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Manual Booking</span>
            </button>
            <button
              type="button"
              onClick={() => openCloneModal()}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 font-bold text-xs px-3.5 py-2.5 rounded-xl transition-colors"
            >
              <CopyPlus className="w-3.5 h-3.5 text-blue-400" />
              <span>Add Fleet Units</span>
            </button>
            <button
              type="button"
              onClick={onOpenBlockModal}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs px-3.5 py-2.5 rounded-xl transition-colors"
            >
              <Wrench className="w-3.5 h-3.5 text-amber-400" />
              <span>Block Maintenance</span>
            </button>
          </div>
        </div>

        {/* Date Window & Quick Presets */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4 min-w-0">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Check Pick-up Date & Time
            </label>
            <input
              type="datetime-local"
              value={checkStart}
              onChange={(e) => setCheckStart(e.target.value)}
              className="w-full min-w-0 bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="md:col-span-4 min-w-0">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Check Return Date & Time
            </label>
            <input
              type="datetime-local"
              value={checkEnd}
              onChange={(e) => setCheckEnd(e.target.value)}
              className="w-full min-w-0 bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="md:col-span-4 flex flex-wrap gap-1.5">
            {[
              { id: 'TODAY', label: 'Today' },
              { id: 'TOMORROW', label: 'Tomorrow' },
              { id: '3DAYS', label: '3 Days' },
              { id: 'WEEKEND', label: 'Weekend' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id as any)}
                className="flex-1 min-w-[70px] bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/80 text-[11px] font-semibold py-2 px-2.5 rounded-xl transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Summary Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setAvailabilityFilter('ALL')}
              className={`px-3 py-1.5 rounded-xl font-bold border transition-all ${
                availabilityFilter === 'ALL'
                  ? 'bg-blue-600 text-white border-blue-500'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              All Units ({fleetAvailability.length})
            </button>
            <button
              type="button"
              onClick={() => setAvailabilityFilter('AVAILABLE')}
              className={`px-3 py-1.5 rounded-xl font-bold border inline-flex items-center gap-1.5 transition-all ${
                availabilityFilter === 'AVAILABLE'
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25 hover:bg-emerald-500/20'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Available ({availableCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setAvailabilityFilter('ON_ROAD')}
              className={`px-3 py-1.5 rounded-xl font-bold border inline-flex items-center gap-1.5 transition-all ${
                availabilityFilter === 'ON_ROAD'
                  ? 'bg-purple-600 text-white border-purple-500'
                  : 'bg-purple-500/15 text-purple-300 border-purple-500/30 hover:bg-purple-500/25'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-purple-400 animate-pulse" />
              <span>On the Road ({onRoadCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setAvailabilityFilter('UNAVAILABLE')}
              className={`px-3 py-1.5 rounded-xl font-bold border inline-flex items-center gap-1.5 transition-all ${
                availabilityFilter === 'UNAVAILABLE'
                  ? 'bg-rose-600 text-white border-rose-500'
                  : 'bg-rose-500/10 text-rose-300 border-rose-500/25 hover:bg-rose-500/20'
              }`}
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Booked / Maint ({bookedBlockedCount})</span>
            </button>
          </div>
        </div>

        {/* Live Fleet Availability Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {visibleUnits.map(({ vehicle, isAvailable, isOngoing, isMaintenance, conflicts }) => {
            const firstConflict = conflicts[0];
            return (
              <div
                key={vehicle.id}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-all ${
                  isAvailable
                    ? 'bg-emerald-500/[0.05] border-emerald-500/25 hover:border-emerald-400/50'
                    : isOngoing
                    ? 'bg-purple-500/[0.10] border-purple-500/40'
                    : isMaintenance
                    ? 'bg-amber-500/[0.06] border-amber-500/30'
                    : 'bg-rose-500/[0.05] border-rose-500/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-xs sm:text-sm font-bold text-white truncate">{vehicle.name}</h4>
                    <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                      {vehicle.plateNumber || 'No Plate'} · {vehicle.transmission} · {vehicle.seats} Seats
                    </p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${
                      isAvailable
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        : isOngoing
                        ? 'bg-purple-500/25 text-purple-200 border-purple-400/40'
                        : isMaintenance
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                    }`}
                  >
                    {isOngoing && <span className="w-1.5 h-1.5 rounded-full bg-purple-300 animate-pulse" />}
                    {isAvailable ? 'Available' : isOngoing ? 'On the Road' : isMaintenance ? 'Maintenance' : 'Booked'}
                  </span>
                </div>

                {isAvailable ? (
                  <button
                    type="button"
                    onClick={() => openManualModal(vehicle.id)}
                    className="w-full inline-flex items-center justify-center gap-1.5 bg-emerald-600/90 hover:bg-emerald-500 text-white font-bold text-xs py-2 px-3 rounded-lg transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Book This Unit</span>
                  </button>
                ) : (
                  <div className="space-y-2">
                    <div className="space-y-1.5">
                      {(conflicts.length > 0 ? conflicts : [firstConflict]).filter(Boolean).map((conf: any, idx: number) => (
                        <div
                          key={conf.id || idx}
                          className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 text-[11px] space-y-1"
                        >
                          <p className="font-bold text-slate-200 truncate">
                            {conf?.extendedProps?.customerName
                              ? `${conf.extendedProps.customerName}${
                                  conf.extendedProps.reference ? ` · #${conf.extendedProps.reference}` : ''
                                }`
                              : conf?.extendedProps?.reason || conf?.title || 'Unit unavailable'}
                          </p>
                          {conf?.start && conf?.end && (
                            <p className="text-slate-400 flex items-center gap-1">
                              <Clock className="w-3 h-3 shrink-0 text-slate-500" />
                              <span className="truncate">
                                {format(new Date(conf.start), 'MMM d, h:mm a')} →{' '}
                                {format(new Date(conf.end), 'MMM d, h:mm a')}
                              </span>
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => openCloneModal(vehicle)}
                      className="w-full inline-flex items-center justify-center gap-1.5 bg-slate-800/90 hover:bg-blue-600/25 text-blue-300 hover:text-white border border-slate-700/80 hover:border-blue-500/40 font-bold text-[11px] py-1.5 px-2.5 rounded-lg transition-colors"
                    >
                      <CopyPlus className="w-3.5 h-3.5" />
                      <span>Have more {vehicle.model || 'units'}? + Add Units</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ADD MANUAL BOOKING MODAL */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-950/85 backdrop-blur-sm flex flex-col justify-end sm:justify-center sm:items-center p-0 sm:p-4">
          <div className="bg-[#0e1525] border border-slate-800 rounded-t-3xl sm:rounded-3xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-[#0b1220] shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 flex items-center justify-center shrink-0">
                  <Calendar className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-white">Add Manual Booking to Calendar</h3>
                  <p className="text-[11px] text-slate-400">
                    Log walk-in, phone, or Messenger bookings — updates Admin & Public calendars live.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Form */}
            <form onSubmit={handleSubmitManualBooking} className="p-5 space-y-4 overflow-y-auto admin-scroll flex-1">
              {formError && (
                <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3 text-xs text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Dates first so vehicle dropdown shows real-time availability */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Pick-up Date & Time *</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.pickupAt}
                    onChange={(e) => setForm({ ...form, pickupAt: e.target.value })}
                    className="w-full min-w-0 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Return Date & Time *</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.returnAt}
                    onChange={(e) => setForm({ ...form, returnAt: e.target.value })}
                    className="w-full min-w-0 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Vehicle Unit Selector with Live Available Status */}
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Select Vehicle Unit *</label>
                <select
                  required
                  value={form.vehicleId}
                  onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">Choose vehicle...</option>
                  {vehicles.map((v) => {
                    const busy = getOverlappingEvents(v.id, form.pickupAt, form.returnAt).length > 0 || v.status === 'MAINTENANCE';
                    return (
                      <option key={v.id} value={v.id}>
                        {busy ? '[BOOKED] ' : '[AVAILABLE] '}
                        {v.name} {v.plateNumber ? `(${v.plateNumber})` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Customer Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3 h-3 text-blue-400" /> Customer Name *
                    </span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Juan Dela Cruz"
                    value={form.customerName}
                    onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3 h-3 text-blue-400" /> Mobile Number
                    </span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 0995 123 4567"
                    value={form.customerPhone}
                    onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Service Mode, Destination, Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Service Mode</label>
                  <select
                    value={form.rentalType}
                    onChange={(e) => setForm({ ...form, rentalType: e.target.value as any })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="SELF_DRIVE">Self-Drive</option>
                    <option value="WITH_DRIVER">With Driver</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Destination</label>
                  <select
                    value={form.destinationId}
                    onChange={(e) => setForm({ ...form, destinationId: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                  >
                    {destinations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Booking Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as any })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="CONFIRMED">Confirmed (Reserved)</option>
                    <option value="ONGOING">Ongoing (Out on Road)</option>
                    <option value="PENDING_PAYMENT">Pending Payment (Hold)</option>
                  </select>
                </div>
              </div>

              {/* Pricing */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <DollarSign className="w-3 h-3 text-emerald-400" /> Total Rental Amount (₱)
                    </span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.totalAmount}
                    onChange={(e) => setForm({ ...form, totalAmount: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-bold text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Reservation / Deposit (₱)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.reservationFee}
                    onChange={(e) => setForm({ ...form, reservationFee: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-bold text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Notes / Booking Source</label>
                <input
                  type="text"
                  placeholder="e.g. Facebook Messenger booking · Pickup at SM City Naga"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Actions */}
              <div className="pt-3 border-t border-slate-800 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submitting ? 'Saving to Calendar...' : 'Save Manual Booking'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD EXTRA FLEET UNITS MODAL (MULTI-UNIT POOL) */}
      {cloneSourceVehicle && (
        <div className="fixed inset-0 z-[75] bg-slate-950/85 backdrop-blur-sm flex flex-col justify-end sm:justify-center sm:items-center p-0 sm:p-4">
          <div className="bg-[#0e1525] border border-slate-800 rounded-t-3xl sm:rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-[#0b1220] shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/25 text-blue-400 flex items-center justify-center shrink-0">
                  <CopyPlus className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-white">Add More Units of Same Model</h3>
                  <p className="text-[11px] text-slate-400">
                    Copies rates & photos automatically — keeps your public website clean with 1 card per model.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCloneSourceVehicle(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitCloneUnits} className="p-5 space-y-4 overflow-y-auto admin-scroll">
              {cloneError && (
                <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3 text-xs text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>{cloneError}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Vehicle Model to Add Units For</label>
                <select
                  value={cloneSourceVehicle.id}
                  onChange={(e) => {
                    const found = vehicles.find((v) => v.id === e.target.value);
                    if (found) setCloneSourceVehicle(found);
                  }}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                >
                  {vehicles
                    .filter((v, idx, arr) => arr.findIndex((x) => (x.model || x.name) === (v.model || v.name)) === idx)
                    .map((v) => {
                      const existingCount = vehicles.filter((x) => (x.model || x.name) === (v.model || v.name)).length;
                      return (
                        <option key={v.id} value={v.id}>
                          {v.name.replace(/\s*\(Unit\s*#?\d+\)\s*$/i, '')} (Currently {existingCount} unit
                          {existingCount === 1 ? '' : 's'})
                        </option>
                      );
                    })}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1.5">
                  How many MORE units do you want to add?
                </label>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCloneCount(n)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all ${
                        cloneCount === n
                          ? 'bg-blue-600 text-white border-blue-500'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      +{n} unit{n === 1 ? '' : 's'}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={cloneCount}
                    onChange={(e) => setCloneCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                    className="w-20 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white text-center"
                  />
                </div>
                <p className="text-[11px] text-emerald-400 font-semibold">
                  Example: If you already have 1 Mirage and own 5 total, choose +4 units → you will have 5 Mirage units!
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Plate Numbers (Optional — 1 per line, or leave blank to auto-number)
                </label>
                <textarea
                  rows={3}
                  value={clonePlatesText}
                  onChange={(e) => setClonePlatesText(e.target.value)}
                  placeholder={'e.g.\nMIR-4422\nMIR-4423\nMIR-4424\nMIR-4425'}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 safe-area-pb">
                <button
                  type="button"
                  onClick={() => setCloneSourceVehicle(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={cloning}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-extrabold text-xs shadow-md shadow-blue-600/25"
                >
                  <CopyPlus className="w-4 h-4" />
                  <span>{cloning ? 'Adding Units...' : `Add +${cloneCount} Unit${cloneCount === 1 ? '' : 's'} Now`}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
