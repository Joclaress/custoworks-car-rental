import React, { useState, useEffect } from 'react';
import {
  X,
  HelpCircle,
  CheckCircle2,
  ArrowRight,
  Receipt,
  FileCheck2,
  KeyRound,
  Car,
  RotateCcw,
  FileText,
  Megaphone,
  DollarSign,
  Calendar,
  Handshake,
  Users,
  Settings,
  ChevronDown,
  ChevronUp,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import { AdminTabId } from './AdminShell';

export interface StepGuideDefinition {
  tabId: AdminTabId;
  title: string;
  summary: string;
  quickSteps: string[];
  detailedSteps: {
    stepTitle: string;
    detail: string;
    tip?: string;
  }[];
}

export const ADMIN_TAB_GUIDES: Record<AdminTabId, StepGuideDefinition> = {
  OVERVIEW: {
    tabId: 'OVERVIEW',
    title: 'Daily Operations Routine (Start Here)',
    summary: 'Follow these 5 steps from the moment a customer books until the car is returned.',
    quickSteps: [
      'Check Pending Payments & approve valid GCash/BDO receipts',
      'Verify Self-Drive IDs & LTMS QR in Requirements',
      'Check Today’s Release Schedule & collect balance on pickup',
      'Inspect returned car & refund ₱1,000 deposit to Complete',
    ],
    detailedSteps: [
      {
        stepTitle: '1. Check Pending Payments first',
        detail:
          'Look at the amber "Pending Payments" card. Click "Verify now" to open uploaded ₱1,000 reservation receipts (GCash, Maya, or BDO). Confirm the reference number in your bank/GCash app, then click Approve.',
        tip: 'Approving the ₱1,000 reservation fee locks the car on the calendar so no one else can double-book it.',
      },
      {
        stepTitle: '2. Review Self-Drive IDs (if Self-Drive)',
        detail:
          'Go to Requirements, select the booking, check the Driver’s License, LTMS QR code, and Secondary ID (you can click AI Scan to assist), then approve documents and click Confirm Booking.',
      },
      {
        stepTitle: '3. Release Vehicle on Pickup Day',
        detail:
          'Check the Daily Release & Dispatch Schedule below. When the renter arrives, click "Release & Collect Balance", record the remaining rental balance paid, and hand over the keys. Status becomes ONGOING.',
      },
      {
        stepTitle: '4. Return Inspection & Deposit Refund',
        detail:
          'When the car returns, go to Bookings → click "Return & Complete". Check fuel & cleanliness, confirm the ₱1,000 security deposit refund, and mark the trip COMPLETED.',
      },
      {
        stepTitle: '5. Log Walk-in / Airport Offline Trips',
        detail:
          'For bookings made via Messenger, phone, or BIA airport runs not booked online, click "+ Add Manual Gross (BIA / Offline)" to keep your Monthly Revenue accurate.',
      },
    ],
  },
  BOOKINGS: {
    tabId: 'BOOKINGS',
    title: 'Booking Center — 4 Easy Steps (No Tab Switching)',
    summary: 'Everything you need to approve payments, verify IDs, confirm, release, and return a vehicle is now inside ONE screen.',
    quickSteps: [
      'Open "1. Needs Approval" → tap "Review Payment & Approve" on a new booking',
      'Inside that one popup: verify GCash/BDO receipt, approve IDs, and click Confirm Booking',
      'On pickup day, open "2. Ready for Pickup" → tap "Release & Collect Balance"',
      'When the car returns, open "3. Out on Road" → tap "Return & Complete"',
    ],
    detailedSteps: [
      {
        stepTitle: '1. Needs Approval (Payment + IDs + Confirm in ONE screen)',
        detail:
          'Whenever someone books, their card appears in "1. Needs Approval". Click the highlighted button ("Review Payment & Approve" or "Verify IDs & Confirm") to open the All-in-One Booking Processor. You can inspect their GCash/BDO/UnionBank receipt, approve IDs, and confirm the booking without leaving the page.',
        tip: 'Client sent their ID on Messenger or in person? Click "Confirm Anyway (Verified via Messenger / In-Person)" inside the popup.',
      },
      {
        stepTitle: '2. Ready for Pickup (Hand Over Keys)',
        detail:
          'Confirmed bookings move automatically to "2. Ready for Pickup" (and show up in "Today’s Dispatch" on pickup day). When the renter arrives, click "Release & Collect Balance", record the remaining balance paid, and hand over the keys.',
        tip: 'Need a partner unit? Click "Dispatch GC" inside the booking to copy a ready-made trip sheet for your Messenger/Viber driver group chat.',
      },
      {
        stepTitle: '3. Out on Road (Return & Refund Deposit)',
        detail:
          'Cars currently out with customers are tracked in "3. Out on Road" (overdue returns automatically show a red warning at the top). When the car returns, click "Return & Complete" to inspect the unit, refund the ₱1,000 security deposit, and free the car on the calendar.',
      },
      {
        stepTitle: '4. Done / History',
        detail:
          'All finished, cancelled, and expired reservations are stored cleanly in "4. Done / History" for reference.',
      },
    ],
  },
  CALENDAR: {
    tabId: 'CALENDAR',
    title: 'How to Check Available Units & Add Manual Bookings',
    summary: 'See which cars are free on any date, add walk-in / Messenger bookings onto the calendar, or block maintenance dates.',
    quickSteps: [
      'Pick Check-in & Return dates (or tap Today / Tomorrow / Weekend) to see Available vs. Booked units',
      'Click "Book This Unit" or "+ Add Manual Booking" to log walk-in or Messenger rentals',
      'Click "Block Maintenance" to lock a car for PMS or repair',
    ],
    detailedSteps: [
      {
        stepTitle: '1. Check Available Units Instantly',
        detail:
          'Set the Pick-up and Return date/time at the top (or click Today, Tomorrow, 3 Days, Weekend). Green cards show free units ready to rent; red cards show who booked the unit and when it returns.',
      },
      {
        stepTitle: '2. Add Manual / Messenger / Walk-in Bookings',
        detail:
          'Click "+ Add Manual Booking" (or "Book This Unit" on any green card), enter customer name, phone, mode, and amount, then save. It immediately blocks the unit on both Admin and Public calendars so no one can double-book it.',
      },
      {
        stepTitle: '3. Block Maintenance / Personal Use Dates',
        detail:
          'Click "Block Maintenance", pick the vehicle, set start/end date & reason (e.g., Oil Change / PMS), and save.',
      },
    ],
  },
  PAYMENTS: {
    tabId: 'PAYMENTS',
    title: 'How to Verify Customer Payments',
    summary: 'Always verify the actual receipt in your GCash, Maya, or BDO app before clicking Approve.',
    quickSteps: [
      'Stay on "PENDING VERIFICATION" tab to see new uploads',
      'Click "View Receipt" to inspect the customer’s screenshot',
      'Verify the reference # & amount in your GCash/BDO app',
      'Click "Approve" to confirm payment or "Reject" with a reason',
    ],
    detailedSteps: [
      {
        stepTitle: '1. Inspect Uploaded Receipt',
        detail:
          'Click "View Receipt" next to any pending payment to open the full-size screenshot and compare the reference number and amount.',
      },
      {
        stepTitle: '2. Confirm in Your Account',
        detail:
          'Double-check your GCash (0995 382 7972 / Maya 0961 722 5326) or BDO account to ensure the money actually arrived.',
      },
      {
        stepTitle: '3. Approve or Reject',
        detail:
          'Click "Approve" to credit the payment and move the booking forward (to Requirements Review or Confirmed). If invalid or fake, click "Reject" and type the reason so the customer can re-upload.',
      },
    ],
  },
  REQUIREMENTS: {
    tabId: 'REQUIREMENTS',
    title: 'How to Review Self-Drive IDs & LTMS',
    summary: 'Verify Driver’s License, LTO LTMS QR portal, and Secondary ID before releasing any self-drive car.',
    quickSteps: [
      'Pick a booking from the left Booking Queue',
      'Preview each uploaded ID & click "AI Verify" if you want automated checks',
      'Approve valid documents or Reject blurry/expired ones',
      'Once all required docs are approved, click Confirm Booking',
    ],
    detailedSteps: [
      {
        stepTitle: '1. Select a Booking on the Left',
        detail:
          'Click any reservation in the Booking Queue to inspect all documents uploaded by that customer.',
      },
      {
        stepTitle: '2. Inspect & Run Optional AI Check',
        detail:
          'Click the document thumbnail to zoom in. Make sure the name matches the renter and the license is valid. You can also run the AI Fraud & Legitimacy check for extra confidence.',
      },
      {
        stepTitle: '3. Approve or Request Re-upload',
        detail:
          'Approve each valid file. If an image is blurry or missing LTMS QR, click Reject with a short note so the renter knows what to re-upload.',
      },
    ],
  },
  VEHICLES: {
    tabId: 'VEHICLES',
    title: 'How to Manage Fleet Units',
    summary: 'Add new cars to your public website or remove retired units.',
    quickSteps: [
      'Click "+ Add Vehicle" (top right) to register a new unit',
      'Fill in model, category, seats, transmission, plate #, and photo',
      'Next, go to "Pricing Matrix" to set rates for the new car',
    ],
    detailedSteps: [
      {
        stepTitle: '1. Add a New Vehicle',
        detail:
          'Click "+ Add Vehicle", enter the vehicle name, category (Sedan, SUV/MPV, or Van), seats, transmission, plate number, and upload a clean front-angle photo.',
      },
      {
        stepTitle: '2. Set Its Rates Immediately',
        detail:
          'After saving a new vehicle, open "Pricing Matrix" from the left sidebar and enter its 12h / 24h / Weekly rates so customers can book it immediately.',
      },
    ],
  },
  PRICING: {
    tabId: 'PRICING',
    title: 'How to Edit Official Rental Rates',
    summary: 'Update rates anytime without touching code—changes reflect live on the website calculator.',
    quickSteps: [
      'Select the Vehicle from the dropdown at top',
      'Edit any Self-Drive or With-Driver price cell (12h, 24h, Weekly, Monthly)',
      'Click "Save Rate Matrix" to publish new prices immediately',
    ],
    detailedSteps: [
      {
        stepTitle: '1. Pick the Vehicle Model',
        detail:
          'Use the vehicle selector dropdown to load the rate grid for Mirage G4, Vios, Xpander, Innova, or NV350 Van.',
      },
      {
        stepTitle: '2. Update Prices or Add New Destinations',
        detail:
          'Type the updated peso amount into any cell (leave blank if that option is not offered). Need a new town or province? Click "+ Add Destination".',
      },
      {
        stepTitle: '3. Click Save Changes',
        detail:
          'Click "Save Rate Matrix". Your public Pricelist page and 3-step Booking Wizard immediately use the new prices.',
      },
    ],
  },
  QUOTATIONS: {
    tabId: 'QUOTATIONS',
    title: 'How to Create & Send Official Quotations',
    summary: 'Build a branded PDF quote in 30 seconds and send via Server Email, Gmail Web, or Messenger.',
    quickSteps: [
      'Click "+ Create New Quotation" (or convert a Customer Inquiry)',
      'Pick a Template, fill Customer Name/Email (+ optional CC), and set # of Days',
      'Save Quote, then click Mail, Gmail Web, PDF Download, or Copy for Messenger',
    ],
    detailedSteps: [
      {
        stepTitle: '1. Start from a Template or Inquiry',
        detail:
          'Click "+ Create New Quotation" to start fresh, or open the "Direct Inquiries" tab and click "Create Quotation" on an inquiry to auto-fill customer info.',
      },
      {
        stepTitle: '2. Set Days & Optional CC',
        detail:
          'Enter the customer details (you can add an optional CC email for corporate/family recipients), choose the number of days, and verify the auto-calculated total.',
      },
      {
        stepTitle: '3. Send to Client',
        detail:
          'Click the Mail icon to auto-send via server email, click the red External Link icon to open Gmail Web pre-filled, download the PDF, or click Copy to paste cleanly into Facebook Messenger.',
      },
    ],
  },
  PARTNERS: {
    tabId: 'PARTNERS',
    title: 'How to Review Tie-Up Fleet Applications (80/20)',
    summary: 'Screen vehicle owners applying to consign their car under the 80% Owner / 20% Custoworks program.',
    quickSteps: [
      'Click "Pending Review" to filter new car owner applications',
      'Inspect car year, model, plate, and contact the owner via Call/WhatsApp',
      'Update status to Contacted → Approved (or Declined) and save internal notes',
    ],
    detailedSteps: [
      {
        stepTitle: '1. Review New Applications',
        detail:
          'Check vehicle model, year, transmission, and location submitted through your public /partner page.',
      },
      {
        stepTitle: '2. Schedule Garage Inspection',
        detail:
          'Contact the owner directly, set status to "Contacted / Meeting", and jot down inspection remarks in the notes box (click Save Notes).',
      },
      {
        stepTitle: '3. Approve & Onboard',
        detail:
          'Once the contract is signed, mark as "Approved" and add the vehicle under Fleet Inventory if you want it listed online.',
      },
    ],
  },
  SPONSORS: {
    tabId: 'SPONSORS',
    title: 'How to Manage Local Sponsors & 14-Day Trials',
    summary: 'Add local Naga/Bicol business ads, adjust remaining days, and record ₱3,000/mo payments.',
    quickSteps: [
      'Click "+ Add New Sponsor" to launch a business on a 14-day free trial',
      'Click the "Days Left" badge to manually adjust trial/paid days anytime',
      'Click "Record Pay" when a sponsor sends ₱3,000 via GCash (0995 382 7972)',
      'Toggle "Live on Site" on/off to show or hide their website banner',
    ],
    detailedSteps: [
      {
        stepTitle: '1. Onboard a Sponsor (14-Day Free Trial)',
        detail:
          'Click "+ Add New Sponsor", upload their banner photo, and save. Their ad starts live immediately with a 14-day countdown.',
      },
      {
        stepTitle: '2. Edit Remaining Days Anytime',
        detail:
          'Click the status/days pill on any sponsor row to manually extend or adjust their exact remaining days.',
      },
      {
        stepTitle: '3. Collect & Record Monthly Payment',
        detail:
          'When a trial expires, click "Remind" to copy a payment reminder with your GCash (0995 382 7972) / Maya details. Once paid, click "Record Pay" to add 30 days automatically.',
      },
    ],
  },
  USERS: {
    tabId: 'USERS',
    title: 'How to Manage Admin & Staff Accounts',
    summary: 'Create separate dispatcher logins for staff and deactivate accounts whenever needed.',
    quickSteps: [
      'Click "Create New Admin / Staff" to add a dispatcher account',
      'Choose role: ADMIN (full control) or STAFF (daily operations)',
      'Click Edit on any user to reset password or disable access',
    ],
    detailedSteps: [
      {
        stepTitle: '1. Create Staff Logins',
        detail:
          'Give each staff member their own email and password instead of sharing one account so actions are easier to track.',
      },
      {
        stepTitle: '2. Reset Passwords or Deactivate',
        detail:
          'Click the edit icon on any row to set a new password or toggle Active status off immediately if a staff member leaves.',
      },
    ],
  },
  SETTINGS: {
    tabId: 'SETTINGS',
    title: 'How to Update Company Info, Fees & QR Codes',
    summary: 'Keep your hotline, delivery zone fees, and GCash/Maya/BDO QR codes up to date.',
    quickSteps: [
      'Click "Edit" on Company Information to update phone, address, or Facebook',
      'Add or edit Delivery Zone & Add-on Fees used in booking calculations',
      'Upload or change GCash / Maya / BDO QR images in Payment Accounts',
    ],
    detailedSteps: [
      {
        stepTitle: '1. Update Payment QR Codes',
        detail:
          'Under Payment Methods, click "Change QR Image" or the pencil icon to update account numbers or QR screenshots shown to customers during checkout.',
      },
      {
        stepTitle: '2. Manage Delivery & Surcharge Fees',
        detail:
          'Add or adjust delivery fees (e.g., Naga Airport, SM City Naga, Hotels) so they calculate automatically in Step 2 of booking.',
      },
      {
        stepTitle: '3. Careful with Test Data Reset',
        detail:
          'Only use "Reset All Test Data" before launch or when clearing dummy tests—it permanently wipes bookings, payments, and quotes.',
      },
    ],
  },
};

/* ============================================================================
   1. LIVE 5-STEP INTERACTIVE BOOKING WORKFLOW STEPPER (for Overview Tab)
   ============================================================================ */

interface AdminWorkflowStepperProps {
  pendingPaymentsCount: number;
  reviewDocsCount: number;
  readyForPickupCount: number;
  ongoingCount: number;
  overdueReturnsCount: number;
  onGoToPayments: () => void;
  onGoToRequirements: () => void;
  onGoToReadyBookings: () => void;
  onGoToOngoingBookings: () => void;
  onOpenFullGuide: () => void;
}

export const AdminWorkflowStepper: React.FC<AdminWorkflowStepperProps> = ({
  pendingPaymentsCount,
  reviewDocsCount,
  readyForPickupCount,
  ongoingCount,
  overdueReturnsCount,
  onGoToPayments,
  onGoToRequirements,
  onGoToReadyBookings,
  onGoToOngoingBookings,
  onOpenFullGuide,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cw_admin_workflow_collapsed') === '1';
    } catch {
      return false;
    }
  });

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem('cw_admin_workflow_collapsed', next ? '1' : '0');
    } catch {
      /* ignore */
    }
  };

  const steps = [
    {
      num: '1',
      title: 'Verify Payment',
      desc: 'Check ₱1,000 GCash/BDO slip & Approve',
      count: pendingPaymentsCount,
      urgent: pendingPaymentsCount > 0,
      cta: pendingPaymentsCount > 0 ? `Review ${pendingPaymentsCount} now` : 'Open Payments',
      icon: Receipt,
      accent: 'amber',
      onClick: onGoToPayments,
    },
    {
      num: '2',
      title: 'Check IDs & Confirm',
      desc: 'Verify License & LTMS QR, then Confirm',
      count: reviewDocsCount,
      urgent: reviewDocsCount > 0,
      cta: reviewDocsCount > 0 ? `Review ${reviewDocsCount} docs` : 'Open Requirements',
      icon: FileCheck2,
      accent: 'blue',
      onClick: onGoToRequirements,
    },
    {
      num: '3',
      title: 'Release Vehicle',
      desc: 'Collect remaining balance & hand over keys',
      count: readyForPickupCount,
      urgent: readyForPickupCount > 0,
      cta: readyForPickupCount > 0 ? `${readyForPickupCount} ready to release` : 'Open Ready Queue',
      icon: KeyRound,
      accent: 'indigo',
      onClick: onGoToReadyBookings,
    },
    {
      num: '4',
      title: 'Monitor On-Road',
      desc: 'Track active trips & scheduled returns',
      count: ongoingCount,
      urgent: false,
      cta: ongoingCount > 0 ? `${ongoingCount} active on road` : 'View Ongoing',
      icon: Car,
      accent: 'sky',
      onClick: onGoToOngoingBookings,
    },
    {
      num: '5',
      title: 'Return & Refund',
      desc: 'Inspect car, refund ₱1,000 & Complete',
      count: overdueReturnsCount,
      urgent: overdueReturnsCount > 0,
      cta: overdueReturnsCount > 0 ? `${overdueReturnsCount} due for return` : 'View Returns',
      icon: RotateCcw,
      accent: 'emerald',
      onClick: onGoToOngoingBookings,
    },
  ];

  const totalActionNeeded = pendingPaymentsCount + reviewDocsCount + readyForPickupCount + overdueReturnsCount;

  return (
    <div className="bg-[#0e1525] border border-slate-800/90 rounded-2xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-blue-950/35 via-[#0e1525] to-[#0e1525]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/25 text-blue-400 flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs sm:text-sm font-bold text-white tracking-tight">
                Step-by-Step Booking Workflow
              </h3>
              {totalActionNeeded > 0 ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30">
                  {totalActionNeeded} task{totalActionNeeded === 1 ? '' : 's'} waiting
                </span>
              ) : (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> All caught up
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              Follow Steps 1 to 5 in order — click any step to jump directly to its queue.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenFullGuide}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-300 hover:text-white bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/25 px-3 py-1.5 rounded-lg transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Full Playbook</span>
          </button>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-slate-800/80 transition-colors"
          >
            <span>{collapsed ? 'Show Steps' : 'Hide'}</span>
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {steps.map((s) => {
            const Icon = s.icon;
            const ringClass = s.urgent
              ? s.accent === 'amber'
                ? 'border-amber-500/40 bg-amber-500/[0.06] hover:border-amber-400/60'
                : s.accent === 'emerald'
                ? 'border-emerald-500/40 bg-emerald-500/[0.06] hover:border-emerald-400/60'
                : 'border-blue-500/40 bg-blue-500/[0.06] hover:border-blue-400/60'
              : 'border-slate-800 bg-slate-900/50 hover:border-slate-700';

            return (
              <button
                key={s.num}
                type="button"
                onClick={s.onClick}
                className={`text-left rounded-xl border p-3.5 transition-all flex flex-col justify-between gap-3 group ${ringClass}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      <span className="w-5 h-5 rounded-md bg-slate-800 border border-slate-700 text-white flex items-center justify-center text-[10px] font-bold">
                        {s.num}
                      </span>
                      Step {s.num}
                    </span>

                    {s.count > 0 ? (
                      <span
                        className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full tabular-nums ${
                          s.accent === 'amber'
                            ? 'bg-amber-400 text-slate-950'
                            : s.accent === 'emerald'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-blue-600 text-white'
                        }`}
                      >
                        {s.count}
                      </span>
                    ) : (
                      <Icon className="w-4 h-4 text-slate-500 group-hover:text-slate-300 transition-colors" />
                    )}
                  </div>

                  <p className="text-xs font-bold text-white leading-snug">{s.title}</p>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{s.desc}</p>
                </div>

                <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between text-[11px] font-semibold text-blue-400 group-hover:text-blue-300">
                  <span className="truncate">{s.cta}</span>
                  <ArrowRight className="w-3 h-3 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   2. CONTEXTUAL QUICK-STEP STRIP (Shown cleanly inside non-Overview tabs)
   ============================================================================ */

interface AdminTabQuickGuideProps {
  activeTab: AdminTabId;
  onOpenFullGuide: () => void;
}

export const AdminTabQuickGuide: React.FC<AdminTabQuickGuideProps> = ({ activeTab, onOpenFullGuide }) => {
  const [hidden, setHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cw_admin_quicktips_hidden') === '1';
    } catch {
      return false;
    }
  });

  if (activeTab === 'OVERVIEW') return null;

  const guide = ADMIN_TAB_GUIDES[activeTab];
  if (!guide) return null;

  const toggleHidden = () => {
    const next = !hidden;
    setHidden(next);
    try {
      localStorage.setItem('cw_admin_quicktips_hidden', next ? '1' : '0');
    } catch {
      /* ignore */
    }
  };

  if (hidden) {
    return (
      <div className="flex justify-end -mt-2">
        <button
          type="button"
          onClick={toggleHidden}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-blue-300 transition-colors"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Show step-by-step guide for {guide.title.split(' (')[0]}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="bg-blue-950/25 border border-blue-500/20 rounded-2xl px-4 py-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
          <span className="text-xs font-bold text-white">{guide.title}</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenFullGuide}
            className="text-[11px] font-semibold text-blue-400 hover:text-blue-300 hover:underline"
          >
            Detailed steps →
          </button>
          <button
            type="button"
            onClick={toggleHidden}
            className="text-[11px] font-medium text-slate-400 hover:text-white"
          >
            Hide tips
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2">
        {guide.quickSteps.map((stepText, idx) => (
          <div
            key={idx}
            className="flex items-start gap-2 bg-[#0b1220]/80 border border-slate-800/90 rounded-xl px-3 py-2 text-[11px] text-slate-300 leading-snug"
          >
            <span className="w-4 h-4 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
              {idx + 1}
            </span>
            <span>{stepText}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
   3. SLIDE-OVER INTERACTIVE OPERATIONS PLAYBOOK DRAWER
   ============================================================================ */

interface AdminGuideDrawerProps {
  open: boolean;
  activeTab: AdminTabId;
  onClose: () => void;
  onNavigateTab: (tab: AdminTabId) => void;
}

const GUIDE_TOPIC_ORDER: { id: AdminTabId; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'OVERVIEW', shortLabel: 'Full Daily Flow', icon: BookOpen },
  { id: 'BOOKINGS', shortLabel: 'Bookings', icon: KeyRound },
  { id: 'PAYMENTS', shortLabel: 'Payments', icon: Receipt },
  { id: 'REQUIREMENTS', shortLabel: 'IDs & LTMS', icon: FileCheck2 },
  { id: 'QUOTATIONS', shortLabel: 'Quotations', icon: FileText },
  { id: 'SPONSORS', shortLabel: 'Sponsors', icon: Megaphone },
  { id: 'PRICING', shortLabel: 'Pricing', icon: DollarSign },
  { id: 'VEHICLES', shortLabel: 'Fleet', icon: Car },
  { id: 'CALENDAR', shortLabel: 'Calendar', icon: Calendar },
  { id: 'PARTNERS', shortLabel: 'Partners', icon: Handshake },
  { id: 'USERS', shortLabel: 'Staff', icon: Users },
  { id: 'SETTINGS', shortLabel: 'Settings', icon: Settings },
];

export const AdminGuideDrawer: React.FC<AdminGuideDrawerProps> = ({
  open,
  activeTab,
  onClose,
  onNavigateTab,
}) => {
  const [selectedTopic, setSelectedTopic] = useState<AdminTabId>(activeTab);

  useEffect(() => {
    if (open) {
      setSelectedTopic(activeTab);
    }
  }, [open, activeTab]);

  if (!open) return null;

  const guide = ADMIN_TAB_GUIDES[selectedTopic] || ADMIN_TAB_GUIDES.OVERVIEW;

  return (
    <div className="fixed inset-0 z-[70] flex justify-end">
      <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm" onClick={onClose} />

      <div className="relative z-10 w-full max-w-xl bg-[#0b1220] border-l border-slate-800 h-full flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-3 bg-[#0e1525]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/25 text-blue-400 flex items-center justify-center shrink-0">
              <BookOpen className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-white">Admin Step-by-Step Playbook</h2>
              <p className="text-[11px] text-slate-400">
                Simple instructions for every screen in Custoworks OS
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Topic Selector Pills */}
        <div className="px-5 py-3 border-b border-slate-800/80 bg-[#090f1b] flex flex-wrap gap-1.5">
          {GUIDE_TOPIC_ORDER.map((topic) => {
            const Icon = topic.icon;
            const isSelected = selectedTopic === topic.id;
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => setSelectedTopic(topic.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all border ${
                  isSelected
                    ? 'bg-blue-600 text-white border-blue-500 shadow-sm'
                    : 'bg-slate-900/80 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{topic.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Step-by-Step Body */}
        <div className="flex-1 overflow-y-auto admin-scroll p-6 space-y-5">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-blue-400">
              How-To Guide
            </span>
            <h3 className="text-lg font-extrabold text-white mt-1">{guide.title}</h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">{guide.summary}</p>
          </div>

          <div className="space-y-3">
            {guide.detailedSteps.map((s, idx) => (
              <div
                key={idx}
                className="bg-[#0e1525] border border-slate-800/90 rounded-2xl p-4 space-y-2"
              >
                <div className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-blue-600/20 border border-blue-500/30 text-blue-300 font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <div className="space-y-1.5 flex-1">
                    <h4 className="text-xs sm:text-sm font-bold text-white">{s.stepTitle}</h4>
                    <p className="text-xs text-slate-300 leading-relaxed">{s.detail}</p>
                    {s.tip && (
                      <div className="mt-2 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2 text-[11px] text-amber-200 leading-relaxed">
                        <strong className="text-amber-300">Tip:</strong> {s.tip}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-6 py-4 border-t border-slate-800 bg-[#0e1525] flex items-center justify-between gap-3">
          {selectedTopic !== activeTab ? (
            <button
              type="button"
              onClick={() => {
                onNavigateTab(selectedTopic);
                onClose();
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs py-2.5 px-4 rounded-xl transition-colors"
            >
              <span>Go to {GUIDE_TOPIC_ORDER.find((t) => t.id === selectedTopic)?.shortLabel} Screen</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              <span>You are currently on this screen</span>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs transition-colors"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
