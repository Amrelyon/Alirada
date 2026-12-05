import React, { useMemo, useState } from 'react';
import {
  PlayCircle,
  EyeOff,
  Eye,
  ArrowRight,
  BookOpen,
  Compass,
  Layers,
  ShoppingBag,
  Repeat,
  Award,
  Video,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import { SEED_IDS, useAlirada } from '../context/AliradaContext';
import { HARDSHIP_MATRIX } from '../data/masterData';
import {
  buildPlatformInvestmentSeries,
  getPendingRecognitionUids,
  resolveReceiptNumber,
} from '../lib/ledgerMath';
import { getEmbeddableVideoUrl, sanitizeExternalLink } from '../lib/mediaUtils';
import { InvestmentAnalyticsChart } from '../components/InvestmentAnalyticsChart';

export const HomeOverviewView: React.FC = () => {
  const {
    firebaseUser,
    isLiveFirestore,
    isRootAdmin,
    profiles,
    currentProfile,
    currentMetrics,
    poolMetrics,
    myObligationBoundary,
    serviceLogs,
    deductionLogs,
    listings,
    projects,
    orders,
    investments,
    projectReports,
    transactionRefs,
    batchPayments,
    pointExchanges,
    recognitionVotes,
    systemConfig,
    setActiveSection,
    openUnifiedLedger,
    setInspectedUid,
    notifications,
    markNotificationRead,
    confirmServiceLogReceipt,
    repairDuplicateProfileUid,
  } = useAlirada();

  const [hideIntroVideo, setHideIntroVideo] = useState(false);
  const metrics = currentMetrics;
  const platformInvestment = useMemo(
    () => buildPlatformInvestmentSeries(investments, projectReports, orders, listings),
    [investments, projectReports, orders, listings]
  );
  const embedUrl = getEmbeddableVideoUrl(systemConfig.intro_video_url);
  const unreadAlerts = notifications.filter((n) => !n.read);
  const pendingServiceConfirmations = useMemo(
    () =>
      firebaseUser
        ? serviceLogs.filter(
            (l) =>
              l.recipient_uid.toUpperCase() === currentProfile.universal_id.toUpperCase() &&
              l.provider_uid.toUpperCase() !== currentProfile.universal_id.toUpperCase() &&
              l.confirmation_status === 'Pending Confirmation'
          )
        : [],
    [firebaseUser, serviceLogs, currentProfile.universal_id]
  );
  const eligibleCounterpartyUids = useMemo(() => {
    const set = new Set<string>();
    profiles.forEach((p) => {
      const uidNorm = (p.universal_id || '').trim().toUpperCase();
      if (!/^UID-[0-9]+$/.test(uidNorm)) return;
      if (p.user_status === 'Blocked') return;
      if (isLiveFirestore) {
        if (SEED_IDS.profiles.has(p.id)) return;
        const num = Number(uidNorm.replace('UID-', ''));
        if (num >= 2 && num <= 9) return;
      }
      set.add(uidNorm);
    });
    return set;
  }, [profiles, isLiveFirestore]);
  const pendingRecognitions = useMemo(
    () =>
      firebaseUser
        ? getPendingRecognitionUids(
            currentProfile.universal_id,
            {
              serviceLogs,
              deductionLogs,
              orders,
              transactionRefs,
              batchPayments,
              pointExchanges,
            },
            recognitionVotes,
            eligibleCounterpartyUids
          )
        : [],
    [
      firebaseUser,
      currentProfile.universal_id,
      serviceLogs,
      deductionLogs,
      orders,
      transactionRefs,
      batchPayments,
      pointExchanges,
      recognitionVotes,
      eligibleCounterpartyUids,
    ]
  );

  return (
    <div className="space-y-8">
      {isRootAdmin && isLiveFirestore && currentProfile.universal_id !== 'UID-1' && currentProfile.universal_id !== 'PENDING' && (
        <div className="p-4 rounded-xl border border-rose-400/60 bg-rose-50/80 dark:bg-rose-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <p className="font-semibold text-rose-900 dark:text-rose-200">
              Root Admin ID Notice: Your account is currently {currentProfile.universal_id} instead of UID-1
            </p>
            <p className="text-rose-800 dark:text-rose-300">
              No automatic changes are made without your consent. Click to restore only your Root Admin account back to UID-1.
            </p>
          </div>
          <button
            type="button"
            onClick={() => repairDuplicateProfileUid(currentProfile.uid, 'UID-1')}
            className="px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold shrink-0"
          >
            Restore Admin ID to UID-1
          </button>
        </div>
      )}
      {/* Hero / Personal Ledger Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-wide text-[#B88B1E] dark:text-[#D4AF37]">
              {systemConfig.current_cycle_name} ·{' '}
              {firebaseUser ? (
                <>
                  <button
                    type="button"
                    onClick={() => setInspectedUid(currentProfile.universal_id)}
                    className="notranslate font-mono-tabular hover:underline"
                    title="Inspect your UID profile"
                  >
                    {currentProfile.universal_id}
                  </button>{' '}
                  · {currentProfile.entity_type}
                  {currentProfile.charity_grant_config?.enabled
                    ? ' · Charity Aid Active'
                    : currentProfile.charity_requested
                      ? ' · Charity Requested'
                      : ''}
                </>
              ) : (
                'Guest Preview'
              )}
            </p>
            <h1 className="font-cinzel text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100 leading-tight">
              Be served as you serve.
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-300 max-w-xl leading-relaxed">
              Every hour of cooperative service creates verifiable value equal to{' '}
              <span className="font-mono-tabular font-medium text-stone-900 dark:text-stone-100">
                Hours × Hardship (1–10)
              </span>
              . Exchange products, fund workshops, govern shared projects, and settle peer payments transparently.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveSection('ledger')}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 hover:opacity-90 transition-opacity inline-flex items-center gap-2 whitespace-nowrap"
            >
              Log Service Hours
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('marketplace')}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800/60 transition-colors whitespace-nowrap"
            >
              Explore Marketplace ({listings.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('guide')}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:border-[#B88B1E] dark:hover:border-[#D4AF37] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Platform Guide
            </button>
          </div>
        </div>

        {/* Front-Page Intro Video (Home View Only with Dismiss Toggle) */}
        <div className="lg:col-span-5 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
              <PlayCircle className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              <span>Cooperative Introduction</span>
            </div>
            <button
              type="button"
              onClick={() => setHideIntroVideo((v) => !v)}
              className="text-xs text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 inline-flex items-center gap-1 whitespace-nowrap"
            >
              {hideIntroVideo ? (
                <>
                  <Eye className="w-3.5 h-3.5" /> Show Video
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" /> Hide Video
                </>
              )}
            </button>
          </div>

          {!hideIntroVideo && embedUrl ? (
            <div className="aspect-video w-full rounded-lg overflow-hidden bg-stone-950 border border-stone-200 dark:border-stone-800">
              <iframe
                src={embedUrl}
                title="Alirada Introduction Video"
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-dashed border-stone-300 dark:border-stone-800">
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {hideIntroVideo
                  ? 'Introduction video hidden for this session.'
                  : 'No valid introduction video URL configured.'}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 4-Column Ledger KPI Strip */}
      <section className="space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5">
            <p className="text-xs text-stone-500 dark:text-stone-400">Net Karam Balance</p>
            <p className="mt-1 text-2xl font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
              {metrics?.balance ?? 0} <span className="text-sm font-normal text-stone-500">KRM</span>
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400 font-mono-tabular">
              Peg ${((metrics?.balance ?? 0) * poolMetrics.karamUsdPeg).toFixed(0)} · Floor: {systemConfig.negative_points_floor} KRM
            </p>
          </div>

          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5">
            <p className="text-xs text-stone-500 dark:text-stone-400">Total Earned (Services + Credits)</p>
            <p className="mt-1 text-2xl font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
              +{metrics?.total_earned ?? 0} <span className="text-sm font-normal text-stone-500">KRM</span>
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400 font-mono-tabular">
              Service: +{metrics?.score_earned ?? 0} · Credits: +{metrics?.credits_in ?? 0}
            </p>
          </div>

          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5">
            <p className="text-xs text-stone-500 dark:text-stone-400">Total Deductions</p>
            <p className="mt-1 text-2xl font-mono-tabular font-semibold text-rose-700 dark:text-rose-400">
              -{metrics?.total_deductions ?? 0} <span className="text-sm font-normal text-stone-500">KRM</span>
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400 font-mono-tabular">
              Ledger: -{metrics?.deductions ?? 0} · Penalty: -{metrics?.penalty_score ?? 0}
            </p>
          </div>

          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5">
            <p className="text-xs text-stone-500 dark:text-stone-400">Hardship, Tier & Recognition</p>
            <p className="mt-1 text-2xl font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
              {metrics?.average_hardship ?? 0} <span className="text-sm font-normal text-stone-500">/ 10</span>
            </p>
            <p className="mt-1 text-xs text-[#B88B1E] dark:text-[#D4AF37] font-medium font-mono-tabular">
              {metrics?.service_tier || 'Initiate'} · +{metrics?.upward_votes ?? 0}/-{metrics?.compensate_votes ?? 0} · {metrics?.today_hours ?? 0}h/{systemConfig.daily_max_hours}h
            </p>
          </div>
        </div>

        {/* Karam Anchor, Reserve Pool Liquidity & Obligation Boundary Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-4 space-y-1">
            <p className="font-semibold text-stone-900 dark:text-stone-100">
              Karam (KRM) — Labor-Backed Currency
            </p>
            <p className="font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37] font-semibold">
              1 KRM = 1h × Hardship = ${poolMetrics.karamUsdPeg.toFixed(2)} USD Reference
            </p>
            <p className="font-mono-tabular text-[11px] text-stone-500 dark:text-stone-400">
              EUR {(poolMetrics.karamUsdPeg * (poolMetrics.currencyRates.EUR ?? 0.92)).toFixed(2)} · GBP {(poolMetrics.karamUsdPeg * (poolMetrics.currencyRates.GBP ?? 0.79)).toFixed(2)} · JOD {(poolMetrics.karamUsdPeg * (poolMetrics.currencyRates.JOD ?? 0.709)).toFixed(2)} · SAR {(poolMetrics.karamUsdPeg * (poolMetrics.currencyRates.SAR ?? 3.75)).toFixed(2)}
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              Initially referenced at $10.00 USD · Admin-adjustable to preserve purchasing power.
            </p>
          </div>

          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-stone-900 dark:text-stone-100">
                P2P Cash Exchange (${poolMetrics.karamUsdPeg.toFixed(2)}/KRM)
              </span>
              <button
                type="button"
                onClick={() => setActiveSection('payments')}
                className="text-[11px] font-semibold text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
              >
                P2P Exchange →
              </button>
            </div>
            <p className="font-mono-tabular text-stone-700 dark:text-stone-200">
              Cash-In &amp; Cash-Out Reference: <strong className="text-emerald-700 dark:text-emerald-400">${poolMetrics.karamUsdPeg.toFixed(2)} USD / KRM</strong>
            </p>
            <p className="font-mono-tabular text-[11px] text-stone-500 dark:text-stone-400">
              Open Cash-Out Offers: <strong>{poolMetrics.openCashOutKaram} KRM</strong> (${poolMetrics.openCashOutUsd.toFixed(0)}) · Cash-In Requests: <strong>{poolMetrics.openCashInKaram} KRM</strong>
            </p>
          </div>

          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-stone-900 dark:text-stone-100">
                Obligation Boundary ({myObligationBoundary.dailyMaxHours}h × H{myObligationBoundary.dailyMaxHardship})
              </span>
              <span className="font-mono-tabular text-[11px] text-[#B88B1E] dark:text-[#D4AF37] font-semibold">
                {myObligationBoundary.activeRecurringKaram} / {myObligationBoundary.cycleCapKaram} KRM
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  myObligationBoundary.utilizationPct >= 90
                    ? 'bg-rose-500'
                    : myObligationBoundary.utilizationPct >= 65
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${myObligationBoundary.utilizationPct}%` }}
              />
            </div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              Max recurring obligation: {myObligationBoundary.dailyCapKaram} KRM/day ({myObligationBoundary.cycleCapKaram} KRM/cycle). Above cap must pay One-Time.
            </p>
          </div>
        </div>

        {metrics && (
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl px-5 py-3.5 text-xs flex flex-col lg:flex-row lg:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-stone-600 dark:text-stone-300 font-mono-tabular">
              <span className="font-semibold text-stone-900 dark:text-stone-100">
                Earnings Breakdown:
              </span>
              <span>Services +{metrics.earning_breakdown.services}</span>
              <span>Sales +{metrics.earning_breakdown.orders_sold}</span>
              <span>Dividends +{metrics.earning_breakdown.dividends}</span>
              <span>C2P/P2P +{metrics.earning_breakdown.c2p_p2p_in}</span>
              <span>Batches +{metrics.earning_breakdown.batch_in}</span>
              <span>Exchange +{metrics.earning_breakdown.exchange_in}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-stone-600 dark:text-stone-300 font-mono-tabular">
              <span className="font-semibold text-stone-900 dark:text-stone-100">
                Deductions Breakdown:
              </span>
              <span>Requested -{metrics.deduction_breakdown.requested_servants}</span>
              <span>Orders -{metrics.deduction_breakdown.orders_spent}</span>
              <span>Invested -{metrics.deduction_breakdown.investments_out}</span>
              <span>C2P/P2P -{metrics.deduction_breakdown.c2p_p2p_out}</span>
              <span>Batches -{metrics.deduction_breakdown.batch_out}</span>
              <span>Escrow -{metrics.deduction_breakdown.exchange_escrow_out}</span>
              <span>Penalty -{metrics.deduction_breakdown.penalty}</span>
            </div>
          </div>
        )}
      </section>

      {/* Unread Notices, Pending Service Confirmations (Receiver-Only) & Pending Recognitions */}
      {(unreadAlerts.length > 0 ||
        pendingRecognitions.length > 0 ||
        pendingServiceConfirmations.length > 0) && (
        <section className="bg-white dark:bg-[#12151B] border border-amber-300/60 dark:border-amber-700/50 rounded-xl p-4 space-y-2.5">
          {pendingServiceConfirmations.length > 0 && (
            <div className="space-y-2 pb-2 border-b border-stone-200 dark:border-stone-800 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-semibold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                  Services Received Awaiting Your Confirmation ({pendingServiceConfirmations.length})
                </span>
                <span className="text-[11px] text-stone-500 dark:text-stone-400">
                  Receiver-only confirmation unlocks provider points
                </span>
              </div>
              <div className="divide-y divide-stone-100 dark:divide-stone-800">
                {pendingServiceConfirmations.slice(0, 4).map((srv) => (
                  <div
                    key={srv.id}
                    className="py-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="font-mono-tabular text-emerald-700 dark:text-emerald-400 me-2">
                        {resolveReceiptNumber(srv.receipt_number, srv.log_number)}
                      </span>
                      <span className="font-medium text-stone-900 dark:text-stone-100">
                        {srv.service_type}
                      </span>{' '}
                      <span className="text-stone-500">
                        from {srv.provider_uid} · {srv.hours}h × H{srv.hardship} (+{srv.final_score} KRM)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => confirmServiceLogReceipt(srv.id, 'Confirmed')}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold"
                      >
                        Confirm Received
                      </button>
                      <button
                        type="button"
                        onClick={() => confirmServiceLogReceipt(srv.id, 'Disputed')}
                        className="px-2 py-1 rounded border border-rose-400 text-rose-700 dark:text-rose-400"
                      >
                        Dispute
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {pendingRecognitions.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-stone-200 dark:border-stone-800 text-xs">
              <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                <Award className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37] shrink-0" />
                <span>
                  Recognize dealing counterparties at least once ({pendingRecognitions.length} pending:{' '}
                  {pendingRecognitions.slice(0, 4).join(', ')}):
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {pendingRecognitions.slice(0, 3).map((uid) => (
                  <button
                    key={uid}
                    type="button"
                    onClick={() => setInspectedUid(uid)}
                    className="px-2.5 py-1 rounded border border-[#B88B1E]/60 text-[#B88B1E] dark:text-[#D4AF37] font-mono-tabular font-semibold hover:bg-[#B88B1E]/10"
                  >
                    {uid}
                  </button>
                ))}
              </div>
            </div>
          )}

          {unreadAlerts.length > 0 && (
            <>
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                Cooperative Alerts ({unreadAlerts.length})
              </p>
              <div className="divide-y divide-stone-200 dark:divide-stone-800">
                {unreadAlerts.slice(0, 4).map((n) => {
                  const urlMatch = n.message.match(/https?:\/\/[^\s]+/);
                  const safeUrl = urlMatch ? sanitizeExternalLink(urlMatch[0]) : undefined;
                  return (
                    <div key={n.id} className="py-2 flex items-center justify-between gap-4 text-xs">
                      <div className="min-w-0">
                        <span className="font-medium text-stone-900 dark:text-stone-100">{n.title}</span>
                        <span className="mx-1.5 text-stone-400">·</span>
                        <span className="text-stone-600 dark:text-stone-300 break-words">{n.message}</span>
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ms-2 inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
                          >
                            <Video className="w-3 h-3" />
                            Join Call
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => markNotificationRead(n.id)}
                        className="text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 shrink-0"
                      >
                        Dismiss
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {/* Quick Module Launchers */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setActiveSection('ledger')}
          className="text-left bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 hover:border-[#B88B1E] dark:hover:border-[#D4AF37] rounded-xl p-4 transition-colors space-y-1.5"
        >
          <Compass className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
          <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">Service Ledger</p>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Log from 150 master services or record deductions
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('marketplace')}
          className="text-left bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 hover:border-[#B88B1E] dark:hover:border-[#D4AF37] rounded-xl p-4 transition-colors space-y-1.5"
        >
          <ShoppingBag className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
          <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">Marketplace</p>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {listings.length} products, services & courses linked to project income
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('projects')}
          className="text-left bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 hover:border-[#B88B1E] dark:hover:border-[#D4AF37] rounded-xl p-4 transition-colors space-y-1.5"
        >
          <Layers className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
          <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">Projects, Invest & Jobs</p>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {projects.length} cooperative projects, shareholder rounds & jobs
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('payments')}
          className="text-left bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 hover:border-[#B88B1E] dark:hover:border-[#D4AF37] rounded-xl p-4 transition-colors space-y-1.5"
        >
          <Repeat className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
          <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">C2P / P2P & Exchange</p>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Embeddable checkout widgets, batches, & point swaps
          </p>
        </button>
      </section>

      {/* Platform-Wide Accumulated Investments & Income Diagram */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              Platform-Wide Accumulated Investment & Income
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Combined cooperative project investments, reported operating costs, shareholder reports, and real-time linked listing income
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular">
            <span className="text-[#B88B1E] dark:text-[#D4AF37]">
              Invested: {platformInvestment.totalInvested} KRM
            </span>
            <span className="text-rose-700 dark:text-rose-400">
              Cost: {platformInvestment.totalCost} KRM
            </span>
            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
              Income: {platformInvestment.totalIncome} KRM (Live Listings +{platformInvestment.realTimeListingIncome} KRM)
            </span>
          </div>
        </div>
        <InvestmentAnalyticsChart
          points={platformInvestment.points}
          title="General Cooperative Investment & Income Trajectory"
          subtitle="Tracks cumulative capital invested, reported project costs, and combined project + linked-listing revenue from inception to now"
          showInvested
        />
      </section>

      {/* Recent Cooperative Activity + 10-Level Hardship Matrix */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Single Unified Ledger &amp; Pending Obligations
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Search every Receipt #, Reference Code, Listing ID, P2P, C2P, Order, and Exchange from one unified ledger.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openUnifiedLedger()}
              className="px-3 py-1.5 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 text-xs font-semibold inline-flex items-center gap-1"
            >
              Open Unified Ledger <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <button
              type="button"
              onClick={() => openUnifiedLedger({ category: 'Service', fulfillment: 'UNFULFILLED' })}
              className="p-3.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] text-start hover:border-[#B88B1E]"
            >
              <span className="text-stone-500 dark:text-stone-400 block">Pending Service Confirmations</span>
              <span className="text-lg font-mono-tabular font-bold text-stone-900 dark:text-stone-100">
                {serviceLogs.filter((l) => l.confirmation_status === 'Pending Confirmation').length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => openUnifiedLedger({ category: 'Order', fulfillment: 'UNFULFILLED' })}
              className="p-3.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] text-start hover:border-[#B88B1E]"
            >
              <span className="text-stone-500 dark:text-stone-400 block">Awaiting Marketplace Orders</span>
              <span className="text-lg font-mono-tabular font-bold text-stone-900 dark:text-stone-100">
                {
                  orders.filter(
                    (o) =>
                      o.delivery_status === 'Awaiting' &&
                      o.order_status !== 'Completed' &&
                      o.order_status !== 'Rejected' &&
                      o.order_status !== 'Cancelled'
                  ).length
                }
              </span>
            </button>
            <button
              type="button"
              onClick={() => openUnifiedLedger({ fulfillment: 'HAS_OBLIGATIONS' })}
              className="p-3.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] text-start hover:border-[#B88B1E]"
            >
              <span className="text-stone-500 dark:text-stone-400 block">Pending P2P &amp; Escrow</span>
              <span className="text-lg font-mono-tabular font-bold text-stone-900 dark:text-stone-100">
                {
                  transactionRefs.filter((r) => r.ref_type === 'P2P' && r.status === 'Pending').length +
                  pointExchanges.filter((e) => e.status === 'Escrow Locked' || e.status === 'Proof Submitted').length
                }
              </span>
            </button>
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Click any card above or open the Unified Ledger to filter by Receipt #, Code, UID, Fulfillment State, or Date and complete or unlock obligations directly.
          </p>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
            10-Level Hardship Matrix
          </h2>
          <div className="divide-y divide-stone-100 dark:divide-stone-800/70 max-h-80 overflow-y-auto pr-1">
            {HARDSHIP_MATRIX.map((h) => (
              <div key={h.level} className="py-2 flex items-start justify-between gap-3 text-xs">
                <div>
                  <p className="font-medium text-stone-900 dark:text-stone-100">
                    Level {h.level}: {h.title}
                  </p>
                  <p className="text-stone-500 dark:text-stone-400">{h.examples}</p>
                </div>
                <span className="font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37] shrink-0">
                  ×{h.level}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
