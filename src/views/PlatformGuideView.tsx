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

const buildPlatformGuideSections = (karamUsdPeg: number): GuideSectionItem[] => {
  const pegStr = karamUsdPeg.toFixed(2);
  const maxHardshipUsd = (karamUsdPeg * 10).toFixed(0);
  const level1Usd = karamUsdPeg.toFixed(0);
  return [
    {
      id: 'overview',
      title: '1. Identity, Universal UID & Karam (KRM) Balance Mechanics',
      subtitle: `Verified member onboarding, Universal ID tracking, and Karam ($${pegStr} USD reference, initially $10.00) accounting.`,
      targetSection: 'home',
      actionLabel: 'Open Home Overview',
      icon: BookOpen,
      steps: [
        'Register or sign in with Google or verified email to receive a sequential Universal ID (e.g. UID-10).',
        `Karam (KRM) is Alirada’s labor-backed currency: 1 KRM = 1 hour × Hardship 1 = $${pegStr} USD reference (initially $10.00 USD, adjustable by Admin to preserve purchasing power as global economic conditions change) and aligned dynamically to EUR, GBP, JOD, SAR, AED, and EGP.`,
        'Your Net Karam Balance equals Carried Balance + Total Earned (Service Logs + Sales + Dividends + P2P Cash-Ins + Incoming P2P/C2P/Batches) minus Total Deductions (Requested Servant + Orders + Investments + Cash-Outs + Penalties).',
      ],
      rules: [
        'A negative Karam floor protects community credit circulation without locking new members out of basic services.',
        'Every action ties transparently to your Universal UID across both LTR English and Arabic RTL modes.',
      ],
    },
    {
      id: 'ledger',
      title: '2. Service Ledger, Effort Calculator & Single Unified Ledger',
      subtitle: `1 KRM = 1 hour × Hardship = $${pegStr} USD effort calculator & one Unified UID Transaction Ledger.`,
      targetSection: 'ledger',
      actionLabel: 'Open Service & Unified Ledger',
      icon: Compass,
      steps: [
        'Open Service Ledger → Log Service and choose from 150+ standardized services (plus any admin-added custom services).',
        'Only the Service Receiver confirms receipt (Confirmed or Disputed) so Karam releases accurately; switch to the Unified Ledger tab for the single platform-wide search, receipt tracker, and full filters.',
        `Karam credited equals Hours × Hardship Level (1 KRM = $${pegStr} USD active reference); every transaction carries a permanent Receipt # and trace back to its listing_id or project_id.`,
      ],
      rules: [
        'Alirada maintains ONE single Unified Ledger across all tabs—every service card also shows its own issued transactions directly beneath the card with inline fulfillment controls.',
        `Hardship levels range from Level 1 ($${level1Usd} USD/hr) up to Level 10 ($${maxHardshipUsd} USD/hr hazardous/extreme service).`,
      ],
    },
    {
      id: 'marketplace',
      title: '3. Marketplace Listings, Obligation Boundary & Escrow Resolution',
      subtitle: 'Sell products or services with delivery-confirmed escrow and the 4h × H4 Obligation Boundary.',
      targetSection: 'marketplace',
      actionLabel: 'Open Marketplace',
      icon: ShoppingBag,
      steps: [
        'Create listings for Products, Services, Courses, or Subscriptions priced in Karam (KRM) with live $USD equivalence and optional project income links.',
        'Obligation Boundary: Members cannot carry active recurring obligations (Monthly Installment or Monthly Subscription) exceeding 4 hours daily × Hardship 4 (16 KRM/day · 480 KRM per 30-day cycle); any obligation above this limit must be paid One-Time.',
        'Every Listing card displays all issued Orders & C2P Refs directly underneath with inline Buyer Confirm/Reject, Cancel & Refund, and automatic obligation_status unlocking once settled.',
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
      title: '5. C2P API, P2P Transfers, Widgets, Batches & P2P Cash Exchange',
      subtitle: `User-to-User Cash-In & Cash-Out at $${pegStr} USD per 1 KRM (initial $10.00 baseline), aligned FX rates, and 4h × H4 obligation guardrails.`,
      targetSection: 'payments',
      actionLabel: 'Open Payments & Exchange',
      icon: Repeat,
      steps: [
        `Cash In ($${pegStr} USD/KRM from Other Users): Accept any seller’s escrowed Cash-Out offer and submit your cash transfer proof, OR post a P2P Cash-In request so another member locks their KRM in escrow for you.`,
        `Cash Out ($${pegStr} USD/KRM to Other Users): Lock positive earned KRM in escrow at $${pegStr} USD/KRM (or aligned EUR/GBP/JOD/SAR/AED/EGP rate), OR fulfill an open Cash-In request; once you confirm cash receipt, release the escrowed KRM to the buyer.`,
        'Issue C2P checkouts, P2P transfers (bound by the 4h/day × H4 recurring Obligation Boundary), and Batch Transfers to multiple UIDs—all flowing into the single Unified Ledger.',
      ],
      rules: [
        `Alirada never acts as a central bank: members Cash In and Cash Out peer-to-peer with other members at the active $${pegStr} USD per KRM reference (initially $10.00 USD, adjustable by Admin to preserve purchasing power).`,
        'Every transaction across Services, Orders, P2P, C2P, Batches, Widgets, Investments, and P2P Cash Exchanges shares ONE Unified UID Transaction Ledger.',
      ],
    },
    {
      id: 'governance',
      title: '6. People, Anti-Fraud Verification, Governance & Two-Economy Safeguards',
      subtitle: 'Real-time camera portraits, unique counterparty recognition, Video Call KYC, and labor-currency discipline.',
      targetSection: 'governance',
      actionLabel: 'Open People & Gov',
      icon: Users,
      steps: [
        'Capture your portrait directly from your live camera during registration or profile updates; every snapshot appends to your inspectable Picture Log History.',
        'Whenever you deal with a counterparty, submit your required first-time recognition (+1 Upward or -1 Compensate)—and update it anytime afterward if needed.',
        `Because KRM trades peer-to-peer at $${pegStr} USD/KRM, strict receiver confirmation, Picture Log checks, and Video Call KYC keep every working hour genuine.`,
        'Configure Legacy Beneficiaries (percentage split) and Successor Email, or manage Charity/Vulnerable Entity grants.',
      ],
      rules: [
        'Recognition UID uniqueness and cross-UID overlap are monitored automatically to prevent collusion rings.',
        'KRM sellers confirm cash receipt before escrowed KRM releases, protecting both sides during P2P Cash-In and Cash-Out.',
      ],
    },
  ];
};

export const PlatformGuideView: React.FC = () => {
  const { setActiveSection, setActiveGeneralWidgetCode, systemConfig } = useAlirada();
  const [topic, setTopic] = useState<GuideTopicId>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const karamUsdPeg = Math.max(0.01, Number(systemConfig.karam_usd_peg ?? 10));

  const guideSections = useMemo(() => buildPlatformGuideSections(karamUsdPeg), [karamUsdPeg]);

  const filteredSections = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return guideSections.filter((sec) => {
      if (topic !== 'all' && sec.id !== topic) return false;
      if (!q) return true;
      return (
        sec.title.toLowerCase().includes(q) ||
        sec.subtitle.toLowerCase().includes(q) ||
        sec.steps.some((s) => s.toLowerCase().includes(q)) ||
        sec.rules.some((r) => r.toLowerCase().includes(q))
      );
    });
  }, [guideSections, topic, searchTerm]);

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
              Active Cooperative Parameters, Karam Peg &amp; Hardship Reference
            </h2>
            <span className="font-mono-tabular text-[11px] text-stone-500 dark:text-stone-400">
              Cycle: {systemConfig.current_cycle_name} · 1 KRM = ${Number(systemConfig.karam_usd_peg ?? 10).toFixed(2)} USD · Obligation Cap: {(systemConfig.obligation_daily_max_hours ?? 4) * (systemConfig.obligation_daily_max_hardship ?? 4)} KRM/day · Floor: {systemConfig.negative_points_floor} KRM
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
                  {h.level} KRM/hr (${(h.level * (systemConfig.karam_usd_peg ?? 10)).toFixed(0)} USD)
                </p>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1.5 text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
            <p className="font-semibold text-stone-900 dark:text-stone-100">
              Two-Economy Fusion Summary (Labor Ledger + Peer-to-Peer ${karamUsdPeg.toFixed(2)} USD/KRM Reference)
            </p>
            <p>
              · <strong>Working People as the Exchange Network:</strong> Alirada never acts as a bank—members Cash In and Cash Out directly with other members at{' '}
              <span className="font-mono-tabular">${karamUsdPeg.toFixed(2)} USD per 1 KRM</span> (aligned across world currencies), backed by smart KRM escrow locks and receiver/seller confirmation.
            </p>
            <p>
              · <strong>Purchasing-Power Adjustability:</strong> 1 Karam is initially referenced at $10.00 USD. The Admin may adjust this USD reference over time to preserve the purchasing power and living value represented by Karam as global economic conditions change.
            </p>
            <p>
              · <strong>Essential Safeguards Beyond Listing:</strong> Pair P2P escrow with strict anti-fraud (camera portraits, Video Call KYC, unique recognition) so every KRM traded for real money represents verified real work, and enforce the 4h/day × H4 recurring Obligation Boundary to prevent over-indebtedness.
            </p>
          </div>
        </section>
      )}
    </div>
  );
};
