import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Search,
} from 'lucide-react';
import { useAlirada } from '../context/AliradaContext';
import { HARDSHIP_MATRIX, UNIVERSAL_SERVICES_MASTER_LIST } from '../data/masterData';
import { resolveReceiptNumber } from '../lib/ledgerMath';
import { UserAvatar } from '../components/UserAvatar';
import { UnifiedLedgerPanel } from '../components/UnifiedLedgerPanel';

export const ServiceLedgerView: React.FC = () => {
  const {
    firebaseUser,
    currentProfile,
    profiles,
    currentMetrics,
    serviceLogs,
    deductionLogs,
    systemConfig,
    ledgerPreset,
    openUnifiedLedger,
    logService,
    logRequestedServant,
    confirmServiceLogReceipt,
    setInspectedUid,
  } = useAlirada();

  const [tab, setTab] = useState<'service' | 'deduction' | 'history'>('service');
  const [serviceSearch, setServiceSearch] = useState('');
  const [selectedService, setSelectedService] = useState(UNIVERSAL_SERVICES_MASTER_LIST[0].name);
  const [customService, setCustomService] = useState('');
  const [recipientUid, setRecipientUid] = useState(
    profiles.find((p) => p.universal_id !== currentProfile.universal_id)?.universal_id || ''
  );
  const [hours, setHours] = useState<number>(3);
  const [hardship, setHardship] = useState<number>(4);
  const [loggedDate, setLoggedDate] = useState(new Date().toISOString().slice(0, 10));
  const [projectContext, setProjectContext] = useState('');
  const [evidenceLink, setEvidenceLink] = useState('');
  const [googleMapLink, setGoogleMapLink] = useState('');
  const [notes, setNotes] = useState('');

  // Deduction Form State
  const [servantUid, setServantUid] = useState(
    profiles.find((p) => p.universal_id !== currentProfile.universal_id)?.universal_id || ''
  );
  const [relatedLogId, setRelatedLogId] = useState('');
  const [deductedScore, setDeductedScore] = useState<number>(20);
  const [deductionEvidence, setDeductionEvidence] = useState('');
  const [deductionNotes, setDeductionNotes] = useState('');

  // Switch automatically to the Unified Ledger tab when navigated via openUnifiedLedger()
  useEffect(() => {
    if (ledgerPreset) {
      setTab('history');
    }
  }, [ledgerPreset]);

  const otherProfiles = useMemo(
    () => profiles.filter((p) => p.universal_id !== currentProfile.universal_id),
    [profiles, currentProfile.universal_id]
  );

  useEffect(() => {
    if (otherProfiles.length > 0 && !otherProfiles.some((p) => p.universal_id === recipientUid)) {
      setRecipientUid(otherProfiles[0].universal_id);
    } else if (otherProfiles.length === 0 && recipientUid !== '') {
      setRecipientUid('');
    }
  }, [otherProfiles, recipientUid]);

  useEffect(() => {
    if (otherProfiles.length > 0 && !otherProfiles.some((p) => p.universal_id === servantUid)) {
      setServantUid(otherProfiles[0].universal_id);
    } else if (otherProfiles.length === 0 && servantUid !== '') {
      setServantUid('');
    }
  }, [otherProfiles, servantUid]);

  const allServices = useMemo(() => {
    const customItems = systemConfig.custom_services.map((name, idx) => ({
      id: 1000 + idx,
      name,
      category: 'Custom Cooperative Service',
      suggestedHardship: 4,
    }));
    return [...UNIVERSAL_SERVICES_MASTER_LIST, ...customItems];
  }, [systemConfig.custom_services]);

  const filteredMasterServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    if (!q) return allServices;
    return allServices.filter(
      (s) => s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
    );
  }, [allServices, serviceSearch]);

  const activeHardshipInfo = HARDSHIP_MATRIX.find((h) => h.level === hardship) || HARDSHIP_MATRIX[0];
  const liveScorePreview = Number(((hours || 0) * (hardship || 1)).toFixed(2));
  const myTodayHours = serviceLogs
    .filter((l) => l.provider_uid === currentProfile.universal_id && l.logged_date === loggedDate)
    .reduce((acc, l) => acc + l.hours, 0);
  const projectedDailyHours = Number((myTodayHours + (hours || 0)).toFixed(2));

  const handleServiceSelect = (name: string) => {
    setSelectedService(name);
    const found = allServices.find((s) => s.name === name);
    if (found) setHardship(found.suggestedHardship);
  };

  const handleLogServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const serviceLabel = customService.trim() || selectedService;
    const ok = await logService({
      recipient_uid: recipientUid,
      service_type: serviceLabel,
      hours: Number(hours),
      hardship: Number(hardship),
      logged_date: loggedDate,
      project_context: projectContext,
      evidence_link: evidenceLink,
      google_map_link: googleMapLink,
      notes,
    });
    if (ok) {
      setCustomService('');
      setNotes('');
      setEvidenceLink('');
      setGoogleMapLink('');
    }
  };

  const handleDeductionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await logRequestedServant({
      requested_servant_uid: servantUid,
      related_service_log_id: relatedLogId,
      deducted_score: Number(deductedScore),
      logged_date: loggedDate,
      evidence_link: deductionEvidence,
      notes: deductionNotes,
    });
    if (ok) {
      setDeductionNotes('');
      setDeductionEvidence('');
      setRelatedLogId('');
    }
  };

  const pendingConfirmationsForMe = useMemo(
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

  const myMetrics = currentMetrics;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-cinzel text-2xl font-bold text-stone-900 dark:text-stone-100">
            Service Economy & Ledger
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Active Provider:{' '}
            <button
              type="button"
              onClick={() =>
                currentProfile.universal_id !== 'GUEST' &&
                setInspectedUid(currentProfile.universal_id)
              }
              className="notranslate font-mono-tabular font-medium text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
            >
              {currentProfile.universal_id}
            </button>{' '}
            · Earned: +{myMetrics?.total_earned ?? 0} KRM · Deducted: -{myMetrics?.total_deductions ?? 0} KRM · Balance: {myMetrics?.balance ?? 0} KRM · Daily Hours on {loggedDate}: {myTodayHours}h / {systemConfig.daily_max_hours}h
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('service')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'service'
                ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            Log Service
          </button>
          <button
            type="button"
            onClick={() => setTab('deduction')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'deduction'
                ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            Requested Servant
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'history'
                ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            Unified Ledger
          </button>
        </div>
      </div>

      {/* Receiver-Only Service Confirmation Inbox */}
      {pendingConfirmationsForMe.length > 0 && (
        <div className="bg-white dark:bg-[#12151B] border border-amber-300/70 dark:border-amber-700/60 rounded-xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                Service Confirmations Awaiting Your Receiver Approval ({pendingConfirmationsForMe.length})
              </h2>
            </div>
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              Receiver-only verification: points credit only after you confirm receipt.
            </span>
          </div>
          <div className="divide-y divide-stone-100 dark:divide-stone-800/70">
            {pendingConfirmationsForMe.map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-medium text-stone-900 dark:text-stone-100 flex items-center gap-2 flex-wrap">
                    <span className="font-mono-tabular text-emerald-700 dark:text-emerald-400">
                      {resolveReceiptNumber(log.receipt_number, log.log_number)}
                    </span>
                    <span className="font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37]">
                      {log.log_number}
                    </span>
                    <span>{log.service_type}</span>
                    <span className="text-stone-500">
                      ({log.hours}h × H{log.hardship} = +{log.final_score} KRM · ${((log.final_score || 0) * (systemConfig.karam_usd_peg || 10)).toFixed(2)} USD)
                    </span>
                  </p>
                  <div className="flex items-center gap-2 text-stone-500 dark:text-stone-400 flex-wrap">
                    <span>From Provider:</span>
                    <UserAvatar universalId={log.provider_uid} showName showUid />
                    <span>· {log.logged_date}</span>
                    {log.notes && <span>· {log.notes}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => confirmServiceLogReceipt(log.id, 'Confirmed')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                  >
                    Confirm Received
                  </button>
                  <button
                    type="button"
                    onClick={() => confirmServiceLogReceipt(log.id, 'Disputed')}
                    className="px-3 py-1.5 rounded-lg border border-rose-400/60 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 font-medium"
                  >
                    Dispute
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'service' && (
        <form
          onSubmit={handleLogServiceSubmit}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6"
        >
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  Recipient Universal ID
                </label>
                <select
                  value={recipientUid}
                  onChange={(e) => setRecipientUid(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                >
                  {otherProfiles.length === 0 ? (
                    <option value="">No other verified members available yet</option>
                  ) : (
                    otherProfiles.map((p) => (
                      <option key={p.universal_id} value={p.universal_id}>
                        {p.universal_id} — {p.full_name} ({p.charity_grant_config?.enabled ? 'Charity Aid' : p.entity_type})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  Service Date
                </label>
                <input
                  type="date"
                  required
                  value={loggedDate}
                  onChange={(e) => setLoggedDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                Filter 150 Universal Master Services
              </label>
              <div className="relative mb-2">
                <Search className="w-4 h-4 text-stone-400 absolute start-3 top-2.5" />
                <input
                  type="text"
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  placeholder="Search services (e.g. solar, nursing, carpentry, tutoring)..."
                  className="w-full ps-9 pe-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                />
              </div>
              <select
                value={selectedService}
                onChange={(e) => handleServiceSelect(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
              >
                {filteredMasterServices.map((s) => (
                  <option key={s.id} value={s.name}>
                    #{s.id} {s.name} [{s.category} · H{s.suggestedHardship}]
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                Or Custom Service Title (Optional Override)
              </label>
              <input
                type="text"
                value={customService}
                onChange={(e) => setCustomService(e.target.value)}
                placeholder="Leave blank to use selected master service"
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  Hours Served (Max {systemConfig.daily_max_hours}h/day)
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  max={systemConfig.daily_max_hours}
                  required
                  value={hours}
                  onChange={(e) => setHours(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  Hardship Rating (1–10)
                </label>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={hardship}
                  onChange={(e) => setHardship(Number(e.target.value))}
                  className="w-full accent-[#D4AF37] mt-2"
                />
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                  Level {hardship}: {activeHardshipInfo.title} ({activeHardshipInfo.examples})
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  Project Context (Optional)
                </label>
                <input
                  type="text"
                  value={projectContext}
                  onChange={(e) => setProjectContext(e.target.value)}
                  placeholder="Project > Function > Step"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  Evidence / Photo Link (Optional)
                </label>
                <input
                  type="url"
                  value={evidenceLink}
                  onChange={(e) => setEvidenceLink(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                Google Map Link (Optional)
              </label>
              <input
                type="url"
                value={googleMapLink}
                onChange={(e) => setGoogleMapLink(e.target.value)}
                placeholder="https://maps.google.com/?q=..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                Service Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Work summary or deliverable verification notes..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
              />
            </div>
          </div>

          {/* Live Calculation Summary Column */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4 border-t lg:border-t-0 lg:border-s border-stone-200 dark:border-stone-800 pt-4 lg:pt-0 lg:ps-6">
            <div className="space-y-4">
              <p className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                Karam Effort Calculator
              </p>
              <div className="p-4 rounded-xl bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2">
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  1 Karam = 1 hour × Hardship = ${(systemConfig.karam_usd_peg || 10).toFixed(2)} USD
                </p>
                <p className="text-3xl font-mono-tabular font-bold text-[#B88B1E] dark:text-[#D4AF37]">
                  +{liveScorePreview} KRM
                </p>
                <p className="text-xs font-mono-tabular text-emerald-700 dark:text-emerald-400 font-semibold">
                  ≈ ${(liveScorePreview * (systemConfig.karam_usd_peg || 10)).toFixed(2)} USD Peg Value
                </p>
                <p className="text-xs font-mono-tabular text-stone-600 dark:text-stone-300">
                  {hours || 0} hours × Level {hardship} · Obligation Cap: {systemConfig.obligation_daily_max_hours || 4}h × H{systemConfig.obligation_daily_max_hardship || 4} = {(systemConfig.obligation_daily_max_hours || 4) * (systemConfig.obligation_daily_max_hardship || 4)} KRM/day
                </p>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-stone-500 dark:text-stone-400">Projected Daily Total</span>
                  <span className="font-mono-tabular font-medium text-stone-900 dark:text-stone-100">
                    {projectedDailyHours}h / {systemConfig.daily_max_hours}h
                  </span>
                </div>
                {projectedDailyHours > systemConfig.daily_warn_hours && projectedDailyHours <= systemConfig.daily_max_hours && (
                  <p className="flex items-start gap-1.5 text-amber-700 dark:text-amber-400">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    Exceeds {systemConfig.daily_warn_hours}h daily threshold: an administrator alert will be recorded.
                  </p>
                )}
                {projectedDailyHours > systemConfig.daily_max_hours && (
                  <p className="flex items-start gap-1.5 text-rose-700 dark:text-rose-400">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    Exceeds hard daily cap of {systemConfig.daily_max_hours}h. Reduce hours before submitting.
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={projectedDailyHours > systemConfig.daily_max_hours}
              className="w-full py-2.5 px-4 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold text-sm hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              Record Service Score
            </button>
          </div>
        </form>
      )}

      {tab === 'deduction' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleDeductionSubmit}
            className="lg:col-span-5 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              Log Requested Servant / Deduction
            </h2>
            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                Requested Servant UID (Debited)
              </label>
              <select
                value={servantUid}
                onChange={(e) => setServantUid(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
              >
                {otherProfiles.length === 0 ? (
                  <option value="">No other verified members available yet</option>
                ) : (
                  otherProfiles.map((p) => (
                    <option key={p.universal_id} value={p.universal_id}>
                      {p.universal_id} — {p.full_name}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  Deducted Karam (KRM)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  required
                  value={deductedScore}
                  onChange={(e) => setDeductedScore(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  Related Service Log #
                </label>
                <input
                  type="text"
                  value={relatedLogId}
                  onChange={(e) => setRelatedLogId(e.target.value)}
                  placeholder="SRV-2026-0101"
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                Evidence Link (Optional)
              </label>
              <input
                type="url"
                value={deductionEvidence}
                onChange={(e) => setDeductionEvidence(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                Notes
              </label>
              <textarea
                rows={2}
                value={deductionNotes}
                onChange={(e) => setDeductionNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold text-sm hover:opacity-90"
            >
              Record Deduction
            </button>
          </form>

          <div className="lg:col-span-7 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Requested Servant Deductions ({deductionLogs.length})
              </h2>
              <button
                type="button"
                onClick={() => openUnifiedLedger({ category: 'Deduction' })}
                className="text-xs font-medium text-[#B88B1E] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1"
              >
                Filter in Unified Ledger <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400">
                    <th className="py-2 pr-3 font-medium">Request # / Receipt #</th>
                    <th className="py-2 pr-3 font-medium">Servant</th>
                    <th className="py-2 pr-3 font-medium">Requester</th>
                    <th className="py-2 pr-3 font-medium">Ref Log</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 text-right font-medium">Deducted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
                  {deductionLogs.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 pr-3 font-mono-tabular">
                        <span className="block">{d.request_number}</span>
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          {resolveReceiptNumber(d.receipt_number, d.request_number)}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <UserAvatar universalId={d.requested_servant_uid} showUid />
                      </td>
                      <td className="py-2.5 pr-3">
                        <UserAvatar universalId={d.requester_uid} showUid />
                      </td>
                      <td className="py-2.5 pr-3 font-mono-tabular text-stone-500">
                        {d.related_service_log_id || '—'}
                      </td>
                      <td className="py-2.5 pr-3 text-stone-600 dark:text-stone-300">
                        {d.status}
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular font-semibold text-rose-700 dark:text-rose-400">
                        {d.status === 'Disputed' ? `${d.deducted_score} (Paused)` : `-${d.deducted_score}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'history' && <UnifiedLedgerPanel />}
    </div>
  );
};
