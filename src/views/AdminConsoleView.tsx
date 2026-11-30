import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Award,
  BookOpen,
  Camera,
  CheckCircle2,
  Coins,
  Database,
  ExternalLink,
  Gavel,
  HeartHandshake,
  Lock,
  Mail,
  MessageSquare,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Video,
  XCircle,
} from 'lucide-react';
import { ROOT_ADMIN_EMAIL, useAlirada } from '../context/AliradaContext';
import { computeAllRecognitionFraudAlerts } from '../lib/ledgerMath';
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
    adminDelegates,
    myDelegatedTasks,
    mockDataCleared,
    mockRecordCount,
    profiles,
    pictureLogs,
    recognitionVotes,
    userReports,
    directMessages,
    systemConfig,
    updateSystemConfig,
    applyAdminDiscipline,
    sendVideoCallInvite,
    recordVideoVerification,
    runDailyMicroFeeCycle,
    approveCharityGrant,
    archiveCurrentCycle,
    submitUserReport,
    resolveUserReport,
    grantAdminDelegation,
    revokeAdminDelegation,
    deleteMockData,
    sendDirectMessage,
    setInspectedUid,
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
    profiles.find((p) => p.entity_type === 'Charity / Vulnerable Entity')?.id || profiles[0]?.id || ''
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

  const recognitionFraudAlerts = useMemo(
    () => computeAllRecognitionFraudAlerts(recognitionVotes),
    [recognitionVotes]
  );

  const openFraudCount = useMemo(() => {
    const openReports = userReports.filter((r) => r.status === 'Open').length;
    const lowUnique = recognitionFraudAlerts.filter((a) => a.uniquenessPct < 50).length;
    const unverifiedPics = profiles.filter((p) => p.image_verified_status !== 'Verified').length;
    return openReports + lowUnique + unverifiedPics;
  }, [userReports, recognitionFraudAlerts, profiles]);

  // Keep local form fields synchronized with Firestore snapshots & profile updates
  useEffect(() => {
    setFloor(systemConfig.negative_points_floor);
    setWarnHrs(systemConfig.daily_warn_hours);
    setMaxHrs(systemConfig.daily_max_hours);
    setMicroFee(systemConfig.daily_micro_fee);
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
        profiles.find((p) => p.entity_type === 'Charity / Vulnerable Entity')?.id || profiles[0].id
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
    await updateSystemConfig({
      negative_points_floor: Number(floor),
      daily_warn_hours: Number(warnHrs),
      daily_max_hours: Number(maxHrs),
      daily_micro_fee: Number(microFee),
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
              Run Daily Micro-Fee ({systemConfig.total_micro_fees_collected} pts total)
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
                  placeholder="Penalty pts"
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
          <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
            <HeartHandshake className="w-4 h-4 text-emerald-600" />
            Charity Evidence Approval & Grants
          </h2>
          {profiles.length === 0 ? (
            <p className="text-stone-500">No verified member profiles loaded yet.</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3">
                <select
                  value={charityId}
                  onChange={(e) => setCharityId(e.target.value)}
                  className="col-span-2 px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.universal_id} — {p.full_name} ({p.entity_type})
                    </option>
                  ))}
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
                  Approve Evidence & Disburse Grant
                </button>
              </div>
            </>
          )}
        </div>
      </div>

          {/* Collected Platform Fees Pool Batch Transfer (Single / Multi Account · % or Points · Save Templates) */}
          <AdminFeePoolTransferCard />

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
                                    'PENALTY (-25 pts)'
                                  );
                                }}
                                className="px-2.5 py-1 rounded border border-amber-400/60 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 font-medium"
                              >
                                Penalty 25 pts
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
