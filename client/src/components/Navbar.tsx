import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Menu,
  X,
  User as UserIcon,
  Calendar,
  LogOut,
  ShieldCheck,
  PhoneCall,
  Search,
  MapPin,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isStaff = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const handleLogout = async () => {
    await logout();
    navigate('/');
    setMobileMenuOpen(false);
  };

  const navLinks = [
    { label: 'Fleet', path: '/vehicles' },
    { label: 'Rates', path: '/rates' },
    { label: 'How It Works', path: '/#process' },
    { label: 'Partner (80%)', path: '/partner', badge: true },
    { label: 'Contact', path: '/#contact' },
  ];

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    setMobileMenuOpen(false);
    if (path.startsWith('/#')) {
      const targetId = path.replace('/#', '');
      if (location.pathname === '/') {
        e.preventDefault();
        const element = document.getElementById(targetId);
        if (element) {
          const navbarHeight = 76;
          const rect = element.getBoundingClientRect();
          const targetY = window.pageYOffset + rect.top - navbarHeight;
          window.scrollTo({
            top: targetY > 0 ? targetY : 0,
            behavior: 'smooth',
          });
          window.history.pushState(null, '', `/#${targetId}`);
        }
      }
    }
  };

  const isLinkActive = (path: string) => {
    if (path === '/') return location.pathname === '/' && !location.hash;
    if (path.startsWith('/#')) {
      const hash = path.replace('/', '');
      return location.pathname === '/' && location.hash === hash;
    }
    return location.pathname === path;
  };

  // Hide public navbar on admin console
  if (location.pathname.startsWith('/admin')) {
    return null;
  }

  return (
    <header className="sticky top-0 z-50">
      {/* Slim Utility Bar (Desktop only — minimal, calm, informative) */}
      <div className="hidden md:block bg-brand-navy text-slate-300 text-[11px] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 h-8 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <a
              href="tel:09617225326"
              className="inline-flex items-center gap-1.5 text-slate-200 hover:text-white font-medium transition-colors"
            >
              <PhoneCall className="w-3 h-3 text-blue-400" />
              <span>0961 722 5326 / 0995 382 7972</span>
            </a>
            <span className="text-slate-600">•</span>
            <a
              href="https://maps.app.goo.gl/4TTUTX5HJfwdNfdW7"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors"
            >
              <MapPin className="w-3 h-3 text-blue-400" />
              <span>Beside SM City Naga, Brgy. Triangulo</span>
            </a>
          </div>

          <div className="flex items-center gap-4">
            <a
              href="/#sponsors"
              onClick={(e) => handleLinkClick('/#sponsors', e)}
              className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors"
            >
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>Local Partners & Carwash</span>
            </a>
            <span className="text-slate-600">•</span>
            <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
              <ShieldCheck className="w-3 h-3" />
              <span>LTMS Verified Fleet</span>
            </span>
          </div>
        </div>
      </div>

      {/* Main Frosted Glass Navigation Bar */}
      <div className="bg-white/95 backdrop-blur-xl border-b border-slate-200/80 shadow-[0_1px_12px_rgba(15,23,42,0.05)]">
        <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[68px] flex items-center justify-between gap-4">
          {/* Brand Lockup */}
          <Link to="/" className="flex items-center gap-2.5 group shrink-0">
            <img
              src="/logo.jpg"
              alt="Custoworks Car Rental Logo"
              className="w-10 h-10 rounded-xl object-contain bg-brand-navy border border-slate-200 p-0.5 shadow-sm group-hover:scale-105 transition-transform"
            />
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-base sm:text-lg tracking-tight text-slate-900">
                  CUSTOWORKS
                </span>
                <span className="hidden sm:inline-block text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-blue-50 text-brand-blue border border-blue-100">
                  NAGA
                </span>
              </div>
              <p className="text-[10px] text-slate-500 font-semibold tracking-wider uppercase">
                Car Rental Services
              </p>
            </div>
          </Link>

          {/* Primary Center Links (Desktop) */}
          <div className="hidden lg:flex items-center gap-1">
            {navLinks.map((link) => {
              const active = isLinkActive(link.path);
              return (
                <Link
                  key={link.label}
                  to={link.path}
                  onClick={(e) => handleLinkClick(link.path, e)}
                  className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5 ${
                    active
                      ? 'text-brand-blue bg-blue-50/80'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                >
                  <span>{link.label}</span>
                  {link.badge && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  )}
                </Link>
              );
            })}
          </div>

          {/* Right CTA Cluster (Desktop & Tablet) */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            {user ? (
              <div className="flex items-center gap-2.5">
                {isStaff ? (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-3.5 py-2 rounded-xl text-xs shadow-sm transition-all"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Admin Panel</span>
                  </Link>
                ) : (
                  <Link
                    to="/dashboard"
                    className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3.5 py-2 rounded-xl text-xs font-bold transition-all"
                  >
                    <Calendar className="w-4 h-4 text-brand-blue" />
                    <span>My Bookings</span>
                  </Link>
                )}

                <div className="relative group">
                  <button
                    type="button"
                    className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200/80 px-3 py-2 rounded-xl text-xs font-bold text-slate-800 transition-all border border-slate-200/70"
                  >
                    <UserIcon className="w-3.5 h-3.5 text-brand-blue" />
                    <span className="max-w-[110px] truncate">{user.fullName.split(' ')[0]}</span>
                  </button>
                  <div className="absolute right-0 mt-2 w-52 bg-white border border-slate-200 rounded-2xl shadow-elevated py-2 hidden group-hover:block z-50">
                    <div className="px-4 py-2 border-b border-slate-100">
                      <p className="text-[11px] text-slate-400 font-medium">Signed in as</p>
                      <p className="text-xs font-bold text-slate-900 truncate">{user.email}</p>
                    </div>
                    {!isStaff && (
                      <Link
                        to="/dashboard"
                        className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Calendar className="w-3.5 h-3.5 text-brand-blue" /> Booking Dashboard
                      </Link>
                    )}
                    {isStaff && (
                      <Link
                        to="/admin"
                        className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-amber-500" /> Admin Console
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 text-left transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign Out
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <Link
                  to="/track"
                  className="inline-flex items-center gap-1.5 text-slate-700 hover:text-slate-900 hover:bg-slate-100 font-semibold text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-slate-200/90 transition-all"
                >
                  <Search className="w-3.5 h-3.5 text-slate-500" />
                  <span>Track</span>
                </Link>
                <Link
                  to="/book"
                  className="inline-flex items-center gap-1.5 bg-brand-blue hover:bg-blue-700 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow-sm shadow-blue-600/20 hover:shadow-md transition-all"
                >
                  <span>Book Now</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            )}
          </div>

          {/* Mobile Action + Menu Button */}
          <div className="flex lg:hidden items-center gap-2">
            {!user && (
              <Link
                to="/book"
                className="md:hidden inline-flex items-center bg-brand-blue text-white font-bold text-xs px-3.5 py-2 rounded-xl shadow-sm"
              >
                Book Now
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </nav>

        {/* Mobile Slide-Down Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-t border-slate-200 px-4 pt-3 pb-6 space-y-1.5 shadow-xl animate-fadeIn">
            {navLinks.map((link) => {
              const active = isLinkActive(link.path);
              return (
                <Link
                  key={link.label}
                  to={link.path}
                  onClick={(e) => handleLinkClick(link.path, e)}
                  className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-blue-50 text-brand-blue'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span>{link.label}</span>
                  {link.badge && (
                    <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                      Earn 80%
                    </span>
                  )}
                </Link>
              );
            })}

            <div className="pt-3 mt-3 border-t border-slate-100 space-y-2">
              {user ? (
                <>
                  <div className="text-xs text-slate-500 px-2 pb-1">
                    Signed in as <strong className="text-slate-900">{user.fullName}</strong>
                  </div>
                  {isStaff ? (
                    <Link
                      to="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className="w-full block text-center bg-amber-500 text-slate-950 font-bold py-3 rounded-xl text-sm"
                    >
                      Admin Console
                    </Link>
                  ) : (
                    <Link
                      to="/dashboard"
                      onClick={() => setMobileMenuOpen(false)}
                      className="w-full block text-center bg-brand-blue text-white font-bold py-3 rounded-xl text-sm"
                    >
                      My Bookings
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full text-center border border-rose-200 text-rose-600 py-2.5 rounded-xl text-sm font-semibold"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/track"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-center border border-slate-200 text-slate-800 py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Search className="w-3.5 h-3.5 text-brand-blue" /> Track Booking
                  </Link>
                  <Link
                    to="/book"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-center bg-brand-blue text-white font-bold py-3 rounded-xl text-xs shadow-sm flex items-center justify-center gap-1.5"
                  >
                    Book Now <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}

              <a
                href="tel:09617225326"
                className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-500 pt-2"
              >
                <PhoneCall className="w-3.5 h-3.5 text-brand-blue" />
                <span>24/7 Dispatch: 0961 722 5326 / 0995 382 7972</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
