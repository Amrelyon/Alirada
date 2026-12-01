import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  FolderKanban,
  Repeat,
  Search,
  ShieldCheck,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { AppSection, useAlirada } from '../context/AliradaContext';
import { HARDSHIP_MATRIX } from '../data/masterData';
import { WidgetGuideCard } from '../components/WidgetGuideCard';
import { PlatformPaymentSetupCard } from '../components/PlatformPaymentSetupCard';

type GuideTopicId =
  | 'all'
  | 'overview'
  | 'ledger'
  | 'marketplace'
  | 'projects'
  | 'payments'
  | 'platform_setup'
  | 'widget'
  | 'governance';

interface GuideSectionItem {
  id: Exclude<GuideTopicId, 'all' | 'widget' | 'platform_setup'>;
  title: string;
  subtitle: string;
  targetSection: AppSection;
  actionLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  steps: string[];
  rules: string[];
}

const PLATFORM_GUIDE_SECTIONS: GuideSectionItem[] = [
  {
    id: 'overview',
    title: '1. Identity, Universal UID & Balance Mechanics',
    subtitle: 'Verified member onboarding, Universal ID tracking, and point balance accounting.',
    targetSection: 'home',
    actionLabel: 'Open Home Overview',
    icon: BookOpen,
    steps: [
      'Register or sign in with Google or verified email to receive a sequential Universal ID (e.g. UID-10).',
      'Upload a verifiable portrait photo and complete optional security-question + successor setup in People & Gov.',
      'Your Net Point Balance equals Carried Balance + Total Earned (Service Logs + Sales + Dividends + Incoming P2P/C2P/Batches/Swaps) minus Total Deductions (Requested Servant + Orders + Investments + Outgoing P2P/C2P/Batches/Escrow + Penalties).',
    ],
    rules: [
      'A negative points floor protects community credit circulation without locking new members out of basic services.',
      'Every action ties transparently to your Universal UID across both LTR English and Arabic RTL modes.',
    ],
  },
  {
    id: 'ledger',
    title: '2. Service Ledger, 10-Level Hardship Matrix & Single Unified Ledger',
    subtitle: 'One Unified UID Transaction Ledger for every payment, service, order, widget, and obligation.',
    targetSection: 'ledger',
    actionLabel: 'Open Service & Unified Ledger',
    icon: Compass,
    steps: [
      'Open Service Ledger → Log Service and choose from 150+ standardized services (plus any admin-added custom services).',
      'Only the Service Receiver confirms receipt (Confirmed or Disputed) so points release accurately; switch to the Unified Ledger tab for the single platform-wide search, receipt tracker, and full filters (Scope, Category, Fulfillment/Obligation, Direction, Payment Model, Date Range).',
      'Points credited equal Hours × Hardship Level; every transaction carries a permanent Receipt # and trace back to its listing_id or project_id.',
    ],
    rules: [
      'Alirada maintains ONE single Unified Ledger across all tabs—every service card also shows its own issued transactions directly beneath the card with inline fulfillment controls.',
      'Hardship levels range from Level 1 (Light Assisted) up to Level 10 (Extreme Rescue / Hazardous Service).',
    ],
  },
  {
    id: 'marketplace',
    title: '3. Marketplace Listings, Per-Card Orders & Escrow Resolution',
    subtitle: 'Sell products, services, or courses with delivery-confirmed escrow and per-card order controls.',
    targetSection: 'marketplace',
    actionLabel: 'Open Marketplace',
    icon: ShoppingBag,
    steps: [
      'Create listings for Products, Services, Courses, or Subscriptions priced in Alirada Points with optional project income links.',
      'Every Listing card displays all issued Orders & C2P Refs directly underneath with inline Buyer Confirm/Reject, Cancel & Refund, and Unified Ledger lookup.',
      'Once all awaiting orders are confirmed or cancelled, Alirada automatically recalculates and clears the listing obligation_status lock so the listing can be safely closed or deleted.',
    ],
    rules: [
      'Platform micro-fees are collected into the platform fee pool only on completed settlements.',
      'If an order ever references an orphaned listing_id, both buyers/sellers and Admins can cancel, fulfill, or unlock it from Marketplace, Projects, or Admin Obligations Queue.',
    ],
  },
  {
    id: 'projects',
    title: '4. Community Projects, Automatic District Needs & Jobs',
    subtitle: 'Automatic community demand calculation across District, City, Country, and Global scopes.',
    targetSection: 'projects',
    actionLabel: 'Open Projects & Jobs',
    icon: FolderKanban,
    steps: [
      'Browse Community Project Needs filtered by District, City, Country, or Global view to see which projects are most needed and create the highest employment.',
      'When creating a project, choose its Level 1 Category (20 categories) and Level 2 Project Type (110+ types); Alirada automatically updates District/City/Country/Global supply vs minimum standard.',
      'Under Investments & Reports, track individual linked orders and shareholder investment transactions with direct Principal Return, Cancel & Refund, and Unified Ledger inspection.',
    ],
    rules: [
      'Demand remaining and Employment Priority are computed automatically from the Admin-editable Master Standards table.',
      'Shareholder equity percentages update proportionally and unlock project obligations cleanly when settled.',
    ],
  },
  {
    id: 'payments',
    title: '5. C2P API, P2P Transfers, Widgets, Batches & Point Exchange',
    subtitle: 'Per-card issued transactions, Target UID P2P security, Batch Payouts, and Escrowed Swaps.',
    targetSection: 'payments',
    actionLabel: 'Open Payments & Swap',
    icon: Repeat,
    steps: [
      'Issue C2P checkout references or P2P transfers specifying the Target Receiver UID (or explicitly mark a P2P as an Open Claim Voucher if open claim is desired).',
      'Every Reference, Batch Payment, Point Exchange, Platform Widget, and Business Setup card lists all issued transactions underneath with inline Confirm Receipt, Release Escrow, Deactivate/Cancel, and Unified Ledger links.',
      'Use Batch Transfers to distribute Fixed Points or Percentages (%) to multiple UIDs, and lock points in Escrow inside Point Exchange until payment proof is verified.',
    ],
    rules: [
      'All personal and Admin Fee-Pool batch templates can be saved, reused, and audited per transaction.',
      'Every transaction across Services, Orders, P2P, C2P, Batches, Widgets, Investments, and Swaps flows into the single Unified UID Transaction Ledger.',
    ],
  },
  {
    id: 'governance',
    title: '6. People, Anti-Fraud Verification, Governance & Safety',
    subtitle: 'Real-time camera portraits, unique counterparty recognition, inheritance, and Video Call verification.',
    targetSection: 'governance',
    actionLabel: 'Open People & Gov',
    icon: Users,
    steps: [
      'Capture your portrait directly from your live camera during registration or profile updates; every snapshot appends to your inspectable Picture Log History.',
      'Whenever you deal with a counterparty (Service, Order, P2P, C2P, Batch, or Exchange), submit your required first-time recognition (+1 Upward or -1 Compensate)—and change/update it anytime afterward if needed.',
      'If a member’s photo does not look identical to the real dealer, inspect their Picture Log History and report "Picture Not Identical to Dealer" so Admins can run a live Video Call identity verification.',
      'Configure Legacy Beneficiaries (percentage split) and Successor Email, or manage Charity/Vulnerable Entity grants.',
    ],
    rules: [
      'Recognition UID uniqueness and cross-UID overlap are monitored automatically to prevent collusion rings.',
      'Admins run live Video Call verification against Picture Log History and stamp verified/flagged status across the user’s UID.',
    ],
  },
];

export const PlatformGuideView: React.FC = () => {
  const { setActiveSection, setActiveGeneralWidgetCode, systemConfig } = useAlirada();
  const [topic, setTopic] = useState<GuideTopicId>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredSections = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return PLATFORM_GUIDE_SECTIONS.filter((sec) => {
      if (topic !== 'all' && sec.id !== topic) return false;
      if (!q) return true;
      return (
        sec.title.toLowerCase().includes(q) ||
        sec.subtitle.toLowerCase().includes(q) ||
        sec.steps.some((s) => s.toLowerCase().includes(q)) ||
        sec.rules.some((r) => r.toLowerCase().includes(q))
      );
    });
  }, [topic, searchTerm]);

  const showPlatformSetup =
    topic === 'all' ||
    topic === 'platform_setup' ||
    (searchTerm.trim().length > 0 &&
      'platform payment setup additional main method trigger client uid target account c2p webhook redirect'.includes(
        searchTerm.trim().toLowerCase()
      ));

  const showWidgetGuide =
    topic === 'all' ||
    topic === 'widget' ||
    (searchTerm.trim().length > 0 &&
      'widget quick-pay embed trigger client target uid platform'.includes(
        searchTerm.trim().toLowerCase()
      ));

  return (
    <div className="space-y-6">
      {/* Header & Search */}
      <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-cinzel text-2xl font-bold text-stone-900 dark:text-stone-100">
              Alirada Platform &amp; Widget Guide
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400 max-w-2xl">
              Complete step-by-step operating handbook covering the Cooperative Service Ledger, Marketplace Escrow, Community Project Needs, Batch &amp; C2P APIs, Alirada Platform Payment Setup (Additional or Main Method), and Source Anti-Fraud Verification.
            </p>
          </div>
          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search guide topics..."
              className="w-full ps-9 pe-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
            />
          </div>
        </div>

        {/* Topic Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {(
            [
              ['all', 'All Topics'],
              ['platform_setup', 'Platform Payment Setup'],
              ['widget', 'Quick-Pay Widget'],
              ['overview', 'Identity & Balance'],
              ['ledger', 'Service Ledger'],
              ['marketplace', 'Marketplace'],
              ['projects', 'Projects & Needs'],
              ['payments', 'C2P, Batch & Swap'],
              ['governance', 'Anti-Fraud & Gov'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTopic(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                topic === id
                  ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold'
                  : 'bg-stone-100 dark:bg-[#0B0D10] text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Alirada Platform Payment Setup (Additional vs Main Payment Method & All 4 Setup Modes) */}
      {showPlatformSetup && (
        <PlatformPaymentSetupCard
          onTestPublic={() => setActiveGeneralWidgetCode('PUBLIC')}
          onOpenBuilder={() => setActiveSection('payments')}
        />
      )}

      {/* Embeddable Public Quick-Pay Widget Guide (Single Reusable Source of Truth) */}
      {showWidgetGuide && (
        <WidgetGuideCard
          onTestPublic={() => setActiveGeneralWidgetCode('PUBLIC')}
          onOpenBuilder={() => setActiveSection('payments')}
        />
      )}

      {/* Platform Module Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {filteredSections.map((sec) => {
          const Icon = sec.icon;
          return (
            <section
              key={sec.id}
              className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 flex flex-col justify-between gap-4 text-xs"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                      <Icon className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37] shrink-0" />
                      <span>{sec.title}</span>
                    </h2>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {sec.subtitle}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-stone-800 dark:text-stone-200">
                    How to Use
                  </p>
                  <ul className="space-y-1 text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
                    {sec.steps.map((step) => (
                      <li key={step}>· {step}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1">
                  <p className="text-[11px] font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Key Rules
                  </p>
                  {sec.rules.map((rule) => (
                    <p key={rule} className="text-[11px] text-stone-500 dark:text-stone-400">
                      · {rule}
                    </p>
                  ))}
                </div>
              </div>

              <div className="flex justify-end pt-1 border-t border-stone-100 dark:border-stone-800/80">
                <button
                  type="button"
                  onClick={() => setActiveSection(sec.targetSection)}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 hover:border-[#B88B1E] dark:hover:border-[#D4AF37] text-stone-800 dark:text-stone-100 font-semibold inline-flex items-center gap-1.5"
                >
                  {sec.actionLabel}
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
              </div>
            </section>
          );
        })}
      </div>

      {/* Quick Reference Strip: Active System Parameters & Hardship Matrix */}
      {(topic === 'all' || topic === 'ledger' || topic === 'overview') && (
        <section className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Active Cooperative Parameters &amp; Hardship Reference
            </h2>
            <span className="font-mono-tabular text-[11px] text-stone-500 dark:text-stone-400">
              Cycle: {systemConfig.current_cycle_name} · Daily Cap: {systemConfig.daily_max_hours}h · Floor: {systemConfig.negative_points_floor} pts
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {HARDSHIP_MATRIX.map((h) => (
              <div
                key={h.level}
                className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800"
              >
                <p className="font-semibold text-stone-900 dark:text-stone-100">
                  L{h.level}: {h.title}
                </p>
                <p className="text-[11px] text-[#B88B1E] dark:text-[#D4AF37] font-mono-tabular">
                  Multiplier ×{h.level}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
