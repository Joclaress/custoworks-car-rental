import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { Destination, Vehicle } from '../types';
import { VehicleCard } from '../components/VehicleCard';
import { ContactSection } from '../components/ContactSection';
import { LocalSponsorBanner } from '../components/LocalSponsorBanner';
import {
  Calendar,
  MapPin,
  Car,
  ShieldCheck,
  Clock,
  Sparkles,
  PhoneCall,
  Search,
  CheckCircle2,
  Star,
  Users,
  FileCheck2,
  CreditCard,
  KeyRound,
  ArrowRight,
  ChevronRight,
  Plane,
  Info,
} from 'lucide-react';
import { format } from 'date-fns';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [rateGuideRates, setRateGuideRates] = useState<any[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);

  // Hero Booking Card State
  const [heroTab, setHeroTab] = useState<'RENTAL' | 'TRANSFER'>('RENTAL');
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);

  const dayAfter = new Date(tomorrow);
  dayAfter.setDate(dayAfter.getDate() + 1);

  const [pickupDate, setPickupDate] = useState(format(tomorrow, "yyyy-MM-dd'T'HH:mm"));
  const [returnDate, setReturnDate] = useState(format(dayAfter, "yyyy-MM-dd'T'HH:mm"));
  const [destinationId, setDestinationId] = useState('');
  const [rentalType, setRentalType] = useState('SELF_DRIVE');

  // Compact Info Tabs ("How It Works")
  const [activeGuideTab, setActiveGuideTab] = useState<'steps' | 'requirements' | 'policies'>('steps');
  const [rateGuideMode, setRateGuideMode] = useState<'SELF_DRIVE' | 'WITH_DRIVER'>('SELF_DRIVE');
  const [checklist, setChecklist] = useState({
    license: true,
    ltms: true,
    secondaryId: false,
    fee: true,
  });

  useEffect(() => {
    let isMounted = true;
    const fetchData = async () => {
      try {
        const vehiclesPromise = api.get<{ data: Vehicle[] }>('/vehicles', { forceRefresh: true }).then((res) => {
          if (isMounted) {
            setVehicles(res.data);
            setLoading(false);
          }
          return res;
        });

        const pricelistPromise = api
          .get<{ destinations: Destination[]; vehicles: Vehicle[]; rates: any[] }>('/pricing/pricelist', {
            forceRefresh: true,
          })
          .then((res) => {
            if (isMounted) {
              setDestinations(res.destinations);
              setRateGuideRates(res.rates);
              if (res.destinations.length > 0) {
                setDestinationId((prev) => prev || res.destinations[0].id);
              }
            }
            return res;
          });

        await Promise.allSettled([vehiclesPromise, pricelistPromise]);
      } catch (err) {
        console.error('Failed to load home page data:', err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };
    fetchData();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams({
      rentalType,
    });
    if (destinationId) params.set('destinationId', destinationId);
    if (pickupDate) params.set('pickupAt', pickupDate);
    if (returnDate) params.set('returnAt', returnDate);
    navigate(`/book?${params.toString()}`);
  };

  const displayedFleet = vehicles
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
    })
    .sort((a, b) => {
      const isAMirage = a.model === 'Mirage G4' || a.name.toLowerCase().includes('mirage');
      const isBMirage = b.model === 'Mirage G4' || b.name.toLowerCase().includes('mirage');
      if (isAMirage && !isBMirage) return -1;
      if (!isAMirage && isBMirage) return 1;
      return 0;
    });

  const filteredVehicles =
    selectedCategory === 'ALL'
      ? displayedFleet
      : displayedFleet.filter((v) => v.category === selectedCategory);

  const getDynamicRatesForDestination = (destId: string, mode: 'SELF_DRIVE' | 'WITH_DRIVER' = rateGuideMode) => {
    const sedanIds = vehicles.filter((v) => v.category === 'SEDAN').map((v) => v.id);
    const sedan12 = rateGuideRates.filter(
      (r) =>
        sedanIds.includes(r.vehicleId) &&
        r.destinationId === destId &&
        r.rentalType === mode &&
        r.duration === 'HOURS_12' &&
        r.amount != null
    );
    const sedan24 = rateGuideRates.filter(
      (r) =>
        sedanIds.includes(r.vehicleId) &&
        r.destinationId === destId &&
        r.rentalType === mode &&
        r.duration === 'HOURS_24' &&
        r.amount != null
    );

    const suvIds = vehicles.filter((v) => v.category === 'SUV_MPV').map((v) => v.id);
    const suv12 = rateGuideRates.filter(
      (r) =>
        suvIds.includes(r.vehicleId) &&
        r.destinationId === destId &&
        r.rentalType === mode &&
        r.duration === 'HOURS_12' &&
        r.amount != null
    );
    const suv24 = rateGuideRates.filter(
      (r) =>
        suvIds.includes(r.vehicleId) &&
        r.destinationId === destId &&
        r.rentalType === mode &&
        r.duration === 'HOURS_24' &&
        r.amount != null
    );

    const vanIds = vehicles.filter((v) => v.category === 'VAN').map((v) => v.id);
    const van12 = rateGuideRates.filter(
      (r) =>
        vanIds.includes(r.vehicleId) &&
        r.destinationId === destId &&
        r.rentalType === mode &&
        r.duration === 'HOURS_12' &&
        r.amount != null
    );
    const van24 = rateGuideRates.filter(
      (r) =>
        vanIds.includes(r.vehicleId) &&
        r.destinationId === destId &&
        r.rentalType === mode &&
        r.duration === 'HOURS_24' &&
        r.amount != null
    );

    const formatTier = (rList: any[]): string => {
      const amounts = rList.map((r) => Number(r.amount)).filter((a) => !isNaN(a) && a > 0);
      if (amounts.length === 0) return '—';
      const min = Math.min(...amounts);
      const max = Math.max(...amounts);
      if (min === max) return `₱${Math.round(min).toLocaleString('en-PH')}`;
      return `₱${Math.round(min).toLocaleString('en-PH')}–₱${Math.round(max).toLocaleString('en-PH')}`;
    };

    const v12Amounts = van12.map((r) => Number(r.amount)).filter((a) => !isNaN(a) && a > 0);
    const v24Amounts = van24.map((r) => Number(r.amount)).filter((a) => !isNaN(a) && a > 0);
    const v12 = v12Amounts.length > 0 ? Math.min(...v12Amounts) : null;
    const v24 = v24Amounts.length > 0 ? Math.min(...v24Amounts) : null;

    let vanText = '—';
    if (v12 && v24) {
      vanText = `₱${Math.round(v12).toLocaleString('en-PH')} / ₱${Math.round(v24).toLocaleString('en-PH')}`;
    } else if (v24) {
      vanText = `₱${Math.round(v24).toLocaleString('en-PH')} (24h)`;
    } else if (v12) {
      vanText = `₱${Math.round(v12).toLocaleString('en-PH')} (12h)`;
    }

    return {
      sedan12: formatTier(sedan12),
      sedan24: formatTier(sedan24),
      suv12: formatTier(suv12),
      suv24: formatTier(suv24),
      van: vanText,
    };
  };

  const readyCount = Object.values(checklist).filter(Boolean).length;

  // Live dynamic rates for Hero & Service summary cards (synced with Admin Pricing Matrix)
  const biaDest = destinations.find((d) => d.slug === 'bicol-intl-airport' || d.name.toLowerCase().includes('bicol international'));
  const getLiveCategoryRate = (category: string, destId: string | undefined, rt: 'SELF_DRIVE' | 'WITH_DRIVER', dur: 'HOURS_12' | 'HOURS_24', fallback: number) => {
    if (!destId) return fallback;
    const catIds = vehicles.filter((v) => v.category === category).map((v) => v.id);
    const matches = rateGuideRates
      .filter((r) => catIds.includes(r.vehicleId) && r.destinationId === destId && r.rentalType === rt && r.duration === dur && r.amount != null)
      .map((r) => Number(r.amount))
      .filter((a) => !Number.isNaN(a) && a > 0);
    return matches.length > 0 ? Math.min(...matches) : fallback;
  };
  const liveBiaSedan = getLiveCategoryRate('SEDAN', biaDest?.id, 'WITH_DRIVER', 'HOURS_24', 4500);
  const liveBiaSuv = getLiveCategoryRate('SUV_MPV', biaDest?.id, 'WITH_DRIVER', 'HOURS_24', 6000);
  const liveBiaVan = getLiveCategoryRate('VAN', biaDest?.id, 'WITH_DRIVER', 'HOURS_24', 7500);
  const lowestSelfDrive12 = (() => {
    const nums = vehicles
      .map((v) => Number((v.startingRates as any)?.SELF_DRIVE_12 || v.startingRates?.SELF_DRIVE || 0))
      .filter((n) => n > 0);
    return nums.length > 0 ? Math.min(...nums) : 1500;
  })();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* ===================================================================== */}
      {/* 1. SPLIT-GRID EXECUTIVE HERO WITH EMBEDDED QUICK-BOOK CARD            */}
      {/* ===================================================================== */}
      <section className="relative bg-brand-navy overflow-hidden">
        {/* Static, calm high-contrast editorial background */}
        <div className="absolute inset-0 z-0">
          <img
            src="/images/hero.jpg"
            alt="Custoworks Car Rental Fleet in Naga City"
            className="w-full h-full object-cover object-center opacity-25"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-brand-navy via-brand-navy/95 to-slate-900/85" />
          <div className="absolute -top-24 -right-24 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
            {/* Left Copy Column (7 cols) */}
            <div className="lg:col-span-7 text-white space-y-5 sm:space-y-6 min-w-0">
              <div className="inline-flex items-center gap-2 bg-white/10 border border-white/15 backdrop-blur-md px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold text-blue-200 max-w-full">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span className="truncate">Naga City & Bicol Region • 24/7 Instant Booking</span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.1] text-white">
                Clean, Modern Cars in Naga City.{' '}
                <span className="text-blue-400">Ready in Minutes.</span>
              </h1>

              <p className="text-sm sm:text-lg text-slate-300 leading-relaxed max-w-xl font-normal">
                Reserve well-maintained sedans, 7-seater MPVs, and 15-passenger vans with transparent rates, real-time calendar availability, and instant ₱1,000 date lock.
              </p>

              {/* Quick Secondary Links */}
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
                <Link
                  to="/vehicles"
                  className="inline-flex items-center gap-2 bg-white text-brand-navy hover:bg-slate-100 font-bold text-xs sm:text-sm px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl shadow-sm transition-all"
                >
                  <span>Browse Fleet</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/rates"
                  className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-xs sm:text-sm px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl transition-all"
                >
                  <span>Official Rates</span>
                </Link>
              </div>

              {/* Clean Trust Metrics Strip */}
              <div className="pt-5 sm:pt-6 border-t border-white/10 grid grid-cols-3 gap-3 sm:gap-4 max-w-lg">
                <div>
                  <p className="text-base sm:text-xl font-extrabold text-white">₱1,000</p>
                  <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium leading-tight mt-0.5">Hold & Deposit</p>
                </div>
                <div>
                  <p className="text-base sm:text-xl font-extrabold text-white">3 Steps</p>
                  <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium leading-tight mt-0.5">No Account Needed</p>
                </div>
                <div>
                  <p className="text-base sm:text-xl font-extrabold text-white">24/7</p>
                  <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium leading-tight mt-0.5">Naga & Bicol Support</p>
                </div>
              </div>
            </div>

            {/* Right Embedded Booking Widget Card (5 cols) */}
            <div className="lg:col-span-5 min-w-0 w-full">
              <div className="bg-white rounded-2xl sm:rounded-3xl shadow-elevated border border-slate-200/80 p-4 sm:p-6 space-y-4 sm:space-y-5">
                {/* Segmented Service Toggle */}
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setHeroTab('RENTAL')}
                    className={`py-2.5 px-2.5 sm:px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      heroTab === 'RENTAL'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Car className="w-3.5 h-3.5 text-brand-blue shrink-0" />
                    <span className="truncate">Car Rental</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroTab('TRANSFER')}
                    className={`py-2.5 px-2.5 sm:px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      heroTab === 'TRANSFER'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Plane className="w-3.5 h-3.5 text-brand-blue shrink-0" />
                    <span className="truncate sm:hidden">Transfers</span>
                    <span className="hidden sm:inline truncate">Airport / Map Transfer</span>
                  </button>
                </div>

                {heroTab === 'RENTAL' ? (
                  <form onSubmit={handleSearch} className="space-y-3.5 sm:space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="min-w-0">
                        <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                          Mode
                        </label>
                        <select
                          value={rentalType}
                          onChange={(e) => setRentalType(e.target.value)}
                          className="w-full min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm sm:text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-brand-blue focus:border-brand-blue focus:outline-none"
                        >
                          <option value="SELF_DRIVE">Self-Drive</option>
                          <option value="WITH_DRIVER">With Driver</option>
                        </select>
                      </div>

                      <div className="min-w-0">
                        <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                          Destination
                        </label>
                        <select
                          value={destinationId}
                          onChange={(e) => setDestinationId(e.target.value)}
                          className="w-full min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm sm:text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-brand-blue focus:border-brand-blue focus:outline-none"
                        >
                          {destinations.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="min-w-0">
                        <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                          Pick-up Date & Time
                        </label>
                        <input
                          type="datetime-local"
                          value={pickupDate}
                          onChange={(e) => setPickupDate(e.target.value)}
                          className="w-full min-w-0 max-w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm sm:text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-brand-blue focus:border-brand-blue focus:outline-none"
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                          Return Date & Time
                        </label>
                        <input
                          type="datetime-local"
                          value={returnDate}
                          onChange={(e) => setReturnDate(e.target.value)}
                          className="w-full min-w-0 max-w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm sm:text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-brand-blue focus:border-brand-blue focus:outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full bg-brand-blue hover:bg-blue-700 text-white font-bold text-sm py-3.5 rounded-xl shadow-md shadow-blue-600/20 flex items-center justify-center gap-2 transition-all"
                    >
                      <Search className="w-4 h-4" />
                      <span>Check Live Availability & Rates</span>
                    </button>

                    <p className="text-[11px] text-center text-slate-500">
                      Instant quote • Free office pickup beside SM City Naga
                    </p>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-slate-900">
                        Chauffeur Pickup & Drop-Off (Bicol Region)
                      </p>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Pin any pickup and drop-off point on our interactive map for instant all-in pricing. Ideal for Bicol International Airport (BIA) & Naga Airport transfers.
                      </p>
                    </div>

                    <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600 font-medium">Naga ⇄ BIA Airport (Sedan)</span>
                        <span className="font-extrabold text-slate-900">₱{liveBiaSedan.toLocaleString('en-PH')}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600 font-medium">Naga ⇄ BIA Airport (Innova / MPV)</span>
                        <span className="font-extrabold text-slate-900">₱{liveBiaSuv.toLocaleString('en-PH')}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600 font-medium">Naga ⇄ BIA Airport (15-Seat Van)</span>
                        <span className="font-extrabold text-slate-900">₱{liveBiaVan.toLocaleString('en-PH')}</span>
                      </div>
                    </div>

                    <Link
                      to="/book?mode=transfer"
                      className="w-full bg-brand-blue hover:bg-blue-700 text-white font-bold text-sm py-3.5 rounded-xl shadow-md shadow-blue-600/20 flex items-center justify-center gap-2 transition-all"
                    >
                      <MapPin className="w-4 h-4" />
                      <span>Open Interactive Pin Map</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 2. SIGNATURE FLEET SHOWCASE                                           */}
      {/* ===================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-widest text-brand-blue">
              Our Fleet
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Choose Your Vehicle
            </h2>
            <p className="text-sm text-slate-500 max-w-xl">
              Sanitized, cold-AC units maintained for city errands, family road trips, and executive travel across Bicol.
            </p>
          </div>

          {/* Clean Category Filter Pills */}
          <div className="inline-flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-soft self-start md:self-auto">
            {[
              { id: 'ALL', label: 'All Vehicles' },
              { id: 'SEDAN', label: 'Sedans' },
              { id: 'SUV_MPV', label: 'MPV / SUV' },
              { id: 'VAN', label: '15-Seater Van' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  selectedCategory === cat.id
                    ? 'bg-brand-navy text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-[380px] bg-slate-200/80 rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredVehicles.map((vehicle) => (
              <VehicleCard key={vehicle.id} vehicle={vehicle} />
            ))}
          </div>
        )}

        <div className="mt-10 text-center">
          <Link
            to="/vehicles"
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-800 hover:text-brand-blue bg-white hover:bg-blue-50/60 border border-slate-200 px-6 py-3 rounded-xl shadow-soft transition-all"
          >
            <span>Explore Full Fleet & Custom Filters</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 3. TWO WAYS TO TRAVEL (SELF-DRIVE VS WITH-DRIVER) + CORE GUARANTEES   */}
      {/* ===================================================================== */}
      <section className="bg-white border-y border-slate-200/80 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-brand-blue">
              Flexible Rental Options
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Drive Yourself or Hire a Chauffeur
            </h2>
            <p className="text-sm text-slate-500">
              Whether you want total privacy for a weekend trip or a stress-free airport transfer, we have you covered.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Self-Drive Card */}
            <div className="bg-slate-50 rounded-3xl border border-slate-200/90 p-7 sm:p-9 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-blue bg-blue-100/80 px-3 py-1 rounded-full">
                    <Car className="w-3.5 h-3.5" /> Self-Drive Rental
                  </span>
                  <span className="text-xs font-bold text-slate-500">From ₱{lowestSelfDrive12.toLocaleString('en-PH')} / 12h</span>
                </div>

                <div>
                  <h3 className="text-2xl font-extrabold text-slate-900">Complete Freedom & Privacy</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Ideal for city errands, private family outings, and flexible Bicol road trips at your own pace.
                  </p>
                </div>

                <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700">
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Valid Driver&apos;s License + Secondary ID (LTMS optional)</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>₱1,000 hold fee doubles as your refundable security deposit</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Same-to-same fuel level — zero fuel markup</span>
                  </li>
                </ul>
              </div>

              <Link
                to="/book?rentalType=SELF_DRIVE"
                className="w-full inline-flex items-center justify-center gap-2 bg-brand-navy hover:bg-slate-800 text-white font-bold text-xs sm:text-sm py-3.5 px-5 rounded-xl transition-all"
              >
                <span>Book Self-Drive Vehicle</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* With-Driver Card */}
            <div className="bg-brand-navy text-white rounded-3xl p-7 sm:p-9 flex flex-col justify-between gap-6 shadow-elevated relative overflow-hidden">
              <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />
              <div className="relative space-y-5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-200 bg-white/10 border border-white/15 px-3 py-1 rounded-full">
                    <Users className="w-3.5 h-3.5" /> With-Driver & Transfers
                  </span>
                  <span className="text-xs font-bold text-emerald-400">Zero Deposit</span>
                </div>

                <div>
                  <h3 className="text-2xl font-extrabold text-white">Executive Chauffeur & Airport Shuttle</h3>
                  <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                    Sit back with polite, experienced local Bicolano drivers for BIA/Naga Airport meetups, weddings, and provincial tours.
                  </p>
                </div>

                <ul className="space-y-2.5 text-xs sm:text-sm text-slate-200">
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>No driver&apos;s license & zero security deposit required</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      Official BIA Airport pickup/drop: Sedan ₱{liveBiaSedan.toLocaleString('en-PH')} · MPV/Innova ₱{liveBiaSuv.toLocaleString('en-PH')} · Van ₱{liveBiaVan.toLocaleString('en-PH')}
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Point-to-point route calculator for Albay, Daet, Caramoan & Manila</span>
                  </li>
                </ul>
              </div>

              <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Link
                  to="/book?mode=transfer"
                  className="inline-flex items-center justify-center gap-2 bg-white text-brand-navy hover:bg-slate-100 font-bold text-xs sm:text-sm py-3.5 px-4 rounded-xl transition-all"
                >
                  <Plane className="w-4 h-4" />
                  <span>Transfer Map</span>
                </Link>
                <Link
                  to="/book?rentalType=WITH_DRIVER"
                  className="inline-flex items-center justify-center gap-2 bg-brand-blue hover:bg-blue-600 text-white font-bold text-xs sm:text-sm py-3.5 px-4 rounded-xl transition-all"
                >
                  <span>Book With Driver</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>

          {/* 4 Minimalist Core Trust Pillars */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-4">
            {[
              {
                icon: <FileCheck2 className="w-5 h-5 text-brand-blue" />,
                title: 'Transparent Rates',
                desc: 'Official fixed rate cards with zero surprise markups.',
              },
              {
                icon: <Calendar className="w-5 h-5 text-brand-blue" />,
                title: 'Live Fleet Calendar',
                desc: 'Real-time availability prevents double bookings.',
              },
              {
                icon: <ShieldCheck className="w-5 h-5 text-brand-blue" />,
                title: 'Verified & Insured',
                desc: 'Clean, regularly serviced vehicles with full coverage.',
              },
              {
                icon: <PhoneCall className="w-5 h-5 text-brand-blue" />,
                title: '24/7 Bicol Support',
                desc: 'Fast local dispatch beside SM City Naga anytime.',
              },
            ].map((item, idx) => (
              <div key={idx} className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
                  {item.icon}
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900">{item.title}</h4>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 4. STREAMLINED 3-STEP HOW IT WORKS + INTERACTIVE GUIDE                */}
      {/* ===================================================================== */}
      <section id="process" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-widest text-brand-blue">
              How It Works
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Book Online in 3 Simple Steps
            </h2>
            <p className="text-sm text-slate-500 max-w-xl">
              No account registration required. Reserve straight from your phone in under 3 minutes.
            </p>
          </div>

          <div className="inline-flex bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-soft self-start md:self-auto">
            {[
              { id: 'steps' as const, label: '3-Step Process' },
              { id: 'requirements' as const, label: 'Requirements' },
              { id: 'policies' as const, label: 'Deposit & Fuel' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveGuideTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  activeGuideTab === tab.id
                    ? 'bg-brand-navy text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activeGuideTab === 'steps' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-fadeIn">
            {[
              {
                num: '01',
                icon: <Car className="w-5 h-5 text-brand-blue" />,
                title: 'Pick Car, Destination & Dates',
                desc: 'See instant availability and live pricing for Self-Drive, With-Driver, or Airport Transfer on a single screen.',
              },
              {
                num: '02',
                icon: <CreditCard className="w-5 h-5 text-brand-blue" />,
                title: 'Enter Details & Lock Schedule',
                desc: 'Submit your contact info and send the ₱1,000 reservation hold via GCash, Maya, or Bank Transfer to block your unit.',
              },
              {
                num: '03',
                icon: <KeyRound className="w-5 h-5 text-brand-blue" />,
                title: 'Pick Up & Hit the Road',
                desc: 'Present your valid ID at our office beside SM City Naga (or doorstep delivery), settle the balance, and drive away!',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="bg-white rounded-2xl border border-slate-200/80 p-7 shadow-soft flex flex-col justify-between gap-4"
              >
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center">
                    {step.icon}
                  </div>
                  <span className="text-3xl font-black text-slate-200 tracking-tighter">{step.num}</span>
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900 mb-1.5">{step.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeGuideTab === 'requirements' && (
          <div id="requirements" className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-soft animate-fadeIn">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-8 space-y-3">
                {[
                  {
                    key: 'license' as const,
                    title: "Valid Philippine Driver's License",
                    desc: 'Non-Professional or Professional physical card (or eGovPH digital copy).',
                    tag: 'Required',
                  },
                  {
                    key: 'secondaryId' as const,
                    title: '1 Secondary Valid Government / Company ID',
                    desc: 'Passport, UMID, PhilSys, Postal ID, Company/Student ID, or Proof of Billing.',
                    tag: 'Required',
                  },
                  {
                    key: 'ltms' as const,
                    title: 'LTO LTMS Portal QR Code',
                    desc: 'Optional fast-track verification — can be skipped if you carry your physical license.',
                    tag: 'Optional',
                  },
                  {
                    key: 'fee' as const,
                    title: '₱1,000 Reservation Hold / Refundable Deposit',
                    desc: 'Paid via GCash, Maya, or BDO to block your dates; refunded on clean return.',
                    tag: 'Hold Fee',
                  },
                ].map((item) => (
                  <label
                    key={item.key}
                    className={`flex items-start gap-3.5 p-4 rounded-2xl border transition-all cursor-pointer ${
                      checklist[item.key]
                        ? 'bg-blue-50/50 border-blue-200'
                        : 'bg-slate-50 border-slate-200/80 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checklist[item.key]}
                      onChange={(e) => setChecklist({ ...checklist, [item.key]: e.target.checked })}
                      className="mt-1 w-4 h-4 text-brand-blue rounded border-slate-300 focus:ring-brand-blue"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">{item.title}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                          {item.tag}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                    </div>
                  </label>
                ))}
              </div>

              <div className="lg:col-span-4 bg-brand-navy text-white rounded-2xl p-6 space-y-4">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-blue-300 font-bold">
                    Readiness Check
                  </span>
                  <div className="mt-1 flex items-baseline justify-between">
                    <h4 className="text-2xl font-extrabold">{readyCount} / 4 Ready</h4>
                    <span className="text-sm font-bold text-emerald-400">
                      {Math.round((readyCount / 4) * 100)}%
                    </span>
                  </div>
                  <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden mt-2">
                    <div
                      className="bg-emerald-400 h-full rounded-full transition-all duration-300"
                      style={{ width: `${(readyCount / 4) * 100}%` }}
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed flex items-start gap-2">
                  <Info className="w-4 h-4 text-blue-300 shrink-0 mt-0.5" />
                  <span>
                    Don&apos;t have a license on hand? Upload later via Messenger or choose <strong>With-Driver</strong> with zero ID requirements.
                  </span>
                </p>
                <Link
                  to="/book"
                  className="w-full inline-flex items-center justify-center gap-2 bg-brand-blue hover:bg-blue-600 text-white font-bold text-xs py-3 rounded-xl transition-all"
                >
                  <span>Start Booking</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {activeGuideTab === 'policies' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-fadeIn">
            {[
              {
                icon: <CreditCard className="w-5 h-5 text-brand-blue" />,
                title: 'Deposit & Reschedule Policy',
                desc: 'The ₱1,000 hold fee locks your dates and serves as your security deposit. Non-refundable on cancellation (rescheduling permitted). Refunded on the spot upon clean return.',
              },
              {
                icon: <Sparkles className="w-5 h-5 text-brand-blue" />,
                title: 'Clean Return Guarantee',
                desc: 'Return the unit clean to get 100% of your deposit back. If returned unwashed, standard carwash fees apply: ₱300 (Sedan) or ₱400 (MPV / Van).',
              },
              {
                icon: <Clock className="w-5 h-5 text-brand-blue" />,
                title: 'Same-to-Same Fuel Policy',
                desc: 'Vehicles are released with a noted fuel gauge level. Simply return at the matching level — no inflated refuel charges.',
              },
            ].map((p, i) => (
              <div key={i} className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-soft space-y-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">{p.icon}</div>
                <h4 className="font-bold text-base text-slate-900">{p.title}</h4>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">{p.desc}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* 5. OFFICIAL RATE GUIDE TABLE                                          */}
      {/* ===================================================================== */}
      <section id="rates" className="bg-white border-y border-slate-200/80 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div className="space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-widest text-brand-blue">
                Official Pricelist
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                Transparent Destination Rates
              </h2>
              <p className="text-sm text-slate-500">
                Live rates synced directly with our Naga dispatch system. Weekly and monthly discounts available.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
              <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setRateGuideMode('SELF_DRIVE')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
                    rateGuideMode === 'SELF_DRIVE'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Self-Drive
                </button>
                <button
                  type="button"
                  onClick={() => setRateGuideMode('WITH_DRIVER')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
                    rateGuideMode === 'WITH_DRIVER'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  With Driver
                </button>
              </div>
              <Link
                to="/rates#calculator"
                className="inline-flex items-center gap-2 bg-brand-navy hover:bg-slate-800 text-white font-bold text-xs px-5 py-3 rounded-xl transition-all"
              >
                <span>Open Full Rate Calculator</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="overflow-x-auto bg-white rounded-2xl border border-slate-200/90 shadow-soft">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase tracking-wider font-bold">
                <tr>
                  <th className="py-3.5 px-5">Destination</th>
                  <th className="py-3.5 px-4">Sedan (12h)</th>
                  <th className="py-3.5 px-4">Sedan (24h)</th>
                  <th className="py-3.5 px-4">SUV / MPV (12h)</th>
                  <th className="py-3.5 px-4">SUV / MPV (24h)</th>
                  <th className="py-3.5 px-4">Van NV350 ({rateGuideMode === 'SELF_DRIVE' ? 'Self-Drive' : 'With Driver'})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {destinations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                      Loading official rates...
                    </td>
                  </tr>
                ) : (
                  destinations.map((d) => {
                    const r = getDynamicRatesForDestination(d.id);
                    return (
                      <tr key={d.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-5 font-bold text-slate-900">{d.name}</td>
                        <td className="py-3.5 px-4 text-slate-600">{r.sedan12}</td>
                        <td className="py-3.5 px-4 font-bold text-brand-navy">{r.sedan24}</td>
                        <td className="py-3.5 px-4 text-slate-600">{r.suv12}</td>
                        <td className="py-3.5 px-4 font-bold text-brand-navy">{r.suv24}</td>
                        <td className="py-3.5 px-4 font-semibold text-slate-800">{r.van}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 6. VERIFIED REVIEWS + SLEEK FLEET PARTNER CALLOUT                     */}
      {/* ===================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 space-y-16">
        <div className="space-y-10">
          <div className="text-center max-w-xl mx-auto space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-widest text-brand-blue">
              Customer Reviews
            </span>
            <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
              Trusted Across Camarines Sur
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                name: 'Dr. Raymond Mendoza',
                role: 'Family Trip to Albay & Sorsogon',
                text: 'Rented the Toyota Innova for our 5-day Bicol family trip. The car smelled brand new, cool AC, and booking online with GCash was effortless.',
                vehicle: 'Toyota Innova AT',
              },
              {
                name: 'Janice Villafuerte',
                role: 'Corporate Shuttle Service',
                text: 'Booked the Nissan NV350 with driver for our regional conference. Kuya driver was polite, punctual, and drove smoothly from Naga to Daet.',
                vehicle: 'Nissan NV350 Urvan',
              },
              {
                name: 'Mark Lester Ramos',
                role: 'Self-Drive Weekend Trip',
                text: 'Smooth verification and super fuel-efficient Vios 2025. The Custoworks dispatch team is prompt, responsive, and easy to transact with.',
                vehicle: 'Toyota Vios 2025 AT',
              },
            ].map((t, idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-soft flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex gap-1 text-amber-400">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-amber-400" />
                    ))}
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">“{t.text}”</p>
                </div>
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <h4 className="font-bold text-slate-900">{t.name}</h4>
                    <p className="text-slate-400">{t.role}</p>
                  </div>
                  <span className="bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg font-semibold text-[11px]">
                    {t.vehicle}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Clean Restrained Partner Banner (Single High-Impact Card) */}
        <div className="bg-brand-navy rounded-3xl p-8 sm:p-10 text-white shadow-elevated flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 relative overflow-hidden">
          <div className="absolute -right-24 -top-24 w-72 h-72 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
          <div className="relative space-y-3 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              Fleet Tie-Up Program • Naga City
            </span>
            <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Own a Car? Earn <span className="text-emerald-400">80% Net Payout</span> Every Rental.
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              List your sedan, MPV, or van with Custoworks. We manage customer screening, GPS tracking, contracts, and dispatch for a flat 20% management fee.
            </p>
          </div>

          <div className="relative flex flex-col sm:flex-row gap-3 shrink-0 w-full lg:w-auto">
            <Link
              to="/partner"
              className="inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm px-6 py-3.5 rounded-xl transition-all"
            >
              <span>Become a Partner</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/partner#calculator"
              className="inline-flex items-center justify-center bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm px-5 py-3.5 rounded-xl transition-all"
            >
              Estimate Earnings
            </Link>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 7. LOCAL SPONSORS & CONTACT SECTION                                   */}
      {/* ===================================================================== */}
      <LocalSponsorBanner />
      <ContactSection id="contact" />
    </div>
  );
};
