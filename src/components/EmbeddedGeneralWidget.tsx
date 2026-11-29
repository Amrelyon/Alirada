import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Globe,
  HandCoins,
  Lock,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { getEffectiveListingAvailability, useAlirada } from '../context/AliradaContext';
import { UNIVERSAL_SERVICES_MASTER_LIST } from '../data/masterData';
import { db as firebaseDb, isFirebaseConfigured } from '../lib/firebase';
import { sanitizeExternalLink } from '../lib/mediaUtils';
import {
  decodeGeneralWidgetPreviewFromSearch,
  doesOriginMatchPlatformList,
  extractHostOriginFromBrowser,
} from '../lib/widgetPreview';
import { PaymentModel, PaymentWidgetConfig, PaymentWidgetServiceType } from '../types/alirada';
import { UserAvatar } from './UserAvatar';

interface EmbeddedGeneralWidgetProps {
  mode?: 'modal' | 'embed';
}

const SERVICE_META: Record<
  PaymentWidgetServiceType,
  { label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }
> = {
  service_log: { label: 'Service Log', shortLabel: 'Service Log', icon: Clock },
  requested_servant: { label: 'Requested Servant', shortLabel: 'Req Servant', icon: HandCoins },
  marketplace_order: { label: 'Market Order', shortLabel: 'Market Order', icon: ShoppingBag },
  project_investment: { label: 'Project Investment', shortLabel: 'Invest', icon: TrendingUp },
  p2p_transfer: { label: 'P2P Transfer', shortLabel: 'P2P Pay', icon: ArrowLeftRight },
  c2p_payment: { label: 'C2P Checkout', shortLabel: 'C2P Pay', icon: ShieldCheck },
};

export const EmbeddedGeneralWidget: React.FC<EmbeddedGeneralWidgetProps> = ({
  mode = 'modal',
}) => {
  const {
    activeGeneralWidgetCode,
    setActiveGeneralWidgetCode,
    exitEmbedMode,
    paymentWidgets,
    profiles,
    listings,
    projects,
    orders,
    transactionRefs,
    metricsMap,
    systemConfig,
    isLiveFirestore,
    currentProfile,
    setAuthModalOpen,
    setInspectedUid,
    logService,
    logRequestedServant,
    placeOrder,
    confirmOrderDelivery,
    investInProject,
    issueTransactionRef,
    redeemTransactionRef,
    recordWidgetUsage,
    pushToast,
  } = useAlirada();

  const isEmbed = mode === 'embed';
  const normalizedCode = (activeGeneralWidgetCode || '').trim().toUpperCase();
  const cardRef = useRef<HTMLDivElement | null>(null);

  const [fetchedWidget, setFetchedWidget] = useState<PaymentWidgetConfig | null>(null);
  const [loadingWidget, setLoadingWidget] = useState(false);
  const [sdkHostOrigin, setSdkHostOrigin] = useState('');

  // Active UI tab: one of the locked services OR 'confirmations'
  const [activeService, setActiveService] = useState<PaymentWidgetServiceType | 'confirmations'>(
    'service_log'
  );

  // User UID confirmation & Target UID state
  const [confirmedSenderUid, setConfirmedSenderUid] = useState('');
  const [targetUidInput, setTargetUidInput] = useState('');

  // Service Log inputs
  const [srvType, setSrvType] = useState(UNIVERSAL_SERVICES_MASTER_LIST[0].name);
  const [srvHours, setSrvHours] = useState(2);
  const [srvHardship, setSrvHardship] = useState(4);
  const [srvDate, setSrvDate] = useState(new Date().toISOString().slice(0, 10));
  const [srvNotes, setSrvNotes] = useState('');
  const [srvEvidence, setSrvEvidence] = useState('');

  // Requested Servant inputs
  const [reqScore, setReqScore] = useState(20);
  const [reqDate, setReqDate] = useState(new Date().toISOString().slice(0, 10));
  const [reqRelatedLog, setReqRelatedLog] = useState('');
  const [reqNotes, setReqNotes] = useState('');

  // Market Order inputs
  const [selectedListingId, setSelectedListingId] = useState('');
  const [orderQty, setOrderQty] = useState(1);
  const [orderMapLink, setOrderMapLink] = useState('');
  const [orderNotes, setOrderNotes] = useState('');

  // Project Investment inputs
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [investAmount, setInvestAmount] = useState(100);

  // P2P inputs
  const [p2pSubMode, setP2pSubMode] = useState<'send' | 'redeem'>('send');
  const [p2pAmount, setP2pAmount] = useState(25);
  const [p2pModel, setP2pModel] = useState<PaymentModel>('One-Time');
  const [p2pDesc, setP2pDesc] = useState('');
  const [p2pRedeemCode, setP2pRedeemCode] = useState('');

  // C2P inputs
  const [c2pRefInput, setC2pRefInput] = useState('');
  const [c2pQty, setC2pQty] = useState(1);
  const [c2pNote, setC2pNote] = useState('');

  // Delivery Confirmation inputs
  const [deliveryEvidenceMap, setDeliveryEvidenceMap] = useState<Record<string, string>>({});

  const [submitting, setSubmitting] = useState(false);
  const [txReceipt, setTxReceipt] = useState<{
    serviceLabel: string;
    targetUid: string;
    points: number;
    status: string;
    detail: string;
    recordedAt: string;
  } | null>(null);

  const urlPreview = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const decoded = decodeGeneralWidgetPreviewFromSearch(window.location.search);
    if (!decoded) return null;
    if (normalizedCode && decoded.widget_code !== normalizedCode) return null;
    return decoded;
  }, [normalizedCode]);

  const widgetRecord = useMemo(() => {
    if (!normalizedCode) return undefined;
    return (
      paymentWidgets.find((w) => w.widget_code.trim().toUpperCase() === normalizedCode) ||
      (fetchedWidget && fetchedWidget.widget_code.trim().toUpperCase() === normalizedCode
        ? fetchedWidget
        : undefined)
    );
  }, [normalizedCode, paymentWidgets, fetchedWidget]);

  useEffect(() => {
    setTxReceipt(null);
    setFetchedWidget(null);
    if (!normalizedCode) return;
    const existsLocally = paymentWidgets.some(
      (w) => w.widget_code.trim().toUpperCase() === normalizedCode
    );
    if (!existsLocally && isFirebaseConfigured && firebaseDb && isLiveFirestore) {
      setLoadingWidget(true);
      getDoc(doc(firebaseDb, 'payment_widgets', normalizedCode))
        .then((snap) => {
          if (snap.exists()) {
            setFetchedWidget({ ...(snap.data() as PaymentWidgetConfig), id: snap.id });
          }
        })
        .catch(() => {
          // non-fatal lookup fallback
        })
        .finally(() => setLoadingWidget(false));
    }
  }, [normalizedCode, isLiveFirestore]);

  const effectiveConfig = useMemo(() => {
    if (widgetRecord) return widgetRecord;
    if (urlPreview) {
      return {
        id: urlPreview.widget_code,
        widget_code: urlPreview.widget_code,
        owner_uid: urlPreview.owner_uid,
        owner_auth_uid: '',
        title: urlPreview.title,
        description: urlPreview.description,
        enabled_services: urlPreview.enabled_services as PaymentWidgetServiceType[],
        allowed_platform_urls: urlPreview.allowed_platform_urls,
        service_platform_map: urlPreview.service_platform_map as Partial<
          Record<PaymentWidgetServiceType, string[]>
        >,
        target_lock_mode: urlPreview.target_lock_mode,
        status: 'Active' as const,
        usage_count: 0,
        created_at: new Date().toISOString(),
      };
    }
    return undefined;
  }, [widgetRecord, urlPreview]);

  // Listen for browser-verified SDK host handshake & target presets
  useEffect(() => {
    if (typeof window === 'undefined' || !normalizedCode) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as Record<string, unknown> | null;
      if (!data || typeof data !== 'object') return;
      const msgCode =
        typeof data.widget_code === 'string' ? data.widget_code.trim().toUpperCase() : '';
      if (msgCode && msgCode !== normalizedCode) return;

      if (data.type === 'ALIRADA_WIDGET_HOST_INIT') {
        if (event.origin && event.origin !== 'null') {
          setSdkHostOrigin(event.origin.toLowerCase());
        }
        if (typeof data.target_uid === 'string' && data.target_uid.trim()) {
          setTargetUidInput(data.target_uid.trim().toUpperCase());
        }
        if (typeof data.service === 'string' && data.service in SERVICE_META) {
          setActiveService(data.service as PaymentWidgetServiceType);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [normalizedCode]);

  // Pre-fill verified Sender UID and default Target UID
  useEffect(() => {
    if (currentProfile.universal_id && currentProfile.universal_id !== 'GUEST') {
      setConfirmedSenderUid(currentProfile.universal_id);
    } else {
      setConfirmedSenderUid('');
    }
  }, [currentProfile.universal_id]);

  useEffect(() => {
    if (!effectiveConfig) return;
    if (effectiveConfig.target_lock_mode === 'locked_to_owner') {
      setTargetUidInput(effectiveConfig.owner_uid);
      return;
    }
    if (typeof window !== 'undefined') {
      const urlTarget = new URLSearchParams(window.location.search).get('target_uid');
      if (urlTarget && urlTarget.trim()) {
        setTargetUidInput(urlTarget.trim().toUpperCase());
        return;
      }
    }
    if (!targetUidInput && effectiveConfig.owner_uid) {
      setTargetUidInput(effectiveConfig.owner_uid);
    }
  }, [effectiveConfig?.widget_code, effectiveConfig?.owner_uid, effectiveConfig?.target_lock_mode]);

  // Platform link verification
  const browserHost = useMemo(() => extractHostOriginFromBrowser(), []);
  const verifiedExternalOrigin = browserHost.isFramed
    ? browserHost.detectedUrl || browserHost.detectedOrigin || sdkHostOrigin
    : browserHost.detectedOrigin;

  const isExternalIframe = browserHost.isFramed && !browserHost.isSameOrigin;
  const platformLockVerified = useMemo(() => {
    if (!effectiveConfig) return true;
    if (!isExternalIframe) return true; // Direct Alirada preview or same-origin host allowed
    return doesOriginMatchPlatformList(
      verifiedExternalOrigin,
      effectiveConfig.allowed_platform_urls
    );
  }, [effectiveConfig, isExternalIframe, verifiedExternalOrigin]);

  const unlockedServicesForCurrentPlatform = useMemo(() => {
    if (!effectiveConfig) return [] as PaymentWidgetServiceType[];
    return effectiveConfig.enabled_services.filter((svc) => {
      if (!isExternalIframe) return true;
      const scopedUrls = effectiveConfig.service_platform_map?.[svc];
      if (!scopedUrls || scopedUrls.length === 0) return platformLockVerified;
      return doesOriginMatchPlatformList(verifiedExternalOrigin, scopedUrls);
    });
  }, [effectiveConfig, isExternalIframe, platformLockVerified, verifiedExternalOrigin]);

  useEffect(() => {
    if (unlockedServicesForCurrentPlatform.length === 0) return;
    if (
      activeService !== 'confirmations' &&
      !unlockedServicesForCurrentPlatform.includes(activeService)
    ) {
      setActiveService(unlockedServicesForCurrentPlatform[0]);
    }
  }, [unlockedServicesForCurrentPlatform, activeService]);

  // Emit parent iframe ready + auto-height
  useEffect(() => {
    if (!isEmbed || typeof window === 'undefined' || !normalizedCode) return;
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(
          { type: 'ALIRADA_WIDGET_READY', widget_code: normalizedCode, embed: true },
          '*'
        );
      }
    } catch {
      // non-fatal postMessage
    }
    const el = cardRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const emitHeight = () => {
      try {
        const height = Math.ceil(el.getBoundingClientRect().height) + 20;
        if (window.parent && window.parent !== window) {
          window.parent.postMessage(
            { type: 'ALIRADA_WIDGET_HEIGHT', widget_code: normalizedCode, height },
            '*'
          );
        }
      } catch {
        // non-fatal
      }
    };
    emitHeight();
    const ro = new ResizeObserver(emitHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isEmbed, normalizedCode, activeService, txReceipt, isLiveFirestore, loadingWidget]);

  if (!activeGeneralWidgetCode) return null;

  const myUid = currentProfile.universal_id;
  const myBalance = metricsMap[myUid]?.balance ?? 0;
  const targetUid = (
    effectiveConfig?.target_lock_mode === 'locked_to_owner'
      ? effectiveConfig.owner_uid
      : targetUidInput
  )
    .trim()
    .toUpperCase();

  const targetProfile = targetUid
    ? profiles.find((p) => p.universal_id.toUpperCase() === targetUid)
    : undefined;
  const senderUidMismatch =
    isLiveFirestore &&
    myUid !== 'GUEST' &&
    confirmedSenderUid.trim().toUpperCase() !== myUid.toUpperCase();

  const targetListings = useMemo(
    () =>
      listings.filter(
        (l) =>
          l.owner_uid.toUpperCase() === targetUid &&
          getEffectiveListingAvailability(l) !== 'Deactivated'
      ),
    [listings, targetUid]
  );

  const targetProjects = useMemo(
    () =>
      projects.filter(
        (p) =>
          (p.owner_uid.toUpperCase() === targetUid ||
            p.elected_ceo_uid?.toUpperCase() === targetUid) &&
          (p.investment_goal_points || 0) > 0 &&
          p.investment_status !== 'Closed' &&
          p.investment_status !== 'Deactivated'
      ),
    [projects, targetUid]
  );

  const targetOpenC2pRefs = useMemo(
    () =>
      transactionRefs.filter(
        (r) =>
          r.ref_type === 'C2P' &&
          r.status === 'Open' &&
          !r.is_deactivated &&
          r.issuer_uid.toUpperCase() === targetUid
      ),
    [transactionRefs, targetUid]
  );

  const pendingConfirmOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.buyer_uid.toUpperCase() === myUid.toUpperCase() &&
          (!targetUid || o.seller_uid.toUpperCase() === targetUid) &&
          o.order_status !== 'Completed' &&
          o.order_status !== 'Rejected' &&
          o.delivery_status !== 'Delivered' &&
          o.delivery_status !== 'Rejected'
      ),
    [orders, myUid, targetUid]
  );

  const pendingIncomingP2p = useMemo(
    () =>
      transactionRefs.filter(
        (r) =>
          r.ref_type === 'P2P' &&
          r.status === 'Pending' &&
          !r.is_deactivated &&
          r.issuer_uid.toUpperCase() !== myUid.toUpperCase() &&
          (!r.counterparty_uid || r.counterparty_uid.toUpperCase() === myUid.toUpperCase())
      ),
    [transactionRefs, myUid]
  );

  const pendingConfirmCount = pendingConfirmOrders.length + pendingIncomingP2p.length;

  useEffect(() => {
    if (targetListings.length > 0 && !targetListings.some((l) => l.id === selectedListingId)) {
      setSelectedListingId(targetListings[0].id);
    } else if (targetListings.length === 0) {
      setSelectedListingId('');
    }
  }, [targetListings, selectedListingId]);

  useEffect(() => {
    if (targetProjects.length > 0 && !targetProjects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(targetProjects[0].id);
    } else if (targetProjects.length === 0) {
      setSelectedProjectId('');
    }
  }, [targetProjects, selectedProjectId]);

  useEffect(() => {
    if (targetOpenC2pRefs.length > 0 && !c2pRefInput) {
      setC2pRefInput(targetOpenC2pRefs[0].ref_code);
    }
  }, [targetOpenC2pRefs, c2pRefInput]);

  const allServicesList = useMemo(() => {
    const custom = systemConfig.custom_services.map((name) => ({ name }));
    return [...UNIVERSAL_SERVICES_MASTER_LIST, ...custom];
  }, [systemConfig.custom_services]);

  const notifyHost = (payload: Record<string, unknown>) => {
    if (typeof window === 'undefined') return;
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, '*');
      }
      if (window.opener && window.opener !== window) {
        window.opener.postMessage(payload, '*');
      }
    } catch {
      // non-fatal
    }
  };

  const closeWidget = () => {
    notifyHost({ type: 'ALIRADA_WIDGET_CLOSED', widget_code: normalizedCode });
    if (isEmbed) {
      exitEmbedMode();
      return;
    }
    setActiveGeneralWidgetCode(null);
  };

  const validateReadyToTransact = (requireDistinctTarget = true): boolean => {
    if (!effectiveConfig || effectiveConfig.status === 'Deactivated') {
      pushToast('error', 'This payment widget has been deactivated by its owner.');
      return false;
    }
    if (!platformLockVerified) {
      pushToast('error', 'Unauthorized platform link: widget execution is locked.');
      return false;
    }
    if (!isLiveFirestore || myUid === 'GUEST') {
      setAuthModalOpen(true);
      pushToast('warning', 'Please log in to your verified Alirada account first.');
      notifyHost({ type: 'ALIRADA_WIDGET_AUTH_REQUIRED', widget_code: normalizedCode });
      return false;
    }
    if (senderUidMismatch) {
      pushToast('error', `Your entered UID must match your signed-in Alirada UID (${myUid}).`);
      return false;
    }
    if (!targetUid || !/^UID-[0-9]+$/i.test(targetUid)) {
      pushToast('error', 'Enter a valid Target UID (for example, UID-2).');
      return false;
    }
    if (requireDistinctTarget && targetUid === myUid.toUpperCase()) {
      pushToast('error', 'Self-transaction prohibited: Target UID must differ from your UID.');
      return false;
    }
    return true;
  };

  const emitRecordedSuccess = async (receipt: {
    service: PaymentWidgetServiceType | 'confirmation';
    serviceLabel: string;
    targetUid: string;
    points: number;
    status: string;
    detail: string;
  }) => {
    const now = new Date().toISOString();
    setTxReceipt({
      serviceLabel: receipt.serviceLabel,
      targetUid: receipt.targetUid,
      points: receipt.points,
      status: receipt.status,
      detail: receipt.detail,
      recordedAt: now,
    });
    if (widgetRecord) {
      await recordWidgetUsage(widgetRecord.id);
    }
    notifyHost({
      type: 'ALIRADA_WIDGET_TX_RECORDED',
      widget_code: normalizedCode,
      service: receipt.service,
      payer_uid: myUid,
      target_uid: receipt.targetUid,
      points: receipt.points,
      status: receipt.status,
      detail: receipt.detail,
      recorded_at: now,
    });
  };

  const handleServiceLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateReadyToTransact(true) || submitting) return;
    setSubmitting(true);
    try {
      const ok = await logService({
        recipient_uid: targetUid,
        service_type: srvType,
        hours: Number(srvHours),
        hardship: Number(srvHardship),
        logged_date: srvDate,
        evidence_link: srvEvidence,
        notes: srvNotes
          ? `[Widget ${normalizedCode}] ${srvNotes}`
          : `Recorded via Quick-Pay Widget ${normalizedCode}`,
      });
      if (ok) {
        const pts = Number((Number(srvHours) * Number(srvHardship)).toFixed(2));
        await emitRecordedSuccess({
          service: 'service_log',
          serviceLabel: 'Service Log',
          targetUid,
          points: pts,
          status: 'Recorded',
          detail: `${srvType} · ${srvHours}h × ${srvHardship} hardship (+${pts} pts earned by ${myUid})`,
        });
        setSrvNotes('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReqServantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateReadyToTransact(true) || submitting) return;
    setSubmitting(true);
    try {
      const ok = await logRequestedServant({
        requested_servant_uid: targetUid,
        related_service_log_id: reqRelatedLog,
        deducted_score: Number(reqScore),
        logged_date: reqDate,
        notes: reqNotes
          ? `[Widget ${normalizedCode}] ${reqNotes}`
          : `Requested Servant via Quick-Pay Widget ${normalizedCode}`,
      });
      if (ok) {
        await emitRecordedSuccess({
          service: 'requested_servant',
          serviceLabel: 'Requested Servant',
          targetUid,
          points: Number(reqScore),
          status: 'Recorded',
          detail: `Requested servant deduction of ${reqScore} pts against ${targetUid}`,
        });
        setReqNotes('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const selectedListing = targetListings.find((l) => l.id === selectedListingId);
  const selectedProject = targetProjects.find((p) => p.id === selectedProjectId);

  const handleMarketOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateReadyToTransact(true) || !selectedListing || submitting) return;
    setSubmitting(true);
    try {
      const ord = await placeOrder({
        listing: selectedListing,
        quantity: Number(orderQty),
        google_map_link: orderMapLink,
        notes: orderNotes
          ? `[Widget ${normalizedCode}] ${orderNotes}`
          : `Ordered via Quick-Pay Widget ${normalizedCode}`,
      });
      if (ord) {
        await emitRecordedSuccess({
          service: 'marketplace_order',
          serviceLabel: 'Marketplace Order',
          targetUid,
          points: ord.total_points,
          status: `${ord.order_status} · ${ord.delivery_status}`,
          detail: `${ord.order_number} · ${selectedListing.title} × ${ord.quantity} (Escrowed until delivery confirmation)`,
        });
        setOrderNotes('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleProjectInvestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateReadyToTransact(false) || !selectedProject || submitting) return;
    setSubmitting(true);
    try {
      const ok = await investInProject(selectedProject, Number(investAmount));
      if (ok) {
        const sharePct = selectedProject.investment_goal_points
          ? Number(
              Math.min(
                100,
                (Number(investAmount) / selectedProject.investment_goal_points) * 100
              ).toFixed(2)
            )
          : 0;
        await emitRecordedSuccess({
          service: 'project_investment',
          serviceLabel: 'Project Investment',
          targetUid: selectedProject.owner_uid,
          points: Number(investAmount),
          status: 'Active',
          detail: `Invested ${investAmount} pts (${sharePct}% share) in ${selectedProject.name}`,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleP2pSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (p2pSubMode === 'redeem') {
      if (!validateReadyToTransact(false) || !p2pRedeemCode.trim() || submitting) return;
      setSubmitting(true);
      try {
        const res = await redeemTransactionRef(p2pRedeemCode.trim().toUpperCase());
        if (!res.ok) {
          pushToast('error', res.message);
        } else {
          await emitRecordedSuccess({
            service: 'p2p_transfer',
            serviceLabel: 'P2P Confirmation',
            targetUid: res.ref?.issuer_uid || targetUid,
            points: res.settledPoints || 0,
            status: 'Confirmed',
            detail: res.message,
          });
          setP2pRedeemCode('');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!validateReadyToTransact(true) || submitting) return;
    setSubmitting(true);
    try {
      const created = await issueTransactionRef({
        ref_type: 'P2P',
        points_amount: Number(p2pAmount),
        payment_model: p2pModel,
        counterparty_uid: targetUid,
        description: p2pDesc.trim() || `P2P transfer to ${targetUid} via Widget ${normalizedCode}`,
        trigger_type: 'None',
      });
      if (created) {
        await emitRecordedSuccess({
          service: 'p2p_transfer',
          serviceLabel: 'P2P Transfer Issued',
          targetUid,
          points: created.points_amount,
          status: 'Pending Confirmation',
          detail: `Ref ${created.ref_code} issued to ${targetUid} (settles on ${targetUid}'s confirmation)`,
        });
        setP2pDesc('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleC2pSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateReadyToTransact(true) || !c2pRefInput.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await redeemTransactionRef(c2pRefInput.trim().toUpperCase(), Number(c2pQty), {
        notes: c2pNote
          ? `[Widget ${normalizedCode}] ${c2pNote}`
          : `Paid via Quick-Pay Widget ${normalizedCode}`,
      });
      if (!res.ok) {
        pushToast('error', res.message);
      } else {
        await emitRecordedSuccess({
          service: 'c2p_payment',
          serviceLabel: 'C2P Settlement',
          targetUid: res.ref?.issuer_uid || targetUid,
          points: res.settledPoints || 0,
          status: res.order ? `${res.order.order_status} Order` : 'Settled',
          detail: res.message,
        });
        setC2pNote('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const standaloneUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?gpw=${encodeURIComponent(normalizedCode)}`
      : `https://alirada.com/?gpw=${encodeURIComponent(normalizedCode)}`;

  const widgetDeactivated = Boolean(effectiveConfig && effectiveConfig.status === 'Deactivated');

  const cardBody = (
    <div
      ref={cardRef}
      className={`bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl w-full ${
        isEmbed ? 'max-w-md mx-auto shadow-sm' : 'max-w-md max-h-[92vh] overflow-y-auto'
      }`}
    >
      {/* Compact Header */}
      <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-cinzel text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100 truncate">
            {effectiveConfig?.title || `Alirada Quick-Pay (${normalizedCode})`}
          </h2>
          <p className="text-[11px] font-mono-tabular text-stone-500 dark:text-stone-400 truncate">
            {normalizedCode} · Owner {effectiveConfig?.owner_uid || '—'} ·{' '}
            {effectiveConfig?.allowed_platform_urls.length || 0} platform(s)
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {isEmbed && (
            <a
              href={standaloneUrl}
              target="_blank"
              rel="noreferrer"
              className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
              title="Open in standalone tab"
              aria-label="Open in standalone tab"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
          {!isEmbed && (
            <button
              type="button"
              onClick={closeWidget}
              className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
              aria-label="Close widget modal"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="p-4 space-y-3.5 text-xs">
        {loadingWidget ? (
          <p className="py-6 text-center text-stone-500">
            Loading widget configuration & platform lock...
          </p>
        ) : !effectiveConfig ? (
          <div className="py-5 text-center space-y-3">
            <p className="text-stone-600 dark:text-stone-300">
              {!isLiveFirestore
                ? `Sign in to your Alirada account to load widget ${normalizedCode}.`
                : `Widget configuration ${normalizedCode} was not found.`}
            </p>
            {!isLiveFirestore && (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Sign In to Alirada
              </button>
            )}
          </div>
        ) : !platformLockVerified ? (
          <div className="p-3.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 space-y-2 text-rose-900 dark:text-rose-100">
            <p className="font-semibold flex items-center gap-1.5">
              <Lock className="w-4 h-4 shrink-0" />
              Platform Link Lock Active — Host Not Authorized
            </p>
            <p className="text-[11px] leading-relaxed">
              This widget is locked by {effectiveConfig.owner_uid} and can only execute payments on
              its authorized platform links:
            </p>
            <ul className="text-[11px] font-mono-tabular space-y-0.5 text-rose-800 dark:text-rose-200">
              {effectiveConfig.allowed_platform_urls.map((u) => (
                <li key={u} className="truncate">
                  · {u}
                </li>
              ))}
            </ul>
          </div>
        ) : widgetDeactivated ? (
          <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-100">
            This payment widget ({normalizedCode}) is currently deactivated by its owner.
          </div>
        ) : (
          <>
            {/* Authorized Platform Lock Line */}
            <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400">
              <span className="inline-flex items-center gap-1 truncate">
                <Globe className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                Locked Platforms: {effectiveConfig.allowed_platform_urls.join(', ')}
              </span>
            </div>

            {/* Mandatory Alirada Login Gate OR Verified Payer + Target UID Pair */}
            {!isLiveFirestore || myUid === 'GUEST' ? (
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2.5">
                <p className="text-stone-700 dark:text-stone-200 font-medium">
                  Log in to your Alirada account to enter your UID and pay any Target UID quickly.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="flex-1 py-2 px-3 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Log In to Alirada
                  </button>
                  {isEmbed && (
                    <a
                      href={standaloneUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="py-2 px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-medium inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      Open Tab <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-300 mb-1">
                      Your UID (Verified)
                    </label>
                    <input
                      type="text"
                      value={confirmedSenderUid}
                      onChange={(e) => setConfirmedSenderUid(e.target.value.toUpperCase())}
                      className={`w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border bg-white dark:bg-[#12151B] ${
                        senderUidMismatch
                          ? 'border-rose-500 text-rose-700 dark:text-rose-400'
                          : 'border-stone-300 dark:border-stone-700'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-300 mb-1">
                      Target UID{' '}
                      {effectiveConfig.target_lock_mode === 'locked_to_owner' ? '(Locked)' : ''}
                    </label>
                    <input
                      type="text"
                      value={targetUid}
                      readOnly={effectiveConfig.target_lock_mode === 'locked_to_owner'}
                      onChange={(e) => setTargetUidInput(e.target.value.toUpperCase())}
                      placeholder="UID-2"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] read-only:opacity-75"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-stone-200 dark:border-stone-800">
                  <span className="font-mono-tabular text-stone-600 dark:text-stone-300">
                    Balance: <strong>{myBalance.toFixed(2)} pts</strong> · Floor:{' '}
                    {systemConfig.negative_points_floor}
                  </span>
                  {targetProfile ? (
                    <button
                      type="button"
                      onClick={() => !isEmbed && setInspectedUid(targetProfile.universal_id)}
                      className="text-[#B88B1E] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1 truncate max-w-[160px]"
                    >
                      <UserCheck className="w-3 h-3 shrink-0" />
                      <span className="truncate">{targetProfile.full_name}</span>
                    </button>
                  ) : targetUid ? (
                    <span className="text-amber-700 dark:text-amber-400">
                      Target UID ready
                    </span>
                  ) : null}
                </div>

                {senderUidMismatch && (
                  <p className="text-[11px] text-rose-700 dark:text-rose-400 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    Must match signed-in account ({myUid}).
                  </p>
                )}
              </div>
            )}

            {/* Quick Access Payment Service Buttons */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-stone-600 dark:text-stone-300">
                  Quick Access Payment Services
                </span>
                {isLiveFirestore && pendingConfirmCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setTxReceipt(null);
                      setActiveService('confirmations');
                    }}
                    className={`text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap ${
                      activeService === 'confirmations'
                        ? 'text-[#B88B1E] dark:text-[#D4AF37] underline'
                        : 'text-emerald-700 dark:text-emerald-400 hover:underline'
                    }`}
                  >
                    <ClipboardCheck className="w-3 h-3" />
                    Confirmations ({pendingConfirmCount})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {unlockedServicesForCurrentPlatform.map((svc) => {
                  const meta = SERVICE_META[svc];
                  const Icon = meta.icon;
                  const active = activeService === svc;
                  return (
                    <button
                      key={svc}
                      type="button"
                      onClick={() => {
                        setTxReceipt(null);
                        setActiveService(svc);
                      }}
                      className={`min-h-[40px] px-2.5 py-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 border-transparent'
                          : 'bg-stone-50 dark:bg-[#0B0D10] border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-200 hover:border-[#B88B1E]/60'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{meta.shortLabel}</span>
                    </button>
                  );
                })}
                {isLiveFirestore && (
                  <button
                    type="button"
                    onClick={() => {
                      setTxReceipt(null);
                      setActiveService('confirmations');
                    }}
                    className={`min-h-[40px] px-2.5 py-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      activeService === 'confirmations'
                        ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 border-transparent'
                        : 'bg-stone-50 dark:bg-[#0B0D10] border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-200 hover:border-[#B88B1E]/60'
                    }`}
                  >
                    <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Confirm ({pendingConfirmCount})</span>
                  </button>
                )}
              </div>
            </div>

            {/* Transaction Confirmation Receipt */}
            {txReceipt && (
              <div className="p-3.5 rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 space-y-1.5 text-xs">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-semibold text-emerald-900 dark:text-emerald-100">
                      {txReceipt.serviceLabel} · {txReceipt.points} pts ({txReceipt.status})
                    </p>
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-200">
                      {txReceipt.detail}
                    </p>
                    <p className="text-[11px] font-mono-tabular text-emerald-700 dark:text-emerald-300">
                      Recorded: {myUid} → {txReceipt.targetUid} · Balance: {myBalance.toFixed(2)} pts
                    </p>
                  </div>
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setTxReceipt(null)}
                    className="px-2.5 py-1 rounded border border-emerald-600/30 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" /> New Transaction
                  </button>
                </div>
              </div>
            )}

            {/* Service Forms */}
            {!txReceipt && activeService === 'service_log' && (
              <form onSubmit={handleServiceLogSubmit} className="space-y-2.5 pt-1">
                <div>
                  <label className="block font-medium mb-1">Service Performed for {targetUid || 'Target UID'}</label>
                  <select
                    value={srvType}
                    onChange={(e) => setSrvType(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  >
                    {allServicesList.map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-medium mb-1">Hours</label>
                    <input
                      type="number"
                      min={0.5}
                      max={10}
                      step="0.5"
                      required
                      value={srvHours}
                      onChange={(e) => setSrvHours(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Hardship (1-10)</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      required
                      value={srvHardship}
                      onChange={(e) => setSrvHardship(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Date</label>
                    <input
                      type="date"
                      required
                      value={srvDate}
                      onChange={(e) => setSrvDate(e.target.value)}
                      className="w-full px-2 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="url"
                    value={srvEvidence}
                    onChange={(e) => setSrvEvidence(e.target.value)}
                    placeholder="Evidence link (optional)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                  <input
                    type="text"
                    value={srvNotes}
                    onChange={(e) => setSrvNotes(e.target.value)}
                    placeholder="Notes (optional)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-40"
                >
                  {submitting
                    ? 'Recording...'
                    : `Record Service Log (+${Number((srvHours * srvHardship).toFixed(2))} pts)`}
                </button>
              </form>
            )}

            {!txReceipt && activeService === 'requested_servant' && (
              <form onSubmit={handleReqServantSubmit} className="space-y-2.5 pt-1">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium mb-1">Score to Deduct (pts)</label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      step="0.5"
                      required
                      value={reqScore}
                      onChange={(e) => setReqScore(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Date</label>
                    <input
                      type="date"
                      required
                      value={reqDate}
                      onChange={(e) => setReqDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={reqRelatedLog}
                    onChange={(e) => setReqRelatedLog(e.target.value)}
                    placeholder="Related Service Log # (optional)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                  <input
                    type="text"
                    value={reqNotes}
                    onChange={(e) => setReqNotes(e.target.value)}
                    placeholder="Servant request notes..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-40"
                >
                  {submitting
                    ? 'Recording...'
                    : `Record Requested Servant (-${reqScore} pts for ${targetUid || 'Target'})`}
                </button>
              </form>
            )}

            {!txReceipt && activeService === 'marketplace_order' && (
              <form onSubmit={handleMarketOrderSubmit} className="space-y-2.5 pt-1">
                {targetListings.length === 0 ? (
                  <p className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 text-stone-500">
                    No active Marketplace products/services found under {targetUid || 'this Target UID'}.
                  </p>
                ) : (
                  <>
                    <div>
                      <label className="block font-medium mb-1">
                        Select Listing from {targetUid}
                      </label>
                      <select
                        value={selectedListingId}
                        onChange={(e) => setSelectedListingId(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                      >
                        {targetListings.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.title} — {l.price_points} pts ({l.listing_type} · {l.payment_model})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block font-medium mb-1">Qty</label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={orderQty}
                          onChange={(e) => setOrderQty(Math.max(1, Number(e.target.value)))}
                          className="w-full px-2.5 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block font-medium mb-1">Map Link (Optional)</label>
                        <input
                          type="url"
                          value={orderMapLink}
                          onChange={(e) => setOrderMapLink(e.target.value)}
                          placeholder="https://maps.google.com/..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        />
                      </div>
                    </div>
                    <input
                      type="text"
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Order delivery notes..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                    <button
                      type="submit"
                      disabled={submitting || !selectedListing}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-40"
                    >
                      {submitting
                        ? 'Placing Order...'
                        : `Place Order (${Number(((selectedListing?.price_points || 0) * orderQty).toFixed(2))} pts)`}
                    </button>
                  </>
                )}
              </form>
            )}

            {!txReceipt && activeService === 'project_investment' && (
              <form onSubmit={handleProjectInvestSubmit} className="space-y-2.5 pt-1">
                {targetProjects.length === 0 ? (
                  <p className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 text-stone-500">
                    No open investment projects found under {targetUid || 'this Target UID'}.
                  </p>
                ) : (
                  <>
                    <div>
                      <label className="block font-medium mb-1">
                        Open Investment Project ({targetUid})
                      </label>
                      <select
                        value={selectedProjectId}
                        onChange={(e) => setSelectedProjectId(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                      >
                        {targetProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.project_code}) — Goal {p.investment_goal_points} pts
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2 items-end">
                      <div>
                        <label className="block font-medium mb-1">Investment Amount (pts)</label>
                        <input
                          type="number"
                          min={1}
                          step="1"
                          required
                          value={investAmount}
                          onChange={(e) => setInvestAmount(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        />
                      </div>
                      <div className="p-2 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 text-[11px] font-mono-tabular">
                        Share:{' '}
                        <strong>
                          {selectedProject?.investment_goal_points
                            ? Math.min(
                                100,
                                (investAmount / selectedProject.investment_goal_points) * 100
                              ).toFixed(2)
                            : '0.00'}
                          %
                        </strong>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting || !selectedProject}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-40"
                    >
                      {submitting ? 'Committing...' : `Commit Project Investment (${investAmount} pts)`}
                    </button>
                  </>
                )}
              </form>
            )}

            {!txReceipt && activeService === 'p2p_transfer' && (
              <form onSubmit={handleP2pSubmit} className="space-y-2.5 pt-1">
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-stone-100 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800">
                  <button
                    type="button"
                    onClick={() => setP2pSubMode('send')}
                    className={`flex-1 py-1.5 text-[11px] font-medium rounded-md ${
                      p2pSubMode === 'send'
                        ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                        : 'text-stone-500'
                    }`}
                  >
                    Send P2P to {targetUid || 'Target'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setP2pSubMode('redeem')}
                    className={`flex-1 py-1.5 text-[11px] font-medium rounded-md ${
                      p2pSubMode === 'redeem'
                        ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                        : 'text-stone-500'
                    }`}
                  >
                    Confirm P2P Code
                  </button>
                </div>

                {p2pSubMode === 'send' ? (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-medium mb-1">Points to Send</label>
                        <input
                          type="number"
                          min={1}
                          step="0.5"
                          required
                          value={p2pAmount}
                          onChange={(e) => setP2pAmount(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        />
                      </div>
                      <div>
                        <label className="block font-medium mb-1">Model</label>
                        <select
                          value={p2pModel}
                          onChange={(e) => setP2pModel(e.target.value as PaymentModel)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        >
                          <option value="One-Time">One-Time</option>
                          <option value="Monthly Installment">Monthly Installment</option>
                          <option value="Monthly Subscription">Monthly Subscription</option>
                        </select>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={p2pDesc}
                      onChange={(e) => setP2pDesc(e.target.value)}
                      placeholder="Transfer note..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-40"
                    >
                      {submitting
                        ? 'Issuing P2P...'
                        : `Issue P2P Transfer (${p2pAmount} pts → ${targetUid || 'Target'})`}
                    </button>
                  </>
                ) : (
                  <>
                    <input
                      type="text"
                      required
                      value={p2pRedeemCode}
                      onChange={(e) => setP2pRedeemCode(e.target.value.toUpperCase())}
                      placeholder="Enter P2P-XXXX-YYYY reference code..."
                      className="w-full px-2.5 py-2 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-40"
                    >
                      {submitting ? 'Confirming...' : 'Confirm & Settle P2P'}
                    </button>
                  </>
                )}
              </form>
            )}

            {!txReceipt && activeService === 'c2p_payment' && (
              <form onSubmit={handleC2pSubmit} className="space-y-2.5 pt-1">
                {targetOpenC2pRefs.length > 0 && (
                  <div>
                    <label className="block font-medium mb-1">
                      Open C2P References by {targetUid}
                    </label>
                    <select
                      value={c2pRefInput}
                      onChange={(e) => setC2pRefInput(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    >
                      {targetOpenC2pRefs.map((r) => (
                        <option key={r.id} value={r.ref_code}>
                          {r.ref_code} — {r.widget_name || r.description || 'Checkout'} ({r.points_amount} pts)
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block font-medium mb-1">C2P Reference Code</label>
                    <input
                      type="text"
                      required
                      value={c2pRefInput}
                      onChange={(e) => setC2pRefInput(e.target.value.toUpperCase())}
                      placeholder="C2P-XXXX-YYYY"
                      className="w-full px-2.5 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Qty</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={c2pQty}
                      onChange={(e) => setC2pQty(Math.max(1, Number(e.target.value)))}
                      className="w-full px-2.5 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  value={c2pNote}
                  onChange={(e) => setC2pNote(e.target.value)}
                  placeholder="Checkout note (optional)"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
                <button
                  type="submit"
                  disabled={submitting || !c2pRefInput.trim()}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-40"
                >
                  {submitting ? 'Settling C2P...' : `Pay C2P Reference`}
                </button>
              </form>
            )}

            {!txReceipt && activeService === 'confirmations' && (
              <div className="space-y-3 pt-1 max-h-64 overflow-y-auto">
                {pendingConfirmCount === 0 ? (
                  <p className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 text-stone-500 text-center">
                    No pending order deliveries or incoming P2P transfers to confirm.
                  </p>
                ) : (
                  <>
                    {pendingConfirmOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular font-semibold">
                            {ord.order_number} · {ord.seller_uid}
                          </span>
                          <span className="font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37] font-semibold">
                            {ord.total_points} pts
                          </span>
                        </div>
                        <input
                          type="url"
                          value={deliveryEvidenceMap[ord.id] || ''}
                          onChange={(e) =>
                            setDeliveryEvidenceMap((prev) => ({ ...prev, [ord.id]: e.target.value }))
                          }
                          placeholder="Delivery proof link (optional)..."
                          className="w-full px-2 py-1 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                        />
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={async () => {
                              setSubmitting(true);
                              try {
                                const ok = await confirmOrderDelivery({
                                  order: ord,
                                  status: 'Delivered',
                                  evidence: sanitizeExternalLink(deliveryEvidenceMap[ord.id]),
                                });
                                if (ok) {
                                  await emitRecordedSuccess({
                                    service: 'confirmation',
                                    serviceLabel: 'Delivery Confirmed',
                                    targetUid: ord.seller_uid,
                                    points: ord.total_points,
                                    status: 'Completed · Delivered',
                                    detail: `Confirmed delivery for ${ord.order_number}; seller ${ord.seller_uid} settled.`,
                                  });
                                }
                              } finally {
                                setSubmitting(false);
                              }
                            }}
                            className="flex-1 py-1.5 rounded bg-emerald-600 text-white font-semibold"
                          >
                            Confirm Delivered
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={async () => {
                              setSubmitting(true);
                              try {
                                const ok = await confirmOrderDelivery({
                                  order: ord,
                                  status: 'Partially Delivered',
                                  evidence: sanitizeExternalLink(deliveryEvidenceMap[ord.id]),
                                });
                                if (ok) {
                                  await emitRecordedSuccess({
                                    service: 'confirmation',
                                    serviceLabel: 'Partial Delivery',
                                    targetUid: ord.seller_uid,
                                    points: ord.total_points,
                                    status: 'Partially Delivered',
                                    detail: `Recorded partial delivery for ${ord.order_number}.`,
                                  });
                                }
                              } finally {
                                setSubmitting(false);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded border border-stone-300 dark:border-stone-700 font-medium"
                          >
                            Partial
                          </button>
                        </div>
                      </div>
                    ))}

                    {pendingIncomingP2p.map((ref) => (
                      <div
                        key={ref.id}
                        className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-mono-tabular font-semibold truncate">
                            {ref.ref_code} from {ref.issuer_uid}
                          </p>
                          <p className="text-[11px] text-stone-500 truncate">
                            {ref.points_amount} pts · {ref.description || 'P2P Transfer'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={async () => {
                            setSubmitting(true);
                            try {
                              const res = await redeemTransactionRef(ref.ref_code);
                              if (res.ok) {
                                await emitRecordedSuccess({
                                  service: 'p2p_transfer',
                                  serviceLabel: 'Incoming P2P Confirmed',
                                  targetUid: ref.issuer_uid,
                                  points: ref.points_amount,
                                  status: 'Confirmed',
                                  detail: `Confirmed receipt of ${ref.ref_code} (+${ref.points_amount} pts).`,
                                });
                              } else {
                                pushToast('error', res.message);
                              }
                            } finally {
                              setSubmitting(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold whitespace-nowrap shrink-0"
                        >
                          Confirm +{ref.points_amount}
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );

  if (isEmbed) return cardBody;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      {cardBody}
    </div>
  );
};
