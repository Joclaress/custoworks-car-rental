import React, { useEffect, useState } from 'react';
import {
  X,
  Car,
  Save,
  Upload,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import { api, clearClientCache } from '../../lib/api';
import { Vehicle } from '../../types';

interface AdminEditVehicleModalProps {
  vehicle: Vehicle | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export const AdminEditVehicleModal: React.FC<AdminEditVehicleModalProps> = ({
  vehicle,
  onClose,
  onSaved,
}) => {
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photoSuccess, setPhotoSuccess] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');

  const [form, setForm] = useState({
    name: '',
    category: 'SEDAN' as 'SEDAN' | 'SUV_MPV' | 'VAN',
    make: '',
    model: '',
    year: 2025,
    transmission: 'AT' as 'AT' | 'MT',
    seats: 5,
    fuelType: 'Gasoline',
    color: '',
    plateNumber: '',
    status: 'AVAILABLE' as 'AVAILABLE' | 'UNAVAILABLE' | 'MAINTENANCE',
    allowSelfDrive: true,
    allowWithDriver: true,
    isPublished: true,
    description: '',
  });

  useEffect(() => {
    if (!vehicle) return;
    setError(null);
    setPhotoSuccess(null);
    setPreviewUrl(vehicle.images?.[0]?.url || '/images/hero.jpg');
    setForm({
      name: vehicle.name || '',
      category: (vehicle.category as any) || 'SEDAN',
      make: vehicle.make || '',
      model: vehicle.model || '',
      year: vehicle.year || 2025,
      transmission: (vehicle.transmission as any) || 'AT',
      seats: vehicle.seats || 5,
      fuelType: vehicle.fuelType || 'Gasoline',
      color: vehicle.color || '',
      plateNumber: vehicle.plateNumber || '',
      status: (vehicle.status as any) || 'AVAILABLE',
      allowSelfDrive: vehicle.allowSelfDrive !== false,
      allowWithDriver: vehicle.allowWithDriver !== false,
      isPublished: vehicle.isPublished !== false,
      description: vehicle.description || '',
    });
  }, [vehicle]);

  if (!vehicle) return null;

  const handlePhotoUpload = async (file: File) => {
    setUploadingPhoto(true);
    setError(null);
    setPhotoSuccess(null);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await api.post<{ image: { id: string; url: string } }>(
        `/vehicles/${vehicle.id}/images`,
        fd
      );
      if (res.image?.id) {
        await api.post(`/vehicles/${vehicle.id}/images/${res.image.id}/primary`);
      }
      if (res.image?.url) setPreviewUrl(res.image.url);
      clearClientCache();
      setPhotoSuccess('Vehicle photo updated!');
      await onSaved();
    } catch (err: any) {
      setError(err?.message || 'Failed to upload vehicle photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api.patch(`/vehicles/${vehicle.id}`, {
        name: form.name.trim(),
        category: form.category,
        make: form.make.trim(),
        model: form.model.trim(),
        year: Number(form.year) || 2025,
        transmission: form.transmission,
        seats: Number(form.seats) || 5,
        fuelType: form.fuelType.trim() || null,
        color: form.color.trim() || null,
        plateNumber: form.plateNumber.trim() || null,
        status: form.status,
        allowSelfDrive: form.allowSelfDrive,
        allowWithDriver: form.allowWithDriver,
        isPublished: form.isPublished,
        description: form.description.trim() || null,
      });
      clearClientCache();
      await onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save vehicle changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] bg-slate-950/85 backdrop-blur-sm flex flex-col justify-end sm:justify-center sm:items-center p-0 sm:p-4">
      <div className="bg-[#0e1525] border border-slate-800 rounded-t-3xl sm:rounded-3xl w-full max-w-2xl max-h-[94vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Sticky Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-slate-800 bg-[#0b1220] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/25 text-blue-400 flex items-center justify-center shrink-0">
              <Car className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                Edit Vehicle Unit
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Update name, plate number, status, photo, and specs.
              </p>
            </div>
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto admin-scroll p-4 sm:p-5 space-y-4">
          {error && (
            <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3 text-xs text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {photoSuccess && (
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 text-xs text-emerald-300 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{photoSuccess}</span>
            </div>
          )}

          {/* Photo Preview + Upload */}
          <div className="bg-[#0b1220] border border-slate-800 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3.5">
            <img
              src={previewUrl || '/images/hero.jpg'}
              alt={form.name}
              className="w-full sm:w-28 h-32 sm:h-20 object-cover rounded-xl border border-slate-700 bg-slate-900 shrink-0"
            />
            <div className="flex-1 space-y-1.5">
              <p className="text-xs font-bold text-white">Vehicle Display Photo</p>
              <p className="text-[11px] text-slate-400">
                Upload a new photo (JPG, PNG, or WEBP) to update this unit&apos;s primary image.
              </p>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-bold cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5 text-blue-400" />
                <span>{uploadingPhoto ? 'Uploading Photo...' : 'Change Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingPhoto}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePhotoUpload(f);
                  }}
                />
              </label>
            </div>
          </div>

          {/* Name & Plate Number */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Unit Display Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Mitsubishi Mirage G4 AT (Unit #2)"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Plate Number</label>
              <input
                type="text"
                value={form.plateNumber}
                onChange={(e) => setForm({ ...form, plateNumber: e.target.value })}
                placeholder="e.g. MIR-4422"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-mono font-bold text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Make, Model, Year */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Make / Brand *</label>
              <input
                type="text"
                required
                value={form.make}
                onChange={(e) => setForm({ ...form, make: e.target.value })}
                placeholder="Mitsubishi"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Model Group *</label>
              <input
                type="text"
                required
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="Mirage G4"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Model Year</label>
              <input
                type="number"
                min={1995}
                max={2035}
                value={form.year}
                onChange={(e) => setForm({ ...form, year: Number(e.target.value) || 2025 })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-bold text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Category, Transmission, Seats, Color, Fuel */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as any })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
              >
                <option value="SEDAN">Sedan</option>
                <option value="SUV_MPV">SUV / MPV</option>
                <option value="VAN">Van</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Transmission</label>
              <select
                value={form.transmission}
                onChange={(e) => setForm({ ...form, transmission: e.target.value as any })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
              >
                <option value="AT">Automatic (AT)</option>
                <option value="MT">Manual (MT)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Seats</label>
              <input
                type="number"
                min={1}
                max={30}
                value={form.seats}
                onChange={(e) => setForm({ ...form, seats: Number(e.target.value) || 5 })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-bold text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Color</label>
              <input
                type="text"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                placeholder="Silver"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Unit Status & Fuel */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Operational Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as any })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
              >
                <option value="AVAILABLE">Available (Bookable)</option>
                <option value="MAINTENANCE">In Maintenance (Blocked)</option>
                <option value="UNAVAILABLE">Unavailable / Out of Service</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Fuel Type</label>
              <input
                type="text"
                value={form.fuelType}
                onChange={(e) => setForm({ ...form, fuelType: e.target.value })}
                placeholder="Gasoline / Diesel"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Toggles: Self-Drive, With Driver, Storefront Card */}
          <div className="bg-[#0b1220] border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.allowSelfDrive}
                  onChange={(e) => setForm({ ...form, allowSelfDrive: e.target.checked })}
                  className="w-4 h-4 rounded accent-blue-600"
                />
                Allow Self-Drive
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.allowWithDriver}
                  onChange={(e) => setForm({ ...form, allowWithDriver: e.target.checked })}
                  className="w-4 h-4 rounded accent-blue-600"
                />
                Allow With Driver
              </label>
            </div>

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-white flex items-center gap-1.5">
                  {form.isPublished ? (
                    <Eye className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-indigo-400" />
                  )}
                  <span>Show as Card on Public Website</span>
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Keep OFF for extra sibling units (e.g. Mirage Unit #2–#5) so customers see 1 clean Mirage card while all 5 stay bookable.
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                className="w-5 h-5 rounded accent-emerald-500 shrink-0 cursor-pointer"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Description / Notes</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Optional unit notes or storefront description..."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Sticky-style Footer Buttons */}
          <div className="pt-3 border-t border-slate-800 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 safe-area-pb">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-extrabold text-xs shadow-md shadow-blue-600/25 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving Changes...' : 'Save Vehicle Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
