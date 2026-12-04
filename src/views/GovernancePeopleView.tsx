import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Lock, Mail, MessageSquare, Plus, Search, Send, Shield, User, Users, Vote } from 'lucide-react';
import { SEED_IDS, useAlirada } from '../context/AliradaContext';
import { getPendingRecognitionUids } from '../lib/ledgerMath';
import { LegacyBeneficiary } from '../types/alirada';
import { UserAvatar } from '../components/UserAvatar';

export const GovernancePeopleView: React.FC = () => {
  const {
    firebaseUser,
    isLiveFirestore,
    isAdmin,
    currentProfile,
    profiles,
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
    saveGovernanceDelegate,
    voteForCeo,
    saveLegacyProtocol,
    setInspectedUid,
  } = useAlirada();

  const [subTab, setSubTab] = useState<'people' | 'messages' | 'governance' | 'legacy'>('people');
  const [search, setSearch] = useState('');
  const [lookupUid, setLookupUid] = useState('');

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
                  const m = metricsMap[p.universal_id];
                  const contactVisible = canViewContact(p);
                  const messageAllowed = canMessageUser(p);
                  const cVis = p.contact_visibility || 'hidden';
                  const mVis = p.messaging_visibility || 'hidden';
                  return (
                    <tr key={p.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/40">
                      <td className="py-3 pr-3">
                        <UserAvatar universalId={p.universal_id} showName showUid />
                      </td>
                      <td className="py-3 pr-3 text-stone-600 dark:text-stone-300">{p.entity_type}</td>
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
    </div>
  );
};
