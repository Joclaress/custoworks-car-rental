import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../lib/api';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  PhoneCall,
  Megaphone,
  CheckCircle,
  X,
  Send,
  BadgeCheck,
  MapPin,
  Gift,
  ArrowRight,
} from 'lucide-react';

export interface RouteAdSlide {
  id: string;
  category: 'AUTOCARE' | 'HOTEL' | 'FOOD' | 'ADVENTURE' | 'RETAIL';
  categoryLabel: string;
  title: string;
  location: string;
  image: string;
  description: string;
  perk: string;
  isAvailable: boolean;
  businessName?: string;
  actionUrl?: string;
  phone?: string;
}

const DEFAULT_ACTIVE_SLIDE: RouteAdSlide = {
  id: 'custoworks-carwash',
  category: 'AUTOCARE',
  categoryLabel: 'Carwash & Detailing',
  title: 'Custoworks Carwash & Detailing',
  location: 'Beside SM City Naga, CBD II Triangulo',
  image: '/images/carwash.jpg',
  description: 'Snow foam wash, deep interior sanitization, and showroom detailing before or after your trip.',
  perk: 'Priority Fast Lane Wash & Free Tire Dressing for Custoworks Renters',
  isAvailable: false,
  businessName: 'Custoworks Carwash Naga',
  actionUrl: 'https://www.facebook.com/profile.php?id=61586727264046',
  phone: '0961 722 5326',
};

const OPEN_ROUTE_SLIDES: RouteAdSlide[] = [
  {
    id: 'ad-hotel-slot',
    category: 'HOTEL',
    categoryLabel: 'Hotels & Resorts',
    title: 'Feature Your Hotel or Resort Here',
    location: 'Naga City, Caramoan, or Albay',
    image: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80',
    description: 'Reach 5,000+ monthly travelers booking cars & airport shuttles across Bicol.',
    perk: '14-Day Free Trial · Flat ₱3,000/mo · 0% Commission',
    isAvailable: true,
  },
  {
    id: 'ad-food-slot',
    category: 'FOOD',
    categoryLabel: 'Dining & Cafes',
    title: 'Promote Your Restaurant or Cafe',
    location: 'Magsaysay Ave, Centro Naga, or Maharlika Hwy',
    image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
    description: 'Attract hungry road trippers and families exploring Naga City and Camarines Sur.',
    perk: '14-Day Free Trial · Offer a renter perk & grow foot traffic',
    isAvailable: true,
  },
  {
    id: 'ad-adventure-slot',
    category: 'ADVENTURE',
    categoryLabel: 'Tours & Adventure',
    title: 'Showcase Island Hopping & Mayon Tours',
    location: 'Caramoan, CWC Pili, or Mt. Mayon',
    image: 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=800&q=80',
    description: 'Connect directly with self-drive & chauffeur guests planning their Bicol itinerary.',
    perk: '14-Day Free Trial · Direct inquiries to your page or phone',
    isAvailable: true,
  },
];

export const MapRouteAdsCarousel: React.FC = () => {
  const [liveSlides, setLiveSlides] = useState<RouteAdSlide[]>([]);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [inquirySent, setInquirySent] = useState(false);
  const [inquiryBusinessName, setInquiryBusinessName] = useState('');
  const [inquiryPhone, setInquiryPhone] = useState('');
  const [inquirySlot, setInquirySlot] = useState('');

  useEffect(() => {
    api
      .get<{ sponsors?: any[] }>('/sponsors')
      .then((res) => {
        if (!Array.isArray(res?.sponsors) || res.sponsors.length === 0) return;
        const mapped: RouteAdSlide[] = res.sponsors.map((s) => {
          const rawImg = s.imageUrl;
          const img = rawImg
            ? rawImg.startsWith('http') || rawImg.startsWith('/images/')
              ? rawImg
              : api.getFileUrl(rawImg)
            : '/images/carwash.jpg';
          return {
            id: s.id,
            category: s.category || 'AUTOCARE',
            categoryLabel: s.categoryLabel || 'Verified Partner',
            title: s.adHeadline || s.businessName,
            location: s.location || 'Naga City, Camarines Sur',
            image: img,
            description: s.tagline || s.notes || 'Official Custoworks local travel partner.',
            perk: s.proposedPerk || 'Exclusive privilege for Custoworks renters',
            isAvailable: false,
            businessName: s.businessName,
            actionUrl: s.websiteUrl || undefined,
            phone: s.phone || '0961 722 5326',
          };
        });
        setLiveSlides(mapped);
      })
      .catch(() => {});
  }, []);

  const slides = useMemo(() => {
    const active = liveSlides.length > 0 ? liveSlides : [DEFAULT_ACTIVE_SLIDE];
    return [...active, ...OPEN_ROUTE_SLIDES];
  }, [liveSlides]);

  useEffect(() => {
    if (currentSlide >= slides.length) setCurrentSlide(0);
  }, [slides.length, currentSlide]);

  useEffect(() => {
    if (isPaused || isModalOpen) return;
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [isPaused, isModalOpen, slides.length]);

  const slide = slides[currentSlide] || slides[0];

  const handleNext = () => setCurrentSlide((prev) => (prev + 1) % slides.length);
  const handlePrev = () => setCurrentSlide((prev) => (prev - 1 + slides.length) % slides.length);

  const openInquiryForSlot = (slotTitle: string) => {
    setInquirySlot(slotTitle);
    setInquirySent(false);
    setIsModalOpen(true);
  };

  return (
    <div
      className="relative bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden text-left"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Subtle Top Bar */}
      <div className="px-4 py-2 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-brand-navy">
            <span className={`w-1.5 h-1.5 rounded-full ${slide.isAvailable ? 'bg-amber-500' : 'bg-emerald-500'}`} />
            <span>{slide.isAvailable ? 'Partner Opportunity' : 'Featured Local Partner'}</span>
          </span>
          <span className="text-slate-300 hidden sm:inline">•</span>
          <span className="text-[10px] font-semibold text-slate-500 hidden sm:inline truncate">
            {slide.categoryLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setCurrentSlide(idx)}
                aria-label={`Partner slide ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === currentSlide ? 'w-5 bg-brand-blue' : 'w-1.5 bg-slate-300 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrev}
              title="Previous partner"
              className="p-1 rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              title="Next partner"
              className="p-1 rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Horizontal Spotlight Body */}
      <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4">
        {/* Thumbnail */}
        <div className="relative w-full sm:w-32 h-32 sm:h-22 shrink-0 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80">
          <img src={slide.image} alt={slide.title} className="w-full h-full object-cover" />
          <span className="sm:hidden absolute top-2 left-2 bg-slate-950/75 backdrop-blur-xs text-white text-[9px] font-bold px-2 py-0.5 rounded-full">
            {slide.categoryLabel}
          </span>
        </div>

        {/* Details */}
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-black text-sm text-slate-950 truncate">{slide.title}</h4>
            {!slide.isAvailable ? (
              <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                <BadgeCheck className="w-3 h-3" /> Verified
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                Open Slot
              </span>
            )}
          </div>

          <p className="text-[11px] text-slate-500 flex items-center gap-1 truncate">
            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
            <span className="truncate">{slide.location} — {slide.description}</span>
          </p>

          <div className="inline-flex items-center gap-1.5 bg-blue-50/80 border border-blue-200/70 rounded-lg px-2.5 py-1 text-[11px] font-bold text-brand-navy max-w-full">
            <Gift className="w-3.5 h-3.5 text-brand-blue shrink-0" />
            <span className="truncate">{slide.perk}</span>
          </div>
        </div>

        {/* Clean CTA */}
        <div className="shrink-0 w-full sm:w-auto">
          {!slide.isAvailable ? (
            <div className="flex items-center gap-2">
              {slide.phone && (
                <a
                  href={`tel:${slide.phone.replace(/\s+/g, '')}`}
                  className="flex-1 sm:flex-none px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-brand-blue" />
                  <span>Call</span>
                </a>
              )}
              {slide.actionUrl && (
                <a
                  href={slide.actionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 sm:flex-none px-4 py-2.5 bg-brand-blue hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>Visit</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openInquiryForSlot(slide.title)}
              className="w-full sm:w-auto px-4 py-2.5 bg-slate-950 hover:bg-brand-blue text-white font-bold text-xs rounded-xl shadow-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Advertise Here</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Quick Sponsor Inquiry Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-slate-950/75 backdrop-blur-sm flex flex-col justify-end sm:justify-center sm:items-center p-0 sm:p-4">
          <div className="bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 relative">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-brand-blue flex items-center justify-center shrink-0">
                <Megaphone className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-base text-slate-950">Feature Your Business</h3>
                <p className="text-[11px] text-slate-500">14-day free trial · ₱3,000/mo flat after trial</p>
              </div>
            </div>

            {inquirySent ? (
              <div className="bg-emerald-50 border border-emerald-200 p-5 rounded-2xl text-center space-y-2 my-2">
                <CheckCircle className="w-8 h-8 text-emerald-600 mx-auto" />
                <h4 className="font-black text-sm text-emerald-950">Application Received!</h4>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  Our team will reach out shortly to activate your 14-day free partner spotlight.
                </p>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="mt-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl"
                >
                  Done
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await api.post('/sponsors/inquire', {
                      businessName: inquiryBusinessName.trim(),
                      contactPerson: inquiryBusinessName.trim(),
                      phone: inquiryPhone.trim(),
                      category: slide.category || 'HOTEL',
                      placementSlot: inquirySlot || 'Route Partner Spotlight',
                      notes: `Partner Spotlight Inquiry for slot: ${inquirySlot}`,
                    });
                    setInquirySent(true);
                  } catch (err: any) {
                    alert(err?.message || 'Unable to submit inquiry. Please call 0961 722 5326.');
                  }
                }}
                className="space-y-3.5 text-xs"
              >
                <div>
                  <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px] block mb-1">
                    Target Placement
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={inquirySlot}
                    className="w-full p-2.5 bg-slate-100 border border-slate-200 rounded-xl font-bold text-slate-700 outline-none"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px] block mb-1">
                    Business Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Caramoan Breeze Resort / Naga Grill"
                    value={inquiryBusinessName}
                    onChange={(e) => setInquiryBusinessName(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 rounded-xl font-semibold outline-none"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 uppercase tracking-wider text-[10px] block mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="0917 123 4567"
                    value={inquiryPhone}
                    onChange={(e) => setInquiryPhone(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 rounded-xl font-semibold outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 bg-slate-950 hover:bg-brand-blue text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Start 14-Day Free Trial</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
