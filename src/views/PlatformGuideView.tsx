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
import {
  APPRECIATION_SCALE,
  AVAILABILITY_SCALE,
  INITIAL_KARAM_USD_REFERENCE,
} from '../data/masterData';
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

const buildPlatformGuideSections = (karamUsdPeg: number, sarPerUsd: number): GuideSectionItem[] => {
  const pegStr = karamUsdPeg.toFixed(4);
  const sarStr = (karamUsdPeg * sarPerUsd).toFixed(2);
  return [
    {
      id: 'overview',
      title: '1. Identity, Front-Page Map & Karam (KRM) Equation',
      subtitle: `Verified member onboarding, Universal UID, 22-category interactive Google Map, and 1 KRM = ${sarStr} SAR ≈ $${pegStr} USD.`,
      targetSection: 'home',
      actionLabel: 'Open Home & Map',
      icon: BookOpen,
      steps: [
        'Register or sign in with Google or verified email to receive a sequential Universal ID (e.g. UID-10).',
        'Equation of Karam Currency: Karam = Time of Work (≤12 hours/day, recorded by Servant) × People Appreciation (1–10, recorded by Client) ÷ Availability (1–10, recorded by Client).',
        `1,000 Karam Calibration: Anchored to 8,000 SAR/month (1 KRM = ${sarStr} SAR ≈ $${pegStr} USD at ${sarPerUsd.toFixed(2)} SAR/USD, Admin-adjustable to preserve purchasing power).`,
      ],
      rules: [
        'Your Net Karam Balance includes Service Logs, Marketplace Sales, Logistics Delivery Fees, Dividends, and P2P/C2P/Batches minus Requested Servant, Orders, Delivery Fees, Investments, and Penalties.',
        'Browse or pin online availability directly on the Front-Page Map across all 22 standardized service categories as an Individual or verified Cooperative Entity.',
      ],
    },
    {
      id: 'ledger',
      title: '2. Online Availability, 12h Cap, Recognition Trust & Unified Ledger',
      subtitle: 'Map-linked online shifts (12h/day cap), majority Recognition Trust consensus, Demand List, and Unified Ledger.',
      targetSection: 'ledger',
      actionLabel: 'Open Online Availability & Ledger',
      icon: Compass,
      steps: [
        'Go online on the map as an Individual or controlled Cooperative Entity (12h daily maximum limit enforced automatically) and log verified service hours with recipients.',
        'Clients add needed services to their Demand List and rate Appreciation (1–10) & Availability (1–10) in Recognition; statistical majority determines the trusted hourly Karam rate (Recognition Trust).',
        'Switch to the Unified Ledger tab for the single platform-wide search, Receipt # verification, and full transaction lineage.',
      ],
      rules: [
        'Only the Service Receiver confirms service receipt (Confirmed or Disputed) before Karam releases.',
        'Demand List entries require requester UID != provider UID to prevent artificial demand inflation.',
      ],
    },
    {
      id: 'marketplace',
      title: '3. Marketplace, On-Location / Delivery Service & Logistics Associations',
      subtitle: '22 Level-1 service categories, Demand List toggles, Logistics Associations, and Paid-On-Delivery escrow.',
      targetSection: 'marketplace',
      actionLabel: 'Open Marketplace & Logistics',
      icon: ShoppingBag,
      steps: [
        'Publish listings with On Location and/or Delivery Service flags, daily service hours limit (≤12h), delivery categories, and optional investment project links.',
        'Use Logistics & Delivery to register Courier or Cooperative Logistics Associations with District/City/Country/Global coverage scope and delivery fees in KRM.',
        'At Checkout, choose On Location or Delivery Service + active Logistics Provider. Buyer clicks Paid On Delivery and the Logistics Provider clicks Confirm Completion to settle fees.',
      ],
      rules: [
        'Anti-self-dealing: Buyer, Seller, Entity Controller, and Logistics Provider UIDs must be distinct parties.',
        'Obligation Boundary caps recurring installment/subscription debt; every Listing card exposes inline Orders and Delivery Settlement controls.',
      ],
    },
    {
      id: 'projects',
      title: '4. Entity-Hosted Projects, Automatic District Needs & Jobs',
      subtitle: 'Cooperative Entity (Family / Organization / Governmental) project ownership, CEO governance, and Jobs.',
      targetSection: 'projects',
      actionLabel: 'Open Projects & Jobs',
      icon: FolderKanban,
      steps: [
        'Create and verify a Cooperative Entity (Family, Organization, or Governmental) with documentary evidence and optional CEO live Video Call check before creating Entity-hosted projects.',
        'Track District, City, Country, and Global project demand gaps alongside Shareholder Investment reports and dividends.',
        'Link Marketplace listings to Projects so Delivered sales revenue streams automatically to project dividends.',
      ],
      rules: [
        'Entities cannot pay salaries or rewards to their own CEO/Owner/Controllers unless earned through a verified external transaction.',
        'Member elections and absent-period succession allow accountable CEO transition.',
      ],
    },
    {
      id: 'payments',
      title: '5. C2P API, P2P Transfers, Widgets, Batches & P2P Cash Exchange',
      subtitle: `User-to-User Cash-In & Cash-Out at $${pegStr} USD (${sarStr} SAR) per 1 KRM, aligned FX rates, and obligation guardrails.`,
      targetSection: 'payments',
      actionLabel: 'Open Payments & Exchange',
      icon: Repeat,
      steps: [
        `Cash In ($${pegStr} USD/KRM from Other Users): Accept any seller’s escrowed Cash-Out offer and submit your cash transfer proof, OR post a P2P Cash-In request so another member locks their KRM in escrow for you.`,
        `Cash Out ($${pegStr} USD/KRM to Other Users): Lock positive earned KRM in escrow at $${pegStr} USD/KRM (or aligned EUR/GBP/JOD/SAR/AED/EGP rate), OR fulfill an open Cash-In request; once you confirm cash receipt, release the escrowed KRM to the buyer.`,
        'Issue C2P checkouts, P2P transfers (bound by the 4h/day × H4 recurring Obligation Boundary), and Batch Transfers to multiple UIDs—all flowing into the single Unified Ledger.',
      ],
      rules: [
        `Alirada never acts as a bank: members Cash In and Cash Out peer-to-peer at the active $${pegStr} USD (${sarStr} SAR) per KRM reference.`,
        'Every adjustment to the Karam USD reference is recorded transparently in the Admin Audit Log.',
      ],
    },
    {
      id: 'governance',
      title: '6. People, Anti-Fraud Verification, Governance & Two-Economy Safeguards',
      subtitle: 'Real-time camera portraits, Recognition Trust collusion monitor, Video Call KYC, and labor discipline.',
      targetSection: 'governance',
      actionLabel: 'Open People & Gov',
      icon: Users,
      steps: [
        'Capture portraits directly from your live camera during registration and updates; every snapshot appends to your immutable Picture Log History.',
        'Submit counterparty Recognitions with Appreciation (1–10) and Availability (1–10) ratings—majority consensus sets each servant’s trusted hourly Karam value.',
        `Strict receiver confirmation, Logistics separation, and live Video Call KYC keep KRM trusted at $${pegStr} USD peer-to-peer parity.`,
        'Configure Legacy Beneficiaries and Successor Email, or submit verified Charity Aid requests.',
      ],
      rules: [
        'Recognition UID uniqueness and cross-UID overlap are monitored automatically to detect collusion clusters.',
        'KRM sellers confirm cash receipt before escrowed KRM releases.',
      ],
    },
  ];
};

export const PlatformGuideView: React.FC = () => {
  const { setActiveSection, setActiveGeneralWidgetCode, systemConfig } = useAlirada();
  const [topic, setTopic] = useState<GuideTopicId>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const karamUsdPeg = Math.max(
    0.01,
    Number(systemConfig.karam_usd_peg ?? INITIAL_KARAM_USD_REFERENCE)
  );
  const sarPerUsd = systemConfig.currency_rates_per_usd?.SAR ?? 3.75;

  const guideSections = useMemo(
    () => buildPlatformGuideSections(karamUsdPeg, sarPerUsd),
    [karamUsdPeg, sarPerUsd]
  );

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

      {/* Quick Reference Strip: Active System Parameters, Equation Scales & 1,000 Karam Calibration */}
      {(topic === 'all' || topic === 'ledger' || topic === 'overview') && (
        <section className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Equation of Karam Currency (Appreciation &amp; Availability Scales) &amp; Active Calibration
            </h2>
            <span className="font-mono-tabular text-[11px] text-stone-500 dark:text-stone-400">
              Cycle: {systemConfig.current_cycle_name} · 1 KRM = {(karamUsdPeg * sarPerUsd).toFixed(2)} SAR (${karamUsdPeg.toFixed(4)} USD) · Daily Cap: {systemConfig.daily_max_hours ?? 12}h/day · Floor: {systemConfig.negative_points_floor} KRM
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2">
              <p className="font-semibold text-stone-900 dark:text-stone-100">
                People Need &amp; Appreciation Scale (Numerator, 1–10)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {APPRECIATION_SCALE.map((s) => (
                  <div
                    key={s.score}
                    className="p-2 rounded border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#12151B]"
                  >
                    <p className="font-semibold text-stone-900 dark:text-stone-100">
                      <span className="font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37]">{s.score}.</span>{' '}
                      {s.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2">
              <p className="font-semibold text-stone-900 dark:text-stone-100">
                Availability Scale (Denominator, 1–10)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {AVAILABILITY_SCALE.map((s) => (
                  <div
                    key={s.score}
                    className="p-2 rounded border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#12151B]"
                  >
                    <p className="font-semibold text-stone-900 dark:text-stone-100">
                      <span className="font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37]">{s.score}.</span>{' '}
                      {s.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1.5 text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
            <p className="font-semibold text-stone-900 dark:text-stone-100">
              Two-Economy Fusion Summary (1,000 Karam Calibration · ${(karamUsdPeg).toFixed(4)} USD / {(karamUsdPeg * sarPerUsd).toFixed(2)} SAR per KRM)
            </p>
            <p>
              · <strong>Working People as the Exchange Network:</strong> Alirada never acts as a bank—members Cash In and Cash Out directly with other members at{' '}
              <span className="font-mono-tabular">${karamUsdPeg.toFixed(4)} USD ({(karamUsdPeg * sarPerUsd).toFixed(2)} SAR) per 1 KRM</span>, backed by smart KRM escrow locks and receiver/seller confirmation.
            </p>
            <p>
              · <strong>1,000 Karam Monthly Living Basket &amp; Purchasing-Power Adjustability:</strong> Anchored to a comfortable 8,000 SAR/month living standard (1,000 KRM = 8,000 SAR, 1 KRM = 8.00 SAR ≈ $2.1333 USD at 3.75 SAR/USD; initial $10.00 baseline). The Admin may adjust this reference over time to preserve Karam&apos;s living purchasing power.
            </p>
            <p>
              · <strong>Essential Safeguards:</strong> Combine Recognition Trust consensus, 12h/day caps, live Video Call KYC, and Delivery Service role separation (Buyer marks Paid On Delivery; Logistics Provider confirms completion) with the recurring Obligation Boundary.
            </p>
          </div>
        </section>
      )}
    </div>
  );
};
