import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Award,
  BookOpen,
  Building2,
  Camera,
  CheckCircle2,
  Coins,
  Database,
  ExternalLink,
  Gavel,
  HeartHandshake,
  Layers,
  Lock,
  Mail,
  MessageSquare,
  Pause,
  Play,
  Receipt,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  UserPlus,
  Video,
  XCircle,
} from 'lucide-react';
import { ROOT_ADMIN_EMAIL, useAlirada } from '../context/AliradaContext';
import { INITIAL_KARAM_USD_REFERENCE } from '../data/masterData';
import {
  computeAllRecognitionFraudAlerts,
  getAlignedCurrencyRates,
  resolveReceiptNumber,
} from '../lib/ledgerMath';
import { normalizeMediaImageUrl, sanitizeExternalLink } from '../lib/mediaUtils';
import { AdminFeePoolTransferCard } from '../components/AdminFeePoolTransferCard';
import { AdminProjectStandardsCard } from '../components/AdminProjectStandardsCard';
import { AdminGuideCard } from '../components/AdminGuideCard';
import { LiveCameraCapture } from '../components/LiveCameraCapture';

const DELEGATABLE_ADMIN_TASKS = [
  'Economy Settings',
  'Member Discipline',
  'Charity Approvals',
  'Reports Queue',
  'Cycle Archiving',
  'Mock Data Purge',
];

export const AdminConsoleView: React.FC = () => {
  const {
    isRootAdmin,
    isAdmin,
    currentProfile,
    adminDelegates,
    myDelegatedTasks,
    mockDataCleared,
    mockRecordCount,
    profiles,
    uidCollisions,
    pictureLogs,
    recognitionVotes,
    userReports,
    directMessages,
    serviceLogs,
    orders,
    listings,
    entities,
    projects,
    investments,
    transactionRefs,
    pointExchanges,
    paymentWidgets,
    widgetTargetConfigs,
    systemConfig,
    poolMetrics,
    updateSystemConfig,
    applyAdminDiscipline,
    sendVideoCallInvite,
    recordVideoVerification,
    sendEntityVideoCallInvite,
    recordEntityVideoVerification,
    runDailyMicroFeeCycle,
    approveCharityGrant,
    archiveCurrentCycle,
    submitUserReport,
    resolveUserReport,
    grantAdminDelegation,
    revokeAdminDelegation,
    repairDuplicateProfileUid,
    deleteMockData,
    sendDirectMessage,
    setInspectedUid,
    openUnifiedLedger,
    adminResolveObligation,
    deactivateListing,
    deleteListing,
    updateProjectInvestmentConfig,
    deactivateTransactionRef,
    deleteTransactionRef,
    deactivatePaymentWidget,
    deletePaymentWidget,
    deactivateWidgetTargetConfig,
    deleteWidgetTargetConfig,
    deactivatePointExchange,
  } = useAlirada();

  const [adminTab, setAdminTab] = useState<'operations' | 'fraud' | 'oversight' | 'guide'>('operations');
  const [oversightSearch, setOversightSearch] = useState('');
  const [adminMsgUid, setAdminMsgUid] = useState('');
  const [adminMsgSubject, setAdminMsgSubject] = useState('');
  const [adminMsgBody, setAdminMsgBody] = useState('');
  const [sendingAdminMsg, setSendingAdminMsg] = useState(false);
  const [floor, setFloor] = useState(systemConfig.negative_points_floor);
  const [warnHrs, setWarnHrs] = useState(systemConfig.daily_warn_hours);
  const [maxHrs, setMaxHrs] = useState(systemConfig.daily_max_hours);
  const [microFee, setMicroFee] = useState(systemConfig.daily_micro_fee);
  const [karamPeg, setKaramPeg] = useState(
    systemConfig.karam_usd_peg ?? INITIAL_KARAM_USD_REFERENCE
  );
  const [karamPegReason, setKaramPegReason] = useState(
    systemConfig.karam_peg_adjustment_reason || ''
  );
  const [obMaxHrs, setObMaxHrs] = useState(systemConfig.obligation_daily_max_hours ?? 4);
  const [obMaxHardship, setObMaxHardship] = useState(
    systemConfig.obligation_daily_max_hardship ?? 4
  );
  const [fxRates, setFxRates] = useState<Record<string, number>>(() =>
    getAlignedCurrencyRates(systemConfig)
  );
  const [videoUrl, setVideoUrl] = useState(systemConfig.intro_video_url);
  const [newCategory, setNewCategory] = useState('');
  const [newCustomService, setNewCustomService] = useState('');
  const [nextCycleName, setNextCycleName] = useState('Cycle 2027-Q1');

  // Discipline State
  const [discProfileId, setDiscProfileId] = useState(profiles[1]?.id || profiles[0]?.id || '');
  const [discAction, setDiscAction] = useState<'PENALTY' | 'FREEZE' | 'LEGAL_BLOCK' | 'RESTORE'>('PENALTY');
  const [discPoints, setDiscPoints] = useState(25);
  const [discReason, setDiscReason] = useState('');

  // Charity Grant State
  const [charityId, setCharityId] = useState(
    profiles.find((p) => p.charity_requested || p.charity_grant_config?.enabled)?.id ||
      profiles[0]?.id ||
      ''
  );
  const [grantType, setGrantType] = useState<'One-Time' | 'Monthly'>('Monthly');
  const [grantAmount, setGrantAmount] = useState(150);

  // Admin Task Delegation State (Root Admin Only)
  const [delEmail, setDelEmail] = useState('');
  const [delUid, setDelUid] = useState('');
  const [delTasks, setDelTasks] = useState<string[]>([
    'Member Discipline',
    'Reports Queue',
    'Charity Approvals',
  ]);

  // 2-step Mock Data Purge confirmation
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [purging, setPurging] = useState(false);

  // Per-report editable admin comment drafts
  const [reportCommentMap, setReportCommentMap] = useState<Record<string, string>>({});

  // Video Call Verification Desk State
  const [verifyFilterMode, setVerifyFilterMode] = useState<'attention' | 'all'>('attention');
  const [verifySearch, setVerifySearch] = useState('');
  const [verifyProfileId, setVerifyProfileId] = useState(profiles[1]?.id || profiles[0]?.id || '');
  const [verifyRoomUrl, setVerifyRoomUrl] = useState('');
  const [verifyNote, setVerifyNote] = useState('');
  const [showAdminCameraPreview, setShowAdminCameraPreview] = useState(false);

  // Cooperative Entity CEO Video Verification State
  const [verifyEntityId, setVerifyEntityId] = useState(entities[0]?.id || '');
  const [entityVideoRoomUrl, setEntityVideoRoomUrl] = useState('');
  const [entityVideoNote, setEntityVideoNote] = useState('');

  // Obligation & Content Control & Participation Roster state
  const [obligationFilter, setObligationFilter] = useState<
    'ALL' | 'ORPHANED' | 'ORDERS' | 'STALE_LOCKS' | 'EXCHANGES' | 'REFS' | 'SERVICES' | 'INVESTMENTS'
  >('ALL');
  const [contentModTab, setContentModTab] = useState<
    'listings' | 'projects' | 'widgets' | 'business_configs' | 'refs' | 'exchanges'
  >('listings');
  const [contentModSearch, setContentModSearch] = useState('');
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterFilter, setRosterFilter] = useState<'all' | 'flagged' | 'with_obligations'>('all');

  const recognitionFraudAlerts = useMemo(
    () => computeAllRecognitionFraudAlerts(recognitionVotes),
    [recognitionVotes]
  );

  const obligationDesk = useMemo(() => {
    const listingIdSet = new Set(listings.map((l) => l.id));
    const projectIdSet = new Set(projects.map((p) => p.id));

    const pendingOrders = orders.filter(
      (o) =>
        o.delivery_status === 'Awaiting' &&
        o.order_status !== 'Cancelled' &&
        o.order_status !== 'Rejected'
    );
    const orphanedOrders = pendingOrders.filter((o) => !listingIdSet.has(o.listing_id));
    const pendingServices = serviceLogs.filter(
      (s) => s.confirmation_status === 'Pending Confirmation'
    );
    const openRefs = transactionRefs.filter(
      (r) =>
        r.status === 'Pending' ||
        r.status === 'Open' ||
        r.obligation_status === 'HasObligations'
    );
    const openExchanges = pointExchanges.filter(
      (e) => e.status === 'Open' || e.status === 'Escrow Locked' || e.status === 'Proof Submitted'
    );
    const activeInvestments = investments.filter((i) => i.status === 'Active');
    const lockedListings = listings.filter((l) => l.obligation_status === 'HasObligations');
    const lockedProjects = projects.filter((p) => p.obligation_status === 'HasObligations');

    const totalUnresolved =
      pendingOrders.length +
      pendingServices.length +
      openRefs.length +
      openExchanges.length +
      activeInvestments.length;

    return {
      listingIdSet,
      projectIdSet,
      pendingOrders,
      orphanedOrders,
      pendingServices,
      openRefs,
      openExchanges,
      activeInvestments,
      lockedListings,
      lockedProjects,
      totalUnresolved,
    };
  }, [listings, projects, orders, serviceLogs, transactionRefs, pointExchanges, investments]);

  const openFraudCount = useMemo(() => {
    const openReports = userReports.filter((r) => r.status === 'Open').length;
    const lowUnique = recognitionFraudAlerts.filter((a) => a.uniquenessPct < 50).length;
    const unverifiedPics = profiles.filter((p) => p.image_verified_status !== 'Verified').length;
    const unverifiedEntities = entities.filter((e) => e.verification_status !== 'Verified').length;
    return openReports + lowUnique + unverifiedPics + unverifiedEntities;
  }, [userReports, recognitionFraudAlerts, profiles, entities]);

  // Keep local form fields synchronized with Firestore snapshots & profile updates
  useEffect(() => {
    setFloor(systemConfig.negative_points_floor);
    setWarnHrs(systemConfig.daily_warn_hours);
    setMaxHrs(systemConfig.daily_max_hours);
    setMicroFee(systemConfig.daily_micro_fee);
    setKaramPeg(systemConfig.karam_usd_peg ?? INITIAL_KARAM_USD_REFERENCE);
    setKaramPegReason(systemConfig.karam_peg_adjustment_reason || '');
    setObMaxHrs(systemConfig.obligation_daily_max_hours ?? 4);
    setObMaxHardship(systemConfig.obligation_daily_max_hardship ?? 4);
    setFxRates(getAlignedCurrencyRates(systemConfig));
    setVideoUrl(systemConfig.intro_video_url);
  }, [systemConfig]);

  useEffect(() => {
    if (profiles.length === 0) {
      setDiscProfileId('');
      setCharityId('');
      setVerifyProfileId('');
      return;
    }
    if (!profiles.some((p) => p.id === discProfileId)) {
      setDiscProfileId(profiles[1]?.id || profiles[0].id);
    }
    if (!profiles.some((p) => p.id === charityId)) {
      setCharityId(
        profiles.find((p) => p.charity_requested || p.charity_grant_config?.enabled)?.id ||
          profiles[0].id
      );
    }
    if (!profiles.some((p) => p.id === verifyProfileId)) {
      const needsVerify = profiles.find((p) => p.image_verified_status !== 'Verified');
      setVerifyProfileId(needsVerify?.id || profiles[1]?.id || profiles[0].id);
    }
  }, [profiles, discProfileId, charityId, verifyProfileId]);

  const verifyCandidates = useMemo(() => {
    const q = verifySearch.trim().toLowerCase();
    const reportedUidSet = new Set(
      userReports
        .filter((r) => r.status === 'Open')
        .map((r) => (r.reported_uid || r.target_id || '').toUpperCase())
    );
    return profiles.filter((p) => {
      if (verifyFilterMode === 'attention') {
        const flaggedOrPending = p.image_verified_status !== 'Verified';
        const hasOpenReport = reportedUidSet.has(p.universal_id.toUpperCase());
        if (!flaggedOrPending && !hasOpenReport) return false;
      }
      if (!q) return true;
      return (
        p.universal_id.toLowerCase().includes(q) ||
        p.full_name.toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q)
      );
    });
  }, [profiles, userReports, verifyFilterMode, verifySearch]);

  const verifyTarget = useMemo(
    () => profiles.find((p) => p.id === verifyProfileId) || verifyCandidates[0] || profiles[0],
    [profiles, verifyProfileId, verifyCandidates]
  );

  const verifyTargetPics = useMemo(() => {
    if (!verifyTarget) return [];
    return pictureLogs
      .filter((pic) => pic.user_uid.toUpperCase() === verifyTarget.universal_id.toUpperCase())
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [pictureLogs, verifyTarget]);

  const verifyTargetRecognitionAlert = useMemo(() => {
    if (!verifyTarget) return undefined;
    return recognitionFraudAlerts.find(
      (a) => a.targetUid.toUpperCase() === verifyTarget.universal_id.toUpperCase()
    );
  }, [recognitionFraudAlerts, verifyTarget]);

  useEffect(() => {
    if (verifyTarget?.video_call_room_url) {
      setVerifyRoomUrl(verifyTarget.video_call_room_url);
    } else if (verifyTarget) {
      setVerifyRoomUrl('');
    }
  }, [verifyTarget?.id, verifyTarget?.video_call_room_url]);

  const verifyEntityTarget = useMemo(
    () =>
      entities.find((e) => e.id === verifyEntityId) ||
      entities.find((e) => e.verification_status !== 'Verified') ||
      entities[0],
    [entities, verifyEntityId]
  );

  useEffect(() => {
    if (entities.length > 0 && !entities.some((e) => e.id === verifyEntityId)) {
      const next = entities.find((e) => e.verification_status !== 'Verified') || entities[0];
      setVerifyEntityId(next.id);
    }
  }, [entities, verifyEntityId]);

  useEffect(() => {
    if (verifyEntityTarget?.video_call_room_url) {
      setEntityVideoRoomUrl(verifyEntityTarget.video_call_room_url);
    } else if (verifyEntityTarget) {
      setEntityVideoRoomUrl('');
    }
  }, [verifyEntityTarget?.id, verifyEntityTarget?.video_call_room_url]);

  const openUidInVideoDesk = (uidOrTarget: string) => {
    const matched = profiles.find(
      (p) => p.universal_id.toUpperCase() === uidOrTarget.toUpperCase()
    );
    if (matched) {
      setVerifyFilterMode('all');
      setVerifyProfileId(matched.id);
      setAdminTab('fraud');
    }
  };

  if (!isAdmin) {
    return (
      <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
        <h2 className="font-cinzel text-lg font-bold">Administrator Access Restricted</h2>
        <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
          The Admin Console is restricted exclusively to root administrator ({ROOT_ADMIN_EMAIL}) and verified members explicitly delegated admin tasks by {ROOT_ADMIN_EMAIL}.
        </p>
      </div>
    );
  }

  const handleSaveEconomy = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRates: Record<string, number> = { USD: 1 };
    for (const [k, v] of Object.entries(fxRates)) {
      const code = k.trim().toUpperCase();
      const num = Number(v);
      if (code && code !== 'USD' && Number.isFinite(num) && num > 0) {
        cleanRates[code] = num;
      }
    }
    await updateSystemConfig({
      negative_points_floor: Number(floor),
      daily_warn_hours: Number(warnHrs),
      daily_max_hours: Number(maxHrs),
      daily_micro_fee: Number(microFee),
      karam_usd_peg: Math.max(0.01, Number(karamPeg) || INITIAL_KARAM_USD_REFERENCE),
      karam_peg_adjustment_reason:
        karamPegReason.trim() || 'Global economic & purchasing power preservation adjustment',
      obligation_daily_max_hours: Math.max(1, Number(obMaxHrs) || 4),
      obligation_daily_max_hardship: Math.max(1, Number(obMaxHardship) || 4),
      reserve_pool_seed_usd: 0,
      currency_rates_per_usd: cleanRates,
      intro_video_url: videoUrl.trim(),
    });
  };

  const handleGrantDelegation = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await grantAdminDelegation(delEmail, delUid, delTasks);
    if (ok) {
      setDelEmail('');
      setDelUid('');
    }
  };

  const handleConfirmMockPurge = async () => {
    setPurging(true);
    await deleteMockData();
    setPurging(false);
    setConfirmPurge(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-cinzel text-2xl font-bold text-stone-900 dark:text-stone-100">
            Admin Control Console
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Economy caps, task delegation, demo data cleanup, charity grants, discipline, and cycle archiving
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#12151B] text-xs self-start">
          <ShieldCheck className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
          <span className="font-medium text-stone-800 dark:text-stone-200">
            {isRootAdmin
              ? `Root Admin (${ROOT_ADMIN_EMAIL})`
              : `Delegated Admin · Tasks: ${myDelegatedTasks.join(', ') || 'Authorized'}`}
          </span>
        </div>
      </div>

      {isRootAdmin && currentProfile.universal_id !== 'UID-1' && (
        <div className="p-4 rounded-xl border border-rose-400/60 bg-rose-50/80 dark:bg-rose-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <p className="font-semibold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Root Admin Universal ID Recovery ({currentProfile.universal_id} → UID-1)
            </p>
            <p className="text-rose-800 dark:text-rose-300">
              Your Root Admin account ({ROOT_ADMIN_EMAIL}) is currently set to {currentProfile.universal_id}. Click to restore only your Root Admin account back to UID-1 without altering any test user accounts.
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

      {/* Admin Workspace Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
        <button
          type="button"
          onClick={() => setAdminTab('operations')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            adminTab === 'operations'
              ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950'
              : 'bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          Operations &amp; Economy
          {obligationDesk.orphanedOrders.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white text-[10px] font-mono-tabular">
              {obligationDesk.orphanedOrders.length} orphan
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setAdminTab('fraud')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            adminTab === 'fraud'
              ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950'
              : 'bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
          }`}
        >
          <Video className="w-3.5 h-3.5" />
          Source Fraud &amp; Video Call
          {openFraudCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono-tabular">
              {openFraudCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setAdminTab('oversight')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            adminTab === 'oversight'
              ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950'
              : 'bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
          }`}
        >
          <Mail className="w-3.5 h-3.5" />
          Contacts &amp; Messages ({directMessages.length})
        </button>
        <button
          type="button"
          onClick={() => setAdminTab('guide')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            adminTab === 'guide'
              ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950'
              : 'bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          Admin Guide
        </button>
      </div>

      {adminTab === 'operations' && (
        <div className="space-y-6">
          {/* Admin Task Delegation & Mock Data Cleanup Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs">
          <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
            <UserPlus className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
            Admin Task Delegation ({adminDelegates.filter((d) => d.active).length} active)
          </h2>

          {isRootAdmin ? (
            <>
              <form onSubmit={handleGrantDelegation} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="email"
                    required
                    value={delEmail}
                    onChange={(e) => setDelEmail(e.target.value)}
                    placeholder="Delegate verified email..."
                    className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                  <input
                    type="text"
                    value={delUid}
                    onChange={(e) => setDelUid(e.target.value)}
                    placeholder="UID (Optional)"
                    className="px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {DELEGATABLE_ADMIN_TASKS.map((task) => {
                    const checked = delTasks.includes(task);
                    return (
                      <label
                        key={task}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setDelTasks((prev) =>
                              e.target.checked ? [...prev, task] : prev.filter((t) => t !== task)
                            )
                          }
                        />
                        <span>{task}</span>
                      </label>
                    );
                  })}
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950"
                >
                  Grant Admin Task Delegation
                </button>
              </form>

              <div className="divide-y divide-stone-100 dark:divide-stone-800/70 pt-2">
                {adminDelegates.length === 0 ? (
                  <p className="text-stone-500">
                    No delegated admins configured. Only {ROOT_ADMIN_EMAIL} currently has Admin Console access.
                  </p>
                ) : (
                  adminDelegates.map((d) => (
                    <div key={d.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-stone-900 dark:text-stone-100">
                          {d.delegate_email}{' '}
                          {d.delegate_uid && (
                            <button
                              type="button"
                              onClick={() => setInspectedUid(d.delegate_uid!)}
                              className="notranslate font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                              title="View Delegate UID Profile"
                            >
                              ({d.delegate_uid})
                            </button>
                          )}
                        </p>
                        <p className="text-stone-500 dark:text-stone-400">
                          Tasks: {d.tasks.join(' · ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => revokeAdminDelegation(d.id)}
                        className="px-2.5 py-1 rounded-md border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        Revoke
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <p className="text-stone-600 dark:text-stone-300 leading-relaxed">
              You have been delegated administrative access by{' '}
              <span className="font-semibold">{ROOT_ADMIN_EMAIL}</span>. Only the root administrator can add or revoke admin delegates.
            </p>
          )}
        </div>

        {/* Mock / Demo Data Management Panel */}
        <div className="lg:col-span-5 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 flex flex-col justify-between gap-4 text-xs">
          <div className="space-y-2">
            <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
              <Database className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Mock & Demo Data Purge
            </h2>
            <p className="text-stone-600 dark:text-stone-300 leading-relaxed">
              Remove all initial seed/mock accounts, sample service logs, sample listings, and demo records across the platform so only verified live data remains.
            </p>
            <p className="font-mono-tabular text-stone-500 dark:text-stone-400 pt-1">
              Status:{' '}
              <span
                className={
                  mockDataCleared && mockRecordCount === 0
                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                    : 'text-amber-700 dark:text-amber-400 font-semibold'
                }
              >
                {mockDataCleared && mockRecordCount === 0
                  ? 'All Mock Data Cleared (Live Production Mode)'
                  : `${mockRecordCount} Mock Seed Records Active`}
              </span>
            </p>
          </div>

          {(!mockDataCleared || mockRecordCount > 0) && (
            <div className="pt-2 border-t border-stone-200 dark:border-stone-800">
              {!confirmPurge ? (
                <button
                  type="button"
                  onClick={() => setConfirmPurge(true)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete All Mock Data
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={purging}
                    onClick={handleConfirmMockPurge}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {purging ? 'Purging...' : 'Confirm Permanent Purge'}
                  </button>
                  <button
                    type="button"
                    disabled={purging}
                    onClick={() => setConfirmPurge(false)}
                    className="px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Economy & Video Settings + Micro-Fee */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveEconomy}
          className="lg:col-span-7 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs"
        >
          <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
            <Settings className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
            Platform Economy & Video Settings
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium mb-1">Negative Floor</label>
              <input
                type="number"
                value={floor}
                onChange={(e) => setFloor(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Warn Hours</label>
              <input
                type="number"
                value={warnHrs}
                onChange={(e) => setWarnHrs(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Max Hours</label>
              <input
                type="number"
                value={maxHrs}
                onChange={(e) => setMaxHrs(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Daily Micro-Fee</label>
              <input
                type="number"
                step="0.05"
                value={microFee}
                onChange={(e) => setMicroFee(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
          </div>

          {/* Karam USD Reference Adjustability & Obligation Boundary */}
          <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-stone-900 dark:text-stone-100">
                  Karam Currency Reference &amp; Obligation Boundary
                </p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  1,000 Karam Calibration: 1,000 KRM = 8,000 SAR (1 KRM = 8.00 SAR ≈ ${INITIAL_KARAM_USD_REFERENCE.toFixed(4)} USD at 3.75 SAR/USD; initial $10.00 baseline). Adjust this reference to preserve the purchasing power and living value represented by Karam.
                </p>
              </div>
              <span className="font-mono-tabular text-[11px] text-[#B88B1E] dark:text-[#D4AF37]">
                Recurring Limit: {Math.max(1, Number(obMaxHrs) || 4) * Math.max(1, Number(obMaxHardship) || 4)} KRM/day (
                {Math.max(1, Number(obMaxHrs) || 4) * Math.max(1, Number(obMaxHardship) || 4) * 30} KRM/cycle)
              </span>
            </div>

            {(() => {
              const calibrationRef = INITIAL_KARAM_USD_REFERENCE;
              const liveDraft = Math.max(0.01, Number(karamPeg) || calibrationRef);
              const sarRate = fxRates.SAR ?? 3.75;
              const pctDelta = ((liveDraft - calibrationRef) / calibrationRef) * 100;
              return (
                <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular">
                  <span>
                    1,000 Karam Calibration: <strong>${calibrationRef.toFixed(4)} USD (8.00 SAR)</strong> · Active Draft:{' '}
                    <strong className="text-[#B88B1E] dark:text-[#D4AF37]">
                      ${liveDraft.toFixed(4)} USD ({(liveDraft * sarRate).toFixed(2)} SAR) / KRM
                    </strong>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-semibold ${
                      Math.abs(pctDelta) < 0.05
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {Math.abs(pctDelta) < 0.05
                      ? `1,000 KRM Calibration ($${calibrationRef.toFixed(4)})`
                      : `${pctDelta > 0 ? '+' : ''}${pctDelta.toFixed(1)}% vs $${calibrationRef.toFixed(4)}`}
                  </span>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-medium">1 KRM Reference ($ USD)</label>
                  {Math.abs(Number(karamPeg) - INITIAL_KARAM_USD_REFERENCE) > 0.0001 && (
                    <button
                      type="button"
                      onClick={() => {
                        setKaramPeg(INITIAL_KARAM_USD_REFERENCE);
                        setKaramPegReason(
                          `Restored to 1,000 Karam Calibration ($${INITIAL_KARAM_USD_REFERENCE.toFixed(4)} USD / 8.00 SAR)`
                        );
                      }}
                      className="text-[11px] text-[#B88B1E] dark:text-[#D4AF37] hover:underline font-medium"
                    >
                      Reset to ${INITIAL_KARAM_USD_REFERENCE.toFixed(4)}
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  step="0.0001"
                  min={0.01}
                  value={karamPeg}
                  onChange={(e) => setKaramPeg(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Oblig. Max Hrs/Day</label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={obMaxHrs}
                  onChange={(e) => setObMaxHrs(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Oblig. Max Hardship</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={obMaxHardship}
                  onChange={(e) => setObMaxHardship(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium mb-1">
                Purchasing Power Adjustment Reason (Logged When Reference Changes)
              </label>
              <input
                type="text"
                maxLength={240}
                value={karamPegReason}
                onChange={(e) => setKaramPegReason(e.target.value)}
                placeholder="e.g. Global CPI / living-cost adjustment to preserve Karam living value"
                className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Aligned World Currency Rates per $1.00 USD (1 KRM = ${Number(karamPeg || INITIAL_KARAM_USD_REFERENCE).toFixed(2)} USD × rate):
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {Object.keys(fxRates)
                  .filter((c) => c !== 'USD')
                  .map((cur) => (
                    <div key={cur}>
                      <label className="block text-[10px] font-mono-tabular text-stone-500 mb-0.5">
                        {cur} / USD
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min={0.001}
                        value={fxRates[cur] ?? 1}
                        onChange={(e) =>
                          setFxRates((prev) => ({
                            ...prev,
                            [cur]: Number(e.target.value),
                          }))
                        }
                        className="w-full px-2 py-1.5 text-xs font-mono-tabular rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                      />
                    </div>
                  ))}
              </div>
            </div>

            {Array.isArray(systemConfig.karam_peg_history) &&
              systemConfig.karam_peg_history.length > 0 && (
                <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1.5 text-[11px]">
                  <p className="font-semibold text-stone-800 dark:text-stone-200">
                    USD Reference Adjustment Audit Log ({systemConfig.karam_peg_history.length})
                  </p>
                  <div className="max-h-28 overflow-y-auto divide-y divide-stone-200/70 dark:divide-stone-800">
                    {systemConfig.karam_peg_history.map((entry, idx) => (
                      <div key={`${entry.adjusted_at}-${idx}`} className="py-1 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                          ${Number(entry.previous_peg_usd).toFixed(2)} → ${Number(entry.new_peg_usd).toFixed(2)} USD/KRM
                        </span>
                        <span className="text-stone-600 dark:text-stone-300 flex-1 min-w-[140px]">
                          {entry.reason}
                        </span>
                        <span className="font-mono-tabular text-stone-500">
                          {entry.adjusted_by_uid} · {entry.adjusted_at.slice(0, 10)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </div>

          <div>
            <label className="block font-medium mb-1">Front-Page Intro Video URL (YouTube / Vimeo / Drive)</label>
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950"
            >
              Save Settings
            </button>
            <button
              type="button"
              onClick={runDailyMicroFeeCycle}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-stone-300 dark:border-stone-700 inline-flex items-center gap-1.5"
            >
              <Coins className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Run Daily Micro-Fee ({systemConfig.total_micro_fees_collected} KRM total)
            </button>
          </div>
        </form>

        {/* Dynamic Selection Lists & Cycle Archiving */}
        <div className="lg:col-span-5 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-5 text-xs">
          <div className="space-y-3">
            <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
              <Archive className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Cycle Archiving & Dynamic Lists
            </h2>
            <p className="text-stone-500">
              Active: {systemConfig.current_cycle_name} · Last Archived: {systemConfig.last_cycle_archived_at?.slice(0, 10) || 'Never'}
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={nextCycleName}
                onChange={(e) => setNextCycleName(e.target.value)}
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
              <button
                type="button"
                onClick={() => archiveCurrentCycle(nextCycleName)}
                className="px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 font-medium whitespace-nowrap"
              >
                Archive & Roll Cycle
              </button>
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-stone-200 dark:border-stone-800">
            <label className="block font-medium">Add Marketplace Category</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="New category..."
                className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newCategory.trim()) return;
                  updateSystemConfig({
                    custom_categories: [...systemConfig.custom_categories, newCategory.trim()],
                  });
                  setNewCategory('');
                }}
                className="px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-medium"
              >
                Add
              </button>
            </div>

            <label className="block font-medium pt-2">Add Custom Master Service</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newCustomService}
                onChange={(e) => setNewCustomService(e.target.value)}
                placeholder="New service title..."
                className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newCustomService.trim()) return;
                  updateSystemConfig({
                    custom_services: [...systemConfig.custom_services, newCustomService.trim()],
                  });
                  setNewCustomService('');
                }}
                className="px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-medium"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Discipline & Charity Grants */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs">
          <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
            <Gavel className="w-4 h-4 text-rose-600" />
            Member Discipline & Compliance
          </h2>
          {profiles.length === 0 ? (
            <p className="text-stone-500">No verified member profiles loaded yet.</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={discProfileId}
                  onChange={(e) => setDiscProfileId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.universal_id} — {p.full_name} ({p.user_status})
                    </option>
                  ))}
                </select>
                <select
                  value={discAction}
                  onChange={(e) =>
                    setDiscAction(e.target.value as 'PENALTY' | 'FREEZE' | 'LEGAL_BLOCK' | 'RESTORE')
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  <option value="PENALTY">PENALTY (Deduct Score)</option>
                  <option value="FREEZE">FREEZE Account</option>
                  <option value="LEGAL_BLOCK">LEGAL_BLOCK</option>
                  <option value="RESTORE">RESTORE Active</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  type="number"
                  min={0}
                  value={discPoints}
                  onChange={(e) => setDiscPoints(Number(e.target.value))}
                  placeholder="Penalty KRM"
                  className="px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
                <input
                  type="text"
                  value={discReason}
                  onChange={(e) => setDiscReason(e.target.value)}
                  placeholder="Audit reason..."
                  className="col-span-2 px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <button
                type="button"
                disabled={!discProfileId}
                onClick={() => applyAdminDiscipline(discProfileId, discAction, discPoints, discReason)}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-40"
              >
                Execute Discipline Action
              </button>
            </>
          )}
        </div>

        <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
              <HeartHandshake className="w-4 h-4 text-emerald-600" />
              Charity Evidence Approval &amp; Grants
            </h2>
            <span className="text-[11px] font-mono-tabular text-stone-500">
              Pending Requests: {profiles.filter((p) => p.charity_requested && !p.charity_grant_config?.enabled).length}
            </span>
          </div>
          {profiles.length === 0 ? (
            <p className="text-stone-500">No verified member profiles loaded yet.</p>
          ) : (() => {
            const sortedCharityProfiles = [...profiles].sort((a, b) => {
              const aScore = a.charity_requested ? 2 : a.charity_grant_config?.enabled ? 1 : 0;
              const bScore = b.charity_requested ? 2 : b.charity_grant_config?.enabled ? 1 : 0;
              return bScore - aScore;
            });
            const charityTarget =
              profiles.find((p) => p.id === charityId) || sortedCharityProfiles[0];
            const safeEvidenceHref = sanitizeExternalLink(charityTarget?.charity_evidence_link);

            return (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <select
                    value={charityId}
                    onChange={(e) => setCharityId(e.target.value)}
                    className="col-span-2 px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  >
                    {sortedCharityProfiles.map((p) => {
                      const tag = p.charity_grant_config?.enabled
                        ? 'Grant Active'
                        : p.charity_requested
                          ? 'Charity Requested'
                          : p.entity_type;
                      return (
                        <option key={p.id} value={p.id}>
                          {p.universal_id} — {p.full_name} [{tag}]
                        </option>
                      );
                    })}
                  </select>
                  <select
                    value={grantType}
                    onChange={(e) => setGrantType(e.target.value as 'One-Time' | 'Monthly')}
                    className="px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  >
                    <option value="One-Time">One-Time</option>
                    <option value="Monthly">Monthly</option>
                  </select>
                </div>

                {charityTarget && (
                  <div className="p-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-semibold text-stone-800 dark:text-stone-200">
                        Case File: {charityTarget.universal_id} — {charityTarget.full_name}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                          charityTarget.charity_grant_config?.enabled
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            : charityTarget.charity_requested
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                              : 'bg-stone-200/70 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                        }`}
                      >
                        {charityTarget.charity_grant_config?.enabled
                          ? `Grant Active (${charityTarget.charity_grant_config.grant_type} · ${charityTarget.charity_grant_config.amount_points} KRM)`
                          : charityTarget.charity_requested
                            ? 'Charity Aid Requested'
                            : 'No Charity Request'}
                      </span>
                    </div>
                    {charityTarget.charity_reason && (
                      <p className="text-stone-700 dark:text-stone-300">
                        <span className="font-medium">Reason:</span> {charityTarget.charity_reason}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-500 dark:text-stone-400">
                      {charityTarget.charity_requested_at && (
                        <span className="font-mono-tabular">
                          Requested: {charityTarget.charity_requested_at.slice(0, 10)}
                        </span>
                      )}
                      {safeEvidenceHref ? (
                        <a
                          href={safeEvidenceHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline inline-flex items-center gap-1"
                        >
                          Inspect Submitted Evidence <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-amber-700 dark:text-amber-400">
                          No verified HTTPS charity evidence link attached yet.
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex gap-3">
                  <input
                    type="number"
                    min={10}
                    value={grantAmount}
                    onChange={(e) => setGrantAmount(Number(e.target.value))}
                    className="w-36 px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                  <button
                    type="button"
                    disabled={!charityId}
                    onClick={() => approveCharityGrant(charityId, grantType, Number(grantAmount))}
                    className="px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40"
                  >
                    Approve Evidence &amp; Disburse Grant
                  </button>
                </div>
              </>
            );
          })()}
        </div>
      </div>

          {/* Collected Platform Fees Pool Batch Transfer (Single / Multi Account · % or Points · Save Templates) */}
          <AdminFeePoolTransferCard />

          {/* P2P Karam Currency Exchange Monitor */}
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
                  <Coins className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                  Karam (KRM) Peer-to-Peer Cash Exchange Monitor
                </h2>
                <p className="text-stone-500 dark:text-stone-400">
                  Users Cash In and Cash Out directly with other users at ${poolMetrics.karamUsdPeg.toFixed(4)} USD / 1 KRM (1,000 Karam Calibration: 8.00 SAR ≈ $2.1333 USD; admin-adjustable to preserve purchasing power).
                </p>
              </div>
              <span className="font-mono-tabular text-[11px] px-2.5 py-1 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold self-start">
                Active Reference: ${poolMetrics.karamUsdPeg.toFixed(4)} USD/KRM
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800">
                <p className="text-stone-500 dark:text-stone-400">Open Cash-Out Offers</p>
                <p className="text-base font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                  {poolMetrics.openCashOutKaram.toFixed(2)} KRM
                </p>
                <p className="text-[11px] font-mono-tabular text-stone-500">
                  ${poolMetrics.openCashOutUsd.toFixed(2)} USD in seller escrow
                </p>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800">
                <p className="text-stone-500 dark:text-stone-400">Open Cash-In Requests</p>
                <p className="text-base font-mono-tabular font-bold text-[#B88B1E] dark:text-[#D4AF37]">
                  {poolMetrics.openCashInKaram.toFixed(2)} KRM
                </p>
                <p className="text-[11px] font-mono-tabular text-stone-500">
                  ${poolMetrics.openCashInUsd.toFixed(2)} USD requested by buyers
                </p>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800">
                <p className="text-stone-500 dark:text-stone-400">Settled P2P Volume</p>
                <p className="text-base font-mono-tabular font-bold text-stone-900 dark:text-stone-100">
                  ${poolMetrics.completedP2pUsd.toFixed(2)} USD
                </p>
                <p className="text-[11px] font-mono-tabular text-stone-500">
                  {poolMetrics.completedP2pKaram.toFixed(2)} KRM swapped between users
                </p>
              </div>
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800">
                <p className="text-stone-500 dark:text-stone-400">Aligned 1 KRM FX Grid</p>
                <p className="text-[11px] font-mono-tabular text-stone-700 dark:text-stone-200 leading-relaxed">
                  {Object.entries(poolMetrics.currencyRates)
                    .map(([cur, rate]) => `${cur} ${(rate * poolMetrics.karamUsdPeg).toFixed(2)}`)
                    .join(' · ')}
                </p>
              </div>
            </div>
          </div>

          {/* 1. Pending Obligations, Unfulfilled Payments & Orphaned listing_id Resolution Queue */}
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  Admin Obligations, Unfulfilled Payments &amp; Orphaned Trace Queue ({obligationDesk.totalUnresolved} active)
                </h2>
                <p className="text-stone-500 dark:text-stone-400">
                  Resolve stuck pending orders, orphaned <code className="font-mono-tabular">listing_id</code> traces, stale <code className="font-mono-tabular">HasObligations</code> locks blocking closure/deletion, open P2P/C2P refs, escrow swaps, and investments.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openUnifiedLedger({ fulfillment: 'UNFULFILLED' })}
                className="px-3 py-1.5 rounded-lg border border-[#B88B1E]/50 text-[#B88B1E] dark:text-[#D4AF37] font-semibold inline-flex items-center gap-1.5 self-start hover:bg-[#B88B1E]/10"
              >
                <Receipt className="w-3.5 h-3.5" /> Open Unfulfilled in Unified Ledger →
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['ALL', `All Queues (${obligationDesk.totalUnresolved})`],
                  ['ORPHANED', `Orphaned listing_id (${obligationDesk.orphanedOrders.length})`],
                  ['ORDERS', `Pending Orders (${obligationDesk.pendingOrders.length})`],
                  [
                    'STALE_LOCKS',
                    `Locked Listings/Projects (${obligationDesk.lockedListings.length + obligationDesk.lockedProjects.length})`,
                  ],
                  ['REFS', `Open P2P / C2P (${obligationDesk.openRefs.length})`],
                  ['EXCHANGES', `Escrowed Swaps (${obligationDesk.openExchanges.length})`],
                  ['SERVICES', `Pending Services (${obligationDesk.pendingServices.length})`],
                  ['INVESTMENTS', `Active Investments (${obligationDesk.activeInvestments.length})`],
                ] as const
              ).map(([fid, label]) => (
                <button
                  key={fid}
                  type="button"
                  onClick={() => setObligationFilter(fid)}
                  className={`px-2.5 py-1 rounded-md border font-medium transition-colors ${
                    obligationFilter === fid
                      ? 'border-[#B88B1E] bg-[#B88B1E]/15 text-[#B88B1E] dark:text-[#D4AF37]'
                      : 'border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pe-1">
              {/* Pending & Orphaned Orders */}
              {(obligationFilter === 'ALL' ||
                obligationFilter === 'ORDERS' ||
                obligationFilter === 'ORPHANED') &&
                (obligationFilter === 'ORPHANED'
                  ? obligationDesk.orphanedOrders
                  : obligationDesk.pendingOrders
                ).map((o) => {
                  const isOrphan = !obligationDesk.listingIdSet.has(o.listing_id);
                  const rcp = resolveReceiptNumber(o.receipt_number, o.order_number);
                  return (
                    <div
                      key={`adm_ord_${o.id}`}
                      className={`p-3 rounded-lg border flex flex-col md:flex-row md:items-center justify-between gap-2 ${
                        isOrphan
                          ? 'border-rose-500/40 bg-rose-500/5'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10]'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap font-mono-tabular">
                          <span className="font-semibold text-stone-900 dark:text-stone-100">
                            ORDER · {rcp}
                          </span>
                          <span className="text-stone-500">({o.order_number})</span>
                          <span className="font-semibold text-[#B88B1E] dark:text-[#D4AF37]">
                            {o.total_points} KRM
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px]">
                            listing_id: {o.listing_id}
                          </span>
                          {isOrphan && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold">
                              {obligationDesk.projectIdSet.has(o.listing_id)
                                ? 'Project ID Trace (No Marketplace Listing)'
                                : 'Orphaned listing_id (Parent Deleted)'}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-stone-600 dark:text-stone-300">
                          Buyer: {o.buyer_uid} → Seller: {o.seller_uid} · {o.listing_code} ({o.listing_type})
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            adminResolveObligation(
                              'order',
                              o.id,
                              'FULFILL',
                              'Admin fulfilled & cleared obligation'
                            )
                          }
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 font-medium"
                        >
                          Force Fulfill &amp; Unlock
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            adminResolveObligation(
                              'order',
                              o.id,
                              'CANCEL_AND_UNLOCK',
                              'Admin cancelled & unlocked pending order'
                            )
                          }
                          className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10"
                        >
                          Cancel &amp; Unlock
                        </button>
                        <button
                          type="button"
                          onClick={() => openUnifiedLedger({ search: rcp })}
                          className="px-2 py-1 rounded border border-stone-300 dark:border-stone-700"
                        >
                          Ledger →
                        </button>
                      </div>
                    </div>
                  );
                })}

              {/* Stale Locked Listings & Projects */}
              {(obligationFilter === 'ALL' || obligationFilter === 'STALE_LOCKS') && (
                <>
                  {obligationDesk.lockedListings.map((lst) => {
                    const activeCount = obligationDesk.pendingOrders.filter(
                      (o) => o.listing_id === lst.id
                    ).length;
                    return (
                      <div
                        key={`adm_lst_lock_${lst.id}`}
                        className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/5 flex flex-col md:flex-row md:items-center justify-between gap-2"
                      >
                        <div className="space-y-0.5">
                          <p className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                            LISTING LOCK · {lst.listing_code} ({lst.id}) · {lst.title}
                          </p>
                          <p className="text-[11px] text-stone-600 dark:text-stone-300">
                            Owner: {lst.owner_uid} · Awaiting Orders: {activeCount}{' '}
                            {activeCount === 0 && '· Stale lock (safe to unlock for closure)'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              adminResolveObligation(
                                'listing',
                                lst.id,
                                'UNLOCK_ONLY',
                                'Admin unlocked listing obligation status'
                              )
                            }
                            className="px-2.5 py-1 rounded bg-amber-600 text-white hover:bg-amber-700 inline-flex items-center gap-1 font-medium"
                          >
                            <Unlock className="w-3 h-3" /> Unlock Listing
                          </button>
                          <button
                            type="button"
                            onClick={() => openUnifiedLedger({ search: lst.listing_code })}
                            className="px-2 py-1 rounded border border-stone-300 dark:border-stone-700"
                          >
                            Ledger →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {obligationDesk.lockedProjects.map((prj) => (
                    <div
                      key={`adm_prj_lock_${prj.id}`}
                      className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/5 flex flex-col md:flex-row md:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <p className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                          PROJECT LOCK · {prj.project_code} ({prj.id}) · {prj.name}
                        </p>
                        <p className="text-[11px] text-stone-600 dark:text-stone-300">
                          Owner: {prj.owner_uid} · Active Investments:{' '}
                          {
                            obligationDesk.activeInvestments.filter(
                              (i) => i.project_id === prj.id || i.listing_id === prj.id
                            ).length
                          }
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            adminResolveObligation(
                              'project',
                              prj.id,
                              'UNLOCK_ONLY',
                              'Admin unlocked project obligation status'
                            )
                          }
                          className="px-2.5 py-1 rounded bg-amber-600 text-white hover:bg-amber-700 inline-flex items-center gap-1 font-medium"
                        >
                          <Unlock className="w-3 h-3" /> Unlock Project
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}

              {/* Open P2P / C2P Transaction Refs */}
              {(obligationFilter === 'ALL' || obligationFilter === 'REFS') &&
                obligationDesk.openRefs.map((ref) => {
                  const rcp = resolveReceiptNumber(ref.receipt_number, ref.ref_code);
                  return (
                    <div
                      key={`adm_ref_${ref.id}`}
                      className="p-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] flex flex-col md:flex-row md:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <p className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                          {ref.ref_type} · {rcp} ({ref.ref_code}) · {ref.points_amount} KRM ·{' '}
                          <span className="text-amber-700 dark:text-amber-400">{ref.status}</span>
                        </p>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">
                          Issuer: {ref.issuer_uid} → Receiver:{' '}
                          {ref.counterparty_uid || 'Open Voucher (Any UID)'} · Model:{' '}
                          {ref.payment_model}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            adminResolveObligation(
                              'transaction_ref',
                              ref.id,
                              'CANCEL_AND_UNLOCK',
                              'Admin cancelled ref & unlocked obligation'
                            )
                          }
                          className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10"
                        >
                          Cancel &amp; Unlock
                        </button>
                        <button
                          type="button"
                          onClick={() => openUnifiedLedger({ search: rcp })}
                          className="px-2 py-1 rounded border border-stone-300 dark:border-stone-700"
                        >
                          Ledger →
                        </button>
                      </div>
                    </div>
                  );
                })}

              {/* Open Pool & Point Exchanges */}
              {(obligationFilter === 'ALL' || obligationFilter === 'EXCHANGES') &&
                obligationDesk.openExchanges.map((exc) => {
                  const rcp = resolveReceiptNumber(exc.receipt_number, exc.exchange_code);
                  const modeLabel =
                    exc.exchange_mode === 'P2P_CASH_IN' ? 'P2P CASH-IN' : 'P2P CASH-OUT';
                  return (
                    <div
                      key={`adm_exc_${exc.id}`}
                      className="p-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] flex flex-col md:flex-row md:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <p className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                          {modeLabel} · {rcp} ({exc.exchange_code}) · {exc.points_requested} KRM ↔{' '}
                          {exc.cash_amount} {exc.currency}
                          {exc.usd_amount ? ` ($${exc.usd_amount} USD)` : ''} · {exc.status}
                        </p>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">
                          Seller: {exc.seller_uid} · Buyer: {exc.buyer_uid || 'Open Order'}
                          {exc.payment_proof ? ` · Proof: ${exc.payment_proof}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            adminResolveObligation(
                              'point_exchange',
                              exc.id,
                              'FULFILL',
                              'Admin released P2P escrowed KRM'
                            )
                          }
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          Release Escrow
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            adminResolveObligation(
                              'point_exchange',
                              exc.id,
                              'CANCEL_AND_UNLOCK',
                              'Admin cancelled exchange & unlocked'
                            )
                          }
                          className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10"
                        >
                          Cancel &amp; Unlock
                        </button>
                      </div>
                    </div>
                  );
                })}

              {/* Pending Service Logs */}
              {(obligationFilter === 'ALL' || obligationFilter === 'SERVICES') &&
                obligationDesk.pendingServices.map((srv) => {
                  const rcp = resolveReceiptNumber(srv.receipt_number, srv.log_number);
                  return (
                    <div
                      key={`adm_srv_${srv.id}`}
                      className="p-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] flex flex-col md:flex-row md:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <p className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                          SERVICE · {rcp} · {srv.final_score} KRM · Pending Confirmation
                        </p>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">
                          Provider: {srv.provider_uid} → Recipient: {srv.recipient_uid} ·{' '}
                          {srv.service_type}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            adminResolveObligation(
                              'service_log',
                              srv.id,
                              'FULFILL',
                              'Admin confirmed pending service receipt'
                            )
                          }
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          Force Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            adminResolveObligation(
                              'service_log',
                              srv.id,
                              'CANCEL_AND_UNLOCK',
                              'Admin disputed pending service'
                            )
                          }
                          className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-700 dark:text-rose-400"
                        >
                          Dispute
                        </button>
                      </div>
                    </div>
                  );
                })}

              {/* Active Project Investments */}
              {(obligationFilter === 'ALL' || obligationFilter === 'INVESTMENTS') &&
                obligationDesk.activeInvestments.map((inv) => {
                  const rcp = resolveReceiptNumber(inv.receipt_number, inv.investment_code);
                  return (
                    <div
                      key={`adm_inv_${inv.id}`}
                      className="p-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] flex flex-col md:flex-row md:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <p className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                          INVESTMENT · {rcp} ({inv.investment_code}) · {inv.invested_points} KRM ·{' '}
                          listing_id: {inv.listing_id}
                        </p>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400">
                          Investor: {inv.investor_uid} → Project: {inv.project_code}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            adminResolveObligation(
                              'investment',
                              inv.id,
                              'FULFILL',
                              'Admin returned investment principal & unlocked'
                            )
                          }
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          Return Principal
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            adminResolveObligation(
                              'investment',
                              inv.id,
                              'CANCEL_AND_UNLOCK',
                              'Admin cancelled investment & unlocked'
                            )
                          }
                          className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-700 dark:text-rose-400"
                        >
                          Cancel &amp; Refund
                        </button>
                      </div>
                    </div>
                  );
                })}

              {obligationDesk.totalUnresolved === 0 &&
                obligationDesk.lockedListings.length === 0 &&
                obligationDesk.lockedProjects.length === 0 && (
                  <p className="text-emerald-700 dark:text-emerald-400 font-medium py-4 text-center">
                    All pending obligations, orphaned traces, and escrowed locks are clear.
                  </p>
                )}
            </div>
          </div>

          {/* 2. Full Platform Content Control (Listings, Projects, Widgets, Business Configs, Refs, Swaps) */}
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
                  <Layers className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                  Full Platform Content Control
                </h2>
                <p className="text-stone-500 dark:text-stone-400">
                  Moderate, pause, deactivate, unlock, or safely remove any Marketplace Listing, Cooperative Project round, Embed Widget, Business Setup, P2P/C2P Ref, or Swap Offer.
                </p>
              </div>
              <input
                type="text"
                value={contentModSearch}
                onChange={(e) => setContentModSearch(e.target.value)}
                placeholder="Filter by UID, code, title..."
                className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['listings', `Listings (${listings.length})`],
                  ['projects', `Projects (${projects.length})`],
                  ['widgets', `Platform Widgets (${paymentWidgets.length})`],
                  ['business_configs', `Business Setups (${widgetTargetConfigs.length})`],
                  ['refs', `P2P / C2P Refs (${transactionRefs.length})`],
                  ['exchanges', `Point Exchanges (${pointExchanges.length})`],
                ] as const
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setContentModTab(tabId)}
                  className={`px-3 py-1.5 rounded-lg border font-medium ${
                    contentModTab === tabId
                      ? 'border-[#B88B1E] bg-[#B88B1E]/15 text-[#B88B1E] dark:text-[#D4AF37]'
                      : 'border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="divide-y divide-stone-200 dark:divide-stone-800 max-h-96 overflow-y-auto">
              {contentModTab === 'listings' &&
                listings
                  .filter((l) => {
                    const q = contentModSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      l.title.toLowerCase().includes(q) ||
                      l.listing_code.toLowerCase().includes(q) ||
                      l.owner_uid.toLowerCase().includes(q)
                    );
                  })
                  .map((lst) => (
                    <div
                      key={lst.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-semibold text-stone-900 dark:text-stone-100">
                          {lst.title}{' '}
                          <span className="font-mono-tabular text-stone-500">
                            ({lst.listing_code} · Owner: {lst.owner_uid})
                          </span>
                        </p>
                        <p className="text-[11px] font-mono-tabular text-stone-500">
                          Status: {lst.is_deactivated ? 'Deactivated' : lst.availability_status} ·{' '}
                          {lst.obligation_status} · {lst.price_points} KRM
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => deactivateListing(lst.id, !lst.is_deactivated)}
                          className="px-2.5 py-1 rounded border border-stone-300 dark:border-stone-700 inline-flex items-center gap-1"
                        >
                          {lst.is_deactivated ? (
                            <>
                              <Play className="w-3 h-3 text-emerald-600" /> Reactivate
                            </>
                          ) : (
                            <>
                              <Pause className="w-3 h-3 text-amber-600" /> Pause
                            </>
                          )}
                        </button>
                        {lst.obligation_status === 'HasObligations' && (
                          <button
                            type="button"
                            onClick={() =>
                              adminResolveObligation('listing', lst.id, 'UNLOCK_ONLY')
                            }
                            className="px-2.5 py-1 rounded border border-amber-500/40 text-amber-700 dark:text-amber-400"
                          >
                            Unlock
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteListing(lst.id)}
                          className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-700 dark:text-rose-400"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}

              {contentModTab === 'projects' &&
                projects
                  .filter((p) => {
                    const q = contentModSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      p.name.toLowerCase().includes(q) ||
                      p.project_code.toLowerCase().includes(q) ||
                      p.owner_uid.toLowerCase().includes(q)
                    );
                  })
                  .map((prj) => (
                    <div
                      key={prj.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-semibold text-stone-900 dark:text-stone-100">
                          {prj.name}{' '}
                          <span className="font-mono-tabular text-stone-500">
                            ({prj.project_code} · Owner: {prj.owner_uid})
                          </span>
                        </p>
                        <p className="text-[11px] font-mono-tabular text-stone-500">
                          Round: {prj.investment_status || 'Open'} · {prj.obligation_status} ·{' '}
                          {prj.visibility}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateProjectInvestmentConfig(prj.id, {
                              investment_status:
                                prj.investment_status === 'Deactivated' ? 'Open' : 'Deactivated',
                            })
                          }
                          className="px-2.5 py-1 rounded border border-stone-300 dark:border-stone-700"
                        >
                          {prj.investment_status === 'Deactivated' ? 'Reopen Round' : 'Pause Round'}
                        </button>
                        {prj.obligation_status === 'HasObligations' && (
                          <button
                            type="button"
                            onClick={() =>
                              adminResolveObligation('project', prj.id, 'UNLOCK_ONLY')
                            }
                            className="px-2.5 py-1 rounded border border-amber-500/40 text-amber-700 dark:text-amber-400"
                          >
                            Unlock
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

              {contentModTab === 'widgets' &&
                paymentWidgets
                  .filter((w) => {
                    const q = contentModSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      w.title.toLowerCase().includes(q) ||
                      w.widget_code.toLowerCase().includes(q) ||
                      w.owner_uid.toLowerCase().includes(q)
                    );
                  })
                  .map((w) => (
                    <div
                      key={w.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-semibold text-stone-900 dark:text-stone-100">
                          {w.title}{' '}
                          <span className="font-mono-tabular text-stone-500">
                            ({w.widget_code} · {w.owner_uid})
                          </span>
                        </p>
                        <p className="text-[11px] font-mono-tabular text-stone-500">
                          Status: {w.status} · Uses: {w.usage_count}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            deactivatePaymentWidget(w.id, w.status !== 'Deactivated')
                          }
                          className="px-2.5 py-1 rounded border border-stone-300 dark:border-stone-700"
                        >
                          {w.status === 'Deactivated' ? 'Activate' : 'Deactivate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePaymentWidget(w.id)}
                          className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-700 dark:text-rose-400"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}

              {contentModTab === 'business_configs' &&
                widgetTargetConfigs
                  .filter((c) => {
                    const q = contentModSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (c.business_title || '').toLowerCase().includes(q) ||
                      c.target_uid.toLowerCase().includes(q) ||
                      c.widget_code.toLowerCase().includes(q)
                    );
                  })
                  .map((c) => (
                    <div
                      key={c.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-semibold text-stone-900 dark:text-stone-100">
                          {c.business_title}{' '}
                          <span className="font-mono-tabular text-stone-500">
                            ({c.target_uid} · Widget: {c.widget_code})
                          </span>
                        </p>
                        <p className="text-[11px] font-mono-tabular text-stone-500">
                          Status: {c.status} · Platform: {c.platform_url || 'Any'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            deactivateWidgetTargetConfig(c.id, c.status !== 'Deactivated')
                          }
                          className="px-2.5 py-1 rounded border border-stone-300 dark:border-stone-700"
                        >
                          {c.status === 'Deactivated' ? 'Activate' : 'Deactivate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteWidgetTargetConfig(c.id)}
                          className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-700 dark:text-rose-400"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}

              {contentModTab === 'refs' &&
                transactionRefs
                  .filter((r) => {
                    const q = contentModSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      r.ref_code.toLowerCase().includes(q) ||
                      r.issuer_uid.toLowerCase().includes(q) ||
                      (r.counterparty_uid || '').toLowerCase().includes(q)
                    );
                  })
                  .map((r) => (
                    <div
                      key={r.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                          {r.ref_type} · {r.ref_code} ({r.points_amount} KRM) · {r.status}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          Issuer: {r.issuer_uid} → Receiver:{' '}
                          {r.counterparty_uid || 'Open Claim Voucher'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(r.status === 'Open' || r.status === 'Pending') && (
                          <button
                            type="button"
                            onClick={() => deactivateTransactionRef(r.id, 'Cancelled')}
                            className="px-2.5 py-1 rounded border border-amber-500/40 text-amber-700 dark:text-amber-400"
                          >
                            Cancel Ref
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteTransactionRef(r.id)}
                          className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-700 dark:text-rose-400"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}

              {contentModTab === 'exchanges' &&
                pointExchanges
                  .filter((e) => {
                    const q = contentModSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      e.exchange_code.toLowerCase().includes(q) ||
                      e.seller_uid.toLowerCase().includes(q) ||
                      (e.buyer_uid || '').toLowerCase().includes(q)
                    );
                  })
                  .map((e) => (
                    <div
                      key={e.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                          {e.exchange_mode === 'P2P_CASH_IN' ? 'P2P CASH-IN' : 'P2P CASH-OUT'} ·{' '}
                          {e.exchange_code} · {e.points_requested} KRM ↔ {e.cash_amount}{' '}
                          {e.currency} · {e.status}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          Seller: {e.seller_uid} · Buyer: {e.buyer_uid || 'Open'}
                          {e.usd_amount ? ` · $${e.usd_amount} USD` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(e.status === 'Open' || e.status === 'Escrow Locked' || e.status === 'Proof Submitted') && (
                          <>
                            {e.status !== 'Open' && (
                              <button
                                type="button"
                                onClick={() =>
                                  adminResolveObligation(
                                    'point_exchange',
                                    e.id,
                                    'FULFILL',
                                    'Admin released P2P exchange escrow'
                                  )
                                }
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                              >
                                Release
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deactivatePointExchange(e.id)}
                              className="px-2.5 py-1 rounded border border-amber-500/40 text-amber-700 dark:text-amber-400"
                            >
                              Cancel &amp; Unlock
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
            </div>
          </div>

          {/* 3. Safe Participation & Verification Control Roster */}
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
                  <ShieldCheck className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                  Safe Participation &amp; Picture Compliance Roster ({profiles.length})
                </h2>
                <p className="text-stone-500 dark:text-stone-400">
                  Monitor every participant&apos;s account status, real-time camera portrait status, recognition uniqueness, and open obligations with instant 1-click governance controls.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="Search UID or name..."
                  className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
                {(
                  [
                    ['all', 'All Members'],
                    ['flagged', 'Frozen / Unverified Pics'],
                    ['with_obligations', 'With Open Obligations'],
                  ] as const
                ).map(([rf, label]) => (
                  <button
                    key={rf}
                    type="button"
                    onClick={() => setRosterFilter(rf)}
                    className={`px-2.5 py-1.5 rounded-lg border font-medium ${
                      rosterFilter === rf
                        ? 'border-[#B88B1E] bg-[#B88B1E]/15 text-[#B88B1E] dark:text-[#D4AF37]'
                        : 'border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {uidCollisions.length > 0 ? (
              <div className="p-4 rounded-xl border border-amber-500/50 bg-amber-50/70 dark:bg-amber-950/20 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    UID Collision / Reserved-ID Alert ({uidCollisions.length})
                  </p>
                  <span className="text-[11px] text-amber-700 dark:text-amber-400">
                    UID-1..UID-9 are reserved. Reassign colliding or legacy accounts to sequential unique UID-10+ IDs.
                  </span>
                </div>
                <div className="space-y-2">
                  {uidCollisions.map((col) => (
                    <div
                      key={`${col.reason}_${col.universalId}`}
                      className="p-2.5 rounded-lg bg-white/80 dark:bg-[#0B0D10] border border-amber-500/30 space-y-1.5"
                    >
                      <p className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                        {col.universalId} —{' '}
                        {col.reason === 'DUPLICATE_LIVE'
                          ? `Shared by ${col.profiles.length} accounts`
                          : 'Legacy account inside reserved seed range (UID-2..UID-9)'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {col.profiles.map((cp) => (
                          <div
                            key={cp.uid}
                            className="flex items-center gap-2 px-2.5 py-1.5 rounded border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#12151B]"
                          >
                            <span className="font-medium text-stone-800 dark:text-stone-200">
                              {cp.full_name}
                            </span>
                            <span className="text-[11px] text-stone-500 font-mono-tabular">
                              ({cp.email || cp.uid.slice(0, 8)})
                            </span>
                            <button
                              type="button"
                              onClick={() => repairDuplicateProfileUid(cp.uid)}
                              className="px-2 py-0.5 rounded bg-[#B88B1E] text-white font-semibold hover:bg-[#9C7415]"
                            >
                              Assign Next Unique UID
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="px-3 py-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400 text-[11px] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                Universal ID Registry Integrity Verified — All loaded accounts hold unique sequential UIDs with zero UID-4 / reserved-range conflicts.
              </div>
            )}

            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-start">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500">
                    <th className="py-2 pe-3 font-medium">UID &amp; Member</th>
                    <th className="py-2 pe-3 font-medium">Account Status</th>
                    <th className="py-2 pe-3 font-medium">Portrait Verification</th>
                    <th className="py-2 pe-3 text-end font-medium">Recog. Uniqueness</th>
                    <th className="py-2 pe-3 text-end font-medium">Open Obligations</th>
                    <th className="py-2 text-end font-medium">Safe Participation Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
                  {profiles
                    .filter((p) => {
                      const q = rosterSearch.trim().toLowerCase();
                      if (
                        q &&
                        !p.universal_id.toLowerCase().includes(q) &&
                        !p.full_name.toLowerCase().includes(q) &&
                        !(p.email || '').toLowerCase().includes(q)
                      ) {
                        return false;
                      }
                      if (
                        rosterFilter === 'flagged' &&
                        p.user_status === 'Active' &&
                        p.image_verified_status === 'Verified'
                      ) {
                        return false;
                      }
                      const uidUpper = p.universal_id.toUpperCase();
                      const openCount =
                        obligationDesk.pendingOrders.filter(
                          (o) =>
                            o.buyer_uid.toUpperCase() === uidUpper ||
                            o.seller_uid.toUpperCase() === uidUpper
                        ).length +
                        obligationDesk.openRefs.filter(
                          (r) =>
                            r.issuer_uid.toUpperCase() === uidUpper ||
                            (r.counterparty_uid || '').toUpperCase() === uidUpper
                        ).length +
                        obligationDesk.pendingServices.filter(
                          (s) =>
                            s.provider_uid.toUpperCase() === uidUpper ||
                            s.recipient_uid.toUpperCase() === uidUpper
                        ).length;
                      if (rosterFilter === 'with_obligations' && openCount === 0) return false;
                      return true;
                    })
                    .map((p) => {
                      const uidUpper = p.universal_id.toUpperCase();
                      const fraudInfo = recognitionFraudAlerts.find(
                        (a) => a.targetUid.toUpperCase() === uidUpper
                      );
                      const openCount =
                        obligationDesk.pendingOrders.filter(
                          (o) =>
                            o.buyer_uid.toUpperCase() === uidUpper ||
                            o.seller_uid.toUpperCase() === uidUpper
                        ).length +
                        obligationDesk.openRefs.filter(
                          (r) =>
                            r.issuer_uid.toUpperCase() === uidUpper ||
                            (r.counterparty_uid || '').toUpperCase() === uidUpper
                        ).length +
                        obligationDesk.pendingServices.filter(
                          (s) =>
                            s.provider_uid.toUpperCase() === uidUpper ||
                            s.recipient_uid.toUpperCase() === uidUpper
                        ).length;
                      return (
                        <tr key={`roster_${p.id}`}>
                          <td className="py-2.5 pe-3">
                            <button
                              type="button"
                              onClick={() => setInspectedUid(p.universal_id)}
                              className="notranslate font-mono-tabular font-semibold text-[#B88B1E] dark:text-[#D4AF37] hover:underline block"
                            >
                              {p.universal_id}
                            </button>
                            <span className="text-stone-700 dark:text-stone-300">
                              {p.full_name}
                            </span>
                          </td>
                          <td className="py-2.5 pe-3 font-mono-tabular">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[11px] ${
                                p.user_status === 'Active'
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                  : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 font-semibold'
                              }`}
                            >
                              {p.user_status}
                            </span>
                          </td>
                          <td className="py-2.5 pe-3 font-mono-tabular">
                            {p.image_verified_status || 'Pending'}
                          </td>
                          <td className="py-2.5 pe-3 text-end font-mono-tabular">
                            {fraudInfo ? `${fraudInfo.uniquenessPct}%` : '100%'}
                          </td>
                          <td className="py-2.5 pe-3 text-end font-mono-tabular font-semibold">
                            {openCount}
                          </td>
                          <td className="py-2.5 text-end">
                            <div className="flex flex-wrap justify-end gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  applyAdminDiscipline(
                                    p.id,
                                    'PENALTY',
                                    25,
                                    'Participation roster penalty (-25)'
                                  )
                                }
                                className="px-2 py-1 rounded border border-amber-500/40 text-amber-700 dark:text-amber-400"
                              >
                                -25 KRM
                              </button>
                              {p.user_status === 'Active' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      applyAdminDiscipline(
                                        p.id,
                                        'FREEZE',
                                        0,
                                        'Admin froze participation'
                                      )
                                    }
                                    className="px-2 py-1 rounded border border-rose-500/40 text-rose-700 dark:text-rose-400"
                                  >
                                    Freeze
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      applyAdminDiscipline(
                                        p.id,
                                        'LEGAL_BLOCK',
                                        0,
                                        'Admin legal block'
                                      )
                                    }
                                    className="px-2 py-1 rounded bg-rose-600 text-white"
                                  >
                                    Block
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    applyAdminDiscipline(
                                      p.id,
                                      'RESTORE',
                                      0,
                                      'Admin restored participation'
                                    )
                                  }
                                  className="px-2 py-1 rounded bg-emerald-600 text-white"
                                >
                                  Restore
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openUidInVideoDesk(p.universal_id)}
                                className="px-2 py-1 rounded border border-stone-300 dark:border-stone-700"
                              >
                                Video
                              </button>
                              <button
                                type="button"
                                onClick={() => openUnifiedLedger({ scope: 'uid', uid: p.universal_id })}
                                className="px-2 py-1 rounded border border-[#B88B1E]/40 text-[#B88B1E] dark:text-[#D4AF37]"
                              >
                                Ledger
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Community Project Standards Master Table Editor (23 Categories / 138+ Project Types) */}
          <AdminProjectStandardsCard />
        </div>
      )}

      {adminTab === 'fraud' && (
        <div className="space-y-6">
          {/* Live Video Call ID Verification & Picture Log Inspector Desk */}
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-5 text-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
                  <Video className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                  Live Video Call Identity Verification &amp; Picture Log Desk
                </h2>
                <p className="text-stone-500 dark:text-stone-400">
                  Inspect chronological real-time camera Picture Log History, send a live Video Call invite directly to the ID holder, and verify or flag portrait identity.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVerifyFilterMode('attention')}
                  className={`px-2.5 py-1 rounded-lg border font-medium ${
                    verifyFilterMode === 'attention'
                      ? 'border-[#B88B1E] bg-[#B88B1E]/10 text-[#B88B1E] dark:text-[#D4AF37]'
                      : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  Pending / Flagged / Reported
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyFilterMode('all')}
                  className={`px-2.5 py-1 rounded-lg border font-medium ${
                    verifyFilterMode === 'all'
                      ? 'border-[#B88B1E] bg-[#B88B1E]/10 text-[#B88B1E] dark:text-[#D4AF37]'
                      : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  All Members ({profiles.length})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={verifySearch}
                onChange={(e) => setVerifySearch(e.target.value)}
                placeholder="Filter by UID, name, or email..."
                className="px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
              <select
                value={verifyTarget?.id || ''}
                onChange={(e) => setVerifyProfileId(e.target.value)}
                className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              >
                {(verifyCandidates.length > 0 ? verifyCandidates : profiles).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.universal_id} — {p.full_name} · Portrait: {p.image_verified_status} · Account: {p.user_status}
                  </option>
                ))}
              </select>
            </div>

            {verifyTarget && (() => {
              const targetAvatar = normalizeMediaImageUrl(verifyTarget.profile_image_url);
              const cleanRoomHref = sanitizeExternalLink(verifyRoomUrl);
              return (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-stone-200 dark:border-stone-800">
                  {/* Left: Target Profile + Picture Log History */}
                  <div className="lg:col-span-6 space-y-4">
                    <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 flex items-start gap-3">
                      {targetAvatar ? (
                        <img
                          src={targetAvatar}
                          alt={verifyTarget.full_name}
                          className="w-16 h-16 rounded-full object-cover border-2 border-[#B88B1E] dark:border-[#D4AF37] shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-stone-200 dark:bg-stone-800 flex items-center justify-center shrink-0">
                          <Camera className="w-5 h-5 text-stone-500" />
                        </div>
                      )}
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setInspectedUid(verifyTarget.universal_id)}
                            className="font-semibold text-sm text-stone-900 dark:text-stone-100 hover:underline text-start"
                          >
                            {verifyTarget.full_name} ({verifyTarget.universal_id})
                          </button>
                          <span
                            className={`px-2 py-0.5 rounded font-semibold ${
                              verifyTarget.image_verified_status === 'Verified'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                : verifyTarget.image_verified_status === 'Flagged'
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {verifyTarget.image_verified_status}
                          </span>
                        </div>
                        <p className="text-stone-500 dark:text-stone-400 truncate">
                          {verifyTarget.email} · {verifyTarget.city}, {verifyTarget.country} · Status: {verifyTarget.user_status}
                        </p>
                        {verifyTarget.video_verified_at && (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                            Last Video Inspection: {verifyTarget.video_verified_at.slice(0, 16).replace('T', ' ')} by{' '}
                            {verifyTarget.video_verified_by_uid || 'Admin'}
                          </p>
                        )}
                        {verifyTargetRecognitionAlert && (
                          <p className="text-[11px] text-stone-600 dark:text-stone-300">
                            Recognition UID Uniqueness:{' '}
                            <span
                              className={`font-mono-tabular font-semibold ${
                                verifyTargetRecognitionAlert.uniquenessPct < 50
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {verifyTargetRecognitionAlert.uniquenessPct}%
                            </span>{' '}
                            ({verifyTargetRecognitionAlert.uniqueExclusiveCount}/
                            {verifyTargetRecognitionAlert.combinedPeerUids.length} · Incoming:{' '}
                            {verifyTargetRecognitionAlert.recognizerUids.length}, Outgoing:{' '}
                            {verifyTargetRecognitionAlert.recognizedUids.length}, Mutual:{' '}
                            {verifyTargetRecognitionAlert.mutualUids.length})
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                          <Camera className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                          Picture Log History ({verifyTargetPics.length})
                        </h3>
                        <button
                          type="button"
                          onClick={() => setInspectedUid(verifyTarget.universal_id)}
                          className="text-[11px] font-medium text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                        >
                          Open Full UID Inspector
                        </button>
                      </div>

                      {verifyTargetPics.length === 0 ? (
                        <div className="p-3 rounded-lg border border-amber-300/60 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300 text-[11px]">
                          No chronological live-camera Picture Log entries yet for {verifyTarget.universal_id}. Dispatch a live Video Call invite or instruct the user to capture a real-time portrait.
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pe-1">
                          {verifyTargetPics.map((pic) => {
                            const safeThumb = normalizeMediaImageUrl(pic.image_data);
                            return (
                              <div
                                key={pic.id}
                                className="p-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] space-y-1.5"
                              >
                                {safeThumb ? (
                                  <img
                                    src={safeThumb}
                                    alt={`${verifyTarget.universal_id} snapshot`}
                                    className="w-full h-24 object-cover rounded-md border border-stone-200 dark:border-stone-700"
                                  />
                                ) : (
                                  <div className="w-full h-24 rounded-md bg-stone-200 dark:bg-stone-800 flex items-center justify-center text-[10px] text-stone-500">
                                    Unavailable
                                  </div>
                                )}
                                <div className="flex items-center justify-between gap-1 text-[10px]">
                                  <span className="font-mono-tabular text-stone-500">
                                    {pic.capture_source === 'LIVE_CAMERA' ? 'Live Cam' : 'Onboarding'}
                                  </span>
                                  <span
                                    className={`font-semibold ${
                                      pic.verification_status === 'Verified'
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : pic.verification_status === 'Flagged'
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-amber-600 dark:text-amber-400'
                                    }`}
                                  >
                                    {pic.verification_status}
                                  </span>
                                </div>
                                <p className="text-[10px] font-mono-tabular text-stone-500 truncate">
                                  {pic.created_at.slice(0, 16).replace('T', ' ')}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Live Video Call Dispatch & Final Decision */}
                  <div className="lg:col-span-6 space-y-3.5">
                    <div className="space-y-1.5">
                      <label className="block font-medium text-stone-800 dark:text-stone-200">
                        Live Video Call Room Link (Jitsi / Google Meet / Zoom HTTPS)
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="url"
                          value={verifyRoomUrl}
                          onChange={(e) => setVerifyRoomUrl(e.target.value)}
                          placeholder="https://meet.jit.si/Alirada-Verify-..."
                          className="flex-1 min-w-[200px] px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
                            setVerifyRoomUrl(
                              `https://meet.jit.si/Alirada-Verify-${verifyTarget.universal_id}-${suffix}`
                            );
                          }}
                          className="px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 font-medium hover:border-[#B88B1E] dark:hover:border-[#D4AF37]"
                        >
                          Generate Jitsi Room
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block font-medium text-stone-800 dark:text-stone-200">
                        Verification / Inspection Audit Note
                      </label>
                      <input
                        type="text"
                        value={verifyNote}
                        onChange={(e) => setVerifyNote(e.target.value)}
                        placeholder="e.g., Matched live video ID holder face with real-time camera log..."
                        className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => sendVideoCallInvite(verifyTarget.id, verifyRoomUrl, verifyNote)}
                        className="px-3.5 py-2 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold inline-flex items-center gap-1.5"
                      >
                        <Video className="w-3.5 h-3.5" />
                        Send Video Call Invite
                      </button>

                      {cleanRoomHref && (
                        <a
                          href={cleanRoomHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2 rounded-lg border border-[#B88B1E] dark:border-[#D4AF37] text-[#B88B1E] dark:text-[#D4AF37] font-semibold inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open Video Call Room
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowAdminCameraPreview((v) => !v)}
                        className="px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 font-medium inline-flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        {showAdminCameraPreview ? 'Hide Local Cam Check' : 'Check Local Camera'}
                      </button>
                    </div>

                    {showAdminCameraPreview && (
                      <LiveCameraCapture
                        compact
                        captureButtonLabel="Test Local Snapshot"
                        onCapture={() => {}}
                        onCancel={() => setShowAdminCameraPreview(false)}
                      />
                    )}

                    <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-2">
                      <p className="font-semibold text-stone-800 dark:text-stone-200">
                        Record Identity Decision
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            recordVideoVerification(
                              verifyTarget.id,
                              'Verified',
                              verifyRoomUrl,
                              verifyNote
                            )
                          }
                          className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 font-semibold inline-flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Live Video Verified
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            recordVideoVerification(
                              verifyTarget.id,
                              'Flagged',
                              verifyRoomUrl,
                              verifyNote || 'Live face mismatch vs Picture Log History'
                            )
                          }
                          className="px-3.5 py-2 rounded-lg bg-rose-600 text-white hover:bg-rose-700 font-semibold inline-flex items-center gap-1.5"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Flag Image Mismatch
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            applyAdminDiscipline(
                              verifyTarget.id,
                              'FREEZE',
                              0,
                              verifyNote || 'Frozen after source photo / video identity mismatch'
                            )
                          }
                          className="px-3 py-2 rounded-lg border border-rose-400/60 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 font-medium"
                        >
                          Freeze UID
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Cooperative Entity Verification & CEO Video Call Desk */}
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-5 text-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
                  <Building2 className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                  Cooperative Entity Verification &amp; CEO Video Call Desk ({entities.length})
                </h2>
                <p className="text-stone-500 dark:text-stone-400">
                  Examine Family, Organization, and Governmental entities, inspect their registration evidence, invite the active CEO or Founder to a live Video Call, and verify or flag entity legitimacy.
                </p>
              </div>
              <span className="font-mono-tabular text-[11px] px-2.5 py-1 rounded border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400 font-semibold self-start">
                Needs Verification: {entities.filter((e) => e.verification_status !== 'Verified').length}
              </span>
            </div>

            {entities.length === 0 ? (
              <p className="text-stone-500">No Cooperative Entities registered yet.</p>
            ) : (
              <>
                <select
                  value={verifyEntityTarget?.id || ''}
                  onChange={(e) => setVerifyEntityId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  {entities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent.entity_code} — {ent.name} ({ent.entity_type} · CEO: {ent.ceo_uid} · {ent.verification_status})
                    </option>
                  ))}
                </select>

                {verifyEntityTarget && (() => {
                  const safeEntityEvidence = sanitizeExternalLink(verifyEntityTarget.evidence_link);
                  const safeEntityRoom = sanitizeExternalLink(entityVideoRoomUrl);
                  return (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-3 border-t border-stone-200 dark:border-stone-800">
                      <div className="lg:col-span-6 space-y-3">
                        <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div>
                              <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                                {verifyEntityTarget.name}{' '}
                                <span className="font-mono-tabular text-xs text-stone-500">
                                  ({verifyEntityTarget.entity_code})
                                </span>
                              </p>
                              <p className="text-[11px] text-stone-500">
                                {verifyEntityTarget.entity_type} · {verifyEntityTarget.city}, {verifyEntityTarget.country}
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded font-semibold ${
                                verifyEntityTarget.verification_status === 'Verified'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                  : verifyEntityTarget.verification_status === 'Flagged'
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {verifyEntityTarget.verification_status}
                            </span>
                          </div>

                          <p className="text-stone-700 dark:text-stone-300">
                            {verifyEntityTarget.mission_summary}
                          </p>

                          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-tabular text-stone-500">
                            <button
                              type="button"
                              onClick={() => setInspectedUid(verifyEntityTarget.founder_uid)}
                              className="text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                            >
                              Founder: {verifyEntityTarget.founder_uid}
                            </button>
                            <button
                              type="button"
                              onClick={() => setInspectedUid(verifyEntityTarget.ceo_uid)}
                              className="text-[#B88B1E] dark:text-[#D4AF37] hover:underline font-semibold"
                            >
                              Active CEO: {verifyEntityTarget.ceo_uid}
                            </button>
                            {verifyEntityTarget.registration_number && (
                              <span>Reg#: {verifyEntityTarget.registration_number}</span>
                            )}
                            <span>Absence Limit: {verifyEntityTarget.absent_period_days}d</span>
                          </div>

                          {safeEntityEvidence ? (
                            <a
                              href={safeEntityEvidence}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
                            >
                              Inspect Entity Evidence Link <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <p className="text-rose-600 dark:text-rose-400">
                              Missing verified HTTPS entity evidence link.
                            </p>
                          )}

                          {verifyEntityTarget.verification_note && (
                            <p className="text-[11px] text-stone-600 dark:text-stone-300">
                              Last Audit Note: {verifyEntityTarget.verification_note}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="lg:col-span-6 space-y-3">
                        <div className="space-y-1.5">
                          <label className="block font-medium text-stone-800 dark:text-stone-200">
                            CEO / Entity Live Video Call Room Link (HTTPS)
                          </label>
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="url"
                              value={entityVideoRoomUrl}
                              onChange={(e) => setEntityVideoRoomUrl(e.target.value)}
                              placeholder="https://meet.jit.si/Alirada-Entity-..."
                              className="flex-1 min-w-[200px] px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
                                setEntityVideoRoomUrl(
                                  `https://meet.jit.si/Alirada-Entity-${verifyEntityTarget.entity_code}-${suffix}`
                                );
                              }}
                              className="px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 font-medium hover:border-[#B88B1E] dark:hover:border-[#D4AF37]"
                            >
                              Generate Jitsi Room
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block font-medium text-stone-800 dark:text-stone-200">
                            Entity Verification / CEO Interview Note
                          </label>
                          <input
                            type="text"
                            value={entityVideoNote}
                            onChange={(e) => setEntityVideoNote(e.target.value)}
                            placeholder="e.g., Confirmed entity documents & CEO authority on live call..."
                            className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              sendEntityVideoCallInvite(
                                verifyEntityTarget.id,
                                entityVideoRoomUrl,
                                entityVideoNote
                              )
                            }
                            className="px-3.5 py-2 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold inline-flex items-center gap-1.5"
                          >
                            <Video className="w-3.5 h-3.5" />
                            Send CEO Video Call Invite
                          </button>
                          {safeEntityRoom && (
                            <a
                              href={safeEntityRoom}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3.5 py-2 rounded-lg border border-[#B88B1E] dark:border-[#D4AF37] text-[#B88B1E] dark:text-[#D4AF37] font-semibold inline-flex items-center gap-1.5"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Open Call Room
                            </a>
                          )}
                        </div>

                        <div className="pt-2 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              recordEntityVideoVerification(
                                verifyEntityTarget.id,
                                'Verified',
                                entityVideoRoomUrl,
                                entityVideoNote
                              )
                            }
                            className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 font-semibold inline-flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark Entity Verified
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              recordEntityVideoVerification(
                                verifyEntityTarget.id,
                                'Flagged',
                                entityVideoRoomUrl,
                                entityVideoNote || 'Flagged during admin verification review'
                              )
                            }
                            className="px-3.5 py-2 rounded-lg bg-rose-600 text-white hover:bg-rose-700 font-semibold inline-flex items-center gap-1.5"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Flag Entity
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              recordEntityVideoVerification(
                                verifyEntityTarget.id,
                                'Pending Verification',
                                entityVideoRoomUrl,
                                entityVideoNote
                              )
                            }
                            className="px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 font-medium"
                          >
                            Set Pending
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </>
            )}
          </div>

          {/* Recognition Integrity & Similarity Monitor */}
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
                  <Award className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                  Recognition UID Uniqueness &amp; Collusion Monitor ({recognitionFraudAlerts.length})
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Measures combined incoming recognizers, outgoing recognized UIDs, mutual same-UID pairs (A ↔ B), and cross-UID overlap.
                </p>
              </div>
            </div>

            {recognitionFraudAlerts.length === 0 ? (
              <p className="text-xs text-stone-500">No recognition votes recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500">
                      <th className="py-2 pe-3 font-medium">Target UID</th>
                      <th className="py-2 pe-3 font-medium">Uniqueness %</th>
                      <th className="py-2 pe-3 font-medium">Incoming / Outgoing / Mutual</th>
                      <th className="py-2 pe-3 font-medium">Identical Overlap / Reciprocal Match</th>
                      <th className="py-2 text-end font-medium">Admin Audit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
                    {recognitionFraudAlerts.map((alert) => {
                      const topMatch = alert.topMatches[0];
                      return (
                        <tr key={alert.targetUid}>
                          <td className="py-2.5 pe-3">
                            <button
                              type="button"
                              onClick={() => setInspectedUid(alert.targetUid)}
                              className="notranslate font-mono-tabular font-semibold text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                            >
                              {alert.targetUid}
                            </button>
                          </td>
                          <td className="py-2.5 pe-3 font-mono-tabular font-semibold">
                            <span
                              className={
                                alert.uniquenessPct < 50
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }
                            >
                              {alert.uniquenessPct}%
                            </span>{' '}
                            <span className="text-stone-500 font-normal">
                              ({alert.uniqueExclusiveCount}/{alert.combinedPeerUids.length})
                            </span>
                          </td>
                          <td className="py-2.5 pe-3 font-mono-tabular text-stone-600 dark:text-stone-300 space-y-0.5">
                            <span className="block">
                              In ({alert.recognizerUids.length}): {alert.recognizerUids.join(', ') || 'None'}
                            </span>
                            <span className="block text-stone-500">
                              Out ({alert.recognizedUids.length}): {alert.recognizedUids.join(', ') || 'None'}
                            </span>
                            {alert.mutualUids.length > 0 && (
                              <span className="block text-amber-700 dark:text-amber-400 font-semibold">
                                Mutual A↔B ({alert.mutualUids.length}): {alert.mutualUids.join(', ')}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pe-3 text-stone-600 dark:text-stone-300">
                            {topMatch ? (
                              <span>
                                <span className="font-mono-tabular font-semibold text-amber-700 dark:text-amber-400">
                                  {topMatch.identicalPct}% identical
                                </span>{' '}
                                to {topMatch.otherUid} (shared: {topMatch.sharedUids.join(', ')})
                                {topMatch.mutualReciprocal ? ' · Reciprocal A↔B' : ''}
                              </span>
                            ) : (
                              'Unique set (0% overlap)'
                            )}
                          </td>
                          <td className="py-2.5 text-end">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openUidInVideoDesk(alert.targetUid)}
                                className="px-2.5 py-1 rounded border border-[#B88B1E]/50 text-[#B88B1E] dark:text-[#D4AF37] hover:bg-[#B88B1E]/10"
                              >
                                Video Verify
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  submitUserReport(
                                    'Recognition Fraud',
                                    alert.targetUid,
                                    `Auto-audit flag: ${alert.uniquenessPct}% combined UID uniqueness (${alert.uniqueExclusiveCount}/${alert.combinedPeerUids.length})${
                                      alert.mutualUids.length > 0
                                        ? `, mutual pairs: ${alert.mutualUids.join(', ')}`
                                        : ''
                                    }${
                                      topMatch
                                        ? `, ${topMatch.identicalPct}% identical to ${topMatch.otherUid} (shared: ${topMatch.sharedUids.join(', ')})`
                                        : ''
                                    }`,
                                    {
                                      reportedUid: alert.targetUid,
                                      snapshot: `Target ${alert.targetUid} · In: ${alert.recognizerUids.join(', ') || 'None'} · Out: ${alert.recognizedUids.join(', ') || 'None'} · Mutual: ${alert.mutualUids.join(', ') || 'None'} · Uniqueness: ${alert.uniquenessPct}%`,
                                    }
                                  )
                                }
                                className="px-2.5 py-1 rounded border border-amber-400/50 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10"
                              >
                                Log Fraud Case
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* User Reports Queue */}
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              User Reports Queue &amp; Examination Desk ({userReports.length})
            </h2>
            {userReports.length === 0 ? (
              <p className="text-xs text-stone-500">No open user reports at this time.</p>
            ) : (
              <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                {userReports.map((r) => {
                  const targetProfile = profiles.find(
                    (p) =>
                      p.universal_id.toUpperCase() === (r.reported_uid || r.target_id).toUpperCase()
                  );
                  const commentVal =
                    reportCommentMap[r.id] !== undefined
                      ? reportCommentMap[r.id]
                      : r.admin_comment || '';

                  return (
                    <div key={r.id} className="py-4 space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono-tabular font-bold text-stone-900 dark:text-stone-100">
                              {r.report_code}
                            </span>
                            <span className="text-stone-500">·</span>
                            <span
                              className={`font-semibold ${
                                r.target_type === 'Profile Image' || r.target_type === 'Recognition Fraud'
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : 'text-[#B88B1E] dark:text-[#D4AF37]'
                              }`}
                            >
                              {r.target_type} ({r.target_id})
                            </span>
                            <span className="text-stone-500">· Status:</span>
                            <span className="font-semibold text-stone-900 dark:text-stone-100">
                              {r.status}
                            </span>
                            {r.admin_action_taken && (
                              <span className="font-mono-tabular text-rose-700 dark:text-rose-400">
                                · Action: {r.admin_action_taken}
                              </span>
                            )}
                          </div>

                          <p className="text-stone-500 dark:text-stone-400">
                            Reporter UID:{' '}
                            {r.reporter_uid ? (
                              <button
                                type="button"
                                onClick={() => setInspectedUid(r.reporter_uid!)}
                                className="notranslate font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                              >
                                {r.reporter_uid}
                              </button>
                            ) : (
                              r.reporter_email
                            )}{' '}
                            {r.reported_uid && (
                              <>
                                · Reported UID:{' '}
                                <button
                                  type="button"
                                  onClick={() => setInspectedUid(r.reported_uid!)}
                                  className="notranslate font-mono-tabular text-rose-700 dark:text-rose-400 hover:underline font-semibold"
                                >
                                  {r.reported_uid}
                                </button>
                              </>
                            )}
                          </p>

                          <p className="text-stone-800 dark:text-stone-200">{r.reason}</p>

                          {r.target_snapshot && (
                            <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300">
                              <span className="font-semibold text-stone-800 dark:text-stone-200">
                                Examined Snapshot:{' '}
                              </span>
                              {r.target_snapshot}
                            </div>
                          )}

                          {r.admin_comment && (
                            <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                              Saved Admin Note: {r.admin_comment}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {targetProfile && (
                            <>
                              <button
                                type="button"
                                onClick={() => openUidInVideoDesk(targetProfile.universal_id)}
                                className="px-2.5 py-1 rounded border border-[#B88B1E]/60 text-[#B88B1E] dark:text-[#D4AF37] hover:bg-[#B88B1E]/10 font-medium inline-flex items-center gap-1"
                              >
                                <Video className="w-3 h-3" />
                                Video Call Desk
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await applyAdminDiscipline(
                                    targetProfile.id,
                                    'PENALTY',
                                    25,
                                    `Report ${r.report_code}: ${r.reason}`
                                  );
                                  await resolveUserReport(
                                    r.id,
                                    'Actioned',
                                    commentVal,
                                    'PENALTY (-25 KRM)'
                                  );
                                }}
                                className="px-2.5 py-1 rounded border border-amber-400/60 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 font-medium"
                              >
                                Penalty 25 KRM
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await applyAdminDiscipline(
                                    targetProfile.id,
                                    'FREEZE',
                                    0,
                                    `Report ${r.report_code}: ${r.reason}`
                                  );
                                  await resolveUserReport(
                                    r.id,
                                    'Actioned',
                                    commentVal,
                                    'FREEZE Account'
                                  );
                                }}
                                className="px-2.5 py-1 rounded border border-rose-400/60 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 font-medium"
                              >
                                Freeze UID
                              </button>
                            </>
                          )}
                          {(['Reviewed', 'Actioned', 'Dismissed'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => resolveUserReport(r.id, st, commentVal)}
                              className="px-2.5 py-1 rounded border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800"
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Persistent Admin Investigation Note */}
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={commentVal}
                          onChange={(e) =>
                            setReportCommentMap((prev) => ({ ...prev, [r.id]: e.target.value }))
                          }
                          placeholder="Add administrator follow-up note for later review..."
                          className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        />
                        <button
                          type="button"
                          onClick={() => resolveUserReport(r.id, r.status, commentVal)}
                          className="px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-medium inline-flex items-center gap-1.5 self-start"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Save Comment
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {adminTab === 'oversight' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Admin Contact Details Oversight Directory */}
            <div className="lg:col-span-7 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
                    <Lock className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                    Member Contact &amp; Privacy Directory ({profiles.length})
                  </h2>
                  <p className="text-stone-500 dark:text-stone-400">
                    Admins always have full access to every member&apos;s Contact Details and Messaging status, even when set to Hidden or Recognizers Only.
                  </p>
                </div>
                <input
                  type="text"
                  value={oversightSearch}
                  onChange={(e) => setOversightSearch(e.target.value)}
                  placeholder="Filter UID, name, contact..."
                  className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>

              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-start">
                  <thead>
                    <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500">
                      <th className="py-2 pe-3 font-medium">UID / Name</th>
                      <th className="py-2 pe-3 font-medium">Contact Details (Admin Unredacted)</th>
                      <th className="py-2 pe-3 font-medium">Privacy Scopes</th>
                      <th className="py-2 text-end font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
                    {profiles
                      .filter((p) => {
                        const q = oversightSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          p.universal_id.toLowerCase().includes(q) ||
                          p.full_name.toLowerCase().includes(q) ||
                          (p.email || '').toLowerCase().includes(q) ||
                          (p.contact_info || '').toLowerCase().includes(q)
                        );
                      })
                      .map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 pe-3">
                            <button
                              type="button"
                              onClick={() => setInspectedUid(p.universal_id)}
                              className="notranslate font-mono-tabular font-semibold text-[#B88B1E] dark:text-[#D4AF37] hover:underline block"
                            >
                              {p.universal_id}
                            </button>
                            <span className="text-stone-600 dark:text-stone-300">{p.full_name}</span>
                          </td>
                          <td className="py-2.5 pe-3 text-stone-700 dark:text-stone-200">
                            <span className="block font-medium">{p.contact_info || '—'}</span>
                            <span className="text-[11px] text-stone-500">{p.email}</span>
                          </td>
                          <td className="py-2.5 pe-3 font-mono-tabular text-[11px]">
                            <span className="block">Contact: {p.contact_visibility || 'hidden'}</span>
                            <span className="block text-stone-500">
                              Msg: {p.messaging_visibility || 'hidden'}
                            </span>
                          </td>
                          <td className="py-2.5 text-end">
                            <button
                              type="button"
                              onClick={() => setAdminMsgUid(p.universal_id)}
                              className="px-2.5 py-1 rounded border border-[#B88B1E]/60 text-[#B88B1E] dark:text-[#D4AF37] hover:bg-[#B88B1E]/10 font-medium"
                            >
                              Message UID
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Admin Direct Message Composer (Unrestricted Override) */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (sendingAdminMsg || !adminMsgUid.trim() || !adminMsgBody.trim()) return;
                setSendingAdminMsg(true);
                try {
                  const ok = await sendDirectMessage(
                    adminMsgUid.trim().toUpperCase(),
                    adminMsgSubject.trim() || 'Admin Compliance Notice',
                    adminMsgBody.trim()
                  );
                  if (ok) {
                    setAdminMsgSubject('');
                    setAdminMsgBody('');
                  }
                } finally {
                  setSendingAdminMsg(false);
                }
              }}
              className="lg:col-span-5 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-3 text-xs"
            >
              <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
                <Send className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                Admin Direct Message (Full Override)
              </h2>
              <p className="text-stone-500 dark:text-stone-400">
                Admins can reach any member UID regardless of whether their messaging setting is Hidden or Recognizers Only.
              </p>
              <select
                required
                value={adminMsgUid}
                onChange={(e) => setAdminMsgUid(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              >
                <option value="">Select target UID...</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.universal_id}>
                    {p.universal_id} — {p.full_name} (Msg: {p.messaging_visibility || 'hidden'})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={adminMsgSubject}
                onChange={(e) => setAdminMsgSubject(e.target.value)}
                placeholder="Subject (e.g., Verification / Audit Follow-up)"
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
              <textarea
                rows={4}
                required
                value={adminMsgBody}
                onChange={(e) => setAdminMsgBody(e.target.value)}
                placeholder="Write direct admin message..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
              <button
                type="submit"
                disabled={sendingAdminMsg || !adminMsgUid}
                className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 disabled:opacity-40"
              >
                {sendingAdminMsg ? 'Dispatching...' : 'Send Admin Direct Message'}
              </button>
            </form>
          </div>

          {/* All Platform Direct Messages Audit Log */}
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs">
            <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
              <MessageSquare className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Platform Direct Messages Audit Log ({directMessages.length})
            </h2>
            {directMessages.length === 0 ? (
              <p className="text-stone-500">No direct messages sent across the platform yet.</p>
            ) : (
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-start">
                  <thead>
                    <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500">
                      <th className="py-2 pe-3 font-medium">Date</th>
                      <th className="py-2 pe-3 font-medium">Sender → Recipient</th>
                      <th className="py-2 pe-3 font-medium">Subject &amp; Message</th>
                      <th className="py-2 text-end font-medium">Read</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
                    {directMessages
                      .filter((m) => {
                        const q = oversightSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          m.sender_uid.toLowerCase().includes(q) ||
                          m.recipient_uid.toLowerCase().includes(q) ||
                          m.subject.toLowerCase().includes(q) ||
                          m.body.toLowerCase().includes(q)
                        );
                      })
                      .map((m) => (
                        <tr key={m.id}>
                          <td className="py-2.5 pe-3 font-mono-tabular whitespace-nowrap text-stone-500">
                            {m.created_at.slice(0, 16).replace('T', ' ')}
                          </td>
                          <td className="py-2.5 pe-3 font-mono-tabular whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setInspectedUid(m.sender_uid)}
                              className="notranslate text-[#B88B1E] dark:text-[#D4AF37] hover:underline font-semibold"
                            >
                              {m.sender_uid}
                            </button>{' '}
                            →{' '}
                            <button
                              type="button"
                              onClick={() => setInspectedUid(m.recipient_uid)}
                              className="notranslate text-[#B88B1E] dark:text-[#D4AF37] hover:underline font-semibold"
                            >
                              {m.recipient_uid}
                            </button>
                          </td>
                          <td className="py-2.5 pe-3">
                            <p className="font-semibold text-stone-900 dark:text-stone-100">{m.subject}</p>
                            <p className="text-stone-600 dark:text-stone-300">{m.body}</p>
                          </td>
                          <td className="py-2.5 text-end font-mono-tabular">
                            {m.read ? 'Read' : 'Unread'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {adminTab === 'guide' && <AdminGuideCard onJumpToTab={(t) => setAdminTab(t)} />}
    </div>
  );
};
