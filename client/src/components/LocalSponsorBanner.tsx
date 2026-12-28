import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../lib/api';
import {
  Sparkles,
  MapPin,
  ExternalLink,
  PhoneCall,
  ArrowRight,
  CheckCircle2,
  Megaphone,
  Building2,
  Utensils,
  Compass,
  Wrench,
  ShoppingBag,
  X,
  MessageCircle,
  Calendar,
  Upload,
  Camera,
  Trash2,
  BadgeCheck,
  Users,
  ShieldCheck,
  Gift,
} from 'lucide-react';

export interface SponsorSlot {
  id: string;
  category: 'HOTEL' | 'FOOD' | 'ADVENTURE' | 'AUTOCARE' | 'RETAIL';
  categoryLabel: string;
  title: string;
  location: string;
  image: string;
  description: string;
  suggestedPerk: string;
  isAvailable: boolean;
  monthlyFee?: number;
  activeBusiness?: {
    name: string;
    tagline: string;
    websiteUrl: string;
    phone: string;
  };
}

const CATEGORY_FALLBACK_IMAGES: Record<SponsorSlot['category'], string> = {
  AUTOCARE: '/images/carwash.jpg',
  HOTEL: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80',
  FOOD: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=80',
  ADVENTURE: 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=900&q=80',
  RETAIL: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=900&q=80',
};

const DEFAULT_FLAGSHIP_SLOT: SponsorSlot = {
  id: 'custoworks-carwash-detailing',
  category: 'AUTOCARE',
  categoryLabel: 'Carwash & Detailing',
  title: 'Custoworks Carwash & Detailing',
  location: 'Carnation St. CBD II, Brgy. Triangulo (Beside SM City Naga)',
  image: '/images/carwash.jpg',
  description:
    'Snow foam exterior wash, deep interior sanitization, engine bay detailing, and acid rain removal right beside SM City Naga.',
  suggestedPerk: 'Priority Fast Lane Wash & Free Tire Dressing for Custoworks Renters',
  isAvailable: false,
  monthlyFee: 3000,
  activeBusiness: {
    name: 'Custoworks Carwash and Detailing',
    tagline: 'Official Auto Detailing Partner of Custoworks in Naga City',
    websiteUrl: 'https://www.facebook.com/profile.php?id=61586727264046',
    phone: '0961 722 5326',
  },
};

const OPEN_TEMPLATE_SLOTS: SponsorSlot[] = [
  {
    id: 'slot-hotel-resort',
    category: 'HOTEL',
    categoryLabel: 'Hotels & Resorts',
    title: 'Featured Hotel & Resort Partner',
    location: 'Naga City, Camarines Sur, or Albay',
    image: CATEGORY_FALLBACK_IMAGES.HOTEL,
    description:
      'Put your rooms, boutique hotel, or beach resort in front of arriving tourists, families, and corporate guests with booked cars.',
    suggestedPerk: 'Recommended perk: 10% off room rate or complimentary guest parking',
    isAvailable: true,
    monthlyFee: 3000,
  },
  {
    id: 'slot-food-dining',
    category: 'FOOD',
    categoryLabel: 'Dining & Cafes',
    title: 'Featured Restaurant & Cafe Partner',
    location: 'Magsaysay Ave, Centro Naga, or Pili',
    image: CATEGORY_FALLBACK_IMAGES.FOOD,
    description:
      'Showcase authentic Bicolano dining, coffee spots, or family grills to road trippers exploring Naga City and nearby towns.',
    suggestedPerk: 'Recommended perk: Free dessert, appetizer, or 10% off with rental slip',
    isAvailable: true,
    monthlyFee: 3000,
  },
  {
    id: 'slot-tours-adventure',
    category: 'ADVENTURE',
    categoryLabel: 'Tours & Adventure',
    title: 'Featured Tours & Adventure Partner',
    location: 'Caramoan, CWC Pili, or Mt. Mayon Albay',
    image: CATEGORY_FALLBACK_IMAGES.ADVENTURE,
    description:
      'Reach active travelers ready to book island hopping, ATV trails, wakeboarding, and guided Bicol excursions.',
    suggestedPerk: 'Recommended perk: ₱300 tour voucher or free gear rental for renters',
    isAvailable: true,
    monthlyFee: 3000,
  },
  {
    id: 'slot-autocare-gas',
    category: 'AUTOCARE',
    categoryLabel: 'Auto Care & Fuel',
    title: 'Featured Gas Station & Auto Shop',
    location: 'Naga City & Maharlika Highway',
    image: 'https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=900&q=80',
    description:
      'Connect with daily motorists, shuttle drivers, and long-distance travelers looking for reliable fuel, tires, and road essentials.',
    suggestedPerk: 'Recommended perk: Free tire air check or fuel loyalty discount',
    isAvailable: true,
    monthlyFee: 3000,
  },
  {
    id: 'slot-retail-pasalubong',
    category: 'RETAIL',
    categoryLabel: 'Pasalubong & Retail',
    title: 'Featured Pasalubong & Souvenir Hub',
    location: 'Naga City & Camarines Sur',
    image: CATEGORY_FALLBACK_IMAGES.RETAIL,
    description:
      'Capture balikbayans and airport travelers picking up pili nuts, Bicol delicacies, and local crafts before heading home.',
    suggestedPerk: 'Recommended perk: 5% off pasalubong boxes for Custoworks renters',
    isAvailable: true,
    monthlyFee: 3000,
  },
];

const resolveSponsorImage = (url?: string | null, category: SponsorSlot['category'] = 'HOTEL') => {
  if (!url) return CATEGORY_FALLBACK_IMAGES[category] || CATEGORY_FALLBACK_IMAGES.HOTEL;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/images/')) return url;
  return api.getFileUrl(url);
};

const normalizeCategory = (cat?: string): SponsorSlot['category'] => {
  const c = String(cat || '').toUpperCase();
  if (c === 'HOTEL' || c === 'FOOD' || c === 'ADVENTURE' || c === 'AUTOCARE' || c === 'RETAIL') return c;
  return 'HOTEL';
};

export const LocalSponsorBanner: React.FC = () => {
  const [liveSponsors, setLiveSponsors] = useState<SponsorSlot[]>([]);
  const [activeTab, setActiveTab] = useState<'ALL' | 'HOTEL' | 'FOOD' | 'ADVENTURE' | 'AUTOCARE' | 'RETAIL'>('ALL');
  const [inquiryModalOpen, setInquiryModalOpen] = useState(false);
  const [inquirySubmitted, setInquirySubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [trialExpiryDate, setTrialExpiryDate] = useState<string>('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    businessName: '',
    contactPerson: '',
    phone: '',
    email: '',
    category: 'Hotels & Resorts',
    placementSlot: 'Featured Partner Placement',
    proposedPerk: '',
    message: '',
  });

  // Sync live active sponsors from Admin Panel / API
  useEffect(() => {
    api
      .get<{ sponsors?: any[] }>('/sponsors')
      .then((res) => {
        if (!Array.isArray(res?.sponsors) || res.sponsors.length === 0) return;
        const mapped: SponsorSlot[] = res.sponsors.map((s) => {
          const cat = normalizeCategory(s.category);
          return {
            id: s.id,
            category: cat,
            categoryLabel: s.categoryLabel || cat,
            title: s.adHeadline || s.businessName,
            location: s.location || 'Naga City, Camarines Sur',
            image: resolveSponsorImage(s.imageUrl, cat),
            description:
              s.tagline ||
              s.notes ||
              `Verified Custoworks local partner in ${s.location || 'Naga City & Bicol'}.`,
            suggestedPerk: s.proposedPerk || 'Exclusive partner privilege for Custoworks renters',
            isAvailable: false,
            monthlyFee: Number(s.monthlyFee) || 3000,
            activeBusiness: {
              name: s.businessName,
              tagline: s.tagline || '',
              websiteUrl: s.websiteUrl || '',
              phone: s.phone || '0961 722 5326',
            },
          };
        });
        setLiveSponsors(mapped);
      })
      .catch(() => {
        // Silently fall back to flagship partner + open category templates
      });
  }, []);

  const allSlots = useMemo(() => {
    const activeList = liveSponsors.length > 0 ? liveSponsors : [DEFAULT_FLAGSHIP_SLOT];
    return [...activeList, ...OPEN_TEMPLATE_SLOTS];
  }, [liveSponsors]);

  const flagshipPartner = useMemo(() => {
    const liveCarwash = liveSponsors.find((s) =>
      `${s.title} ${s.activeBusiness?.name || ''}`.toLowerCase().includes('carwash')
    );
    return liveCarwash || liveSponsors[0] || DEFAULT_FLAGSHIP_SLOT;
  }, [liveSponsors]);

  const filteredSlots = useMemo(() => {
    return activeTab === 'ALL' ? allSlots : allSlots.filter((s) => s.category === activeTab);
  }, [allSlots, activeTab]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: allSlots.length };
    for (const s of allSlots) {
      counts[s.category] = (counts[s.category] || 0) + 1;
    }
    return counts;
  }, [allSlots]);

  const openInquiryForSlot = (slotTitle: string, category: string) => {
    setFormData((prev) => ({
      ...prev,
      placementSlot: slotTitle,
      category,
    }));
    setPhotoFile(null);
    setPhotoPreview(null);
    setInquirySubmitted(false);
    setInquiryModalOpen(true);
  };

  const handlePhotoSelect = (file: File) => {
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (JPG, PNG, or WEBP).');
      return;
    }
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = (e) => setPhotoPreview(e.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const cat = formData.category.toLowerCase();
      let categoryEnum: 'HOTEL' | 'FOOD' | 'ADVENTURE' | 'AUTOCARE' | 'RETAIL' | 'OTHER' = 'HOTEL';
      if (cat.includes('food') || cat.includes('dining') || cat.includes('restaurant') || cat.includes('cafe')) {
        categoryEnum = 'FOOD';
      } else if (cat.includes('adventure') || cat.includes('tour')) {
        categoryEnum = 'ADVENTURE';
      } else if (cat.includes('auto') || cat.includes('carwash') || cat.includes('fuel') || cat.includes('gas')) {
        categoryEnum = 'AUTOCARE';
      } else if (cat.includes('retail') || cat.includes('pasalubong') || cat.includes('shopping')) {
        categoryEnum = 'RETAIL';
      }

      let uploadedImageUrl: string | undefined;
      if (photoFile) {
        try {
          const uploadData = new FormData();
          uploadData.append('file', photoFile);
          const upRes = await api.post<{ success: boolean; url: string }>('/sponsors/upload-photo', uploadData);
          if (upRes?.url) uploadedImageUrl = upRes.url;
        } catch (uploadErr) {
          console.warn('Photo upload error, proceeding with application:', uploadErr);
        }
      }

      const res = await api.post<{ success: boolean; sponsor?: any }>('/sponsors/inquire', {
        businessName: formData.businessName,
        contactPerson: formData.contactPerson,
        phone: formData.phone,
        email: formData.email || undefined,
        category: categoryEnum,
        placementSlot: formData.placementSlot,
        imageUrl: uploadedImageUrl,
        proposedPerk: formData.proposedPerk || undefined,
        websiteUrl: /^https?:\/\//i.test(formData.message.trim()) ? formData.message.trim() : undefined,
        notes: formData.message || undefined,
      });

      const expiry = res?.sponsor?.trialEndsAt ? new Date(res.sponsor.trialEndsAt) : new Date(Date.now() + 14 * 86400000);
      setTrialExpiryDate(
        expiry.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
      );
      setInquirySubmitted(true);
    } catch (err: any) {
      alert(err?.message || 'Error submitting application. Please contact dispatch at 0961 722 5326.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setInquirySubmitted(false);
    setPhotoFile(null);
    setPhotoPreview(null);
    setFormData({
      businessName: '',
      contactPerson: '',
      phone: '',
      email: '',
      category: 'Hotels & Resorts',
      placementSlot: 'Featured Partner Placement',
      proposedPerk: '',
      message: '',
    });
  };

  const renderCategoryIcon = (category: SponsorSlot['category'], className = 'w-3.5 h-3.5') => {
    switch (category) {
      case 'AUTOCARE':
        return <Wrench className={className} />;
      case 'HOTEL':
        return <Building2 className={className} />;
      case 'FOOD':
        return <Utensils className={className} />;
      case 'ADVENTURE':
        return <Compass className={className} />;
      case 'RETAIL':
        return <ShoppingBag className={className} />;
    }
  };

  return (
    <section id="sponsors" className="relative bg-slate-50 py-16 sm:py-24 border-y border-slate-200/80 overflow-hidden">
      {/* Subtle architectural background accent */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-white to-transparent" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
        {/* 1. EDITORIAL HEADER + METRICS STRIP */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 bg-white border border-slate-200 shadow-2xs px-3 py-1.5 rounded-full text-[11px] font-extrabold text-brand-navy uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-brand-blue" />
              <span>Bicol Travel &amp; Local Partner Network</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-950 tracking-tight leading-[1.15]">
              Trusted Local Partners &amp;{' '}
              <span className="text-brand-blue">Featured Sponsors</span>
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Discover curated Naga City &amp; Bicol businesses offering exclusive perks for Custoworks renters — or place your own brand directly in front of incoming travelers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setInquiryModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 bg-slate-950 hover:bg-brand-blue text-white font-bold text-xs sm:text-sm px-5 py-3.5 rounded-2xl shadow-lg shadow-slate-900/10 transition-all hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
            >
              <Megaphone className="w-4 h-4 text-amber-400" />
              <span>Advertise Your Business</span>
              <ArrowRight className="w-4 h-4 opacity-80" />
            </button>
          </div>
        </div>

        {/* Clean Audience Trust Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            { icon: Users, label: 'Monthly Reach', value: '5,000+ Travelers', tone: 'text-blue-600 bg-blue-50' },
            { icon: Gift, label: 'Risk-Free Start', value: '14-Day Free Trial', tone: 'text-emerald-600 bg-emerald-50' },
            { icon: ShieldCheck, label: 'Simple Pricing', value: '₱3,000 / Month Flat', tone: 'text-amber-600 bg-amber-50' },
            { icon: BadgeCheck, label: 'Your Revenue', value: '0% Sales Commission', tone: 'text-indigo-600 bg-indigo-50' },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3.5 flex items-center gap-3 shadow-2xs"
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${stat.tone}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {stat.label}
                  </span>
                  <span className="block text-xs sm:text-sm font-black text-slate-900 truncate">
                    {stat.value}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* 2. FLAGSHIP FEATURED PARTNER SHOWCASE (SPLIT EDITORIAL CARD) */}
        <div className="rounded-3xl overflow-hidden bg-slate-950 border border-slate-800 shadow-2xl grid grid-cols-1 lg:grid-cols-12">
          {/* Left: High-Impact Full-Bleed Photo */}
          <div className="lg:col-span-5 relative min-h-[230px] sm:min-h-[280px] lg:min-h-full bg-slate-900 overflow-hidden">
            <img
              src={flagshipPartner.image}
              alt={flagshipPartner.title}
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-slate-950/20 lg:to-slate-950" />
            <div className="absolute top-4 left-4 inline-flex items-center gap-1.5 bg-slate-950/80 backdrop-blur-md text-cyan-300 border border-cyan-400/30 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
              <span>Flagship Official Partner</span>
            </div>
          </div>

          {/* Right: Editorial Copy & Actions */}
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 text-white flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 px-2.5 py-0.5 rounded-full font-bold">
                  <BadgeCheck className="w-3.5 h-3.5" /> Verified Partner
                </span>
                <span className="text-slate-400 inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>{flagshipPartner.location}</span>
                </span>
              </div>

              <div>
                <h3 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
                  {flagshipPartner.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed max-w-2xl">
                  {flagshipPartner.description}
                </p>
              </div>

              {/* Clean 2x2 Feature Pills */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-1">
                {[
                  'Snow Foam Exterior Wash',
                  'Deep Interior Vacuum & Sanitize',
                  'Engine Bay & Acid Rain Care',
                  '100% Clean-Return Deposit Guarantee',
                ].map((feat) => (
                  <div
                    key={feat}
                    className="flex items-center gap-2 bg-white/[0.05] border border-white/10 rounded-xl px-3 py-2 text-slate-200 font-medium"
                  >
                    <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-4 border-t border-white/10">
              {flagshipPartner.activeBusiness?.websiteUrl && (
                <a
                  href={flagshipPartner.activeBusiness.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 bg-[#1877F2] hover:bg-[#166fe5] text-white font-bold text-xs sm:text-sm px-6 py-3.5 rounded-xl shadow-lg shadow-blue-600/25 transition-all hover:-translate-y-0.5"
                >
                  <span>Visit Carwash Facebook Page</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
              <a
                href={`tel:${(flagshipPartner.activeBusiness?.phone || '09617225326').replace(/\s+/g, '')}`}
                className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs sm:text-sm px-5 py-3.5 rounded-xl transition-all"
              >
                <PhoneCall className="w-4 h-4 text-cyan-300" />
                <span>Call {flagshipPartner.activeBusiness?.phone || '0961 722 5326'}</span>
              </a>
            </div>
          </div>
        </div>

        {/* 3. REFINED CATEGORY SEGMENT BAR */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {(
              [
                { id: 'ALL', label: 'All Partners & Slots' },
                { id: 'AUTOCARE', label: 'Auto Care' },
                { id: 'HOTEL', label: 'Hotels & Resorts' },
                { id: 'FOOD', label: 'Dining & Cafes' },
                { id: 'ADVENTURE', label: 'Tours & Adventure' },
                { id: 'RETAIL', label: 'Pasalubong' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                    active
                      ? 'bg-slate-950 text-white border-slate-950 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-950'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {categoryCounts[tab.id] || 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. PARTNER & AVAILABLE SLOT CARDS GRID */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredSlots.map((slot) => {
            const isActive = !slot.isAvailable;

            return (
              <article
                key={slot.id}
                className={`group rounded-3xl overflow-hidden bg-white flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 ${
                  isActive
                    ? 'border border-cyan-300/90 shadow-md hover:shadow-xl ring-1 ring-cyan-500/10'
                    : 'border border-slate-200/90 shadow-xs hover:shadow-lg hover:border-blue-300'
                }`}
              >
                {/* Media Frame */}
                <div>
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900">
                    <img
                      src={slot.image}
                      alt={slot.title}
                      className={`w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105 ${
                        isActive ? 'opacity-95' : 'opacity-80 grayscale-[18%] group-hover:grayscale-0'
                      }`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />

                    {/* Top Badges */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 bg-slate-950/75 backdrop-blur-md text-white text-[10px] font-bold px-2.5 py-1 rounded-full border border-white/15">
                        {renderCategoryIcon(slot.category, 'w-3 h-3 text-blue-300')}
                        <span>{slot.categoryLabel}</span>
                      </span>

                      {isActive ? (
                        <span className="inline-flex items-center gap-1 bg-emerald-500 text-white text-[10px] font-extrabold px-2.5 py-1 rounded-full shadow-sm">
                          <BadgeCheck className="w-3 h-3" /> Verified Partner
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 bg-white/95 text-slate-900 text-[10px] font-extrabold px-2.5 py-1 rounded-full shadow-sm">
                          Open Category
                        </span>
                      )}
                    </div>

                    {/* Title Overlay */}
                    <div className="absolute bottom-3 left-4 right-4">
                      <h3 className="text-white font-black text-base sm:text-lg leading-snug line-clamp-2">
                        {slot.title}
                      </h3>
                      <p className="flex items-center gap-1 text-slate-200/90 text-[11px] mt-1 truncate">
                        <MapPin className="w-3 h-3 text-amber-400 shrink-0" />
                        <span className="truncate">{slot.location}</span>
                      </p>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-5 space-y-4">
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                      {slot.description}
                    </p>

                    {isActive ? (
                      <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3 flex items-start gap-2.5">
                        <Gift className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="block text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                            Renter Exclusive Perk
                          </span>
                          <p className="text-xs font-bold text-slate-800 mt-0.5 leading-snug">
                            {slot.suggestedPerk}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 flex items-center justify-between gap-3">
                        <div>
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Monthly Placement
                          </span>
                          <span className="text-sm font-black text-slate-950">
                            ₱{(slot.monthlyFee || 3000).toLocaleString()}
                            <span className="text-[11px] font-semibold text-slate-500"> / mo</span>
                          </span>
                        </div>
                        <span className="text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-full">
                          14-Day Free Trial
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="px-5 pb-5 pt-0">
                  <div className="pt-3.5 border-t border-slate-100">
                    {isActive ? (
                      <div className="flex items-center gap-2">
                        {slot.activeBusiness?.phone && (
                          <a
                            href={`tel:${slot.activeBusiness.phone.replace(/\s+/g, '')}`}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold py-2.5 px-3 rounded-xl transition-colors"
                          >
                            <PhoneCall className="w-3.5 h-3.5 text-brand-blue" />
                            <span>Call</span>
                          </a>
                        )}
                        {slot.activeBusiness?.websiteUrl ? (
                          <a
                            href={slot.activeBusiness.websiteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 inline-flex items-center justify-center gap-1.5 bg-brand-blue hover:bg-blue-700 text-white text-xs font-bold py-2.5 px-3 rounded-xl transition-colors shadow-xs"
                          >
                            <span>Visit Page</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openInquiryForSlot(slot.title, slot.categoryLabel)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 bg-brand-navy hover:bg-slate-800 text-white text-xs font-bold py-2.5 px-3 rounded-xl transition-colors"
                          >
                            <span>Inquire</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openInquiryForSlot(slot.title, slot.categoryLabel)}
                        className="w-full inline-flex items-center justify-center gap-2 bg-slate-950 hover:bg-brand-blue text-white font-bold text-xs py-3 px-4 rounded-xl transition-colors cursor-pointer"
                      >
                        <span>Reserve This Slot</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* 5. EXECUTIVE 3-STEP SPONSORSHIP BILLING BAR */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 lg:p-10 shadow-xs space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-100">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-brand-blue">
                Transparent Partnership Terms
              </span>
              <h3 className="text-xl sm:text-2xl font-black text-slate-950 mt-1">
                How Local Sponsorship Works
              </h3>
            </div>
            <div className="inline-flex items-center gap-2 text-xs text-slate-500 bg-slate-50 border border-slate-200 px-3.5 py-2 rounded-xl">
              <Calendar className="w-4 h-4 text-brand-blue shrink-0" />
              <span>Month-to-month · Cancel anytime with zero penalty</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                num: '01',
                title: 'Start with a 14-Day Free Trial',
                desc: 'We publish your photo, offer, and social link across the site free for 14 days so you can see real renter inquiries first.',
                badge: 'No upfront payment',
              },
              {
                num: '02',
                title: 'Flat ₱3,000 / Month',
                desc: 'Continue month-to-month with zero sales commission. You keep 100% of every hotel booking, meal, tour, or sale.',
                badge: '0% commission',
              },
              {
                num: '03',
                title: 'Flexible Monthly Payment',
                desc: 'Settle conveniently via GCash, BDO, UnionBank, or cash at our Naga City office beside SM City Naga.',
                badge: 'GCash · BDO · UnionBank',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="rounded-2xl bg-slate-50/80 border border-slate-200/70 p-5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-black text-brand-blue bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg">
                      STEP {step.num}
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">{step.badge}</span>
                  </div>
                  <h4 className="font-extrabold text-sm sm:text-base text-slate-950">{step.title}</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
            <p className="text-xs text-slate-500">
              Questions? Call or text dispatch directly at{' '}
              <a href="tel:09617225326" className="font-bold text-slate-900 hover:text-brand-blue">
                0961 722 5326
              </a>
              .
            </p>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setInquiryModalOpen(true);
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-brand-blue hover:bg-blue-700 text-white font-bold text-xs sm:text-sm px-6 py-3 rounded-xl shadow-md shadow-blue-600/20 transition-all cursor-pointer"
            >
              <span>Claim Your 14-Day Free Trial Slot</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* APPLICATION MODAL */}
      {inquiryModalOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-xl w-full max-h-[92dvh] overflow-y-auto shadow-2xl border border-slate-200 text-slate-900 relative">
            {/* Modal Header */}
            <div className="sticky top-0 z-10 p-5 sm:p-6 bg-slate-950 text-white flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
                  <Megaphone className="w-3.5 h-3.5" />
                  Local Partner Program
                </span>
                <h3 className="text-lg sm:text-xl font-black mt-0.5">Start Your 14-Day Free Trial</h3>
              </div>
              <button
                type="button"
                onClick={() => setInquiryModalOpen(false)}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6">
              {inquirySubmitted ? (
                <div className="text-center py-4 space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>

                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                      14-Day Free Trial Activated
                    </span>
                    <h4 className="text-xl font-black text-slate-950 mt-2">Application Received!</h4>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto mt-1">
                      Thank you, <strong>{formData.contactPerson || 'Partner'}</strong>! We received your sponsor request for{' '}
                      <strong>{formData.businessName}</strong>.
                    </p>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left space-y-2.5 text-xs">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <span className="text-slate-500 font-semibold">Free Trial Duration:</span>
                      <strong className="text-emerald-700">14 Days (₱0 today)</strong>
                    </div>
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <span className="text-slate-500 font-semibold">Trial Ends On:</span>
                      <strong className="text-slate-900">{trialExpiryDate || '14 Days from today'}</strong>
                    </div>
                    {photoPreview && (
                      <div className="border border-slate-200 rounded-xl p-2 bg-white flex items-center gap-3">
                        <img
                          src={photoPreview}
                          alt="Attached Sponsor Banner"
                          className="w-16 h-12 object-cover rounded-lg border border-slate-200 shrink-0"
                        />
                        <div className="text-xs">
                          <span className="font-bold text-slate-800 block">Photo / Logo Attached</span>
                          <span className="text-[11px] text-emerald-700 font-semibold">Ready for review</span>
                        </div>
                      </div>
                    )}
                    <div className="pt-1">
                      <span className="block font-bold text-slate-800 mb-1">Monthly Renewal Channels (After 14 Days — ₱3,000/mo):</span>
                      <ul className="text-[11px] text-slate-600 space-y-1 list-disc list-inside">
                        <li><strong>GCash:</strong> 0995 382 7972 (Jericho Oclares)</li>
                        <li><strong>BDO:</strong> 0051 6059 4036 (Jericho Oclares)</li>
                        <li><strong>UnionBank:</strong> 1094 5416 4129 (Jericho Oclares)</li>
                      </ul>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
                    <a
                      href={`https://m.me/CustoWorkss?text=${encodeURIComponent(
                        `Hi Custoworks! I submitted a Sponsor Partner application for ${formData.businessName} (${formData.contactPerson}). Looking forward to our 14-day free trial!`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-[#0084FF] hover:bg-[#0073e6] text-white font-bold text-xs px-5 py-3 rounded-xl shadow-sm inline-flex items-center justify-center gap-2"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Message Us on Facebook</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setInquiryModalOpen(false)}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs px-5 py-3 rounded-xl"
                    >
                      Close
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleInquirySubmit} className="space-y-4">
                  <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3.5 text-xs text-slate-700 flex items-start gap-2.5">
                    <Gift className="w-4 h-4 text-brand-blue shrink-0 mt-0.5" />
                    <div>
                      <span className="font-extrabold text-brand-navy block">14-Day Free Trial · ₱0 Upfront</span>
                      <span className="text-[11px] text-slate-600">
                        Continue for flat <strong>₱3,000/month</strong> after trial via GCash, BDO, or UnionBank. Cancel anytime.
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Selected Placement Slot
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={formData.placementSlot}
                      className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-brand-navy"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Business / Hotel Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Villa Caceres / Naga Cafe"
                        value={formData.businessName}
                        onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-brand-blue focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Contact Person *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Juan Dela Cruz"
                        value={formData.contactPerson}
                        onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-brand-blue focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Mobile Number *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="0917 123 4567"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-brand-blue focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        placeholder="partner@business.com"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-brand-blue focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Special Renter Perk / Offer (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 10% off room rate, free coffee, or ₱100 dining voucher"
                      value={formData.proposedPerk}
                      onChange={(e) => setFormData({ ...formData, proposedPerk: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-brand-blue focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Facebook Page / Website Link &amp; Notes
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Paste your Facebook page URL or website link..."
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-brand-blue focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-brand-blue" />
                        <span>Business Photo / Logo / Banner (Optional)</span>
                      </label>
                      {photoPreview && (
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoFile(null);
                            setPhotoPreview(null);
                          }}
                          className="text-rose-600 hover:text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Remove
                        </button>
                      )}
                    </div>

                    {photoPreview ? (
                      <div className="border border-emerald-300 bg-emerald-50/50 rounded-2xl p-2.5 flex items-center gap-3">
                        <img
                          src={photoPreview}
                          alt="Banner Preview"
                          className="w-20 h-14 object-cover rounded-xl border border-slate-200 bg-white shrink-0"
                        />
                        <div className="flex-1 min-w-0 text-left">
                          <p className="text-xs font-bold text-slate-800 truncate">{photoFile?.name}</p>
                          <p className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1 mt-0.5">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Ready to upload
                          </p>
                        </div>
                      </div>
                    ) : (
                      <label className="border-2 border-dashed border-slate-300 hover:border-brand-blue bg-slate-50 hover:bg-blue-50/40 rounded-2xl p-4 flex flex-col items-center justify-center cursor-pointer transition-all text-center group">
                        <div className="w-9 h-9 rounded-xl bg-blue-100 text-brand-blue flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform">
                          <Upload className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-bold text-slate-800">Click to upload photo, logo, or banner</span>
                        <span className="text-[10px] text-slate-500 mt-0.5">JPG, PNG, or WEBP (up to 5MB)</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handlePhotoSelect(file);
                          }}
                        />
                      </label>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full bg-slate-950 hover:bg-brand-blue disabled:opacity-50 text-white font-bold text-xs sm:text-sm py-3.5 rounded-xl shadow-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Megaphone className="w-4 h-4 text-amber-400" />
                    <span>{isSubmitting ? 'Activating 14-Day Trial...' : 'Start 14-Day Free Trial Banner'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
