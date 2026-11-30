import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldAlert,
  ThumbsUp,
  AlertTriangle,
  MapPin,
  Award,
  Lock,
  Edit3,
  BookOpen,
  MessageSquareReply,
  Activity,
  Camera,
  Video,
  CheckCircle2,
  ExternalLink,
  Mail,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useAlirada } from '../context/AliradaContext';
import { normalizeMediaImageUrl, sanitizeExternalLink } from '../lib/mediaUtils';
import {
  buildUidUnifiedTransactions,
  computeRecognitionIntegrity,
  hasDealtWithUid,
  resolveReceiptNumber,
} from '../lib/ledgerMath';
import { EntityType, VisibilityScope } from '../types/alirada';
import { UserAvatar } from './UserAvatar';
import { LiveCameraCapture } from './LiveCameraCapture';

export const UserInspectorModal: React.FC = () => {
  const {
    firebaseUser,
    inspectedUid,
    setInspectedUid,
    profiles,
    pictureLogs,
    metricsMap,
    serviceLogs,
    deductionLogs,
    orders,
    deliveries,
    investments,
    transactionRefs,
    batchPayments,
    pointExchanges,
    recognitionVotes,
    currentProfile,
    isAdmin,
    castRecognitionVote,
    replyToRecognition,
    updateOwnProfile,
    addCameraProfilePicture,
    confirmServiceLogReceipt,
    canViewContact,
    canMessageUser,
    sendDirectMessage,
    setReportModalTarget,
    setActiveSection,
  } = useAlirada();

  const [direction, setDirection] = useState<'UPWARD' | 'COMPENSATE'>('UPWARD');
  const [comment, setComment] = useState('');
  const [submittingVote, setSubmittingVote] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [editingSelf, setEditingSelf] = useState(false);
  const [showLiveCamera, setShowLiveCamera] = useState(false);
  const [cameraNote, setCameraNote] = useState('');
  const [savingCameraPic, setSavingCameraPic] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const normalizedUid = inspectedUid?.trim().toUpperCase() || '';
  const profile = profiles.find((p) => p.universal_id.toUpperCase() === normalizedUid);
  const [editName, setEditName] = useState('');
  const [editEntity, setEditEntity] = useState<EntityType>('Individual');
  const [editCountry, setEditCountry] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editContact, setEditContact] = useState('');
  const [editContactVisibility, setEditContactVisibility] = useState<VisibilityScope>('hidden');
  const [editMessagingVisibility, setEditMessagingVisibility] = useState<VisibilityScope>('hidden');
  const [dmSubject, setDmSubject] = useState('');
  const [dmBody, setDmBody] = useState('');
  const [sendingDm, setSendingDm] = useState(false);

  const myExistingVote = recognitionVotes.find(
    (v) =>
      v.target_uid.toUpperCase() === normalizedUid &&
      v.recognizer_uid.toUpperCase() === currentProfile.universal_id.toUpperCase()
  );

  useEffect(() => {
    setEditingSelf(false);
    setShowLiveCamera(false);
    setCameraNote('');
    setDmSubject('');
    setDmBody('');
    if (profile) {
      setEditName(profile.full_name || '');
      setEditEntity(profile.entity_type || 'Individual');
      setEditCountry(profile.country || '');
      setEditCity(profile.city || '');
      setEditContact(profile.contact_info || '');
      setEditContactVisibility(profile.contact_visibility || 'hidden');
      setEditMessagingVisibility(profile.messaging_visibility || 'hidden');
    }
    if (myExistingVote) {
      setDirection(myExistingVote.direction);
      setComment(myExistingVote.comment || '');
    } else {
      setDirection('UPWARD');
      setComment('');
    }
  }, [
    inspectedUid,
    profile?.uid,
    profile?.contact_visibility,
    profile?.messaging_visibility,
    myExistingVote?.id,
    myExistingVote?.direction,
    myExistingVote?.comment,
  ]);

  if (!inspectedUid) return null;

  if (!profile) {
    const relatedLogs = serviceLogs.filter(
      (l) =>
        l.provider_uid.toUpperCase() === normalizedUid ||
        l.recipient_uid.toUpperCase() === normalizedUid
    );
    const votesForMissing = recognitionVotes.filter(
      (v) => v.target_uid.toUpperCase() === normalizedUid
    );
    const hoursGiven = relatedLogs
      .filter((l) => l.provider_uid.toUpperCase() === normalizedUid)
      .reduce((acc, l) => acc + l.hours, 0);
    const scoreEarned = relatedLogs
      .filter((l) => l.provider_uid.toUpperCase() === normalizedUid)
      .reduce((acc, l) => acc + l.final_score, 0);

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
        <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl max-w-lg w-full p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
            <h3 className="font-cinzel text-lg font-bold text-stone-900 dark:text-stone-100">
              UID Holder <span className="notranslate text-[#B88B1E] dark:text-[#D4AF37]">{normalizedUid}</span>
            </h3>
            <button
              type="button"
              onClick={() => setInspectedUid(null)}
              className="p-1.5 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
              aria-label="Close inspector"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            No active registered profile record is available for {normalizedUid}.
          </p>
          {(relatedLogs.length > 0 || votesForMissing.length > 0) && (
            <div className="grid grid-cols-3 gap-3 p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 text-xs">
              <div>
                <p className="text-stone-500">Ledger Entries</p>
                <p className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                  {relatedLogs.length}
                </p>
              </div>
              <div>
                <p className="text-stone-500">Hours Served</p>
                <p className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                  {hoursGiven}h (+{scoreEarned} pts)
                </p>
              </div>
              <div>
                <p className="text-stone-500">Recognition Votes</p>
                <p className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                  {votesForMissing.length}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const metrics = metricsMap[profile.universal_id];
  const votesForUser = recognitionVotes.filter((v) => v.target_uid === profile.universal_id);
  const recognitionIntegrity = computeRecognitionIntegrity(profile.universal_id, recognitionVotes);
  const recentLogsForUser = serviceLogs
    .filter(
      (l) =>
        l.provider_uid === profile.universal_id || l.recipient_uid === profile.universal_id
    )
    .slice(0, 5);
  const unifiedTxsForUser = buildUidUnifiedTransactions(profile.universal_id, {
    serviceLogs,
    deductionLogs,
    orders,
    deliveries,
    investments,
    transactionRefs,
    batchPayments,
    pointExchanges,
  }).slice(0, 10);
  const isSelf = Boolean(firebaseUser && currentProfile.universal_id === profile.universal_id);
  const canRecognizeTarget =
    !isSelf &&
    hasDealtWithUid(currentProfile.universal_id, profile.universal_id, {
      serviceLogs,
      deductionLogs,
      orders,
      transactionRefs,
      batchPayments,
      pointExchanges,
    });
  const canViewPrivate = isSelf || isAdmin;
  const allowViewContact = canViewContact(profile);
  const allowMessageTarget = canMessageUser(profile);
  const contactVisibilityLabel =
    profile.contact_visibility === 'public'
      ? 'Public'
      : profile.contact_visibility === 'recognizers'
        ? 'Recognizers & Recognized'
        : 'Hidden (Admin Only)';
  const messagingVisibilityLabel =
    profile.messaging_visibility === 'public'
      ? 'Public'
      : profile.messaging_visibility === 'recognizers'
        ? 'Recognizers & Recognized'
        : 'Hidden (Admin Only)';
  const avatarSrc = normalizeMediaImageUrl(profile.profile_image_url);
  const userPictureHistory = pictureLogs.filter(
    (pic) => pic.user_uid.toUpperCase() === profile.universal_id.toUpperCase()
  );
  const activeVideoRoomUrl = sanitizeExternalLink(profile.video_call_room_url);

  const handleSubmitVote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingVote) return;
    setSubmittingVote(true);
    try {
      await castRecognitionVote(profile.universal_id, direction, comment);
    } finally {
      setSubmittingVote(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    try {
      const ok = await updateOwnProfile({
        full_name: editName.trim() || profile.full_name,
        entity_type: editEntity,
        country: editCountry.trim(),
        city: editCity.trim(),
        contact_info: editContact.trim(),
        contact_visibility: editContactVisibility,
        messaging_visibility: editMessagingVisibility,
      });
      if (ok) setEditingSelf(false);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingDm || !dmBody.trim()) return;
    setSendingDm(true);
    try {
      const ok = await sendDirectMessage(profile.universal_id, dmSubject, dmBody);
      if (ok) {
        setDmSubject('');
        setDmBody('');
      }
    } finally {
      setSendingDm(false);
    }
  };

  const handleLiveCameraCaptured = async (dataUrl: string) => {
    if (savingCameraPic) return;
    setSavingCameraPic(true);
    try {
      const ok = await addCameraProfilePicture(dataUrl, cameraNote || 'Live camera snapshot');
      if (ok) {
        setShowLiveCamera(false);
        setCameraNote('');
      }
    } finally {
      setSavingCameraPic(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6">
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full overflow-hidden border border-stone-300 dark:border-stone-700 bg-stone-200 dark:bg-stone-800 shrink-0 flex items-center justify-center font-semibold text-lg text-stone-700 dark:text-stone-200">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={profile.full_name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>
                  {profile.full_name
                    .split(' ')
                    .map((s) => s[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
              )}
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-cinzel text-xl font-bold text-stone-900 dark:text-stone-100">
                  {profile.full_name}
                </h2>
                <span className="notranslate text-xs font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37]">
                  {profile.universal_id}
                </span>
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {profile.entity_type} · {metrics?.service_tier || 'Initiate'} · Status: {profile.user_status} · Avatar: {profile.image_verified_status}
              </p>
              {(profile.city || profile.country) && (
                <p className="text-xs text-stone-500 dark:text-stone-400 inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {[profile.city, profile.country].filter(Boolean).join(', ')}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isSelf && (
              <>
                <button
                  type="button"
                  onClick={() => setShowLiveCamera((v) => !v)}
                  className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 inline-flex items-center gap-1"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {showLiveCamera ? 'Hide Camera' : 'Add Live Camera Photo'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingSelf((v) => !v)}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {editingSelf ? 'Cancel Edit' : 'Edit Profile'}
                </button>
              </>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setInspectedUid(null);
                  setActiveSection('admin');
                }}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#B88B1E]/60 text-[#B88B1E] dark:text-[#D4AF37] hover:bg-[#B88B1E]/10 inline-flex items-center gap-1"
              >
                <Video className="w-3.5 h-3.5" />
                Video Verify Desk
              </button>
            )}
            <button
              type="button"
              onClick={() => setInspectedUid(null)}
              className="p-2 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 rounded-lg"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Video Call Verification Banner (for Owner or Admin) */}
        {(profile.video_verified_at || (canViewPrivate && activeVideoRoomUrl)) && (
          <div className="p-3 rounded-xl bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              {profile.image_verified_status === 'Verified' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <Video className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37] shrink-0" />
              )}
              <span className="text-stone-700 dark:text-stone-200">
                {profile.video_verified_at
                  ? `Video Call Verified (${profile.image_verified_status}) on ${profile.video_verified_at.slice(0, 10)}${profile.video_verified_by_uid ? ` by ${profile.video_verified_by_uid}` : ''}`
                  : 'Admin invited you to an identity verification video call'}
              </span>
            </div>
            {canViewPrivate && activeVideoRoomUrl && (
              <a
                href={activeVideoRoomUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1.5 self-start shrink-0 hover:bg-emerald-700"
              >
                <Video className="w-3.5 h-3.5" />
                Join Video Call
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        {/* Real-Time Camera Snapshot Panel (Self Only) */}
        {isSelf && showLiveCamera && (
          <div className="space-y-2.5">
            <input
              type="text"
              value={cameraNote}
              onChange={(e) => setCameraNote(e.target.value)}
              placeholder="Optional note for this picture log (e.g. Updated daylight photo)..."
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
            />
            <LiveCameraCapture
              onCapture={handleLiveCameraCaptured}
              captureButtonLabel={savingCameraPic ? 'Saving...' : 'Save Live Camera Photo'}
              onCancel={() => setShowLiveCamera(false)}
            />
          </div>
        )}

        {isSelf && editingSelf && (
          <form
            onSubmit={handleSaveProfile}
            className="p-4 rounded-xl bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-3 text-xs"
          >
            <p className="font-semibold text-stone-900 dark:text-stone-100">
              Update Verified Account Profile
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Entity Type</label>
                <select
                  value={editEntity}
                  onChange={(e) => setEditEntity(e.target.value as EntityType)}
                  className="w-full px-3 py-1.5 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                >
                  <option value="Individual">Individual</option>
                  <option value="Family">Family</option>
                  <option value="Organization">Organization</option>
                  <option value="Governmental">Governmental</option>
                  <option value="Charity / Vulnerable Entity">Charity / Vulnerable Entity</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Country</label>
                <input
                  type="text"
                  value={editCountry}
                  onChange={(e) => setEditCountry(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">City</label>
                <input
                  type="text"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Contact Details</label>
                <input
                  type="text"
                  value={editContact}
                  onChange={(e) => setEditContact(e.target.value)}
                  placeholder="Phone, Telegram, WhatsApp, or Email"
                  className="w-full px-3 py-1.5 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Contact Details Visibility</label>
                <select
                  value={editContactVisibility}
                  onChange={(e) => setEditContactVisibility(e.target.value as VisibilityScope)}
                  className="w-full px-3 py-1.5 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                >
                  <option value="hidden">Hidden (Owner & Admin Only)</option>
                  <option value="recognizers">Recognizers & Recognized (+ Admin)</option>
                  <option value="public">Public (All Signed-In Members + Admin)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Direct Messaging Privacy</label>
                <select
                  value={editMessagingVisibility}
                  onChange={(e) => setEditMessagingVisibility(e.target.value as VisibilityScope)}
                  className="w-full px-3 py-1.5 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                >
                  <option value="hidden">Hidden (Receive from Admin Only)</option>
                  <option value="recognizers">Recognizers & Recognized (+ Admin)</option>
                  <option value="public">Public (Any Signed-In Member + Admin)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  Privacy & anti-fraud policy: Administrators always retain visibility over contact details and messages for dispute resolution and safety. Profile portraits must be captured via live camera.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 disabled:opacity-50"
              >
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}

        {/* Picture Log History (Inspectable Anti-Fraud Camera Trail) */}
        <div className="space-y-2.5 border-b border-stone-200 dark:border-stone-800 pb-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Picture Log History ({userPictureHistory.length > 0 ? userPictureHistory.length : avatarSrc ? 1 : 0})
            </h3>
            {!isSelf && (
              <button
                type="button"
                onClick={() => {
                  setInspectedUid(null);
                  setReportModalTarget({ type: 'Profile Image', id: profile.universal_id });
                }}
                className="px-2.5 py-1 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-medium inline-flex items-center gap-1"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Picture Not Identical to Dealer? Report
              </button>
            )}
          </div>

          {userPictureHistory.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {userPictureHistory.map((pic) => {
                const src = normalizeMediaImageUrl(pic.image_data);
                return (
                  <div
                    key={pic.id}
                    className="p-2 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1.5 text-[11px]"
                  >
                    <div className="aspect-square rounded-md overflow-hidden bg-stone-200 dark:bg-stone-900">
                      {src && (
                        <img
                          src={src}
                          alt={`${profile.universal_id} snapshot`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono-tabular text-stone-500">
                        {pic.created_at.slice(0, 10)}
                      </span>
                      <span
                        className={`font-semibold ${
                          pic.verification_status === 'Verified'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : pic.verification_status === 'Flagged'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {pic.verification_status}
                      </span>
                    </div>
                    <p className="text-[10px] text-stone-500 truncate">
                      {pic.capture_source === 'LIVE_CAMERA' ? 'Live Camera' : 'Onboarding'}
                      {pic.note ? ` · ${pic.note}` : ''}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Current portrait recorded on {profile.created_at.slice(0, 10)} · {profile.image_verified_status}. Additional real-time camera photos appear here chronologically for transparent inspection.
            </p>
          )}
        </div>

        {/* Ledger Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-stone-200 dark:border-stone-800 pb-5">
          <div>
            <p className="text-xs text-stone-500 dark:text-stone-400">Net Balance</p>
            <p className="text-lg font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
              {metrics?.balance ?? 0} pts
            </p>
            <p className="text-[11px] font-mono-tabular text-stone-500">
              Carried {metrics?.carried_balance ?? 0}
            </p>
          </div>
          <div>
            <p className="text-xs text-stone-500 dark:text-stone-400">Total Earned</p>
            <p className="text-lg font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
              +{metrics?.total_earned ?? 0} pts
            </p>
            <p className="text-[11px] font-mono-tabular text-stone-500">
              Srv +{metrics?.score_earned ?? 0} · Cr +{metrics?.credits_in ?? 0}
            </p>
          </div>
          <div>
            <p className="text-xs text-stone-500 dark:text-stone-400">Total Deductions</p>
            <p className="text-lg font-mono-tabular font-semibold text-rose-700 dark:text-rose-400">
              -{metrics?.total_deductions ?? 0} pts
            </p>
            <p className="text-[11px] font-mono-tabular text-stone-500">
              Led -{metrics?.deductions ?? 0} · Pen -{metrics?.penalty_score ?? 0}
            </p>
          </div>
          <div>
            <p className="text-xs text-stone-500 dark:text-stone-400">Service & Recognition</p>
            <p className="text-lg font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
              {metrics?.hours_served ?? 0}h · H{metrics?.average_hardship ?? 0}
            </p>
            <p className="text-[11px] font-mono-tabular text-stone-500">
              +{metrics?.upward_votes ?? 0} / -{metrics?.compensate_votes ?? 0}
            </p>
          </div>
        </div>

        {/* Contact Details Privacy & Direct Messaging */}
        <div className="space-y-3 border-b border-stone-200 dark:border-stone-800 pb-4 text-xs">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Contact Details &amp; Direct Messaging
            </h3>
            <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono-tabular">
              <span className="px-2 py-0.5 rounded border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300">
                Contact: {contactVisibilityLabel}
              </span>
              <span className="px-2 py-0.5 rounded border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300">
                Messaging: {messagingVisibilityLabel}
              </span>
            </div>
          </div>

          {allowViewContact ? (
            <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-stone-800 dark:text-stone-200">
                  Contact Info
                </span>
                {!isSelf && isAdmin && profile.contact_visibility !== 'public' && (
                  <span className="text-[11px] text-[#B88B1E] dark:text-[#D4AF37] inline-flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    Admin Oversight Access
                  </span>
                )}
              </div>
              <p className="text-stone-700 dark:text-stone-200 break-words">
                {profile.contact_info || 'No contact details added yet.'}
              </p>
            </div>
          ) : (
            <p className="text-stone-500 dark:text-stone-400">
              Contact details are set to <span className="font-semibold">{contactVisibilityLabel}</span>. Only authorized viewers and platform admins can view them.
            </p>
          )}

          {!isSelf && (
            allowMessageTarget ? (
              <form
                onSubmit={handleSendDirectMessage}
                className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-stone-800 dark:text-stone-200">
                    Send Direct Message to {profile.universal_id}
                  </span>
                  {isAdmin && profile.messaging_visibility !== 'public' && (
                    <span className="text-[11px] text-[#B88B1E] dark:text-[#D4AF37] inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> Admin Permitted
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={dmSubject}
                  onChange={(e) => setDmSubject(e.target.value)}
                  placeholder="Subject (optional)..."
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={dmBody}
                    onChange={(e) => setDmBody(e.target.value)}
                    placeholder={`Write a message to ${profile.universal_id}...`}
                    className="flex-1 px-2.5 py-1.5 text-xs rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                  />
                  <button
                    type="submit"
                    disabled={sendingDm || !dmBody.trim()}
                    className="px-3 py-1.5 text-xs font-semibold rounded bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 disabled:opacity-50 inline-flex items-center gap-1 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sendingDm ? 'Sending...' : 'Send'}
                  </button>
                </div>
              </form>
            ) : (
              <p className="text-stone-500 dark:text-stone-400">
                Direct messaging is set to <span className="font-semibold">{messagingVisibilityLabel}</span>.
                {profile.messaging_visibility === 'recognizers'
                  ? ' Mutual or peer recognition unlocks direct messaging (Admins always permitted).'
                  : ' Only platform administrators can message this member directly.'}
              </p>
            )
          )}
        </div>

        {/* Authorized / Private Details */}
        {canViewPrivate ? (
          <div className="space-y-2 border-b border-stone-200 dark:border-stone-800 pb-4 text-xs text-stone-600 dark:text-stone-300">
            <div className="flex items-center gap-1.5 font-semibold text-stone-800 dark:text-stone-200">
              <Lock className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
              <span>Authorized Account &amp; Legacy Metadata</span>
            </div>
            <p>Email: {profile.email || 'Verified Session Account'}</p>
            <p>
              Absent-Period Threshold: {profile.absent_period_days} days · Successor:{' '}
              {profile.successor_email || 'Not configured'}
            </p>
            <p>
              Penalty Score: {profile.penalty_score} pts · Carried Balance: {profile.carried_balance} pts
            </p>
          </div>
        ) : (
          <p className="text-xs text-stone-500 dark:text-stone-400 border-b border-stone-200 dark:border-stone-800 pb-4">
            Legacy succession metadata and private email records are visible only to the account holder and administrators.
          </p>
        )}

        {/* Recent Service Activity */}
        <div className="space-y-2 border-b border-stone-200 dark:border-stone-800 pb-4">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
            Recent Cooperative Ledger Activity ({recentLogsForUser.length})
          </h3>
          {recentLogsForUser.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-stone-400">
              No recent service ledger entries for {profile.universal_id}.
            </p>
          ) : (
            <div className="divide-y divide-stone-200 dark:divide-stone-800 max-h-48 overflow-y-auto text-xs">
              {recentLogsForUser.map((l) => {
                const isProvider = l.provider_uid === profile.universal_id;
                const counterpartyUid = isProvider ? l.recipient_uid : l.provider_uid;
                const confStatus = l.confirmation_status || 'Confirmed';
                const rcp = resolveReceiptNumber(l.receipt_number, l.log_number);
                const canReceiverConfirm =
                  firebaseUser &&
                  l.recipient_uid.toUpperCase() === currentProfile.universal_id.toUpperCase() &&
                  l.provider_uid.toUpperCase() !== currentProfile.universal_id.toUpperCase() &&
                  confStatus === 'Pending Confirmation';
                return (
                  <div key={l.id} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-tabular text-stone-500">{l.logged_date}</span>
                        <span className="font-mono-tabular text-[11px] text-[#B88B1E] dark:text-[#D4AF37]">
                          {rcp}
                        </span>
                        <span className="font-medium text-stone-900 dark:text-stone-100 truncate">
                          {l.service_type}
                        </span>
                        <span className="text-stone-500">
                          ({isProvider ? 'Served' : 'Received from'}
                        </span>
                        <UserAvatar universalId={counterpartyUid} showUid />
                        <span className="text-stone-500">)</span>
                      </div>
                      <p className="text-[11px] text-stone-500">
                        Status:{' '}
                        <span
                          className={
                            confStatus === 'Confirmed'
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : confStatus === 'Disputed'
                                ? 'text-rose-700 dark:text-rose-400 font-medium'
                                : 'text-amber-700 dark:text-amber-400 font-medium'
                          }
                        >
                          {confStatus}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {canReceiverConfirm && (
                        <>
                          <button
                            type="button"
                            onClick={() => confirmServiceLogReceipt(l.id, 'Confirmed')}
                            className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
                          >
                            Confirm Received
                          </button>
                          <button
                            type="button"
                            onClick={() => confirmServiceLogReceipt(l.id, 'Disputed')}
                            className="px-2 py-1 rounded border border-rose-400 text-rose-700 dark:text-rose-400 text-[11px]"
                          >
                            Dispute
                          </button>
                        </>
                      )}
                      <span
                        className={`font-mono-tabular font-semibold shrink-0 ${
                          isProvider
                            ? confStatus === 'Confirmed'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                            : 'text-stone-600 dark:text-stone-300'
                        }`}
                      >
                        {isProvider ? `+${l.final_score}` : `${l.hours}h × H${l.hardship}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Unified Transactions under UID (Issuer & Receiver) */}
        <div className="space-y-2 border-b border-stone-200 dark:border-stone-800 pb-4">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
            All UID Transactions — Issuer &amp; Receiver ({unifiedTxsForUser.length})
          </h3>
          {unifiedTxsForUser.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-stone-400">
              No transactions recorded yet under {profile.universal_id}.
            </p>
          ) : (
            <div className="divide-y divide-stone-200 dark:divide-stone-800 max-h-48 overflow-y-auto text-xs">
              {unifiedTxsForUser.map((tx) => (
                <div key={tx.id} className="py-2 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium text-stone-900 dark:text-stone-100 truncate">
                      <span className="font-mono-tabular text-emerald-700 dark:text-emerald-400">
                        {tx.receipt_number}
                      </span>{' '}
                      ·{' '}
                      <span className="font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37]">
                        {tx.code}
                      </span>{' '}
                      · {tx.category} ({tx.issuerUid} → {tx.receiverUid})
                    </p>
                    <p className="text-[11px] text-stone-500 truncate">
                      {tx.summary}
                      {tx.confirmation_status ? ` · ${tx.confirmation_status}` : ''}
                    </p>
                  </div>
                  <span
                    className={`font-mono-tabular font-semibold shrink-0 ${
                      tx.direction === '+'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : tx.direction === '-'
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {tx.direction === 'Escrow' ? `${tx.amount} Escrow` : `${tx.direction}${tx.amount}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Peer Recognition Audit Trail & Fraud Integrity */}
        <div className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Award className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
              Peer Recognition Audit ({votesForUser.length})
            </h3>
            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setInspectedUid(null);
                  setReportModalTarget({ type: 'Recognition Fraud', id: profile.universal_id });
                }}
                className="text-xs text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Report Recognition Similarity
              </button>
              <button
                type="button"
                onClick={() => {
                  setInspectedUid(null);
                  setReportModalTarget({ type: 'Profile Image', id: profile.universal_id });
                }}
                className="text-xs text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center gap-1"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Report Image
              </button>
              <button
                type="button"
                onClick={() => {
                  setInspectedUid(null);
                  setReportModalTarget({ type: 'User', id: profile.universal_id });
                }}
                className="text-xs text-rose-700 dark:text-rose-400 hover:underline inline-flex items-center gap-1"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Report User
              </button>
            </div>
          </div>

          {/* Recognizer & Recognized UID Uniqueness & Similarity Audit Box */}
          <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 text-xs space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-semibold text-stone-800 dark:text-stone-200">
                Recognition UID Uniqueness (Incoming &amp; Outgoing):{' '}
                <span
                  className={`font-mono-tabular ${
                    recognitionIntegrity.uniquenessPct < 50
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {recognitionIntegrity.uniquenessPct}%
                </span>
              </span>
              <span className="font-mono-tabular text-stone-500">
                {recognitionIntegrity.uniqueExclusiveCount} exclusive / {recognitionIntegrity.combinedPeerUids.length} combined peers
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-stone-600 dark:text-stone-300">
              <p>
                <span className="font-medium">Incoming Recognizers ({recognitionIntegrity.recognizerUids.length}):</span>{' '}
                <span className="font-mono-tabular">
                  {recognitionIntegrity.recognizerUids.join(', ') || 'None'}
                </span>
              </p>
              <p>
                <span className="font-medium">Outgoing Recognized ({recognitionIntegrity.recognizedUids.length}):</span>{' '}
                <span className="font-mono-tabular">
                  {recognitionIntegrity.recognizedUids.join(', ') || 'None'}
                </span>
              </p>
            </div>
            {recognitionIntegrity.mutualUids.length > 0 && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                Same-UID Mutual Reciprocal Pairs ({recognitionIntegrity.mutualUids.length}):{' '}
                <span className="font-mono-tabular">
                  {recognitionIntegrity.mutualUids.join(', ')}
                </span>{' '}
                (counted as non-exclusive in UID uniqueness)
              </p>
            )}
            {recognitionIntegrity.topMatches.length > 0 ? (
              <div className="space-y-1 text-[11px] text-stone-600 dark:text-stone-300 border-t border-stone-200 dark:border-stone-800 pt-1.5">
                {recognitionIntegrity.topMatches.slice(0, 3).map((m) => (
                  <p key={m.otherUid}>
                    Overlap with{' '}
                    <button
                      type="button"
                      onClick={() => setInspectedUid(m.otherUid)}
                      className="font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                    >
                      {m.otherUid}
                    </button>
                    : <span className="font-mono-tabular font-semibold">{m.identicalPct}% identical</span> ({m.overlapOfTargetPct}% of peers · shared: {m.sharedUids.join(', ')})
                    {m.mutualReciprocal ? ' · Mutual A↔B' : ''}
                    {m.sharedIncomingUids.length > 0 ? ` · Same recognizers: ${m.sharedIncomingUids.join(', ')}` : ''}
                    {m.sharedOutgoingUids.length > 0 ? ` · Same recognized: ${m.sharedOutgoingUids.join(', ')}` : ''}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-stone-500">
                No cross-UID recognizer or recognized overlap detected against other members.
              </p>
            )}
          </div>

          {votesForUser.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-stone-400">
              No peer recognition entries recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-stone-200 dark:divide-stone-800 max-h-56 overflow-y-auto">
              {votesForUser.map((v) => {
                const isEditingReply = editingReplyId === v.id;
                const draftVal = replyDrafts[v.id] ?? v.reply ?? '';
                return (
                  <div key={v.id} className="py-2.5 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-stone-500 dark:text-stone-400">From</span>
                          <UserAvatar universalId={v.recognizer_uid} showUid />
                          <span className="text-stone-400">·</span>
                          <span
                            className={
                              v.direction === 'UPWARD'
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : 'text-amber-700 dark:text-amber-400 font-medium'
                            }
                          >
                            {v.direction}
                          </span>
                        </div>
                        <p className="text-stone-600 dark:text-stone-300">{v.comment}</p>
                      </div>
                      <span className="text-stone-400 font-mono-tabular shrink-0">
                        {v.created_at.slice(0, 10)}
                      </span>
                    </div>

                    {v.reply && !isEditingReply && (
                      <div className="ms-4 p-2 rounded bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-0.5">
                        <p className="text-[11px] font-medium text-[#B88B1E] dark:text-[#D4AF37]">
                          Receiver Reply ({profile.universal_id})
                          {v.replied_at ? ` · ${v.replied_at.slice(0, 10)}` : ''}
                        </p>
                        <p className="text-stone-700 dark:text-stone-300">{v.reply}</p>
                      </div>
                    )}

                    {isSelf && !isEditingReply && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyDrafts((prev) => ({ ...prev, [v.id]: v.reply || '' }));
                          setEditingReplyId(v.id);
                        }}
                        className="ms-4 text-[11px] font-medium text-[#B88B1E] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1"
                      >
                        <MessageSquareReply className="w-3 h-3" />
                        {v.reply ? 'Edit Reply' : 'Reply to Recognition'}
                      </button>
                    )}

                    {isSelf && isEditingReply && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const ok = await replyToRecognition(v.id, draftVal);
                          if (ok) setEditingReplyId(null);
                        }}
                        className="ms-4 flex gap-2"
                      >
                        <input
                          type="text"
                          required
                          value={draftVal}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [v.id]: e.target.value }))
                          }
                          placeholder="Write your response to this recognition..."
                          className="flex-1 px-2.5 py-1 text-xs rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        />
                        <button
                          type="submit"
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingReplyId(null)}
                          className="px-2 py-1 text-xs rounded border border-stone-300 dark:border-stone-700"
                        >
                          Cancel
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Recognition Form — Mandatory at least once for anyone you deal with, and changeable afterward */}
          {!isSelf && (
            canRecognizeTarget ? (
              <form onSubmit={handleSubmitVote} className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-medium text-stone-700 dark:text-stone-300">
                    {myExistingVote
                      ? `Update / Change Recognition for ${profile.universal_id} (1 unique vote per pair)`
                      : `Recognize ${profile.universal_id} (Required at least once for dealing counterparties)`}
                  </p>
                  {!myExistingVote && (
                    <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                      Not yet recognized
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDirection('UPWARD')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 ${
                      direction === 'UPWARD'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Upward Recognition
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirection('COMPENSATE')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 ${
                      direction === 'COMPENSATE'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Compensate (Corrective)
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Provide specific observable reason for audit trail..."
                    required
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                  />
                  <button
                    type="submit"
                    disabled={submittingVote}
                    className="px-4 py-2 text-sm font-medium rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 hover:opacity-90 disabled:opacity-50 shrink-0"
                  >
                    {submittingVote
                      ? 'Saving...'
                      : myExistingVote
                        ? 'Change Recognition'
                        : 'Submit Recognition'}
                  </button>
                </div>
              </form>
            ) : (
              <p className="pt-3 border-t border-stone-200 dark:border-stone-800 text-xs text-stone-500 dark:text-stone-400">
                Deal with {profile.universal_id} (via Service Log, Order, P2P/C2P, Batch, or Exchange) to unlock and submit your peer recognition.
              </p>
            )
          )}
        </div>
      </div>
    </div>
  );
};
