import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatPeso(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(Number(amount))) return '₱0.00';
  return '₱' + Number(amount).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatDate(dateString: string | Date, withTime = true): string {
  if (!dateString) return '-';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  });
}

export function getStatusColor(status: string) {
  switch (status) {
    case 'CONFIRMED':
    case 'APPROVED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'ONGOING':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'DRAFT':
    case 'PENDING_PAYMENT':
    case 'PAYMENT_VERIFICATION':
    case 'PENDING_REQUIREMENTS':
    case 'REQUIREMENTS_REVIEW':
    case 'SUBMITTED':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'COMPLETED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'CANCELLED':
    case 'REJECTED':
    case 'EXPIRED':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'REUPLOAD_REQUESTED':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    default:
      return 'bg-slate-50 text-slate-700 border-slate-200';
  }
}

export function getStatusLabel(status?: string | null) {
  if (!status) return '';
  return String(status).replace(/_/g, ' ');
}

const CATEGORY_ORDER: Record<string, number> = {
  SEDAN: 1,
  SUV_MPV: 2,
  VAN: 3,
};

function extractUnitNumber(name?: string | null): number {
  if (!name) return 1;
  const match = name.match(/unit\s*#?\s*(\d+)/i);
  return match ? Number(match[1]) : 1;
}

/**
 * Sorts vehicles cleanly in ascending fleet order:
 * Category (Sedan -> SUV/MPV -> Van) -> Seats asc -> Model name asc -> Unit # (1, 2, 3, 4, 5).
 */
export function sortVehiclesAscending<
  T extends { category?: string | null; seats?: number | null; model?: string | null; name?: string | null }
>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const catA = CATEGORY_ORDER[a.category || ''] ?? 99;
    const catB = CATEGORY_ORDER[b.category || ''] ?? 99;
    if (catA !== catB) return catA - catB;

    const seatsA = Number(a.seats) || 0;
    const seatsB = Number(b.seats) || 0;
    if (seatsA !== seatsB) return seatsA - seatsB;

    const modelA = (a.model || a.name || '').replace(/\s*\(Unit\s*#?\d+\)\s*$/i, '').trim().toLowerCase();
    const modelB = (b.model || b.name || '').replace(/\s*\(Unit\s*#?\d+\)\s*$/i, '').trim().toLowerCase();
    const modelCmp = modelA.localeCompare(modelB);
    if (modelCmp !== 0) return modelCmp;

    const unitA = extractUnitNumber(a.name);
    const unitB = extractUnitNumber(b.name);
    if (unitA !== unitB) return unitA - unitB;

    return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true });
  });
}

