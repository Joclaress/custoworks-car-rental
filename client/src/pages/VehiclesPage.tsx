import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { Vehicle } from '../types';
import { VehicleCard } from '../components/VehicleCard';
import {
  Search,
  SlidersHorizontal,
  RotateCcw,
  Car,
  Calculator,
  ArrowRight,
  Calendar,
  X,
} from 'lucide-react';
import { MapRouteAdsCarousel } from '../components/MapRouteAdsCarousel';

export const VehiclesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Filters
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [transmission, setTransmission] = useState(searchParams.get('transmission') || '');
  const [rentalType, setRentalType] = useState(searchParams.get('rentalType') || '');
  const [pickupAt, setPickupAt] = useState(searchParams.get('pickupAt') || '');
  const [returnAt, setReturnAt] = useState(searchParams.get('returnAt') || '');

  const fetchVehicles = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (search) q.set('search', search);
      if (category) q.set('category', category);
      if (transmission) q.set('transmission', transmission);
      if (rentalType) q.set('rentalType', rentalType);
      if (pickupAt && returnAt) {
        const p = new Date(pickupAt);
        const r = new Date(returnAt);
        if (!Number.isNaN(p.getTime()) && !Number.isNaN(r.getTime()) && r > p) {
          q.set('availableFrom', p.toISOString());
          q.set('availableTo', r.toISOString());
        }
      }

      const res = await api.get<{ data: Vehicle[] }>(`/vehicles?${q.toString()}`);
      const sorted = (res.data || []).sort((a, b) => {
        const isAMirage = a.model === 'Mirage G4' || a.name.toLowerCase().includes('mirage');
        const isBMirage = b.model === 'Mirage G4' || b.name.toLowerCase().includes('mirage');
        if (isAMirage && !isBMirage) return -1;
        if (!isAMirage && isBMirage) return 1;
        return 0;
      });
      setVehicles(sorted);
    } catch (err) {
      console.error('Failed to load fleet:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVehicles();
  }, [category, transmission, rentalType, pickupAt, returnAt]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchVehicles();
  };

  const resetFilters = () => {
    const hadOnlySearch = Boolean(search) && !category && !transmission && !rentalType && !pickupAt && !returnAt;
    setSearch('');
    setCategory('');
    setTransmission('');
    setRentalType('');
    setPickupAt('');
    setReturnAt('');
    setSearchParams({});
    if (hadOnlySearch) {
      setTimeout(() => {
        api.get<{ data: Vehicle[] }>('/vehicles').then((res) => setVehicles(res.data || [])).catch(() => {});
      }, 0);
    }
  };

  const visibleVehicles = vehicles
    .filter((v) => {
      if (v.isPublished === false) return false;
      const lower = v.name.toLowerCase();
      if (
        lower.includes('(unit 2)') ||
        lower.includes('(unit 3)') ||
        lower.includes('(unit 4)') ||
        lower.includes('(unit 5)')
      ) {
        return false;
      }
      return true;
    })
    .map((v) => {
      if (v.model === 'Mirage G4' && v.name.includes('(Unit 1)')) {
        return { ...v, name: 'Mitsubishi Mirage G4 AT' };
      }
      return v;
    });

  const activeFilterCount = [search, category, transmission, rentalType, pickupAt && returnAt ? 'dates' : ''].filter(
    Boolean
  ).length;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Clean Page Header */}
      <section className="bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-brand-blue mb-2">
                <span>Naga City Fleet</span>
                <span className="text-slate-300">•</span>
                <span className="text-slate-500 font-semibold normal-case tracking-normal">
                  {loading ? 'Loading...' : `${visibleVehicles.length} vehicle${visibleVehicles.length === 1 ? '' : 's'} ready`}
                </span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                Browse Our Fleet
              </h1>
              <p className="text-sm sm:text-base text-slate-600 mt-2 max-w-2xl">
                Clean, casa-maintained sedans, 7-seater MPVs, and 15-passenger vans available for Self-Drive or With-Driver trips across Bicol.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to="/rates"
                className="inline-flex items-center gap-2 bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-colors"
              >
                <Calculator className="w-4 h-4 text-brand-blue" />
                <span>Official Rates</span>
              </Link>
              <Link
                to="/book"
                className="inline-flex items-center gap-2 bg-brand-blue hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-sm shadow-blue-600/20 transition-all"
              >
                <span>Quick Book</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Quick Category Pills + Mobile Filter Toggle */}
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl overflow-x-auto max-w-full">
              {[
                { id: '', label: 'All Vehicles' },
                { id: 'SEDAN', label: 'Sedans' },
                { id: 'SUV_MPV', label: 'SUV / MPV' },
                { id: 'VAN', label: '15-Seater Van' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                    category === cat.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className="lg:hidden inline-flex items-center gap-2 bg-white border border-slate-200 text-slate-800 px-4 py-2 rounded-xl text-xs font-bold shadow-sm"
            >
              {mobileFiltersOpen ? <X className="w-4 h-4" /> : <SlidersHorizontal className="w-4 h-4 text-brand-blue" />}
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Content: Sidebar + Fleet Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Filter Sidebar (Collapsible on mobile, sticky on desktop) */}
          <aside className={`lg:col-span-3 ${mobileFiltersOpen ? 'block' : 'hidden lg:block'}`}>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-soft space-y-6 lg:sticky lg:top-24">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-brand-blue" /> Refine Search
                </span>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-semibold text-brand-blue hover:text-blue-700 flex items-center gap-1 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                )}
              </div>

              {/* Keyword Search */}
              <form onSubmit={handleSearchSubmit}>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Search Model
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Vios, Mirage, Innova..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-3.5 pr-9 py-2.5 text-xs font-medium text-slate-900 focus:bg-white focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 focus:outline-none transition-all"
                  />
                  <button
                    type="submit"
                    aria-label="Search vehicles"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-brand-blue transition-colors"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                </div>
              </form>

              {/* Rental Option Segmented Pills */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                  Service Mode
                </label>
                <div className="grid grid-cols-1 gap-1.5">
                  {[
                    { id: '', label: 'All Service Modes' },
                    { id: 'SELF_DRIVE', label: 'Self-Drive (LTMS)' },
                    { id: 'WITH_DRIVER', label: 'With Professional Driver' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRentalType(item.id)}
                      className={`text-left px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                        rentalType === item.id
                          ? 'bg-blue-50/70 border-brand-blue text-brand-blue'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Transmission */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                  Transmission
                </label>
                <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {[
                    { id: '', label: 'Any' },
                    { id: 'AT', label: 'Auto' },
                    { id: 'MT', label: 'Manual' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTransmission(item.id)}
                      className={`py-2 rounded-lg text-xs font-bold transition-all ${
                        transmission === item.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Availability Filter Dates */}
              <div>
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                  <Calendar className="w-3.5 h-3.5 text-brand-blue" />
                  <span>Check Dates</span>
                </label>
                <div className="space-y-2.5">
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500 mb-1">Pick-up</span>
                    <input
                      type="datetime-local"
                      value={pickupAt}
                      onChange={(e) => setPickupAt(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 focus:outline-none"
                    />
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500 mb-1">Return</span>
                    <input
                      type="datetime-local"
                      value={returnAt}
                      onChange={(e) => setReturnAt(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Vehicle Listing Grid */}
          <div className="lg:col-span-9">
            {loading && vehicles.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-[410px] bg-white rounded-2xl border border-slate-200/80 animate-pulse" />
                ))}
              </div>
            ) : visibleVehicles.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-14 text-center shadow-soft">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4">
                  <Car className="w-7 h-7 text-slate-400" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">No vehicles match those filters</h3>
                <p className="text-sm text-slate-500 mt-1.5 max-w-sm mx-auto">
                  Try clearing your active filters or selecting a different travel schedule.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-5 inline-flex items-center gap-2 bg-brand-blue hover:bg-blue-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Clear All Filters
                </button>
              </div>
            ) : (
              <div
                className={`grid grid-cols-1 md:grid-cols-2 gap-6 transition-opacity duration-200 ${
                  loading ? 'opacity-60' : 'opacity-100'
                }`}
              >
                {visibleVehicles.map((v) => (
                  <VehicleCard key={v.id} vehicle={v} />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Route Partners & Local Sponsors placed cleanly below the fleet */}
        <div className="mt-16 pt-10 border-t border-slate-200/80">
          <MapRouteAdsCarousel />
        </div>
      </div>
    </div>
  );
};
