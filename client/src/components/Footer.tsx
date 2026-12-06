import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Phone, MapPin, ShieldCheck, CheckCircle2, Mail } from 'lucide-react';

export const Footer: React.FC = () => {
  const location = useLocation();

  if (location.pathname.startsWith('/admin')) {
    return null;
  }

  return (
    <footer className="bg-brand-navy-dark text-slate-400 text-sm border-t border-slate-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10">
          {/* Column 1: Brand & Story (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            <Link to="/" className="inline-flex items-center gap-3">
              <img
                src="/logo.jpg"
                alt="Custoworks Logo"
                className="w-11 h-11 rounded-xl object-contain bg-slate-900 border border-white/15 p-0.5"
              />
              <div>
                <span className="font-extrabold text-lg tracking-tight text-white block leading-none">
                  CUSTOWORKS
                </span>
                <span className="text-[10px] text-blue-400 uppercase tracking-widest font-semibold">
                  Car Rental • Naga City
                </span>
              </div>
            </Link>
            <p className="text-xs leading-relaxed text-slate-400 max-w-sm">
              Trusted self-drive and executive with-driver car rental service in Naga City & the Bicol Region. Clean, well-maintained sedans, MPVs, and 15-seater vans ready 24/7.
            </p>
            <div className="inline-flex items-center gap-2 text-xs text-emerald-400 font-semibold bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>LTMS Verified & Registered in Naga City</span>
            </div>
          </div>

          {/* Column 2: Explore (2 cols) */}
          <div className="lg:col-span-2 space-y-3.5">
            <h4 className="text-white font-bold text-xs uppercase tracking-widest">Explore</h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link to="/vehicles" className="hover:text-white transition-colors">
                  Vehicle Fleet
                </Link>
              </li>
              <li>
                <Link to="/rates" className="hover:text-white transition-colors">
                  Official Rate Cards
                </Link>
              </li>
              <li>
                <Link to="/book" className="hover:text-white transition-colors">
                  Online Booking
                </Link>
              </li>
              <li>
                <Link to="/book?mode=transfer" className="hover:text-white transition-colors">
                  Airport & Map Transfer
                </Link>
              </li>
              <li>
                <Link to="/track" className="text-blue-400 hover:text-blue-300 font-semibold transition-colors">
                  Track Reservation
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Programs & Policies (3 cols) */}
          <div className="lg:col-span-3 space-y-3.5">
            <h4 className="text-white font-bold text-xs uppercase tracking-widest">Partners & Policies</h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link to="/partner" className="text-emerald-400 hover:text-emerald-300 font-semibold transition-colors">
                  Become a Fleet Partner (80% Net)
                </Link>
              </li>
              <li>
                <Link to="/#sponsors" className="hover:text-white transition-colors">
                  Advertise With Us (Local Sponsors)
                </Link>
              </li>
              <li className="pt-2 border-t border-white/10 space-y-1.5 text-slate-400">
                <div className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                  <span>₱1,000 hold fee (doubles as refundable deposit)</span>
                </div>
                <div className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                  <span>12h, 24h, weekly & monthly rates available</span>
                </div>
              </li>
            </ul>
          </div>

          {/* Column 4: Contact & Dispatch (3 cols) */}
          <div className="lg:col-span-3 space-y-3.5">
            <h4 className="text-white font-bold text-xs uppercase tracking-widest">24/7 Naga Dispatch</h4>
            <ul className="space-y-3 text-xs">
              <li className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <a href="tel:09617225326" className="block font-semibold text-white hover:text-blue-300">
                    0961 722 5326 <span className="text-slate-500 font-normal">(Primary)</span>
                  </a>
                  <a href="tel:09953827972" className="block font-semibold text-white hover:text-blue-300">
                    0995 382 7972 <span className="text-slate-500 font-normal">(GCash / Secondary)</span>
                  </a>
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <a href="mailto:custoworks1@gmail.com" className="text-slate-300 hover:text-white">
                  custoworks1@gmail.com
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <a
                  href="https://maps.app.goo.gl/4TTUTX5HJfwdNfdW7"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white leading-relaxed transition-colors"
                >
                  Carnation St. CBD II, Brgy. Triangulo (Beside SM City), Naga City 4400
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} Custoworks Car Rental Naga City. All rights reserved.</p>
          <div className="flex items-center gap-5">
            <a
              href="https://www.facebook.com/CustoWorkss"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors"
            >
              Facebook
            </a>
            <Link to="/contact" className="hover:text-white transition-colors">
              Support
            </Link>
            <Link to="/login" className="hover:text-slate-300 transition-colors">
              Staff Portal
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
