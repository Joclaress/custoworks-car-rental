import React from 'react';
import { Link } from 'react-router-dom';
import { Vehicle } from '../types';
import { formatPeso } from '../lib/utils';
import { Users, Gauge, Fuel, ArrowRight, ShieldCheck } from 'lucide-react';

export const VehicleCard: React.FC<{ vehicle: Vehicle }> = ({ vehicle }) => {
  const primaryImg =
    vehicle.images?.find((img) => img.isPrimary)?.url ||
    vehicle.images?.[0]?.url ||
    '/images/hero.jpg';

  const selfDriveRate = vehicle.startingRates?.SELF_DRIVE;
  const selfDrive12Rate = (vehicle.startingRates as any)?.SELF_DRIVE_12;
  const withDriverRate = vehicle.startingRates?.WITH_DRIVER;

  const headlineRate = vehicle.allowSelfDrive
    ? selfDriveRate || selfDrive12Rate || withDriverRate
    : withDriverRate;
  const headlineUnit =
    vehicle.allowSelfDrive && !selfDriveRate && selfDrive12Rate ? '/ 12h' : '/ 24h';

  const fleetCount = Number((vehicle as any).fleetCount) || 1;
  const availableFleetCount = Number((vehicle as any).availableFleetCount) || 1;

  return (
    <article className="bg-white rounded-2xl border border-slate-200/80 shadow-soft hover:shadow-elevated hover:-translate-y-1 transition-all duration-300 overflow-hidden flex flex-col group">
      {/* Studio Image Header */}
      <Link to={`/vehicles/${vehicle.slug}`} className="relative aspect-[16/10] bg-slate-100 overflow-hidden block">
        <img
          src={primaryImg}
          alt={vehicle.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
        />
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/45 to-transparent pointer-events-none" />

        {/* Clean Top Pills */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <span className="bg-brand-navy/85 backdrop-blur-md text-white text-[10px] font-bold px-2.5 py-1 rounded-lg uppercase tracking-wider">
            {vehicle.category.replace('_', ' / ')}
          </span>
          {vehicle.isFeatured && (
            <span className="bg-amber-400 text-slate-950 text-[10px] font-extrabold px-2 py-1 rounded-lg uppercase tracking-wider">
              Popular
            </span>
          )}
        </div>

        <div className="absolute top-3 right-3">
          <span className="bg-white/95 backdrop-blur-md text-slate-800 font-bold text-[11px] px-2.5 py-1 rounded-lg shadow-xs">
            {vehicle.transmission === 'AT' ? 'Automatic' : 'Manual'}
          </span>
        </div>

        {fleetCount > 1 && (
          <div className="absolute bottom-2.5 left-3">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-white bg-emerald-600/90 backdrop-blur-sm px-2.5 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-white" />
              {availableFleetCount} of {fleetCount} Units Ready
            </span>
          </div>
        )}
      </Link>

      {/* Card Body */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          {/* Title & Year */}
          <div className="flex items-start justify-between gap-2">
            <Link to={`/vehicles/${vehicle.slug}`} className="group-hover:text-brand-blue transition-colors">
              <h3 className="font-extrabold text-base sm:text-lg text-slate-900 leading-snug">
                {vehicle.name}
              </h3>
            </Link>
            {vehicle.year && (
              <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
                {vehicle.year}
              </span>
            )}
          </div>

          {/* Minimalist Spec Strip */}
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium py-2.5 border-y border-slate-100">
            <span className="inline-flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-slate-400" />
              {vehicle.transmission === 'AT' ? 'Auto' : 'Manual'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              {vehicle.seats} Seats
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Fuel className="w-3.5 h-3.5 text-slate-400" />
              {vehicle.fuelType || 'Gasoline'}
            </span>
          </div>

          {/* Mode Tags */}
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            {vehicle.allowSelfDrive && (
              <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg">
                <ShieldCheck className="w-3 h-3" /> Self-Drive
              </span>
            )}
            {vehicle.allowWithDriver && (
              <span className="inline-flex items-center gap-1 text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg">
                With Driver
              </span>
            )}
          </div>
        </div>

        {/* Clean Pricing + Action Row */}
        <div className="pt-3 border-t border-slate-100 space-y-3">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {vehicle.allowSelfDrive ? 'Starting Rate' : 'With Driver Rate'}
              </p>
              <div className="flex items-baseline gap-1">
                <span className="text-xl font-black text-slate-900 tracking-tight">
                  {headlineRate ? formatPeso(headlineRate) : 'Inquire'}
                </span>
                {headlineRate && (
                  <span className="text-xs font-medium text-slate-500">{headlineUnit}</span>
                )}
              </div>
            </div>

            {vehicle.allowSelfDrive && selfDrive12Rate && (
              <div className="text-right">
                <span className="text-[10px] font-semibold text-slate-400 block">12h Quick Trip</span>
                <span className="text-xs font-bold text-slate-700">{formatPeso(selfDrive12Rate)}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-5 gap-2">
            <Link
              to={`/vehicles/${vehicle.slug}`}
              className="col-span-2 text-center py-2.5 px-3 rounded-xl text-xs font-bold border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors"
            >
              Details
            </Link>
            <Link
              to={`/book?vehicleId=${vehicle.id}`}
              className="col-span-3 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold bg-brand-blue hover:bg-blue-700 text-white shadow-sm shadow-blue-600/20 transition-all"
            >
              <span>Book Now</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
};
