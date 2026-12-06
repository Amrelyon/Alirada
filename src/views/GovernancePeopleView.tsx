import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  HeartHandshake,
  Lock,
  Mail,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Send,
  Shield,
  ShieldAlert,
  User,
  UserPlus,
  Users,
  Video,
  Vote,
  X,
} from 'lucide-react';
import { SEED_IDS, useAlirada } from '../context/AliradaContext';
import {
  getPendingRecognitionUids,
  isCeoOrOwnerOfProjectOrEntity,
  isControllerOfProjectOrEntity,
} from '../lib/ledgerMath';
import { sanitizeExternalLink } from '../lib/mediaUtils';
import { CooperativeEntity, CooperativeEntityType, LegacyBeneficiary } from '../types/alirada';
import { UserAvatar } from '../components/UserAvatar';

export const GovernancePeopleView: React.FC = () => {
  const {
    firebaseUser,
    isLiveFirestore,
    isAdmin,
    currentProfile,
    profiles,
    entities,
    projects,
    authMetricsMap,
    metricsMap,
    serviceLogs,
    deductionLogs,
    orders,
    transactionRefs,
    batchPayments,
    pointExchanges,
    recognitionVotes,
    governanceDelegates,
    directMessages,
    canViewContact,
    canMessageUser,
    sendDirectMessage,
    markDirectMessageRead,
    createEntity,
    updateEntity,
    addEntityDelegate,
    removeEntityDelegate,
    voteEntityCeo,
    triggerEntityAbsentSuccession,
    saveGovernanceDelegate,
    voteForCeo,
    saveLegacyProtocol,
    setInspectedUid,
    setActiveSection,
  } = useAlirada();

  const [subTab, setSubTab] = useState<'people' | 'entities' | 'messages' | 'governance' | 'legacy'>('people');
  const [search, setSearch] = useState('');
  const [lookupUid, setLookupUid] = useState('');

  // Cooperative Entity Form State
  const [entType, setEntType] = useState<CooperativeEntityType>('Organization');
  const [entName, setEntName] = useState('');
  const [entRegNum, setEntRegNum] = useState('');
  const [entMission, setEntMission] = useState('');
  const [entCountry, setEntCountry] = useState(currentProfile.country || '');
  const [entCity, setEntCity] = useState(currentProfile.city || '');
  const [entDistrict, setEntDistrict] = useState('');
  const [entEvidence, setEntEvidence] = useState('');
  const [entMapsLink, setEntMapsLink] = useState('');
  const [entContact, setEntContact] = useState('');
  const [entAbsentDays, setEntAbsentDays] = useState(180);
  const [entSuccessorUid, setEntSuccessorUid] = useState('');
  const [entSuccessorEmail, setEntSuccessorEmail] = useState('');
  const [savingEntity, setSavingEntity] = useState(false);

  // Edit Cooperative Entity Modal State (CEO or Owner/Founder/Admin only)
  const [editingEntity, setEditingEntity] = useState<CooperativeEntity | null>(null);
  const [editEntType, setEditEntType] = useState<CooperativeEntityType>('Organization');
  const [editEntName, setEditEntName] = useState('');
  const [editEntRegNum, setEditEntRegNum] = useState('');
  const [editEntMission, setEditEntMission] = useState('');
  const [editEntCountry, setEditEntCountry] = useState('');
  const [editEntCity, setEditEntCity] = useState('');
  const [editEntDistrict, setEditEntDistrict] = useState('');
  const [editEntLocation, setEditEntLocation] = useState('');
  const [editEntEvidence, setEditEntEvidence] = useState('');
  const [editEntMapsLink, setEditEntMapsLink] = useState('');
  const [editEntContact, setEditEntContact] = useState('');
  const [editEntAbsentDays, setEditEntAbsentDays] = useState(180);
  const [editEntSuccessorUid, setEditEntSuccessorUid] = useState('');
  const [editEntSuccessorEmail, setEditEntSuccessorEmail] = useState('');
  const [updatingEntity, setUpdatingEntity] = useState(false);

  const openEditEntityModal = (ent: CooperativeEntity) => {
    setEditingEntity(ent);
    setEditEntType(ent.entity_type);
    setEditEntName(ent.name);
    setEditEntRegNum(ent.registration_number || '');
    setEditEntMission(ent.mission_summary);
    setEditEntCountry(ent.country || '');
    setEditEntCity(ent.city || '');
    setEditEntDistrict(ent.district || '');
    setEditEntLocation(ent.location || '');
    setEditEntEvidence(ent.evidence_link || '');
    setEditEntMapsLink(ent.google_map_link || '');
    setEditEntContact(ent.contact_info || '');
    setEditEntAbsentDays(ent.absent_period_days || 180);
    setEditEntSuccessorUid(ent.successor_uid || '');
    setEditEntSuccessorEmail(ent.successor_email || '');
  };

  const handleSaveEntityEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntity || updatingEntity) return;
    setUpdatingEntity(true);
    try {
      const ok = await updateEntity(editingEntity.id, {
        entity_type: editEntType,
        registration_number: editEntRegNum,
        name: editEntName,
        mission_summary: editEntMission,
        evidence_link: editEntEvidence,
        country: editEntCountry,
        city: editEntCity,
        district: editEntDistrict,
        location: editEntLocation,
        google_map_link: editEntMapsLink,
        contact_info: editEntContact,
        absent_period_days: Number(editEntAbsentDays),
        successor_uid: editEntSuccessorUid,
        successor_email: editEntSuccessorEmail,
      });
      if (ok) {
        setEditingEntity(null);
      }
    } finally {
      setUpdatingEntity(false);
    }
  };

  // Per-Entity Delegate Add Drafts
  const [delegateDrafts, setDelegateDrafts] = useState<
    Record<string, { uid: string; email: string; role: string }>
  >({});

  // Direct Messaging State
  const [msgRecipientUid, setMsgRecipientUid] = useState('');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const defaultPeerUid = useMemo(
    () => profiles.find((p) => p.universal_id !== currentProfile.universal_id)?.universal_id || '',
    [profiles, currentProfile.universal_id]
  );

  // Governance Delegation Form
  const [govScope, setGovScope] = useState<'INSTITUTIONAL' | 'PLATFORM'>('INSTITUTIONAL');
  const [govEntity, setGovEntity] = useState(currentProfile.full_name);
  const [govDelegateEmail, setGovDelegateEmail] = useState('');
  const [govDelegateUid, setGovDelegateUid] = useState(defaultPeerUid);
  const [govTasks, setGovTasks] = useState('Approve Orders, Audit Service Logs');
  const [govSuccessor, setGovSuccessor] = useState('');
  const [govAbsentDays, setGovAbsentDays] = useState(180);

  // Legacy Protocol Form
  const [absentDays, setAbsentDays] = useState(currentProfile.absent_period_days || 365);
  const [successorEmail, setSuccessorEmail] = useState(currentProfile.successor_email || '');
  const [beneficiaries, setBeneficiaries] = useState<LegacyBeneficiary[]>(
    currentProfile.legacy_beneficiaries && currentProfile.legacy_beneficiaries.length > 0
      ? currentProfile.legacy_beneficiaries
      : []
  );

  useEffect(() => {
    if (!govDelegateUid && defaultPeerUid) {
      setGovDelegateUid(defaultPeerUid);
    }
  }, [govDelegateUid, defaultPeerUid]);

  useEffect(() => {
    setAbsentDays(currentProfile.absent_period_days || 365);
    setSuccessorEmail(currentProfile.successor_email || '');
    if (currentProfile.legacy_beneficiaries && currentProfile.legacy_beneficiaries.length > 0) {
      setBeneficiaries(currentProfile.legacy_beneficiaries);
    }
  }, [
    currentProfile.uid,
    currentProfile.absent_period_days,
    currentProfile.successor_email,
    currentProfile.legacy_beneficiaries,
  ]);

  const filteredProfiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        p.universal_id.toLowerCase().includes(q) ||
        p.entity_type.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q)
    );
  }, [profiles, search]);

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

  const handleSaveGov = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveGovernanceDelegate({
      scope: govScope,
      entity_name: govEntity,
      delegate_email: govDelegateEmail,
      delegate_uid: govDelegateUid,
      delegated_tasks: govTasks
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      successor_email: govSuccessor,
      absent_period_days: Number(govAbsentDays),
    });
  };

  const handleSaveLegacy = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveLegacyProtocol(Number(absentDays), successorEmail, beneficiaries);
  };

  const myMessages = useMemo(() => {
    const myUid = currentProfile.universal_id.toUpperCase();
    return directMessages.filter(
      (m) =>
        m.sender_uid.toUpperCase() === myUid ||
        m.recipient_uid.toUpperCase() === myUid ||
        isAdmin
    );
  }, [directMessages, currentProfile.universal_id, isAdmin]);

  const unreadInboxCount = useMemo(() => {
    const myUid = currentProfile.universal_id.toUpperCase();
    return directMessages.filter(
      (m) => m.recipient_uid.toUpperCase() === myUid && !m.read
    ).length;
  }, [directMessages, currentProfile.universal_id]);

  const selectedMsgRecipientProfile = useMemo(() => {
    const clean = msgRecipientUid.trim().toUpperCase();
    return profiles.find((p) => p.universal_id.toUpperCase() === clean);
  }, [profiles, msgRecipientUid]);

  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingMsg || !msgRecipientUid.trim() || !msgBody.trim()) return;
    setSendingMsg(true);
    try {
      const ok = await sendDirectMessage(
        msgRecipientUid.trim().toUpperCase(),
        msgSubject.trim() || 'Direct Message',
        msgBody.trim()
      );
      if (ok) {
        setMsgSubject('');
        setMsgBody('');
      }
    } finally {
      setSendingMsg(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-cinzel text-2xl font-bold text-stone-900 dark:text-stone-100">
            People Ledger & Governance
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Click any member avatar to inspect ledger stats, contact privacy, messaging, recognition audit, and legacy rules
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-lg self-start">
          {(
            [
              ['people', `People Ledger (${profiles.length})`],
              ['entities', `Entities (${entities.length})`],
              ['messages', `Direct Messages${unreadInboxCount > 0 ? ` (${unreadInboxCount})` : ''}`],
              ['governance', 'Delegation & CEO Voting'],
              ['legacy', 'Legacy & Absent Protocol'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSubTab(k)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === k
                  ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                  : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'people' && (
        <div className="space-y-4">
          {pendingRecognitions.length > 0 && (
            <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                  Recognize Your Dealing Counterparties ({pendingRecognitions.length} pending)
                </p>
                <span className="text-[11px] text-amber-800 dark:text-amber-300">
                  Required at least once per counterparty · Changeable anytime afterward
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {pendingRecognitions.map((uid) => (
                  <button
                    key={uid}
                    type="button"
                    onClick={() => setInspectedUid(uid)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#12151B] border border-amber-400/60 text-stone-900 dark:text-stone-100 hover:border-[#B88B1E] dark:hover:border-[#D4AF37] font-mono-tabular font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>{uid}</span>
                    <span className="text-[10px] font-sans text-[#B88B1E] dark:text-[#D4AF37]">
                      Inspect &amp; Recognize
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

        <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <h2 className="text-base font-semibold flex items-center gap-2 text-stone-900 dark:text-stone-100">
              <Users className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Cooperative Directory
            </h2>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = lookupUid.trim().toUpperCase();
                  if (clean) setInspectedUid(clean);
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={lookupUid}
                  onChange={(e) => setLookupUid(e.target.value)}
                  placeholder="Lookup UID (e.g. UID-2)"
                  className="w-36 px-2.5 py-2 text-xs font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
                <button
                  type="submit"
                  disabled={!lookupUid.trim()}
                  className="px-2.5 py-2 text-xs font-medium rounded-lg border border-stone-300 dark:border-stone-700 hover:border-[#B88B1E] dark:hover:border-[#D4AF37] disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <User className="w-3.5 h-3.5" />
                  View Profile
                </button>
              </form>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-stone-400 absolute start-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search UID, name, entity, country..."
                  className="w-full ps-9 pe-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400">
                  <th className="py-2 pr-3 font-medium">Member</th>
                  <th className="py-2 pr-3 font-medium">Entity Type</th>
                  <th className="py-2 pr-3 font-medium">Tier</th>
                  <th className="py-2 pr-3 font-medium">Contact &amp; Messaging</th>
                  <th className="py-2 pr-3 text-right font-medium">Hours</th>
                  <th className="py-2 pr-3 text-right font-medium">Avg Hardship</th>
                  <th className="py-2 pr-3 text-right font-medium">Recognition</th>
                  <th className="py-2 pr-3 text-right font-medium">Earned</th>
                  <th className="py-2 pr-3 text-right font-medium">Deducted</th>
                  <th className="py-2 pr-3 text-right font-medium">Balance</th>
                  <th className="py-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
                {filteredProfiles.map((p) => {
                  const m = (p.uid ? authMetricsMap[p.uid] : undefined) ?? metricsMap[p.universal_id];
                  const contactVisible = canViewContact(p);
                  const messageAllowed = canMessageUser(p);
                  const cVis = p.contact_visibility || 'hidden';
                  const mVis = p.messaging_visibility || 'hidden';
                  return (
                    <tr key={p.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/40">
                      <td className="py-3 pr-3">
                        <UserAvatar universalId={p.universal_id} showName showUid />
                      </td>
                      <td className="py-3 pr-3 text-stone-600 dark:text-stone-300 space-y-0.5">
                        <span className="block">Individual</span>
                        {(p.charity_grant_config?.enabled || p.charity_requested) && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <HeartHandshake className="w-3 h-3" />
                            {p.charity_grant_config?.enabled ? 'Charity Aid Active' : 'Charity Pending'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-[#B88B1E] dark:text-[#D4AF37] font-medium">
                        {m?.service_tier || 'Initiate'}
                      </td>
                      <td className="py-3 pr-3 space-y-0.5">
                        {contactVisible && p.contact_info ? (
                          <span className="block text-stone-800 dark:text-stone-200 max-w-[180px] truncate" title={p.contact_info}>
                            {p.contact_info}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-stone-400">
                            <Lock className="w-3 h-3" /> Contact: {cVis}
                          </span>
                        )}
                        <div className="flex items-center gap-2 text-[10px] text-stone-500">
                          <span>Msg: {mVis}</span>
                          {messageAllowed && p.universal_id !== currentProfile.universal_id && (
                            <button
                              type="button"
                              onClick={() => {
                                setMsgRecipientUid(p.universal_id);
                                setSubTab('messages');
                              }}
                              className="text-[#B88B1E] dark:text-[#D4AF37] hover:underline font-medium"
                            >
                              Message
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-right font-mono-tabular">{m?.hours_served ?? 0}h</td>
                      <td className="py-3 pr-3 text-right font-mono-tabular">{m?.average_hardship ?? 0}</td>
                      <td className="py-3 pr-3 text-right font-mono-tabular">
                        +{m?.upward_votes ?? 0} / -{m?.compensate_votes ?? 0}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono-tabular text-emerald-700 dark:text-emerald-400">
                        +{m?.total_earned ?? 0}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono-tabular text-rose-700 dark:text-rose-400">
                        -{m?.total_deductions ?? 0}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                        {m?.balance ?? 0} KRM
                      </td>
                      <td className="py-3 text-right">{p.user_status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        </div>
      )}

      {subTab === 'entities' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingEntity) return;
              setSavingEntity(true);
              try {
                const created = await createEntity({
                  entity_type: entType,
                  name: entName,
                  registration_number: entRegNum,
                  mission_summary: entMission,
                  country: entCountry,
                  city: entCity,
                  district: entDistrict,
                  evidence_link: entEvidence,
                  google_map_link: entMapsLink,
                  contact_info: entContact,
                  absent_period_days: Number(entAbsentDays),
                  successor_uid: entSuccessorUid,
                  successor_email: entSuccessorEmail,
                });
                if (created) {
                  setEntName('');
                  setEntRegNum('');
                  setEntMission('');
                  setEntEvidence('');
                  setEntMapsLink('');
                  setEntContact('');
                  setEntSuccessorUid('');
                  setEntSuccessorEmail('');
                }
              } finally {
                setSavingEntity(false);
              }
            }}
            className="lg:col-span-5 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-3.5 text-xs self-start"
          >
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Register Cooperative Entity
            </h2>
            <p className="text-stone-500 dark:text-stone-400 leading-relaxed">
              Individual UIDs cannot hold standalone projects. Register a <strong className="text-stone-800 dark:text-stone-200">Family, Organization, or Governmental</strong> Entity with recognition details &amp; verifiable evidence (<code className="font-mono">https://</code>) to launch projects and marketplace listings.
            </p>
            <div className="p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
              <strong className="inline-flex items-center gap-1"><ShieldAlert className="w-3.5 h-3.5" /> Anti-Self-Payout Rule:</strong> An Entity cannot issue rewards, salaries, service points, or payments to its CEO, Owner, Founder, or controlling UID unless they result from a verified transaction involving another UID through one of the Entity&apos;s listings.
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Entity Type *</label>
                <select
                  value={entType}
                  onChange={(e) => setEntType(e.target.value as CooperativeEntityType)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  <option value="Family">Family</option>
                  <option value="Organization">Organization</option>
                  <option value="Governmental">Governmental</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Registration / Charter #</label>
                <input
                  type="text"
                  value={entRegNum}
                  onChange={(e) => setEntRegNum(e.target.value)}
                  placeholder="Optional registry ID"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium mb-1">Official Entity Name *</label>
              <input
                type="text"
                required
                value={entName}
                onChange={(e) => setEntName(e.target.value)}
                placeholder="e.g. Helios Solar Guild or Al-Mansour Family"
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Mission &amp; Recognition Summary *</label>
              <textarea
                rows={3}
                required
                value={entMission}
                onChange={(e) => setEntMission(e.target.value)}
                placeholder="Describe mandate, governance charter, and recognition scope..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Recognition Evidence Link (https://) *</label>
              <input
                type="url"
                required
                value={entEvidence}
                onChange={(e) => setEntEvidence(e.target.value)}
                placeholder="https://registry.example.org/charter.pdf"
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-medium mb-1">Country *</label>
                <input
                  type="text"
                  required
                  value={entCountry}
                  onChange={(e) => setEntCountry(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">City *</label>
                <input
                  type="text"
                  required
                  value={entCity}
                  onChange={(e) => setEntCity(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">District</label>
                <input
                  type="text"
                  value={entDistrict}
                  onChange={(e) => setEntDistrict(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Absent Succession Days (30–3650)</label>
                <input
                  type="number"
                  min={30}
                  max={3650}
                  value={entAbsentDays}
                  onChange={(e) => setEntAbsentDays(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Successor UID (Optional)</label>
                <input
                  type="text"
                  value={entSuccessorUid}
                  onChange={(e) => setEntSuccessorUid(e.target.value)}
                  placeholder="UID-..."
                  className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="email"
                value={entSuccessorEmail}
                onChange={(e) => setEntSuccessorEmail(e.target.value)}
                placeholder="Successor Email (optional)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
              <input
                type="text"
                value={entContact}
                onChange={(e) => setEntContact(e.target.value)}
                placeholder="Entity Contact (optional)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
            <button
              type="submit"
              disabled={savingEntity}
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 disabled:opacity-50"
            >
              {savingEntity ? 'Registering Entity...' : 'Register Entity & Submit for Verification'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {entities.map((ent) => {
              const isController = isControllerOfProjectOrEntity(currentProfile, undefined, ent);
              const isEntityCeoOrOwner = isCeoOrOwnerOfProjectOrEntity(currentProfile, undefined, ent);
              const evidenceHref = sanitizeExternalLink(ent.evidence_link);
              const roomHref = sanitizeExternalLink(ent.video_call_room_url);
              const linkedProjectsCount = projects.filter((p) => p.entity_id === ent.id).length;
              const lastActiveMs = new Date(ent.last_ceo_active_at || ent.created_at).getTime();
              const daysElapsed = Math.max(0, Math.floor((Date.now() - lastActiveMs) / (1000 * 60 * 60 * 24)));
              const draft = delegateDrafts[ent.id] || { uid: '', email: '', role: 'Delegate' };

              return (
                <div
                  key={ent.id}
                  className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-3.5 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-tabular text-[11px] font-semibold text-[#B88B1E] dark:text-[#D4AF37]">
                          {ent.entity_code}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-800 font-medium text-stone-700 dark:text-stone-200">
                          {ent.entity_type}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-semibold ${
                            ent.verification_status === 'Verified'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                              : ent.verification_status === 'Flagged'
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {ent.verification_status}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
                        {ent.name}
                      </h3>
                      <p className="text-stone-500 dark:text-stone-400">
                        {[ent.district, ent.city, ent.country].filter(Boolean).join(', ')}
                        {ent.registration_number ? ` · Reg #${ent.registration_number}` : ''} · {linkedProjectsCount} Project(s)
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {evidenceHref && (
                        <a
                          href={evidenceHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 hover:border-[#B88B1E] inline-flex items-center gap-1 font-medium"
                        >
                          Evidence Charter <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {(isEntityCeoOrOwner || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => openEditEntityModal(ent)}
                          className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 hover:border-[#B88B1E] dark:hover:border-[#D4AF37] text-stone-800 dark:text-stone-100 inline-flex items-center gap-1 font-medium"
                        >
                          <Pencil className="w-3 h-3" /> Edit Entity
                        </button>
                      )}
                      {(isController || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => setActiveSection('projects')}
                          className="px-3 py-1.5 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold"
                        >
                          Launch Project →
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-stone-700 dark:text-stone-300 leading-relaxed">
                    {ent.mission_summary}
                  </p>

                  {(isController || isAdmin) && roomHref && (
                    <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-400/40 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-medium">
                        <Video className="w-3.5 h-3.5" />
                        Admin Video Call Inspection Invited
                      </span>
                      <a
                        href={roomHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                      >
                        Join Video Call <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800">
                    <div>
                      <span className="text-stone-500 block">Founder / Creator</span>
                      <button
                        type="button"
                        onClick={() => setInspectedUid(ent.founder_uid)}
                        className="font-mono-tabular font-semibold text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                      >
                        {ent.founder_uid}
                      </button>
                    </div>
                    <div>
                      <span className="text-stone-500 block">Active Elected CEO</span>
                      <button
                        type="button"
                        onClick={() => setInspectedUid(ent.ceo_uid)}
                        className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100 hover:underline"
                      >
                        {ent.ceo_uid}
                      </button>
                    </div>
                    <div>
                      <span className="text-stone-500 block">Absent Transfer</span>
                      <span className="font-mono-tabular text-stone-700 dark:text-stone-200">
                        {daysElapsed} / {ent.absent_period_days}d · Successor {ent.successor_uid || ent.successor_email || '—'}
                      </span>
                    </div>
                  </div>

                  {/* Delegates & Controlling UIDs */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-semibold text-stone-800 dark:text-stone-200">
                        Controlling UIDs ({ent.controlling_uids.join(', ')})
                      </span>
                      {ent.delegates.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {ent.delegates.map((d) => (
                            <span
                              key={d.uid}
                              className="px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-800 inline-flex items-center gap-1.5"
                            >
                              <button
                                type="button"
                                onClick={() => setInspectedUid(d.uid)}
                                className="font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                              >
                                {d.uid}
                              </button>
                              <span className="text-stone-500">({d.role})</span>
                              {(isController || isAdmin) && d.uid !== ent.ceo_uid && d.uid !== ent.founder_uid && (
                                <button
                                  type="button"
                                  onClick={() => removeEntityDelegate(ent.id, d.uid)}
                                  className="text-rose-600 hover:underline font-bold"
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {(isController || isAdmin) && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const ok = await addEntityDelegate(
                            ent.id,
                            draft.uid,
                            draft.email,
                            draft.role
                          );
                          if (ok) {
                            setDelegateDrafts((prev) => ({
                              ...prev,
                              [ent.id]: { uid: '', email: '', role: 'Delegate' },
                            }));
                          }
                        }}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1"
                      >
                        <input
                          type="text"
                          value={draft.uid}
                          onChange={(e) =>
                            setDelegateDrafts((prev) => ({
                              ...prev,
                              [ent.id]: { ...draft, uid: e.target.value },
                            }))
                          }
                          placeholder="Delegate UID (e.g. UID-5)"
                          className="sm:col-span-3 px-2.5 py-1.5 font-mono-tabular rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        />
                        <input
                          type="email"
                          value={draft.email}
                          onChange={(e) =>
                            setDelegateDrafts((prev) => ({
                              ...prev,
                              [ent.id]: { ...draft, email: e.target.value },
                            }))
                          }
                          placeholder="Email (optional)"
                          className="sm:col-span-4 px-2.5 py-1.5 rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        />
                        <input
                          type="text"
                          value={draft.role}
                          onChange={(e) =>
                            setDelegateDrafts((prev) => ({
                              ...prev,
                              [ent.id]: { ...draft, role: e.target.value },
                            }))
                          }
                          placeholder="Role"
                          className="sm:col-span-3 px-2.5 py-1.5 rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        />
                        <button
                          type="submit"
                          className="sm:col-span-2 px-2.5 py-1.5 rounded bg-stone-800 dark:bg-stone-200 text-white dark:text-stone-900 font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <UserPlus className="w-3 h-3" /> Add
                        </button>
                      </form>
                    )}
                  </div>

                  {/* Changeable CEO Vote & Absent-Period Transfer */}
                  <div className="pt-2 border-t border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-[11px] font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37]">
                      CEO Ballots ({ent.ceo_votes.length}): {ent.ceo_votes.join(', ') || 'None yet'}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) voteEntityCeo(ent.id, e.target.value);
                        }}
                        className="px-2.5 py-1 rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                      >
                        <option value="">Vote / Change CEO...</option>
                        {profiles.map((p) => (
                          <option key={p.id} value={p.universal_id}>
                            Vote {p.universal_id} ({p.full_name})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => triggerEntityAbsentSuccession(ent.id)}
                        className="px-2.5 py-1 rounded border border-amber-400/60 text-amber-800 dark:text-amber-300 hover:bg-amber-500/10 inline-flex items-center gap-1"
                      >
                        <Clock className="w-3 h-3" /> Absent Transfer
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'messages' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSendDirectMessage}
            className="lg:col-span-5 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs"
          >
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Send Privacy-Verified Direct Message
            </h2>
            <p className="text-stone-500 dark:text-stone-400 leading-relaxed">
              Every member chooses whether their Contact Details and Direct Messaging are <strong className="text-stone-800 dark:text-stone-200">Hidden</strong>, <strong className="text-stone-800 dark:text-stone-200">Recognizers Only</strong>, or <strong className="text-stone-800 dark:text-stone-200">Public</strong>. Platform Administrators always retain full read &amp; messaging access for safety oversight.
            </p>
            <div>
              <label className="block font-medium mb-1">Recipient UID</label>
              <select
                value={msgRecipientUid}
                onChange={(e) => setMsgRecipientUid(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              >
                <option value="">Select member UID...</option>
                {profiles
                  .filter((p) => p.universal_id !== currentProfile.universal_id)
                  .map((p) => {
                    const allowed = canMessageUser(p);
                    const vis = p.messaging_visibility || 'hidden';
                    return (
                      <option key={p.id} value={p.universal_id} disabled={!allowed}>
                        {p.universal_id} — {p.full_name} (Msg: {vis}{!allowed ? ' · Blocked' : ''})
                      </option>
                    );
                  })}
              </select>
              {selectedMsgRecipientProfile && (
                <p className="mt-1 text-[11px] text-stone-500">
                  Messaging Policy: <strong className="uppercase">{selectedMsgRecipientProfile.messaging_visibility || 'hidden'}</strong>
                  {canMessageUser(selectedMsgRecipientProfile)
                    ? isAdmin && (selectedMsgRecipientProfile.messaging_visibility || 'hidden') === 'hidden'
                      ? ' · Permitted via Admin Oversight'
                      : ' · Permitted'
                    : ' · Restricted by member privacy setting'}
                </p>
              )}
            </div>
            <div>
              <label className="block font-medium mb-1">Subject</label>
              <input
                type="text"
                value={msgSubject}
                onChange={(e) => setMsgSubject(e.target.value)}
                placeholder="Order inquiry, service coordination..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Message</label>
              <textarea
                rows={4}
                required
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Write a direct message..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
            <button
              type="submit"
              disabled={
                sendingMsg ||
                !msgRecipientUid ||
                (selectedMsgRecipientProfile ? !canMessageUser(selectedMsgRecipientProfile) : false)
              }
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              {sendingMsg ? 'Sending...' : 'Send Direct Message'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                Direct Message Threads ({myMessages.length})
              </h2>
              {isAdmin && (
                <span className="text-[11px] font-medium text-[#B88B1E] dark:text-[#D4AF37]">
                  Admin Full Oversight View Active
                </span>
              )}
            </div>
            {myMessages.length === 0 ? (
              <p className="text-xs text-stone-500">
                No direct messages yet. Respecting member Contact &amp; Messaging visibility settings.
              </p>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-stone-800/70 text-xs max-h-[540px] overflow-y-auto">
                {myMessages.map((msg) => {
                  const isRecipient =
                    msg.recipient_uid.toUpperCase() === currentProfile.universal_id.toUpperCase();
                  return (
                    <div key={msg.id} className="py-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 font-mono-tabular">
                          <button
                            type="button"
                            onClick={() => setInspectedUid(msg.sender_uid)}
                            className="notranslate text-[#B88B1E] dark:text-[#D4AF37] font-semibold hover:underline"
                          >
                            {msg.sender_uid}
                          </button>
                          <span className="text-stone-400">→</span>
                          <button
                            type="button"
                            onClick={() => setInspectedUid(msg.recipient_uid)}
                            className="notranslate text-[#B88B1E] dark:text-[#D4AF37] font-semibold hover:underline"
                          >
                            {msg.recipient_uid}
                          </button>
                          <span className="text-stone-500">
                            · {msg.created_at.slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {isRecipient && !msg.read ? (
                            <button
                              type="button"
                              onClick={() => markDirectMessageRead(msg.id)}
                              className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[11px] font-medium inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3 h-3" /> Mark Read
                            </button>
                          ) : (
                            <span className="text-[11px] text-stone-400">
                              {msg.read ? 'Read' : 'Unread'}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const replyTarget = isRecipient ? msg.sender_uid : msg.recipient_uid;
                              setMsgRecipientUid(replyTarget);
                              setMsgSubject(msg.subject.startsWith('Re:') ? msg.subject : `Re: ${msg.subject}`);
                            }}
                            className="text-[11px] text-[#B88B1E] dark:text-[#D4AF37] hover:underline font-medium"
                          >
                            Reply
                          </button>
                        </div>
                      </div>
                      <p className="font-semibold text-stone-900 dark:text-stone-100">{msg.subject}</p>
                      <p className="text-stone-700 dark:text-stone-300 leading-relaxed whitespace-pre-wrap">
                        {msg.body}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'governance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveGov}
            className="lg:col-span-5 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs"
          >
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Configure Institutional / Platform Delegation
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={govScope}
                onChange={(e) => setGovScope(e.target.value as 'INSTITUTIONAL' | 'PLATFORM')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              >
                <option value="INSTITUTIONAL">Institutional</option>
                <option value="PLATFORM">Platform</option>
              </select>
              <input
                type="text"
                required
                placeholder="Entity / Council Name"
                value={govEntity}
                onChange={(e) => setGovEntity(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="email"
                required
                placeholder="Delegate Email"
                value={govDelegateEmail}
                onChange={(e) => setGovDelegateEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
              <input
                type="text"
                placeholder="Delegate UID (UID-2)"
                value={govDelegateUid}
                onChange={(e) => setGovDelegateUid(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
            <input
              type="text"
              placeholder="Delegated Tasks (comma-separated)"
              value={govTasks}
              onChange={(e) => setGovTasks(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="email"
                placeholder="Founder Successor Email"
                value={govSuccessor}
                onChange={(e) => setGovSuccessor(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
              <input
                type="number"
                min={30}
                value={govAbsentDays}
                onChange={(e) => setGovAbsentDays(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950"
            >
              Save Delegation Charter
            </button>
          </form>

          <div className="lg:col-span-7 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Vote className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Active Delegates & Changeable CEO Elections
            </h2>
            <div className="divide-y divide-stone-100 dark:divide-stone-800/70">
              {governanceDelegates.map((g) => (
                <div key={g.id} className="py-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                        {g.entity_name}{' '}
                        <span className="text-xs font-normal text-stone-500">· {g.scope}</span>
                      </p>
                      <p className="text-stone-500 dark:text-stone-400">
                        Principal:{' '}
                        <button
                          type="button"
                          onClick={() => setInspectedUid(g.principal_uid)}
                          className="notranslate font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                        >
                          {g.principal_uid}
                        </button>{' '}
                        · Delegate:{' '}
                        {g.delegate_uid ? (
                          <button
                            type="button"
                            onClick={() => setInspectedUid(g.delegate_uid!)}
                            className="notranslate font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                          >
                            {g.delegate_uid}
                          </button>
                        ) : (
                          g.delegate_email
                        )}{' '}
                        · Successor: {g.successor_email || '—'} ({g.absent_period_days}d)
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        onChange={(e) => {
                          if (e.target.value) voteForCeo(g.id, e.target.value);
                        }}
                        defaultValue=""
                        className="px-2.5 py-1.5 rounded-md border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                      >
                        <option value="">Vote / Change CEO...</option>
                        {profiles.map((p) => (
                          <option key={p.universal_id} value={p.universal_id}>
                            Vote {p.universal_id} ({p.full_name})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <p className="text-stone-600 dark:text-stone-300">
                    Tasks: {g.delegated_tasks.join(' · ')}
                  </p>
                  <p className="font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37]">
                    CEO Votes ({g.ceo_votes.length}): {g.ceo_votes.join(', ') || 'None yet'}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'legacy' && (
        <form
          onSubmit={handleSaveLegacy}
          className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 max-w-2xl space-y-4 text-xs"
        >
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
            Absent-Period Wealth Allocation & Legacy Protocol
          </h2>
          <p className="text-stone-500 dark:text-stone-400">
            Configure your inactivity threshold so prolonged absence triggers automated balance distribution to your designated beneficiaries and successor.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium mb-1">Inactivity Threshold (Days)</label>
              <input
                type="number"
                min={30}
                max={3650}
                required
                value={absentDays}
                onChange={(e) => setAbsentDays(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Successor Email</label>
              <input
                type="email"
                value={successorEmail}
                onChange={(e) => setSuccessorEmail(e.target.value)}
                placeholder="successor@domain.org"
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium">Beneficiaries (Must total 100%)</span>
              <button
                type="button"
                onClick={() =>
                  setBeneficiaries((prev) => [...prev, { uid: '', email: '', percentage: 0 }])
                }
                className="text-[#B88B1E] dark:text-[#D4AF37] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Beneficiary
              </button>
            </div>
            {beneficiaries.map((b, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  placeholder="UID"
                  value={b.uid}
                  onChange={(e) =>
                    setBeneficiaries((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, uid: e.target.value } : row))
                    )
                  }
                  className="col-span-3 px-2.5 py-1.5 font-mono-tabular rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
                <input
                  type="email"
                  placeholder="Email"
                  value={b.email}
                  onChange={(e) =>
                    setBeneficiaries((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, email: e.target.value } : row))
                    )
                  }
                  className="col-span-6 px-2.5 py-1.5 rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={b.percentage}
                  onChange={(e) =>
                    setBeneficiaries((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, percentage: Number(e.target.value) } : row
                      )
                    )
                  }
                  className="col-span-3 px-2.5 py-1.5 font-mono-tabular rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950"
          >
            Save Legacy Protocol
          </button>
        </form>
      )}

      {/* Edit Cooperative Entity Modal (CEO / Founder / Owner / Admin) */}
      {editingEntity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <h3 className="font-cinzel text-lg font-bold text-stone-900 dark:text-stone-100">
                  Edit Entity · {editingEntity.entity_code}
                </h3>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  Editable by Entity CEO ({editingEntity.ceo_uid}) or Founder/Owner ({editingEntity.founder_uid})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingEntity(null)}
                className="p-1 text-stone-500 hover:text-stone-700 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEntityEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Entity Type *</label>
                  <select
                    value={editEntType}
                    onChange={(e) => setEditEntType(e.target.value as CooperativeEntityType)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  >
                    <option value="Family">Family</option>
                    <option value="Organization">Organization</option>
                    <option value="Governmental">Governmental</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Registration / Charter #</label>
                  <input
                    type="text"
                    value={editEntRegNum}
                    onChange={(e) => setEditEntRegNum(e.target.value)}
                    placeholder="Optional registry ID"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Official Entity Name *</label>
                <input
                  type="text"
                  required
                  value={editEntName}
                  onChange={(e) => setEditEntName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Mission &amp; Recognition Summary *</label>
                <textarea
                  rows={3}
                  required
                  value={editEntMission}
                  onChange={(e) => setEditEntMission(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Recognition Evidence Link (https://) *</label>
                <input
                  type="url"
                  required
                  value={editEntEvidence}
                  onChange={(e) => setEditEntEvidence(e.target.value)}
                  placeholder="https://registry.example.org/charter.pdf"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium mb-1">Country *</label>
                  <input
                    type="text"
                    required
                    value={editEntCountry}
                    onChange={(e) => setEditEntCountry(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={editEntCity}
                    onChange={(e) => setEditEntCity(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">District</label>
                  <input
                    type="text"
                    value={editEntDistrict}
                    onChange={(e) => setEditEntDistrict(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Address / Location Notes</label>
                  <input
                    type="text"
                    value={editEntLocation}
                    onChange={(e) => setEditEntLocation(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Google Maps Link</label>
                  <input
                    type="url"
                    value={editEntMapsLink}
                    onChange={(e) => setEditEntMapsLink(e.target.value)}
                    placeholder="https://maps.google.com/..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Absent Succession Days (30–3650)</label>
                  <input
                    type="number"
                    min={30}
                    max={3650}
                    value={editEntAbsentDays}
                    onChange={(e) => setEditEntAbsentDays(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Successor UID</label>
                  <input
                    type="text"
                    value={editEntSuccessorUid}
                    onChange={(e) => setEditEntSuccessorUid(e.target.value)}
                    placeholder="UID-..."
                    className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Successor Email</label>
                  <input
                    type="email"
                    value={editEntSuccessorEmail}
                    onChange={(e) => setEditEntSuccessorEmail(e.target.value)}
                    placeholder="successor@domain.org"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Entity Contact</label>
                  <input
                    type="text"
                    value={editEntContact}
                    onChange={(e) => setEditEntContact(e.target.value)}
                    placeholder="Phone, email, or handle"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingEntity(null)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingEntity}
                  className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 disabled:opacity-50"
                >
                  {updatingEntity ? 'Saving Changes...' : 'Save Entity Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
