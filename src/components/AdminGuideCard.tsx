import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  Camera,
  Coins,
  FolderKanban,
  Gavel,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Video,
} from 'lucide-react';
import { useAlirada } from '../context/AliradaContext';
import { INITIAL_KARAM_USD_REFERENCE } from '../data/masterData';

interface AdminGuideCardProps {
  onJumpToTab?: (tab: 'operations' | 'fraud') => void;
}

interface AdminGuideSection {
  id: string;
  title: string;
  targetTab: 'operations' | 'fraud';
  actionLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
  steps: string[];
  criticalRules: string[];
}

const buildAdminGuideSections = (karamUsdPeg: number): AdminGuideSection[] => {
  const pegStr = karamUsdPeg.toFixed(4);
  return [
  {
    id: 'source-camera',
    title: '1. Source Anti-Fraud: Real-Time Camera Portraits & Picture Log History',
    targetTab: 'fraud',
    actionLabel: 'Open Source Fraud Desk',
    icon: Camera,
    summary:
      'Stop fake, stolen, or AI-generated profile avatars at onboarding and every portrait update.',
    steps: [
      'New members capture their initial portrait directly from their real-time camera during registration; manual photo URL spoofing is disabled.',
      'Whenever a member updates their photo from their Profile Inspector, the new live snapshot is appended chronologically to their immutable Picture Log History.',
      'Open any member in the Video Call Verification Desk or User Inspector to compare every saved live snapshot side-by-side along with its capture timestamp and verification status.',
    ],
    criticalRules: [
      'When a member captures a fresh profile photo, their status resets to Pending until an Admin reviews or live video-verifies it.',
      'Picture logs preserve prior images so an impersonator cannot erase visual history by swapping photos.',
    ],
  },
  {
    id: 'video-verify',
    title: '2. Live Video Call Identity Verification SOP',
    targetTab: 'fraud',
    actionLabel: 'Launch Video Call Desk',
    icon: Video,
    summary:
      'Verify any ID holder face-to-face over live video when onboarding, flagged, or reported.',
    steps: [
      'In Source Fraud & Video Call → Live Video Call ID Verification Desk, filter by Pending / Flagged or select any Target UID directly.',
      'Click Generate Jitsi Room (or paste a verified https:// Google Meet / Zoom / Jitsi URL) and add an inspection note.',
      'Click Send Video Call Invite. Alirada writes the active room link to the member’s profile and fires a high-priority Cooperative Alert notification with a direct Join Video Call link.',
      'Click Open Video Call Room to meet the ID holder live, compare their live face against their Picture Log History thumbnails, and click Mark Live Video Verified or Flag Image Mismatch.',
    ],
    criticalRules: [
      'Only accept live human confirmation during the call; if lighting or identity does not match the Picture Log History, click Flag Image Mismatch and optionally Freeze UID.',
      'All verification decisions stamp video_verified_at, video_verified_by_uid, and update Picture Log History records.',
    ],
  },
  {
    id: 'mismatch-reports',
    title: '3. Non-Identical Picture & Mismatch Report Triage',
    targetTab: 'fraud',
    actionLabel: 'Inspect Open Reports',
    icon: ShieldAlert,
    summary:
      'Respond swiftly whenever counterparties report "Picture Not Identical to Dealer".',
    steps: [
      'Members inspecting or dealing with a user can submit a Profile Image mismatch report with one click inside User Inspector → Picture Log History or Report Dialog.',
      'In the User Reports Queue, click Open in Video Call Desk next to any Profile Image report to inspect the suspect’s full Picture Log History and start a live verification call.',
      'Save persistent investigation notes, apply Penalty (-25 KRM) or Freeze UID if fraud is confirmed, and mark the report Actioned or Dismissed.',
    ],
    criticalRules: [
      'Every report preserves an audit Target Snapshot so evidence remains clear even if profile text changes later.',
    ],
  },
  {
    id: 'recognition-uniqueness',
    title: '4. Mandatory Counterparty Recognition & Collusion Ring Detection',
    targetTab: 'fraud',
    actionLabel: 'Audit Recognition Matrix',
    icon: Award,
    summary:
      'Ensure every real transaction builds a unique human-verified trust graph rather than circular ring voting.',
    steps: [
      'Every pair of dealing members (Service Log, Requested Servant, Marketplace Order, P2P, C2P, Batch, or P2P Cash Exchange) is prompted to recognize each other at least once (Upward +1 or Compensate -1) and may update/change their recognition later if needed.',
      'Inspect the Recognition UID Uniqueness & Collusion Monitor table: healthy real-world dealers maintain high Recognizer Uniqueness %, while sybil clusters share high identical overlap % across the same small set of UIDs.',
      'If two or more UIDs show low uniqueness (< 50%) and high identical overlap, click Log Fraud Case or open them in Video Call Desk to verify they are distinct real individuals.',
    ],
    criticalRules: [
      'Each (Recognizer UID, Target UID) pair maintains one unique upserted recognition record—changing an existing vote updates that pair instead of duplicating count.',
    ],
  },
  {
    id: 'discipline-fees',
    title: '5. Member Discipline, Fee Pool Distributions & Charity Grants',
    targetTab: 'operations',
    actionLabel: 'Open Operations & Economy',
    icon: Coins,
    summary:
      'Enforce fair credit rules, distribute collected platform micro-fees, and fund verified charity cases.',
    steps: [
      'Use Member Discipline & Compliance to apply PENALTY (KRM deduction), FREEZE (temporarily halt outgoing operations), LEGAL_BLOCK, or RESTORE Active status with an audit reason.',
      'Use Platform Fee-Pool Batch Transfer to distribute collected micro-fees to single or multiple UIDs using fixed KRM or percentages (%), and save recurring payout templates.',
      'For Individual Charity Aid Requests, inspect the applicant’s Charity Evidence link and reason first, select One-Time or Monthly grant cadence, and disburse approved cooperative aid. Cooperative Entities (Family / Organization / Governmental) are verified via live CEO Video Call in Fraud & Video Desk.',
    ],
    criticalRules: [
      'Never edit historical immutable ledger rows; always issue corrective penalties, fee-pool transfers, or restoration entries with clear audit reasons.',
    ],
  },
  {
    id: 'standards-delegation',
    title: '6. Master Project Standards, Cycle Archiving & Admin Delegation',
    targetTab: 'operations',
    actionLabel: 'Manage Standards & Admins',
    icon: UserPlus,
    summary:
      'Keep district demand models accurate, clean demo records before production, and delegate scoped admin authority.',
    steps: [
      'Root Admin can grant scoped Admin Task Delegation (Economy Settings, Member Discipline, Charity Approvals, Reports Queue, Cycle Archiving, Mock Data Purge) to trusted verified emails/UIDs.',
      'Before opening to public live communities, run the 2-step Mock & Demo Data Purge so only real live accounts and transactions exist.',
      `Adjust Negative Floor, Daily Warn/Max Hours (12h cap), Karam USD Reference (1,000 KRM Calibration $${INITIAL_KARAM_USD_REFERENCE.toFixed(4)} / 8.00 SAR, active $${pegStr}), Aligned FX rates, Obligation Boundary (4h × H4), Daily Micro-Fee, 22 Service Categories, and Master Project Standards as the cooperative scales.`,
    ],
    criticalRules: [
      'Only the Root Admin account can grant or revoke admin task delegations.',
      'Use Archive & Roll Cycle cleanly at period end to checkpoint cooperative cycles.',
    ],
  },
  {
    id: 'obligations-content-control',
    title: '7. Unified Ledger, Orphaned listing_id Traces & Full Content Control',
    targetTab: 'operations',
    actionLabel: 'Open Obligations & Content Control',
    icon: ShieldAlert,
    summary:
      'Trace and resolve pending unfulfilled payments, orphaned listing_id locks blocking closure, phantom open P2Ps, and member participation safely from one dashboard.',
    steps: [
      'Inspect Admin Obligations, Unfulfilled Payments & Orphaned Trace Queue in Operations & Economy to catch any awaiting order referencing a deleted listing or direct project listing_id.',
      'Use Force Fulfill & Unlock or Cancel & Unlock on any stuck pending order, service, open P2P/C2P, P2P Cash Exchange, or active investment; click Unlock Listing / Unlock Project whenever a parent entity is stuck on HasObligations with zero active orders.',
      'Manage all Marketplace Listings, Cooperative Projects, General Widgets, Business Setups, Refs, and Exchanges from Full Platform Content Control, and review every user’s live status and obligations in the Safe Participation Roster.',
    ],
    criticalRules: [
      'P2P transfers default to requiring a specific Target Receiver UID unless explicitly marked as an Open Claim Voucher, preventing daily phantom open P2P vouchers.',
      'All platform transactions consolidate into ONE single Unified UID Transaction Ledger searchable by Receipt #, Reference Code, listing_id, project_id, and UID.',
    ],
  },
  {
    id: 'karam-p2p-exchange',
    title: `8. Karam ($${pegStr} USD · 1,000 KRM Calibration), P2P Exchange & Logistics SOP`,
    targetTab: 'operations',
    actionLabel: 'Open P2P Exchange Monitor',
    icon: Coins,
    summary:
      `Oversee user-to-user Cash-In and Cash-Out exchanges at $${pegStr} USD/KRM, maintain aligned world FX rates, preserve purchasing power, and enforce the 4h × H4 recurring cap.`,
    steps: [
      `Members Cash In and Cash Out directly with other members at $${pegStr} USD per 1 KRM via P2P Cash-In requests (Open -> KRM Seller Locks Escrow -> Buyer Proof -> Seller Release) or P2P Cash-Out offers (Escrow Locked -> Buyer Proof -> Seller Release).`,
      `1,000 Karam is calibrated to 8,000 SAR/month (1 KRM = 8.00 SAR ≈ $${INITIAL_KARAM_USD_REFERENCE.toFixed(4)} USD; initial $10.00 baseline). Adjust 1 KRM Reference ($ USD) and record an economic reason whenever shifts require preserving purchasing power.`,
      'Use the P2P Cash Exchange Monitor and Obligations Queue to mediate any disputed cash proofs, force-release verified swaps, or cancel & unlock stale escrow holds.',
      `Keep Karam USD Reference ($${pegStr}), aligned world currency rates (EUR, GBP, JOD, SAR, AED, EGP), and the 4h/day × H4 Obligation Boundary calibrated under Platform Economy Settings.`,
    ],
    criticalRules: [
      'Only positive active KRM balances may be locked for P2P Cash-Out, protecting buyers from unbacked negative-debt exchanges.',
      `Every adjustment to the Karam USD Reference is logged in the USD Reference Adjustment Audit Log with timestamp, Admin UID, and economic reason so purchasing-power changes stay transparent.`,
      `Verify Appreciation/Availability recognition consensus and live Video Call KYC to keep labor-backed KRM trusted at $${pegStr} USD peer-to-peer parity.`,
    ],
  },
];
};

export const AdminGuideCard: React.FC<AdminGuideCardProps> = ({ onJumpToTab }) => {
  const { systemConfig } = useAlirada();
  const [query, setQuery] = useState('');
  const karamUsdPeg = Math.max(
    0.01,
    Number(systemConfig.karam_usd_peg ?? INITIAL_KARAM_USD_REFERENCE)
  );
  const sections = buildAdminGuideSections(karamUsdPeg);

  const filtered = sections.filter((item) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.steps.some((s) => s.toLowerCase().includes(q)) ||
      item.criticalRules.some((r) => r.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-cinzel text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#B88B1E] dark:text-[#D4AF37]" />
              Administrator Anti-Fraud &amp; Operations Guide
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 max-w-2xl">
              Standard operating procedures for source real-time camera verification, live Video Call identity checks, recognition uniqueness audits, discipline, and cooperative governance.
            </p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search admin SOP..."
              className="w-full ps-9 pe-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
            />
          </div>
        </div>

        {/* 100% Source Anti-Fraud Quick Flow Banner */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          {[
            {
              icon: Camera,
              label: '1. Live Camera Source',
              desc: 'Every portrait is captured in real time and saved in Picture Log History.',
            },
            {
              icon: ShieldAlert,
              label: '2. Dealer Mismatch Alert',
              desc: 'Peers report immediately if a dealer does not match their portrait.',
            },
            {
              icon: Award,
              label: '3. Unique Recognitions',
              desc: 'Required first-time counterparty recognition exposes sybil overlap.',
            },
            {
              icon: Video,
              label: '4. Live Video Verify',
              desc: 'Admin sends room invite, compares face to log history & certifies UID.',
            },
          ].map((step) => {
            const StepIcon = step.icon;
            return (
              <div
                key={step.label}
                className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1"
              >
                <p className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                  <StepIcon className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                  {step.label}
                </p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
                  {step.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {filtered.map((sec) => {
          const Icon = sec.icon;
          return (
            <section
              key={sec.id}
              className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 flex flex-col justify-between gap-4 text-xs"
            >
              <div className="space-y-3">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                    <Icon className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37] shrink-0" />
                    <span>{sec.title}</span>
                  </h3>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">{sec.summary}</p>
                </div>

                <ul className="space-y-1.5 text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
                  {sec.steps.map((s) => (
                    <li key={s}>· {s}</li>
                  ))}
                </ul>

                <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1">
                  <p className="text-[11px] font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Enforcement Rules
                  </p>
                  {sec.criticalRules.map((rule) => (
                    <p key={rule} className="text-[11px] text-stone-500 dark:text-stone-400">
                      · {rule}
                    </p>
                  ))}
                </div>
              </div>

              {onJumpToTab && (
                <div className="flex justify-end pt-2 border-t border-stone-100 dark:border-stone-800">
                  <button
                    type="button"
                    onClick={() => onJumpToTab(sec.targetTab)}
                    className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 hover:border-[#B88B1E] dark:hover:border-[#D4AF37] font-semibold text-stone-800 dark:text-stone-100 inline-flex items-center gap-1.5"
                  >
                    {sec.targetTab === 'fraud' ? (
                      <Gavel className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                    ) : (
                      <FolderKanban className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                    )}
                    {sec.actionLabel}
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
