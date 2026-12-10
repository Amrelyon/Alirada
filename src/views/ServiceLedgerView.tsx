import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookmarkCheck,
  Building2,
  CheckCircle2,
  MapPin,
  Search,
  Trash2,
} from 'lucide-react';
import { useAlirada } from '../context/AliradaContext';
import {
  APPRECIATION_SCALE,
  AVAILABILITY_SCALE,
  EXACT_22_SERVICE_CATEGORIES,
  INITIAL_KARAM_USD_REFERENCE,
  UNIVERSAL_SERVICES_MASTER_LIST,
} from '../data/masterData';
import {
  calculateKaramEquation,
  computeRecognitionTrust,
  isControllerOfProjectOrEntity,
  resolveReceiptNumber,
} from '../lib/ledgerMath';
import { UserAvatar } from '../components/UserAvatar';
import { UnifiedLedgerPanel } from '../components/UnifiedLedgerPanel';

export const ServiceLedgerView: React.FC = () => {
  const {
    firebaseUser,
    isAdmin,
    currentProfile,
    profiles,
    currentMetrics,
    serviceLogs,
    deductionLogs,
    recognitionVotes,
    mapPins,
    entities,
    serviceDemands,
    systemConfig,
    ledgerPreset,
    openUnifiedLedger,
    logService,
    logRequestedServant,
    confirmServiceLogReceipt,
    toggleMapPinOnline,
    removeFromDemandList,
    setActiveSection,
    setInspectedUid,
  } = useAlirada();

  const [tab, setTab] = useState<'service' | 'deduction' | 'demands' | 'history'>('service');
  const [serviceSearch, setServiceSearch] = useState('');
  const [selectedService, setSelectedService] = useState(UNIVERSAL_SERVICES_MASTER_LIST[0].name);
  const [customService, setCustomService] = useState('');
  const [recipientUid, setRecipientUid] = useState(
    profiles.find((p) => p.universal_id !== currentProfile.universal_id)?.universal_id || ''
  );
  const [actorMode, setActorMode] = useState<'Individual' | 'Entity'>('Individual');
  const [selectedEntityId, setSelectedEntityId] = useState('');
  const [selectedPinId, setSelectedPinId] = useState('');
  const [serviceCategory, setServiceCategory] = useState(EXACT_22_SERVICE_CATEGORIES[0]);
  const [onlineAvailable, setOnlineAvailable] = useState(true);
  const [hours, setHours] = useState<number>(3);
  const [appreciationScore, setAppreciationScore] = useState<number>(6);
  const [availabilityScore, setAvailabilityScore] = useState<number>(3);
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

  const controlledEntities = useMemo(
    () =>
      entities.filter(
        (e) =>
          e.verification_status !== 'Flagged' &&
          (isAdmin || isControllerOfProjectOrEntity(currentProfile, null, e))
      ),
    [entities, currentProfile, isAdmin]
  );

  const myMapPins = useMemo(
    () =>
      mapPins.filter(
        (pin) =>
          pin.owner_uid.toUpperCase() === currentProfile.universal_id.toUpperCase() ||
          (pin.entity_id && controlledEntities.some((e) => e.id === pin.entity_id))
      ),
    [mapPins, currentProfile.universal_id, controlledEntities]
  );

  const myRecognitionTrust = useMemo(
    () => computeRecognitionTrust(currentProfile.universal_id, recognitionVotes),
    [currentProfile.universal_id, recognitionVotes]
  );

  const myDemandList = useMemo(
    () =>
      serviceDemands.filter(
        (d) => d.requester_uid.toUpperCase() === currentProfile.universal_id.toUpperCase()
      ),
    [serviceDemands, currentProfile.universal_id]
  );

  const demandsForMyWork = useMemo(
    () =>
      serviceDemands.filter(
        (d) =>
          (d.provider_uid || '').toUpperCase() === currentProfile.universal_id.toUpperCase() &&
          d.requester_uid.toUpperCase() !== currentProfile.universal_id.toUpperCase()
      ),
    [serviceDemands, currentProfile.universal_id]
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

  const activeAppreciationInfo =
    APPRECIATION_SCALE.find((a) => a.score === appreciationScore) || APPRECIATION_SCALE[4];
  const activeAvailabilityInfo =
    AVAILABILITY_SCALE.find((a) => a.score === availabilityScore) || AVAILABILITY_SCALE[2];
  const liveScorePreview = calculateKaramEquation(hours || 0, appreciationScore, availabilityScore);
  const myTodayHours = serviceLogs
    .filter((l) => l.provider_uid === currentProfile.universal_id && l.logged_date === loggedDate)
    .reduce((acc, l) => acc + l.hours, 0);
  const projectedDailyHours = Number((myTodayHours + (hours || 0)).toFixed(2));
  const dailyMaxHours = Math.min(12, Math.max(1, systemConfig.daily_max_hours || 12));
  const pegUsd = systemConfig.karam_usd_peg || INITIAL_KARAM_USD_REFERENCE;
  const sarPerUsd = systemConfig.currency_rates_per_usd?.SAR ?? 3.75;

  const handleServiceSelect = (name: string) => {
    setSelectedService(name);
    const found = allServices.find((s) => s.name === name);
    if (found) setAppreciationScore(Math.min(10, Math.max(2, found.suggestedHardship + 1)));
  };

  const handleLogServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const serviceLabel = customService.trim() || selectedService;
    const chosenEntity =
      actorMode === 'Entity' ? controlledEntities.find((ent) => ent.id === selectedEntityId) : undefined;
    const ok = await logService({
      recipient_uid: recipientUid,
      service_type: serviceLabel,
      hours: Number(hours),
      hardship: Number(appreciationScore),
      appreciation_score: Number(appreciationScore),
      availability_score: Number(availabilityScore),
      online_available: onlineAvailable,
      actor_mode: actorMode,
      entity_id: chosenEntity?.id,
      entity_name: chosenEntity?.name,
      map_pin_id: selectedPinId || undefined,
      service_categories: [serviceCategory],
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
            Online Availability &amp; Service Ledger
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
            · Earned: +{myMetrics?.total_earned ?? 0} KRM · Deducted: -{myMetrics?.total_deductions ?? 0} KRM · Balance: {myMetrics?.balance ?? 0} KRM · Daily Hours on {loggedDate}: {myTodayHours}h / {dailyMaxHours}h
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('service')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'service'
                ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            Availability &amp; Service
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
            onClick={() => setTab('demands')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'demands'
                ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            Demand List ({myDemandList.length})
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

      {/* Quick Online Work Location Pins & Recognition Trust Summary Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <div className="lg:col-span-7 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-semibold text-stone-900 dark:text-stone-100 inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Online Map Work Availability Pins ({myMapPins.length})
            </span>
            <button
              type="button"
              onClick={() => setActiveSection('home')}
              className="text-[11px] font-semibold text-[#B88B1E] dark:text-[#D4AF37] hover:underline whitespace-nowrap"
            >
              Manage Pins on Front-Page Map →
            </button>
          </div>
          {myMapPins.length === 0 ? (
            <p className="text-stone-500 dark:text-stone-400">
              Publish a work location pin on the Front-Page Map as an Individual or Cooperative Entity so clients can examine your services and go online directly.
            </p>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {myMapPins.map((pin) => (
                <div key={pin.id} className="py-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-stone-900 dark:text-stone-100 truncate">
                      {pin.title}
                    </p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {pin.actor_mode === 'Entity' ? pin.entity_name : 'Individual'} · {pin.city}, {pin.country} · Max {pin.daily_hours_limit}h/day
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleMapPinOnline(pin.id, !pin.online_available)}
                    className={`px-3 py-1 rounded-md font-semibold text-[11px] whitespace-nowrap shrink-0 ${
                      pin.online_available
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-emerald-600'
                    }`}
                  >
                    {pin.online_available ? 'Online Now' : 'Offline — Go Online'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-stone-900 dark:text-stone-100 inline-flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Recognition Trust Consensus
            </span>
            <span className="font-mono-tabular font-bold text-[#B88B1E] dark:text-[#D4AF37]">
              {myRecognitionTrust.trustedHourlyKaram} KRM/hr
            </span>
          </div>
          <p className="font-mono-tabular text-stone-600 dark:text-stone-300">
            Majority Appreciation {myRecognitionTrust.majorityAppreciation}/10 ÷ Availability {myRecognitionTrust.majorityAvailability}/10 · Consensus {myRecognitionTrust.consensusSharePct}% ({myRecognitionTrust.voteCount} recognitions)
          </p>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            Client demand on your work: <strong className="font-mono-tabular">{demandsForMyWork.length}</strong> demand list entries · Daily cap {dailyMaxHours}h/day.
          </p>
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
                      ({log.hours}h × {log.appreciation_score || log.hardship}/{log.availability_score || 1} = +{log.final_score} KRM · ${((log.final_score || 0) * pegUsd).toFixed(2)} USD)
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  Serving As
                </label>
                <select
                  value={actorMode}
                  onChange={(e) => {
                    const next = e.target.value as 'Individual' | 'Entity';
                    setActorMode(next);
                    if (next === 'Entity' && !selectedEntityId && controlledEntities[0]) {
                      setSelectedEntityId(controlledEntities[0].id);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                >
                  <option value="Individual">Individual Provider</option>
                  <option value="Entity" disabled={controlledEntities.length === 0}>
                    Cooperative Entity ({controlledEntities.length})
                  </option>
                </select>
              </div>
              {actorMode === 'Entity' ? (
                <div>
                  <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                    Cooperative Entity
                  </label>
                  <select
                    value={selectedEntityId}
                    onChange={(e) => setSelectedEntityId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                  >
                    {controlledEntities.map((ent) => (
                      <option key={ent.id} value={ent.id}>
                        {ent.entity_code} · {ent.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                    Linked Map Work Pin
                  </label>
                  <select
                    value={selectedPinId}
                    onChange={(e) => setSelectedPinId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                  >
                    <option value="">None / Direct Session</option>
                    {myMapPins.map((pin) => (
                      <option key={pin.id} value={pin.id}>
                        {pin.pin_code} · {pin.city}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  22-Category Classification
                </label>
                <select
                  value={serviceCategory}
                  onChange={(e) => setServiceCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                >
                  {EXACT_22_SERVICE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  Time of Work (Max {dailyMaxHours}h/day)
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  max={dailyMaxHours}
                  required
                  value={hours}
                  onChange={(e) => setHours(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  People Appreciation (1–10)
                </label>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={appreciationScore}
                  onChange={(e) => setAppreciationScore(Number(e.target.value))}
                  className="w-full accent-[#D4AF37] mt-2"
                />
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">
                  {appreciationScore}/10: {activeAppreciationInfo.label}
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  Availability Scarcity (1–10)
                </label>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={availabilityScore}
                  onChange={(e) => setAvailabilityScore(Number(e.target.value))}
                  className="w-full accent-emerald-600 mt-2"
                />
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">
                  ÷{availabilityScore}: {activeAvailabilityInfo.label}
                </p>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-stone-700 dark:text-stone-200 cursor-pointer">
              <input
                type="checkbox"
                checked={onlineAvailable}
                onChange={(e) => setOnlineAvailable(e.target.checked)}
              />
              <span>Mark as Online Available Service on Map (clients can examine &amp; recognize)</span>
            </label>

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
                Equation of Karam Currency
              </p>
              <div className="p-4 rounded-xl bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2">
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Karam = Time (≤12h) × Appreciation (1–10) ÷ Availability (1–10)
                </p>
                <p className="text-3xl font-mono-tabular font-bold text-[#B88B1E] dark:text-[#D4AF37]">
                  +{liveScorePreview} KRM
                </p>
                <p className="text-xs font-mono-tabular text-emerald-700 dark:text-emerald-400 font-semibold">
                  ≈ ${(liveScorePreview * pegUsd).toFixed(2)} USD · {(liveScorePreview * pegUsd * sarPerUsd).toFixed(2)} SAR
                </p>
                <p className="text-xs font-mono-tabular text-stone-600 dark:text-stone-300">
                  {hours || 0}h × {appreciationScore} ÷ {availabilityScore} · Target Equilibrium: ~33.33 KRM/day (1,000 KRM/mo)
                </p>
                <p className="text-[11px] font-mono-tabular text-stone-500 dark:text-stone-400">
                  Recognition Trust Consensus Rate: {myRecognitionTrust.trustedHourlyKaram} KRM/hr
                </p>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-stone-500 dark:text-stone-400">Projected Daily Total</span>
                  <span className="font-mono-tabular font-medium text-stone-900 dark:text-stone-100">
                    {projectedDailyHours}h / {dailyMaxHours}h
                  </span>
                </div>
                {projectedDailyHours > (systemConfig.daily_warn_hours || 10) && projectedDailyHours <= dailyMaxHours && (
                  <p className="flex items-start gap-1.5 text-amber-700 dark:text-amber-400">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    Exceeds {systemConfig.daily_warn_hours || 10}h daily threshold: an administrator alert will be recorded.
                  </p>
                )}
                {projectedDailyHours > dailyMaxHours && (
                  <p className="flex items-start gap-1.5 text-rose-700 dark:text-rose-400">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    Exceeds hard daily cap of {dailyMaxHours}h. Reduce hours before submitting.
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={projectedDailyHours > dailyMaxHours}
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

      {tab === 'demands' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100 inline-flex items-center gap-2">
                <BookmarkCheck className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                Your Saved Demand List ({myDemandList.length})
              </h2>
              <button
                type="button"
                onClick={() => setActiveSection('home')}
                className="text-xs font-medium text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
              >
                Browse Map →
              </button>
            </div>
            {myDemandList.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-stone-400 py-6 text-center">
                No requested items in your Demand List yet. Add services from the Front-Page Map or Marketplace.
              </p>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                {myDemandList.map((dem) => (
                  <div key={dem.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="font-semibold text-stone-900 dark:text-stone-100">
                        {dem.target_title}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        {dem.demand_code} · {dem.target_type} · {dem.category}
                        {dem.provider_uid ? ` · Provider ${dem.provider_uid}` : ''}
                      </p>
                      {dem.notes && <p className="text-[11px] text-stone-600 dark:text-stone-300">{dem.notes}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromDemandList(dem.id)}
                      className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 rounded"
                      title="Remove from Demand List"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100 inline-flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Client Demand for Your Work ({demandsForMyWork.length})
            </h2>
            {demandsForMyWork.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-stone-400 py-6 text-center">
                Client demand requests on your pins and listings will appear here to guide People Need scores.
              </p>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                {demandsForMyWork.map((dem) => (
                  <div key={dem.id} className="py-2.5 space-y-0.5">
                    <p className="font-semibold text-stone-900 dark:text-stone-100">
                      {dem.target_title}
                    </p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      Requested by <span className="font-mono-tabular">{dem.requester_uid}</span> · {dem.category} · {dem.created_at.slice(0, 10)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'history' && <UnifiedLedgerPanel />}
    </div>
  );
};
