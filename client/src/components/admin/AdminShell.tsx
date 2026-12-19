import React, { useState } from 'react';
import {
  Car,
  RefreshCw,
  ExternalLink,
  Smartphone,
  Plus,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  ChevronRight,
  HelpCircle,
} from 'lucide-react';

export type AdminTabId =
  | 'OVERVIEW'
  | 'BOOKINGS'
  | 'CALENDAR'
  | 'VEHICLES'
  | 'PRICING'
  | 'PAYMENTS'
  | 'REQUIREMENTS'
  | 'QUOTATIONS'
  | 'PARTNERS'
  | 'SPONSORS'
  | 'USERS'
  | 'SETTINGS';

export interface AdminNavItem {
  id: AdminTabId;
  label: string;
  description: string;
  group: 'OPERATIONS' | 'FLEET' | 'GROWTH' | 'SYSTEM';
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  badgeTone?: 'amber' | 'blue' | 'slate';
}

interface AdminShellProps {
  activeTab: AdminTabId;
  onSelectTab: (tab: AdminTabId) => void;
  navItems: AdminNavItem[];
  user: { fullName?: string; role?: string; email?: string } | null;
  onLogout: () => void;
  onRefresh: () => void;
  refreshing?: boolean;
  onAddVehicle: () => void;
  onOpenPhoneSimulator?: () => void;
  onOpenGuide?: () => void;
  isEmbedMobile?: boolean;
  children: React.ReactNode;
}

const GROUP_LABELS: Record<AdminNavItem['group'], string> = {
  OPERATIONS: 'Daily Work',
  FLEET: 'Fleet & Rates',
  GROWTH: 'Logs & Partners',
  SYSTEM: 'System',
};

const GROUP_ORDER: AdminNavItem['group'][] = ['OPERATIONS', 'FLEET', 'GROWTH', 'SYSTEM'];

export const AdminShell: React.FC<AdminShellProps> = ({
  activeTab,
  onSelectTab,
  navItems,
  user,
  onLogout,
  onRefresh,
  refreshing = false,
  onAddVehicle,
  onOpenPhoneSimulator,
  onOpenGuide,
  isEmbedMobile = false,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const activeItem = navItems.find((item) => item.id === activeTab) || navItems[0];
  const ActiveIcon = activeItem.icon;

  const handleSelect = (id: AdminTabId) => {
    onSelectTab(id);
    setMobileDrawerOpen(false);
  };

  const renderSidebarNav = (collapsed: boolean) => (
    <nav className="flex-1 overflow-y-auto admin-scroll px-3 py-4 space-y-5">
      {GROUP_ORDER.map((group) => {
        const items = navItems.filter((item) => item.group === group);
        if (items.length === 0) return null;

        return (
          <div key={group} className="space-y-1">
            {!collapsed ? (
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                {GROUP_LABELS[group]}
              </p>
            ) : (
              <div className="mx-3 my-2 h-px bg-slate-800/80" />
            )}

            {items.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const showBadge = item.badge !== undefined && item.badge > 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  title={collapsed ? item.label : undefined}
                  className={`group relative w-full flex items-center ${
                    collapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2.5'
                  } rounded-xl text-[13px] font-semibold transition-all ${
                    isActive
                      ? 'bg-blue-600/15 text-white border border-blue-500/30 shadow-sm shadow-blue-950/50'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-blue-500" />
                  )}
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                        isActive ? 'text-blue-400' : 'text-slate-500 group-hover:text-slate-300'
                      }`}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>

                  {!collapsed && showBadge && (
                    <span
                      className={`ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums shrink-0 ${
                        item.badgeTone === 'amber'
                          ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
                          : item.badgeTone === 'blue'
                          ? 'bg-blue-500/20 text-blue-300 border border-blue-400/30'
                          : 'bg-slate-800 text-slate-300 border border-slate-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}

                  {collapsed && showBadge && (
                    <span
                      className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${
                        item.badgeTone === 'amber' ? 'bg-amber-400' : 'bg-blue-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="admin-console min-h-screen w-full overflow-x-clip bg-[#080d17] text-slate-100 flex selection:bg-blue-600 selection:text-white">
      {/* Desktop Left Sidebar */}
      {!isEmbedMobile && (
        <aside
          className={`hidden lg:flex flex-col shrink-0 bg-[#0b1220] border-r border-slate-800/80 sticky top-0 h-screen transition-all duration-200 z-30 ${
            sidebarCollapsed ? 'w-[76px]' : 'w-[260px]'
          }`}
        >
          {/* Brand Header */}
          <div
            className={`h-16 px-4 border-b border-slate-800/80 flex items-center ${
              sidebarCollapsed ? 'justify-center' : 'justify-between'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-600/25">
                <Car className="w-4.5 h-4.5" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-sm tracking-tight text-white truncate">
                      CUSTOWORKS
                    </span>
                    <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/25">
                      OS
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">Naga City Dispatch</p>
                </div>
              )}
            </div>

            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title="Collapse sidebar"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800/80 transition-colors"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
          </div>

          {sidebarCollapsed && (
            <div className="px-3 pt-3 flex justify-center">
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                title="Expand sidebar"
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            </div>
          )}

          {renderSidebarNav(sidebarCollapsed)}

          {/* Sidebar Footer */}
          <div className="p-3 border-t border-slate-800/80 space-y-2 bg-[#090f1b]">
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              title="Open live public website"
              className={`flex items-center ${
                sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
              } py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-slate-800/50 hover:bg-slate-800 border border-slate-800 transition-colors`}
            >
              <span className="flex items-center gap-2">
                <ExternalLink className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                {!sidebarCollapsed && <span>Live Website</span>}
              </span>
              {!sidebarCollapsed && <ChevronRight className="w-3.5 h-3.5 text-slate-500" />}
            </a>

            <div
              className={`flex items-center ${
                sidebarCollapsed ? 'justify-center' : 'justify-between gap-2 px-2'
              } py-1.5`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 text-blue-400 font-bold flex items-center justify-center text-xs shrink-0">
                  {user?.fullName?.charAt(0)?.toUpperCase() || 'A'}
                </div>
                {!sidebarCollapsed && (
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{user?.fullName || 'Admin'}</p>
                    <p className="text-[10px] text-slate-400 capitalize truncate">
                      {user?.role?.toLowerCase() || 'Administrator'}
                    </p>
                  </div>
                )}
              </div>

              {!sidebarCollapsed && (
                <button
                  type="button"
                  onClick={onLogout}
                  title="Sign out"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileDrawerOpen && (
        <div className={`fixed inset-0 z-50 ${isEmbedMobile ? 'flex' : 'lg:hidden flex'}`}>
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative w-[280px] max-w-[85vw] bg-[#0b1220] border-r border-slate-800 h-full flex flex-col z-10 shadow-2xl">
            <div className="h-16 px-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/25">
                  <Car className="w-4.5 h-4.5" />
                </div>
                <div>
                  <span className="font-extrabold text-sm text-white block leading-none">CUSTOWORKS</span>
                  <span className="text-[10px] text-slate-400 font-medium">Admin Console</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {renderSidebarNav(false)}

            <div className="p-3 border-t border-slate-800 space-y-2 bg-[#090f1b]">
              <a
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-200 bg-slate-800/70 hover:bg-slate-800 border border-slate-700/80"
              >
                <span className="flex items-center gap-2">
                  <ExternalLink className="w-3.5 h-3.5 text-blue-400" />
                  Open Live Website
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              </a>
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out ({user?.fullName?.split(' ')[0] || 'Admin'})
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 w-full flex flex-col min-h-screen overflow-x-clip">
        {/* Compact Sticky Top Utility Bar */}
        <header className="sticky top-0 z-30 h-14 sm:h-16 bg-[#0b1220]/95 backdrop-blur-xl border-b border-slate-800/80 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className={`${
                isEmbedMobile ? 'inline-flex' : 'inline-flex lg:hidden'
              } p-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors shrink-0`}
            >
              <Menu className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
            </button>

            <div className="hidden sm:flex w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 items-center justify-center shrink-0">
              <ActiveIcon className="w-4.5 h-4.5" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate">
                  {activeItem.label}
                </h1>
                <span className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Live · Naga Garage
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate hidden sm:block">
                {activeItem.description}
              </p>
            </div>
          </div>

          {/* Right Quick Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                title="Open step-by-step instructions for this page"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold text-blue-300 hover:text-white bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/25 transition-colors"
              >
                <HelpCircle className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-blue-400" />
                <span className="hidden sm:inline">How-To Guide</span>
              </button>
            )}

            <button
              type="button"
              onClick={onRefresh}
              title="Refresh live operations data"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${refreshing ? 'animate-spin text-blue-400' : ''}`} />
              <span className="hidden md:inline">Sync</span>
            </button>

            {!isEmbedMobile && onOpenPhoneSimulator && (
              <button
                type="button"
                onClick={onOpenPhoneSimulator}
                title="View Admin Panel in Mobile Mode"
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-amber-300 hover:text-white bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5 text-amber-400" />
                <span>Mobile Mode</span>
              </button>
            )}

            <button
              type="button"
              onClick={onAddVehicle}
              title="Add New Vehicle"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 shadow-sm shadow-blue-600/25 transition-colors"
            >
              <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Add Vehicle</span>
            </button>
          </div>
        </header>

        {/* Page Content Canvas */}
        <main className="flex-1 w-full min-w-0 max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 lg:pb-8 space-y-5 sm:space-y-6">
          {children}
        </main>

        {/* Mobile Bottom Quick-Navigation Bar */}
        <nav
          aria-label="Mobile Admin Navigation"
          className={`${
            isEmbedMobile ? 'grid' : 'grid lg:hidden'
          } fixed bottom-0 inset-x-0 z-30 grid-cols-5 bg-[#0b1220]/95 backdrop-blur-xl border-t border-slate-800/90 px-1 pt-1.5 pb-2 safe-area-pb`}
        >
          {(
            [
              { id: 'BOOKINGS', shortLabel: 'Bookings' },
              { id: 'CALENDAR', shortLabel: 'Calendar' },
              { id: 'QUOTATIONS', shortLabel: 'Quotes' },
              { id: 'OVERVIEW', shortLabel: 'Stats' },
            ] as Array<{ id: AdminTabId; shortLabel: string }>
          ).map(({ id: tabId, shortLabel }) => {
            const item = navItems.find((n) => n.id === tabId);
            if (!item) return null;
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const showBadge = item.badge !== undefined && item.badge > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[46px] rounded-xl text-[10px] font-bold transition-colors ${
                  isActive ? 'text-blue-400 bg-blue-500/10' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-4.5 h-4.5" />
                <span className="truncate max-w-[64px]">{shortLabel}</span>
                {showBadge && (
                  <span
                    className={`absolute top-0.5 right-3 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-black flex items-center justify-center ${
                      item.badgeTone === 'amber' ? 'bg-amber-400 text-slate-950' : 'bg-blue-500 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-bold text-slate-400 hover:text-white transition-colors"
          >
            <Menu className="w-4.5 h-4.5" />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
};
