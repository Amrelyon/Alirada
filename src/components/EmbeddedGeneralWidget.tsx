import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Globe,
  HandCoins,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Repeat,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { getEffectiveListingAvailability, useAlirada } from '../context/AliradaContext';
import { UNIVERSAL_SERVICES_MASTER_LIST } from '../data/masterData';
import { db as firebaseDb, isFirebaseConfigured } from '../lib/firebase';
import {
  convertUsdToCurrency,
  generateReceiptNumber,
  isControllerOfProjectOrEntity,
  resolveReceiptNumber,
} from '../lib/ledgerMath';
import { sanitizeExternalLink } from '../lib/mediaUtils';
import {
  decodeGeneralWidgetPreviewFromSearch,
  doesOriginMatchPlatformList,
  extractHostOriginFromBrowser,
} from '../lib/widgetPreview';
import {
  PaymentModel,
  PaymentWidgetConfig,
  PaymentWidgetServiceType,
  TriggerType,
  WidgetTargetBusinessConfig,
} from '../types/alirada';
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
  batch_payment: { label: 'Batch Payment', shortLabel: 'Batch Pay', icon: Layers },
  point_exchange: { label: 'P2P Cash Exchange', shortLabel: 'P2P Cash', icon: Repeat },
};

export const EmbeddedGeneralWidget: React.FC<EmbeddedGeneralWidgetProps> = ({
  mode = 'modal',
}) => {
  const {
    activeGeneralWidgetCode,
    setActiveGeneralWidgetCode,
    exitEmbedMode,
    paymentWidgets,
    widgetTargetConfigs,
    profiles,
    entities,
    listings,
    projects,
    orders,
    serviceLogs,
    transactionRefs,
    batchPayments,
    pointExchanges,
    currentMetrics,
    poolMetrics,
    systemConfig,
    isLiveFirestore,
    currentProfile,
    setAuthModalOpen,
    setInspectedUid,
    logService,
    confirmServiceLogReceipt,
    logRequestedServant,
    placeOrder,
    confirmOrderDelivery,
    investInProject,
    issueTransactionRef,
    redeemTransactionRef,
    saveBatchPayment,
    sendBatchPayment,
    createPointExchange,
    requestP2pCashIn,
    requestP2pCashOut,
    fulfillP2pCashIn,
    submitExchangeProof,
    releasePointExchange,
    recordWidgetUsage,
    notifyWidgetTriggerExecution,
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

  // Batch Payment inputs
  const [batchSubMode, setBatchSubMode] = useState<'new' | 'saved'>('new');
  const [batchName, setBatchName] = useState('Widget Batch Payout');
  const [batchDistMode, setBatchDistMode] = useState<'points' | 'percentage'>('points');
  const [batchPoolPts, setBatchPoolPts] = useState(100);
  const [batchRows, setBatchRows] = useState<{ uid: string; points: number; percentage: number }[]>([
    { uid: '', points: 25, percentage: 100 },
  ]);

  // P2P Cash Exchange inputs (Dynamic Karam USD Reference)
  const [excSubMode, setExcSubMode] = useState<'buy' | 'sell'>('buy');
  const [excActionKind, setExcActionKind] = useState<'accept_offer' | 'post_request'>('accept_offer');
  const [selectedExcId, setSelectedExcId] = useState('');
  const [excProofInput, setExcProofInput] = useState('');
  const [excPointsOffer, setExcPointsOffer] = useState(50);
  const [excCurrency, setExcCurrency] = useState('USD');
  const [excNotes, setExcNotes] = useState('');

  // Client UID trigger fields requested by Target UID
  const [clientFieldValues, setClientFieldValues] = useState<Record<string, string>>({});

  // Delivery Confirmation inputs
  const [deliveryEvidenceMap, setDeliveryEvidenceMap] = useState<Record<string, string>>({});
  const [hostReturnUrl, setHostReturnUrl] = useState('');
  const [hostExternalRef, setHostExternalRef] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [txReceipt, setTxReceipt] = useState<{
    receiptNumber?: string;
    serviceLabel: string;
    targetUid: string;
    points: number;
    status: string;
    detail: string;
    recordedAt: string;
    triggerType?: TriggerType | string;
    triggerPayload?: string;
    redirectUrl?: string;
    returnUrl?: string;
    clientInfo?: Record<string, string>;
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
    setClientFieldValues({});
    if (typeof window !== 'undefined') {
      const urlTarget = new URLSearchParams(window.location.search).get('target_uid');
      setTargetUidInput(urlTarget ? urlTarget.trim().toUpperCase() : '');
    } else {
      setTargetUidInput('');
    }
    if (!normalizedCode || normalizedCode === 'PUBLIC') return;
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

  const effectiveConfig = useMemo<PaymentWidgetConfig | undefined>(() => {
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
        trigger_type: (urlPreview.trigger_type as TriggerType) || 'None',
        trigger_payload: urlPreview.trigger_payload || '',
        required_client_fields: urlPreview.required_client_fields || [],
        status: 'Active' as const,
        usage_count: 0,
        created_at: new Date().toISOString(),
      };
    }
    if (normalizedCode === 'PUBLIC') {
      return {
        id: 'PUBLIC',
        widget_code: 'PUBLIC',
        owner_uid: 'PUBLIC',
        owner_auth_uid: '',
        title: 'Alirada Public Quick-Pay Widget',
        description:
          'Public platform widget: sign in with Alirada, enter your UID and the Target UID you are paying, and complete any enabled service.',
        enabled_services: Object.keys(SERVICE_META) as PaymentWidgetServiceType[],
        allowed_platform_urls: [],
        target_lock_mode: 'flexible',
        trigger_type: 'None',
        trigger_payload: '',
        required_client_fields: [],
        status: 'Active' as const,
        usage_count: 0,
        created_at: new Date().toISOString(),
      };
    }
    return undefined;
  }, [widgetRecord, urlPreview, normalizedCode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    setHostReturnUrl(sanitizeExternalLink(params.get('return_url') || undefined) || '');
    setHostExternalRef((params.get('ext_ref') || '').trim());
  }, [normalizedCode]);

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
        if (typeof data.return_url === 'string') {
          setHostReturnUrl(sanitizeExternalLink(data.return_url) || '');
        }
        if (typeof data.external_ref === 'string') {
          setHostExternalRef(data.external_ref.trim());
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
    if (normalizedCode === 'PUBLIC') return true;
    if (!isExternalIframe) return true; // Direct Alirada preview or same-origin host allowed
    if (!effectiveConfig.allowed_platform_urls || effectiveConfig.allowed_platform_urls.length === 0) {
      return true;
    }
    return doesOriginMatchPlatformList(
      verifiedExternalOrigin,
      effectiveConfig.allowed_platform_urls
    );
  }, [effectiveConfig, normalizedCode, isExternalIframe, verifiedExternalOrigin]);

  const unlockedServicesForCurrentPlatform = useMemo(() => {
    if (!effectiveConfig) return [] as PaymentWidgetServiceType[];
    return effectiveConfig.enabled_services.filter((svc) => {
      if (!isExternalIframe || normalizedCode === 'PUBLIC') return true;
      const scopedUrls = effectiveConfig.service_platform_map?.[svc];
      if (!scopedUrls || scopedUrls.length === 0) return platformLockVerified;
      return doesOriginMatchPlatformList(verifiedExternalOrigin, scopedUrls);
    });
  }, [effectiveConfig, normalizedCode, isExternalIframe, platformLockVerified, verifiedExternalOrigin]);

  const myUid = currentProfile.universal_id;
  const myBalance = currentMetrics?.balance ?? 0;
  const targetUid = (
    effectiveConfig?.target_lock_mode === 'locked_to_owner'
      ? effectiveConfig.owner_uid
      : targetUidInput
  )
    .trim()
    .toUpperCase();

  const matchesConfigPlatform = useMemo(() => {
    return (cfg: WidgetTargetBusinessConfig): boolean => {
      if (!cfg.platform_url) return false;
      if (isExternalIframe && verifiedExternalOrigin) {
        return doesOriginMatchPlatformList(verifiedExternalOrigin, [cfg.platform_url]);
      }
      if (effectiveConfig?.allowed_platform_urls?.length) {
        return effectiveConfig.allowed_platform_urls.some(
          (allowed) =>
            doesOriginMatchPlatformList(allowed, [cfg.platform_url || '']) ||
            doesOriginMatchPlatformList(cfg.platform_url || '', [allowed])
        );
      }
      return false;
    };
  }, [isExternalIframe, verifiedExternalOrigin, effectiveConfig]);

  const activeBusinessConfig = useMemo<WidgetTargetBusinessConfig | undefined>(() => {
    if (!targetUid || !/^UID-[0-9]+$/i.test(targetUid)) return undefined;
    const candidates = widgetTargetConfigs.filter(
      (c) => c.status === 'Active' && c.target_uid.trim().toUpperCase() === targetUid
    );
    if (candidates.length === 0) return undefined;

    const exactWidgetMatch = candidates.find(
      (c) => c.widget_code.trim().toUpperCase() === normalizedCode
    );
    if (exactWidgetMatch) return exactWidgetMatch;

    const platformMatch = candidates.find((c) => matchesConfigPlatform(c));
    if (platformMatch) return platformMatch;

    return candidates.find(
      (c) =>
        c.widget_code.trim() === '*' || c.widget_code.trim().toUpperCase() === 'PUBLIC'
    );
  }, [widgetTargetConfigs, targetUid, normalizedCode, matchesConfigPlatform]);

  const configuredBusinessesForWidget = useMemo<WidgetTargetBusinessConfig[]>(() => {
    if (effectiveConfig?.target_lock_mode === 'locked_to_owner') return [];
    const active = widgetTargetConfigs.filter((c) => c.status === 'Active');
    const score = (c: WidgetTargetBusinessConfig): number => {
      const code = c.widget_code.trim().toUpperCase();
      if (code === normalizedCode && normalizedCode !== 'PUBLIC') return 3;
      if (matchesConfigPlatform(c)) return 2;
      if (code === '*' || code === 'PUBLIC') return 1;
      return 0;
    };
    const byTarget = new Map<string, { cfg: WidgetTargetBusinessConfig; rank: number }>();
    active.forEach((cfg) => {
      const rank = score(cfg);
      if (rank === 0) return;
      const uid = cfg.target_uid.trim().toUpperCase();
      const existing = byTarget.get(uid);
      if (!existing || rank > existing.rank) {
        byTarget.set(uid, { cfg, rank });
      }
    });
    return Array.from(byTarget.values())
      .sort((a, b) => b.rank - a.rank)
      .slice(0, 8)
      .map((entry) => entry.cfg);
  }, [widgetTargetConfigs, normalizedCode, effectiveConfig?.target_lock_mode, matchesConfigPlatform]);

  const visibleServicesForTarget = useMemo(() => {
    if (!activeBusinessConfig) return unlockedServicesForCurrentPlatform;
    const bizSet = new Set(activeBusinessConfig.enabled_services);
    return unlockedServicesForCurrentPlatform.filter((svc) => bizSet.has(svc));
  }, [unlockedServicesForCurrentPlatform, activeBusinessConfig]);

  useEffect(() => {
    setClientFieldValues({});
  }, [targetUid, activeBusinessConfig?.id]);

  useEffect(() => {
    if (visibleServicesForTarget.length === 0) return;
    if (
      activeService !== 'confirmations' &&
      !visibleServicesForTarget.includes(activeService)
    ) {
      setActiveService(visibleServicesForTarget[0]);
    }
  }, [visibleServicesForTarget, activeService]);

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

  // targetUid & myUid computed above before hooks completion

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
      projects.filter((p) => {
        const parentEnt = p.entity_id ? entities.find((e) => e.id === p.entity_id) : undefined;
        const belongsToTarget =
          p.owner_uid.toUpperCase() === targetUid ||
          p.elected_ceo_uid?.toUpperCase() === targetUid ||
          parentEnt?.ceo_uid.toUpperCase() === targetUid ||
          parentEnt?.founder_uid.toUpperCase() === targetUid;
        return (
          belongsToTarget &&
          (p.investment_goal_points || 0) > 0 &&
          p.investment_status !== 'Closed' &&
          p.investment_status !== 'Deactivated'
        );
      }),
    [projects, entities, targetUid]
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

  const openPointExchanges = useMemo(() => {
    const available = pointExchanges.filter(
      (e) =>
        e.status === 'Escrow Locked' &&
        !e.is_deactivated &&
        e.seller_uid !== 'POOL' &&
        e.seller_uid !== 'OPEN' &&
        e.seller_uid.toUpperCase() !== myUid.toUpperCase() &&
        (e.exchange_mode !== 'P2P_CASH_IN' || e.buyer_uid?.toUpperCase() === myUid.toUpperCase())
    );
    const matchingTarget = available.filter(
      (e) => e.seller_uid.toUpperCase() === targetUid
    );
    return matchingTarget.length > 0 ? matchingTarget : available;
  }, [pointExchanges, myUid, targetUid]);

  const openCashInRequests = useMemo(() => {
    const available = pointExchanges.filter(
      (e) =>
        e.exchange_mode === 'P2P_CASH_IN' &&
        e.status === 'Open' &&
        !e.is_deactivated &&
        (e.buyer_uid || '').toUpperCase() !== myUid.toUpperCase()
    );
    const matchingTarget = available.filter(
      (e) => (e.buyer_uid || '').toUpperCase() === targetUid
    );
    return matchingTarget.length > 0 ? matchingTarget : available;
  }, [pointExchanges, myUid, targetUid]);

  const pendingReleaseExchanges = useMemo(
    () =>
      pointExchanges.filter(
        (e) =>
          e.seller_uid.toUpperCase() === myUid.toUpperCase() &&
          e.status === 'Proof Submitted'
      ),
    [pointExchanges, myUid]
  );

  const mySavedBatches = useMemo(
    () =>
      batchPayments.filter(
        (b) =>
          b.creator_uid.toUpperCase() === myUid.toUpperCase() &&
          b.funding_source !== 'PLATFORM_FEES'
      ),
    [batchPayments, myUid]
  );

  const pendingServiceConfirmations = useMemo(
    () =>
      serviceLogs.filter(
        (s) =>
          s.recipient_uid.toUpperCase() === myUid.toUpperCase() &&
          s.provider_uid.toUpperCase() !== myUid.toUpperCase() &&
          s.confirmation_status === 'Pending Confirmation'
      ),
    [serviceLogs, myUid]
  );

  const pendingConfirmCount =
    pendingServiceConfirmations.length +
    pendingConfirmOrders.length +
    pendingIncomingP2p.length +
    pendingReleaseExchanges.length;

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

  useEffect(() => {
    if (openPointExchanges.length > 0 && !openPointExchanges.some((e) => e.id === selectedExcId)) {
      setSelectedExcId(openPointExchanges[0].id);
    } else if (openPointExchanges.length === 0) {
      setSelectedExcId('');
    }
  }, [openPointExchanges, selectedExcId]);

  useEffect(() => {
    if (targetUid && batchRows.length === 1 && !batchRows[0].uid) {
      setBatchRows([{ ...batchRows[0], uid: targetUid }]);
    }
  }, [targetUid]);

  const allServicesList = useMemo(() => {
    const custom = systemConfig.custom_services.map((name) => ({ name }));
    return [...UNIVERSAL_SERVICES_MASTER_LIST, ...custom];
  }, [systemConfig.custom_services]);

  const selectedListing = useMemo(
    () => targetListings.find((l) => l.id === selectedListingId),
    [targetListings, selectedListingId]
  );

  const selectedProject = useMemo(
    () => targetProjects.find((p) => p.id === selectedProjectId),
    [targetProjects, selectedProjectId]
  );

  const isSelectedListingControllerBlocked = useMemo(() => {
    if (!selectedListing) return false;
    const lp = selectedListing.linked_project_id
      ? projects.find((p) => p.id === selectedListing.linked_project_id)
      : undefined;
    const le =
      (selectedListing.linked_entity_id
        ? entities.find((e) => e.id === selectedListing.linked_entity_id)
        : undefined) ||
      (lp?.entity_id ? entities.find((e) => e.id === lp.entity_id) : undefined);
    return Boolean((lp || le) && isControllerOfProjectOrEntity(currentProfile, lp, le));
  }, [selectedListing, projects, entities, currentProfile]);

  const isSelectedProjectControllerBlocked = useMemo(() => {
    if (!selectedProject) return false;
    const le = selectedProject.entity_id
      ? entities.find((e) => e.id === selectedProject.entity_id)
      : undefined;
    return isControllerOfProjectOrEntity(currentProfile, selectedProject, le);
  }, [selectedProject, entities, currentProfile]);

  if (!activeGeneralWidgetCode) return null;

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

  const resolvedTriggerType: TriggerType = activeBusinessConfig
    ? activeBusinessConfig.trigger_type || 'None'
    : effectiveConfig?.trigger_type || 'None';
  const resolvedTriggerPayload = activeBusinessConfig
    ? activeBusinessConfig.trigger_payload || ''
    : effectiveConfig?.trigger_payload || '';
  const configuredClientFields = activeBusinessConfig
    ? activeBusinessConfig.required_client_fields || []
    : effectiveConfig?.required_client_fields || [];

  const getCollectedClientInfo = () => {
    const byKey: Record<string, string> = {};
    const byLabel: Record<string, string> = {};
    configuredClientFields.forEach((f) => {
      const val = (clientFieldValues[f.key] || '').trim();
      if (val) {
        byKey[f.key] = val;
        byLabel[f.label] = val;
      }
    });
    return { byKey, byLabel };
  };

  const appendClientInfoNote = (rawNote: string, fallbackText: string): string => {
    const { byLabel } = getCollectedClientInfo();
    const pairs = Object.entries(byLabel).map(([lbl, val]) => `${lbl}: ${val}`);
    const base = rawNote.trim() ? `[Widget ${normalizedCode}] ${rawNote.trim()}` : fallbackText;
    if (pairs.length === 0) return base;
    return `${base} · [Client Info: ${pairs.join(' | ')}]`;
  };

  const validateClientFields = (): boolean => {
    for (const field of configuredClientFields) {
      const val = (clientFieldValues[field.key] || '').trim();
      if (field.required !== false && !val) {
        pushToast(
          'error',
          `Mandatory field: please enter "${field.label}" as required by Target UID.`
        );
        return false;
      }
      if (val && field.field_type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        pushToast('error', `Enter a valid email address for "${field.label}".`);
        return false;
      }
      if (val && field.field_type === 'url' && !sanitizeExternalLink(val)) {
        pushToast('error', `Enter a valid http:// or https:// URL for "${field.label}".`);
        return false;
      }
    }
    return true;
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
    return validateClientFields();
  };

  const buildTriggerUrl = (
    rawUrl: string | undefined,
    serviceKey: string,
    txTargetUid: string,
    pts: number,
    clientInfoByKey: Record<string, string>,
    receiptNumber?: string
  ): string => {
    const clean = sanitizeExternalLink(rawUrl);
    if (!clean) return '';
    try {
      const u = new URL(clean);
      u.searchParams.set('alirada_paid', '1');
      u.searchParams.set('widget_code', normalizedCode);
      u.searchParams.set('service', serviceKey);
      if (receiptNumber) u.searchParams.set('receipt_number', receiptNumber);
      u.searchParams.set('points', String(pts));
      u.searchParams.set('payer_uid', myUid);
      u.searchParams.set('target_uid', txTargetUid);
      if (hostExternalRef) u.searchParams.set('ext_ref', hostExternalRef);
      Object.entries(clientInfoByKey).forEach(([k, v]) => {
        u.searchParams.set(`ci_${k}`, v);
      });
      return u.toString();
    } catch {
      return clean;
    }
  };

  const emitRecordedSuccess = async (receipt: {
    receiptNumber?: string;
    service: PaymentWidgetServiceType | 'confirmation';
    serviceLabel: string;
    targetUid: string;
    points: number;
    status: string;
    detail: string;
  }) => {
    const now = new Date().toISOString();
    const resolvedReceiptNumber =
      receipt.receiptNumber || generateReceiptNumber(`W${receipt.service.slice(0, 3).toUpperCase()}`);
    const cfgTriggerType = resolvedTriggerType;
    const cfgTriggerPayload = resolvedTriggerPayload;
    const { byKey: clientInfoByKey, byLabel: clientInfoLabeled } = getCollectedClientInfo();

    const redirectUrl =
      cfgTriggerType === 'Redirect URL' && cfgTriggerPayload
        ? buildTriggerUrl(
            cfgTriggerPayload,
            receipt.service,
            receipt.targetUid,
            receipt.points,
            clientInfoByKey,
            resolvedReceiptNumber
          )
        : '';
    const returnUrl =
      hostReturnUrl && hostReturnUrl !== cfgTriggerPayload
        ? buildTriggerUrl(
            hostReturnUrl,
            receipt.service,
            receipt.targetUid,
            receipt.points,
            clientInfoByKey,
            resolvedReceiptNumber
          )
        : '';

    setTxReceipt({
      receiptNumber: resolvedReceiptNumber,
      serviceLabel: receipt.serviceLabel,
      targetUid: receipt.targetUid,
      points: receipt.points,
      status: receipt.status,
      detail: receipt.detail,
      recordedAt: now,
      triggerType: cfgTriggerType,
      triggerPayload: cfgTriggerPayload,
      redirectUrl: redirectUrl || undefined,
      returnUrl: returnUrl || undefined,
      clientInfo: Object.keys(clientInfoLabeled).length > 0 ? clientInfoLabeled : undefined,
    });
    if (widgetRecord) {
      await recordWidgetUsage(widgetRecord.id);
    }

    if (cfgTriggerType !== 'None' || Object.keys(clientInfoLabeled).length > 0) {
      await notifyWidgetTriggerExecution({
        widget_code: normalizedCode,
        target_uid: receipt.targetUid,
        service: receipt.serviceLabel,
        points: receipt.points,
        trigger_type: String(cfgTriggerType),
        trigger_payload: cfgTriggerPayload || undefined,
        client_info: clientInfoLabeled,
      });
    }

    const eventBody = {
      widget_code: normalizedCode,
      owner_uid: effectiveConfig?.owner_uid || '',
      business_config_code: activeBusinessConfig?.config_code || undefined,
      receipt_number: resolvedReceiptNumber,
      service: receipt.service,
      payer_uid: myUid,
      target_uid: receipt.targetUid,
      points: receipt.points,
      status: receipt.status,
      detail: receipt.detail,
      trigger_type: cfgTriggerType,
      trigger_payload: cfgTriggerPayload || undefined,
      client_info: clientInfoByKey,
      client_info_labeled: clientInfoLabeled,
      redirect_url: redirectUrl || returnUrl || undefined,
      external_ref: hostExternalRef || undefined,
      recorded_at: now,
    };

    notifyHost({
      type: 'ALIRADA_WIDGET_TX_RECORDED',
      ...eventBody,
    });

    if (cfgTriggerType !== 'None' || returnUrl || Object.keys(clientInfoByKey).length > 0) {
      notifyHost({
        type: 'ALIRADA_WIDGET_TRIGGER',
        ...eventBody,
      });
    }

    if (cfgTriggerType === 'Webhook/Notification' && cfgTriggerPayload) {
      const cleanHook = sanitizeExternalLink(cfgTriggerPayload);
      if (cleanHook) {
        fetch(cleanHook, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ type: 'ALIRADA_WIDGET_TRIGGER', ...eventBody }),
        }).catch(() => {});
      }
    }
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
        notes: appendClientInfoNote(
          srvNotes,
          `Recorded via Quick-Pay Widget ${normalizedCode}`
        ),
      });
      if (ok) {
        const pts = Number((Number(srvHours) * Number(srvHardship)).toFixed(2));
        await emitRecordedSuccess({
          service: 'service_log',
          serviceLabel: 'Service Log',
          targetUid,
          points: pts,
          status: 'Recorded',
          detail: `${srvType} · ${srvHours}h × ${srvHardship} hardship (+${pts} KRM earned by ${myUid})`,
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
        notes: appendClientInfoNote(
          reqNotes,
          `Requested Servant via Quick-Pay Widget ${normalizedCode}`
        ),
      });
      if (ok) {
        await emitRecordedSuccess({
          service: 'requested_servant',
          serviceLabel: 'Requested Servant',
          targetUid,
          points: Number(reqScore),
          status: 'Recorded',
          detail: `Requested servant deduction of ${reqScore} KRM against ${targetUid}`,
        });
        setReqNotes('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarketOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !validateReadyToTransact(true) ||
      !selectedListing ||
      isSelectedListingControllerBlocked ||
      submitting
    )
      return;
    setSubmitting(true);
    try {
      const ord = await placeOrder({
        listing: selectedListing,
        quantity: Number(orderQty),
        google_map_link: orderMapLink,
        notes: appendClientInfoNote(
          orderNotes,
          `Ordered via Quick-Pay Widget ${normalizedCode}`
        ),
      });
      if (ord) {
        await emitRecordedSuccess({
          receiptNumber: resolveReceiptNumber(ord.receipt_number, ord.order_number),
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
    if (
      !validateReadyToTransact(false) ||
      !selectedProject ||
      isSelectedProjectControllerBlocked ||
      submitting
    )
      return;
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
          detail: `Invested ${investAmount} KRM (${sharePct}% share) in ${selectedProject.name}`,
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
            receiptNumber:
              res.receiptNumber ||
              resolveReceiptNumber(res.ref?.receipt_number, p2pRedeemCode.trim().toUpperCase()),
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
        description: appendClientInfoNote(
          p2pDesc,
          `P2P transfer to ${targetUid} via Widget ${normalizedCode}`
        ),
        trigger_type: 'None',
      });
      if (created) {
        await emitRecordedSuccess({
          receiptNumber: resolveReceiptNumber(created.receipt_number, created.ref_code),
          service: 'p2p_transfer',
          serviceLabel: 'P2P Transfer Issued',
          targetUid,
          points: created.points_amount,
          status: 'Pending Confirmation',
          detail: `Ref ${created.ref_code} issued to ${targetUid} (settles only on receiver ${targetUid}'s confirmation)`,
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
        notes: appendClientInfoNote(c2pNote, `Paid via Quick-Pay Widget ${normalizedCode}`),
      });
      if (!res.ok) {
        pushToast('error', res.message);
      } else {
        await emitRecordedSuccess({
          receiptNumber:
            res.receiptNumber ||
            res.order?.receipt_number ||
            resolveReceiptNumber(res.ref?.receipt_number, c2pRefInput.trim().toUpperCase()),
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

  const handleBatchSubmit = async (e: React.FormEvent, saveOnly: boolean) => {
    e.preventDefault();
    if (!validateReadyToTransact(false) || submitting) return;
    const preparedRecipients = batchRows
      .map((r) => ({
        uid: (r.uid || targetUid).trim().toUpperCase(),
        points:
          batchDistMode === 'percentage'
            ? Number(((batchPoolPts * (Number(r.percentage) || 0)) / 100).toFixed(2))
            : Number((Number(r.points) || 0).toFixed(2)),
        ...(batchDistMode === 'percentage' ? { percentage: Number(r.percentage) || 0 } : {}),
        note: `Via Quick-Pay Widget ${normalizedCode}`,
      }))
      .filter((r) => /^UID-[0-9]+$/i.test(r.uid) && r.points > 0);

    if (preparedRecipients.length === 0) {
      pushToast('error', 'Enter at least one valid recipient UID and positive amount.');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await saveBatchPayment({
        batch_name: batchName.trim() || `Widget Batch (${normalizedCode})`,
        recipients: preparedRecipients,
        distribution_mode: batchDistMode,
        pool_points: batchDistMode === 'percentage' ? Number(batchPoolPts) : undefined,
        funding_source: 'PERSONAL',
        recurrence: 'Once',
        notes: appendClientInfoNote('', `Created via Quick-Pay Widget ${normalizedCode}`),
      });
      if (!saved) return;

      if (saveOnly) {
        await emitRecordedSuccess({
          service: 'batch_payment',
          serviceLabel: 'Batch Saved',
          targetUid: preparedRecipients.map((r) => r.uid).join(', '),
          points: saved.pool_points || 0,
          status: 'Saved Draft',
          detail: `${saved.batch_name} (${saved.batch_code}) saved for future transfers.`,
        });
        return;
      }

      const sent = await sendBatchPayment(saved.id, saved);
      if (sent) {
        const totalSent = Number(
          saved.recipients.reduce((s, r) => s + (Number(r.points) || 0), 0).toFixed(2)
        );
        await emitRecordedSuccess({
          service: 'batch_payment',
          serviceLabel: 'Batch Disbursed',
          targetUid: preparedRecipients.map((r) => r.uid).join(', '),
          points: totalSent,
          status: 'Sent',
          detail: `${saved.batch_name} (${saved.batch_code}) sent ${totalSent} KRM across ${saved.recipients.length} UID(s).`,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleExchangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (excSubMode === 'buy') {
      if (excActionKind === 'accept_offer' && openPointExchanges.length > 0 && selectedExcId) {
        if (!validateReadyToTransact(false) || !excProofInput.trim()) {
          if (!excProofInput.trim()) pushToast('error', 'Enter cash payment proof or reference.');
          return;
        }
        const chosen = openPointExchanges.find((ex) => ex.id === selectedExcId);
        if (!chosen) return;
        setSubmitting(true);
        try {
          const ok = await submitExchangeProof(selectedExcId, excProofInput.trim());
          if (ok) {
            await emitRecordedSuccess({
              receiptNumber: resolveReceiptNumber(chosen.receipt_number, chosen.exchange_code),
              service: 'point_exchange',
              serviceLabel: 'P2P Cash-In Proof Submitted',
              targetUid: chosen.seller_uid,
              points: chosen.points_requested,
              status: 'Proof Submitted',
              detail: `Submitted $${(chosen.usd_amount ?? chosen.points_requested * poolMetrics.karamUsdPeg).toFixed(2)} USD (${chosen.cash_amount} ${chosen.currency}) proof to ${chosen.seller_uid}.`,
            });
            setExcProofInput('');
          }
        } finally {
          setSubmitting(false);
        }
        return;
      }

      if (!validateReadyToTransact(false)) return;
      setSubmitting(true);
      try {
        const cleanKrm = Number(excPointsOffer) || 0;
        const ok = await requestP2pCashIn(
          cleanKrm,
          excCurrency,
          appendClientInfoNote(excNotes, `P2P Cash-In via Widget ${normalizedCode}`)
        );
        if (ok) {
          const usdAmt = Number((cleanKrm * poolMetrics.karamUsdPeg).toFixed(2));
          const fxAmt = convertUsdToCurrency(usdAmt, excCurrency, systemConfig);
          await emitRecordedSuccess({
            service: 'point_exchange',
            serviceLabel: 'P2P Cash-In Request Posted',
            targetUid: targetUid || 'OPEN',
            points: cleanKrm,
            status: 'Open',
            detail: `Posted request to buy +${cleanKrm} KRM for $${usdAmt} USD (${fxAmt} ${excCurrency} @ $${poolMetrics.karamUsdPeg}/KRM).`,
          });
          setExcNotes('');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!validateReadyToTransact(false)) return;
    setSubmitting(true);
    try {
      const cleanKrm = Number(excPointsOffer) || 0;
      const ok = await requestP2pCashOut(
        cleanKrm,
        excCurrency,
        appendClientInfoNote(excNotes, `P2P Cash-Out via Widget ${normalizedCode}`)
      );
      if (ok) {
        const usdOut = Number((cleanKrm * poolMetrics.karamUsdPeg).toFixed(2));
        const fxOut = convertUsdToCurrency(usdOut, excCurrency, systemConfig);
        await emitRecordedSuccess({
          service: 'point_exchange',
          serviceLabel: 'P2P Cash-Out Locked',
          targetUid: targetUid || myUid,
          points: cleanKrm,
          status: 'Escrow Locked',
          detail: `Locked ${cleanKrm} KRM @ $${poolMetrics.karamUsdPeg}/KRM → $${usdOut} USD (${fxOut} ${excCurrency}) for other users.`,
        });
        setExcNotes('');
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
            {normalizedCode === 'PUBLIC'
              ? 'PUBLIC · Universal Platform Widget · Multi-Business Target UID'
              : `${normalizedCode} · Owner ${effectiveConfig?.owner_uid || '—'} · ${
                  effectiveConfig?.allowed_platform_urls.length || 0
                } platform(s)`}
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
            {/* Authorized Platform Lock & Target UID Trigger Summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400">
              <span className="inline-flex items-center gap-1 truncate max-w-full">
                <Globe className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                {effectiveConfig.allowed_platform_urls.length > 0
                  ? `Locked Platforms: ${effectiveConfig.allowed_platform_urls.join(', ')}`
                  : 'Public General Widget · Multi-Platform Enabled'}
              </span>
              {resolvedTriggerType !== 'None' && (
                <span className="font-medium text-[#B88B1E] dark:text-[#D4AF37]">
                  Post-Pay Trigger: {resolvedTriggerType}
                  {activeBusinessConfig ? ` (${targetUid})` : ''}
                </span>
              )}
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
                    Balance: <strong>{myBalance.toFixed(2)} KRM</strong> · Floor:{' '}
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

                {/* Dynamic Business Setup Status & Configured Target Quick-Pick Chips */}
                {effectiveConfig.target_lock_mode === 'flexible' && (
                  <div className="pt-1.5 border-t border-stone-200 dark:border-stone-800 space-y-1.5">
                    {activeBusinessConfig ? (
                      <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 space-y-0.5">
                        <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Business Configured:{' '}
                            {activeBusinessConfig.business_title || targetUid} (
                            {activeBusinessConfig.config_code}) ·{' '}
                            {visibleServicesForTarget.length} service(s)
                          </span>
                        </p>
                        {activeBusinessConfig.description && (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-200/90">
                            {activeBusinessConfig.description}
                          </p>
                        )}
                      </div>
                    ) : targetUid && /^UID-[0-9]+$/i.test(targetUid) ? (
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Using platform default payment services for{' '}
                        <span className="font-mono-tabular font-semibold">{targetUid}</span>.
                      </p>
                    ) : (
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Enter a Target UID above to load their business payment configuration.
                      </p>
                    )}

                    {configuredBusinessesForWidget.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[10px] font-medium text-stone-500 dark:text-stone-400 mr-0.5">
                          Configured Businesses:
                        </span>
                        {configuredBusinessesForWidget.map((biz) => {
                          const selected = targetUid === biz.target_uid.toUpperCase();
                          return (
                            <button
                              key={biz.id}
                              type="button"
                              onClick={() => {
                                setTxReceipt(null);
                                setTargetUidInput(biz.target_uid.toUpperCase());
                              }}
                              className={`px-2 py-0.5 rounded border text-[10px] font-mono-tabular transition-colors ${
                                selected
                                  ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 border-transparent font-semibold'
                                  : 'bg-white dark:bg-[#12151B] border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-[#B88B1E]'
                              }`}
                            >
                              {biz.target_uid}
                              {biz.business_title ? ` · ${biz.business_title}` : ''}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Client UID Information Needed by Target UID for External Trigger Execution */}
            {isLiveFirestore && myUid !== 'GUEST' && configuredClientFields.length > 0 && !txReceipt && (
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-[#B88B1E]/35 dark:border-[#D4AF37]/35 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-stone-900 dark:text-stone-100">
                    Client Info for Target UID Trigger
                  </span>
                  <span
                    className={`text-[10px] font-mono-tabular font-semibold ${
                      configuredClientFields.some((f) => f.required !== false)
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-stone-500'
                    }`}
                  >
                    {configuredClientFields.some((f) => f.required !== false)
                      ? 'Mandatory where marked *'
                      : 'Optional'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {configuredClientFields.map((field) => (
                    <div
                      key={field.key}
                      className={configuredClientFields.length === 1 ? 'sm:col-span-2' : ''}
                    >
                      <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-300 mb-1">
                        {field.label}{' '}
                        {field.required !== false ? (
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">
                            * Mandatory
                          </span>
                        ) : (
                          <span className="text-stone-400">(optional)</span>
                        )}
                      </label>
                      <input
                        type={field.field_type || 'text'}
                        value={clientFieldValues[field.key] || ''}
                        onChange={(e) =>
                          setClientFieldValues((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}...`}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                      />
                    </div>
                  ))}
                </div>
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
                {visibleServicesForTarget.map((svc) => {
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
                      <span className="truncate">
                        {svc === 'point_exchange'
                          ? `Cash $${poolMetrics.karamUsdPeg.toFixed(2)}/KRM`
                          : meta.shortLabel}
                      </span>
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
              {visibleServicesForTarget.length === 0 && (
                <p className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-100 text-[11px]">
                  No overlapping payment services enabled between this platform widget and{' '}
                  {targetUid || 'this Target UID'}&apos;s business configuration.
                </p>
              )}
            </div>

            {/* Transaction Confirmation Receipt */}
            {txReceipt && (
              <div className="p-3.5 rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 space-y-1.5 text-xs">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-semibold text-emerald-900 dark:text-emerald-100">
                      {txReceipt.serviceLabel} · {txReceipt.points} KRM ({txReceipt.status})
                    </p>
                    {txReceipt.receiptNumber && (
                      <p className="text-[11px] font-mono-tabular font-semibold text-emerald-800 dark:text-emerald-200">
                        Receipt #: {txReceipt.receiptNumber}
                      </p>
                    )}
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-200">
                      {txReceipt.detail}
                    </p>
                    <p className="text-[11px] font-mono-tabular text-emerald-700 dark:text-emerald-300">
                      Recorded: {myUid} → {txReceipt.targetUid} · Balance: {myBalance.toFixed(2)} KRM
                    </p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                      External Event: <span className="font-mono font-semibold">ALIRADA_WIDGET_TX_RECORDED</span>
                      {txReceipt.triggerType && txReceipt.triggerType !== 'None'
                        ? ` · Trigger Executed: ${txReceipt.triggerType}`
                        : ''}
                      {txReceipt.triggerType === 'Access Grant' && txReceipt.triggerPayload
                        ? ` · Grant Key: ${txReceipt.triggerPayload}`
                        : ''}
                    </p>
                    {txReceipt.clientInfo && Object.keys(txReceipt.clientInfo).length > 0 && (
                      <div className="text-[11px] text-emerald-800 dark:text-emerald-200 pt-0.5">
                        <span className="font-semibold">Sent to Target UID Trigger:</span>{' '}
                        {Object.entries(txReceipt.clientInfo)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {txReceipt.redirectUrl && (
                    <a
                      href={txReceipt.redirectUrl}
                      target={isEmbed ? '_top' : '_blank'}
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-emerald-700"
                    >
                      Continue to External Website <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {txReceipt.returnUrl && (
                    <a
                      href={txReceipt.returnUrl}
                      target="_top"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-emerald-700"
                    >
                      Return to Service <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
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
            {!txReceipt &&
              visibleServicesForTarget.includes('service_log') &&
              activeService === 'service_log' && (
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
                    : `Record Service Log (+${Number((srvHours * srvHardship).toFixed(2))} KRM)`}
                </button>
              </form>
            )}

            {!txReceipt &&
              visibleServicesForTarget.includes('requested_servant') &&
              activeService === 'requested_servant' && (
              <form onSubmit={handleReqServantSubmit} className="space-y-2.5 pt-1">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium mb-1">Score to Deduct (KRM)</label>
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
                    : `Record Requested Servant (-${reqScore} KRM for ${targetUid || 'Target'})`}
                </button>
              </form>
            )}

            {!txReceipt &&
              visibleServicesForTarget.includes('marketplace_order') &&
              activeService === 'marketplace_order' && (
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
                            {l.title} — {l.price_points} KRM ({l.listing_type} · {l.payment_model})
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
                    {isSelectedListingControllerBlocked && (
                      <p className="p-2 rounded-lg border border-rose-400/50 bg-rose-50 dark:bg-rose-950/30 text-[11px] text-rose-800 dark:text-rose-200">
                        Entity Controller Self-Order Blocked: CEOs, Owners, Founders, and Delegates cannot order their own Entity&apos;s listing.
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={submitting || !selectedListing || isSelectedListingControllerBlocked}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-40"
                    >
                      {submitting
                        ? 'Placing Order...'
                        : isSelectedListingControllerBlocked
                          ? 'Controller Self-Order Blocked'
                          : `Place Order (${Number(((selectedListing?.price_points || 0) * orderQty).toFixed(2))} KRM)`}
                    </button>
                  </>
                )}
              </form>
            )}

            {!txReceipt &&
              visibleServicesForTarget.includes('project_investment') &&
              activeService === 'project_investment' && (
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
                            {p.name} ({p.project_code}) — Goal {p.investment_goal_points} KRM
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2 items-end">
                      <div>
                        <label className="block font-medium mb-1">Investment Amount (KRM)</label>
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
                    {isSelectedProjectControllerBlocked && (
                      <p className="p-2 rounded-lg border border-rose-400/50 bg-rose-50 dark:bg-rose-950/30 text-[11px] text-rose-800 dark:text-rose-200">
                        Controller Self-Investment Blocked: An Entity cannot issue rewards or dividends to its CEO, Owner, Founder, or controlling UID.
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={submitting || !selectedProject || isSelectedProjectControllerBlocked}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-40"
                    >
                      {submitting
                        ? 'Committing...'
                        : isSelectedProjectControllerBlocked
                          ? 'Controller Self-Investment Blocked'
                          : `Commit Project Investment (${investAmount} KRM)`}
                    </button>
                  </>
                )}
              </form>
            )}

            {!txReceipt &&
              visibleServicesForTarget.includes('p2p_transfer') &&
              activeService === 'p2p_transfer' && (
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
                        : `Issue P2P Transfer (${p2pAmount} KRM → ${targetUid || 'Target'})`}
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

            {!txReceipt &&
              visibleServicesForTarget.includes('c2p_payment') &&
              activeService === 'c2p_payment' && (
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
                          {r.ref_code} — {r.widget_name || r.description || 'Checkout'} ({r.points_amount} KRM)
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

            {!txReceipt &&
              visibleServicesForTarget.includes('batch_payment') &&
              activeService === 'batch_payment' && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-stone-100 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800">
                  <button
                    type="button"
                    onClick={() => setBatchSubMode('new')}
                    className={`flex-1 py-1.5 text-[11px] font-medium rounded-md ${
                      batchSubMode === 'new'
                        ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                        : 'text-stone-500'
                    }`}
                  >
                    New / Save Batch
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchSubMode('saved')}
                    className={`flex-1 py-1.5 text-[11px] font-medium rounded-md ${
                      batchSubMode === 'saved'
                        ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                        : 'text-stone-500'
                    }`}
                  >
                    Saved Batches ({mySavedBatches.length})
                  </button>
                </div>

                {batchSubMode === 'new' ? (
                  <form onSubmit={(e) => handleBatchSubmit(e, false)} className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={batchName}
                        onChange={(e) => setBatchName(e.target.value)}
                        placeholder="Batch title"
                        className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                      />
                      <select
                        value={batchDistMode}
                        onChange={(e) => setBatchDistMode(e.target.value as 'points' | 'percentage')}
                        className="px-2 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                      >
                        <option value="points">Fixed Points</option>
                        <option value="percentage">% of Added Points</option>
                      </select>
                    </div>

                    {batchDistMode === 'percentage' && (
                      <div>
                        <label className="block text-[11px] font-medium mb-1">
                          Total Added Pool Points to Divide (%)
                        </label>
                        <input
                          type="number"
                          min={1}
                          step="0.5"
                          value={batchPoolPts}
                          onChange={(e) => setBatchPoolPts(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        />
                      </div>
                    )}

                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {batchRows.map((row, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={row.uid}
                            onChange={(e) =>
                              setBatchRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, uid: e.target.value.toUpperCase() } : r
                                )
                              )
                            }
                            placeholder={targetUid || 'UID-2'}
                            className="flex-1 px-2 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                          />
                          <input
                            type="number"
                            min={0.1}
                            step="0.5"
                            value={batchDistMode === 'percentage' ? row.percentage : row.points}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setBatchRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? batchDistMode === 'percentage'
                                      ? { ...r, percentage: val }
                                      : { ...r, points: val }
                                    : r
                                )
                              );
                            }}
                            className="w-24 px-2 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                          />
                          <span className="text-[11px] font-mono-tabular text-stone-500 w-8">
                            {batchDistMode === 'percentage' ? '%' : 'KRM'}
                          </span>
                          {batchRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setBatchRows((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1 text-stone-400 hover:text-rose-600"
                              aria-label="Remove recipient"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setBatchRows((prev) => [
                          ...prev,
                          { uid: '', points: 10, percentage: 0 },
                        ])
                      }
                      className="text-[11px] font-medium text-[#B88B1E] dark:text-[#D4AF37] inline-flex items-center gap-1 hover:underline"
                    >
                      <Plus className="w-3 h-3" /> Add Recipient UID
                    </button>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={(e) => handleBatchSubmit(e as unknown as React.FormEvent, true)}
                        className="py-2 px-3 rounded-lg border border-stone-300 dark:border-stone-700 font-semibold disabled:opacity-40"
                      >
                        Save Batch
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="py-2 px-3 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-40"
                      >
                        {submitting ? 'Sending...' : 'Save & Send'}
                      </button>
                    </div>
                  </form>
                ) : mySavedBatches.length === 0 ? (
                  <p className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 text-stone-500 text-center">
                    No saved personal batches yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {mySavedBatches.map((b) => {
                      const tot = b.recipients.reduce((s, r) => s + (Number(r.points) || 0), 0);
                      return (
                        <div
                          key={b.id}
                          className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate">{b.batch_name}</p>
                            <p className="text-[11px] font-mono-tabular text-stone-500 truncate">
                              {b.recipients.length} UID(s) · {tot.toFixed(2)} KRM · Sent {b.send_count}×
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={async () => {
                              if (!validateReadyToTransact(false)) return;
                              setSubmitting(true);
                              try {
                                const ok = await sendBatchPayment(b.id, b);
                                if (ok) {
                                  await emitRecordedSuccess({
                                    service: 'batch_payment',
                                    serviceLabel: 'Saved Batch Sent',
                                    targetUid: b.recipients.map((r) => r.uid).join(', '),
                                    points: tot,
                                    status: 'Sent',
                                    detail: `${b.batch_name} disbursed ${tot.toFixed(2)} KRM.`,
                                  });
                                }
                              } finally {
                                setSubmitting(false);
                              }
                            }}
                            className="px-3 py-1.5 rounded bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold whitespace-nowrap shrink-0"
                          >
                            Send Now
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {!txReceipt &&
              visibleServicesForTarget.includes('point_exchange') &&
              activeService === 'point_exchange' && (
              <form onSubmit={handleExchangeSubmit} className="space-y-2.5 pt-1">
                <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1 text-[11px] font-mono-tabular">
                  <div className="flex items-center justify-between">
                    <span className="text-stone-500 font-sans">User-to-User Exchange Rate</span>
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      ${poolMetrics.karamUsdPeg.toFixed(2)} USD / KRM
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-500 font-sans">Open Cash-Out / Cash-In</span>
                    <span>
                      {poolMetrics.openCashOutKaram} KRM / {poolMetrics.openCashInKaram} KRM
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-stone-100 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800">
                  <button
                    type="button"
                    onClick={() => setExcSubMode('buy')}
                    className={`flex-1 py-1.5 text-[11px] font-medium rounded-md ${
                      excSubMode === 'buy'
                        ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                        : 'text-stone-500'
                    }`}
                  >
                    Cash In (${poolMetrics.karamUsdPeg.toFixed(2)}/KRM)
                  </button>
                  <button
                    type="button"
                    onClick={() => setExcSubMode('sell')}
                    className={`flex-1 py-1.5 text-[11px] font-medium rounded-md ${
                      excSubMode === 'sell'
                        ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                        : 'text-stone-500'
                    }`}
                  >
                    Cash Out (${poolMetrics.karamUsdPeg.toFixed(2)}/KRM)
                  </button>
                </div>

                {excSubMode === 'buy' && openPointExchanges.length > 0 && (
                  <div className="flex items-center gap-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setExcActionKind('accept_offer')}
                      className={`flex-1 py-1 px-2 rounded border ${
                        excActionKind === 'accept_offer'
                          ? 'border-[#B88B1E] dark:border-[#D4AF37] bg-[#B88B1E]/10 font-semibold'
                          : 'border-stone-300 dark:border-stone-700 text-stone-500'
                      }`}
                    >
                      Pay Open Offer ({openPointExchanges.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setExcActionKind('post_request')}
                      className={`flex-1 py-1 px-2 rounded border ${
                        excActionKind === 'post_request'
                          ? 'border-[#B88B1E] dark:border-[#D4AF37] bg-[#B88B1E]/10 font-semibold'
                          : 'border-stone-300 dark:border-stone-700 text-stone-500'
                      }`}
                    >
                      Post New Cash-In
                    </button>
                  </div>
                )}

                {excSubMode === 'buy' && excActionKind === 'accept_offer' && openPointExchanges.length > 0 ? (
                  <>
                    <select
                      value={selectedExcId}
                      onChange={(e) => setSelectedExcId(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    >
                      {openPointExchanges.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.seller_uid}: {ex.points_requested} KRM for $
                          {(ex.usd_amount ?? ex.points_requested * poolMetrics.karamUsdPeg).toFixed(0)} USD ({ex.cash_amount} {ex.currency})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={excProofInput}
                      onChange={(e) => setExcProofInput(e.target.value)}
                      placeholder="Cash transfer receipt / proof URL to seller..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-40"
                    >
                      {submitting ? 'Submitting...' : 'Cash In & Submit Payment Proof'}
                    </button>
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-medium mb-1">Karam (KRM)</label>
                        <input
                          type="number"
                          min={1}
                          step="0.5"
                          required
                          value={excPointsOffer}
                          onChange={(e) => setExcPointsOffer(Number(e.target.value))}
                          className="w-full px-2 py-1.5 font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        />
                      </div>
                      <div>
                        <label className="block font-medium mb-1">Currency</label>
                        <select
                          value={excCurrency}
                          onChange={(e) => setExcCurrency(e.target.value)}
                          className="w-full px-2 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        >
                          {Object.keys(poolMetrics.currencyRates).map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <p className="text-[11px] font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37]">
                      {excSubMode === 'buy'
                        ? `Pay $${(excPointsOffer * poolMetrics.karamUsdPeg).toFixed(2)} USD (${convertUsdToCurrency(excPointsOffer * poolMetrics.karamUsdPeg, excCurrency, systemConfig)} ${excCurrency}) to KRM seller`
                        : `Receive $${(excPointsOffer * poolMetrics.karamUsdPeg).toFixed(2)} USD (${convertUsdToCurrency(excPointsOffer * poolMetrics.karamUsdPeg, excCurrency, systemConfig)} ${excCurrency}) from KRM buyer`}
                    </p>

                    <input
                      type="text"
                      value={excNotes}
                      onChange={(e) => setExcNotes(e.target.value)}
                      placeholder="Settlement method / bank or cash notes..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-40"
                    >
                      {submitting
                        ? 'Submitting...'
                        : excSubMode === 'buy'
                          ? `Post Cash-In (+${excPointsOffer} KRM · $${(excPointsOffer * poolMetrics.karamUsdPeg).toFixed(0)} USD)`
                          : `Lock ${excPointsOffer} KRM Cash-Out ($${(excPointsOffer * poolMetrics.karamUsdPeg).toFixed(0)} USD)`}
                    </button>

                    {excSubMode === 'sell' && openCashInRequests.length > 0 && (
                      <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-1.5">
                        <p className="text-[11px] font-semibold text-stone-600 dark:text-stone-300">
                          Or fulfill an Open Cash-In Request:
                        </p>
                        {openCashInRequests.slice(0, 2).map((req) => (
                          <div
                            key={req.id}
                            className="p-2 rounded border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="font-mono-tabular truncate">
                              {req.buyer_uid}: {req.points_requested} KRM ($
                              {(req.usd_amount ?? req.points_requested * poolMetrics.karamUsdPeg).toFixed(0)} USD)
                            </span>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={async () => {
                                setSubmitting(true);
                                try {
                                  await fulfillP2pCashIn(req.id);
                                } finally {
                                  setSubmitting(false);
                                }
                              }}
                              className="px-2 py-1 rounded bg-emerald-600 text-white font-semibold shrink-0"
                            >
                              Lock &amp; Cash Out
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </form>
            )}

            {!txReceipt && activeService === 'confirmations' && (
              <div className="space-y-3 pt-1 max-h-64 overflow-y-auto">
                {pendingConfirmCount === 0 ? (
                  <p className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 text-stone-500 text-center">
                    No pending service logs, order deliveries, incoming P2P transfers, or escrow releases requiring your receiver confirmation.
                  </p>
                ) : (
                  <>
                    {pendingServiceConfirmations.map((srv) => (
                      <div
                        key={srv.id}
                        className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-amber-400/40 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular font-semibold">
                            {resolveReceiptNumber(srv.receipt_number, srv.log_number)} · From {srv.provider_uid}
                          </span>
                          <span className="font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37] font-semibold">
                            {srv.final_score} KRM
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-600 dark:text-stone-300 truncate">
                          {srv.service_type} ({srv.hours}h · {srv.logged_date}) · Receiver-only approval
                        </p>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={async () => {
                              setSubmitting(true);
                              try {
                                const ok = await confirmServiceLogReceipt(srv.id, 'Confirmed');
                                if (ok) {
                                  await emitRecordedSuccess({
                                    receiptNumber: resolveReceiptNumber(srv.receipt_number, srv.log_number),
                                    service: 'confirmation',
                                    serviceLabel: 'Service Receipt Confirmed',
                                    targetUid: srv.provider_uid,
                                    points: srv.final_score,
                                    status: 'Confirmed',
                                    detail: `Confirmed service receipt ${srv.log_number} from ${srv.provider_uid}.`,
                                  });
                                }
                              } finally {
                                setSubmitting(false);
                              }
                            }}
                            className="flex-1 py-1.5 rounded bg-emerald-600 text-white font-semibold"
                          >
                            Confirm Received
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={async () => {
                              setSubmitting(true);
                              try {
                                await confirmServiceLogReceipt(srv.id, 'Disputed');
                              } finally {
                                setSubmitting(false);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded border border-rose-400/60 text-rose-700 dark:text-rose-400 font-medium"
                          >
                            Dispute
                          </button>
                        </div>
                      </div>
                    ))}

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
                            {ord.total_points} KRM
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
                              if (!validateClientFields()) return;
                              setSubmitting(true);
                              try {
                                const ok = await confirmOrderDelivery({
                                  order: ord,
                                  status: 'Delivered',
                                  evidence: sanitizeExternalLink(deliveryEvidenceMap[ord.id]),
                                  notes: appendClientInfoNote('', `Delivery confirmed via Widget ${normalizedCode}`),
                                });
                                if (ok) {
                                  await emitRecordedSuccess({
                                    receiptNumber: resolveReceiptNumber(ord.receipt_number, ord.order_number),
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
                              if (!validateClientFields()) return;
                              setSubmitting(true);
                              try {
                                const ok = await confirmOrderDelivery({
                                  order: ord,
                                  status: 'Partially Delivered',
                                  evidence: sanitizeExternalLink(deliveryEvidenceMap[ord.id]),
                                  notes: appendClientInfoNote('', `Partial delivery confirmed via Widget ${normalizedCode}`),
                                });
                                if (ok) {
                                  await emitRecordedSuccess({
                                    receiptNumber: resolveReceiptNumber(ord.receipt_number, ord.order_number),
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
                            {ref.points_amount} KRM · {ref.description || 'P2P Transfer'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={async () => {
                            if (!validateClientFields()) return;
                            setSubmitting(true);
                            try {
                              const res = await redeemTransactionRef(ref.ref_code);
                              if (res.ok) {
                                await emitRecordedSuccess({
                                  receiptNumber:
                                    res.receiptNumber ||
                                    resolveReceiptNumber(ref.receipt_number, ref.ref_code),
                                  service: 'p2p_transfer',
                                  serviceLabel: 'Incoming P2P Confirmed',
                                  targetUid: ref.issuer_uid,
                                  points: ref.points_amount,
                                  status: 'Confirmed',
                                  detail: `Confirmed receipt of ${ref.ref_code} (+${ref.points_amount} KRM).`,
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

                    {pendingReleaseExchanges.map((ex) => (
                      <div
                        key={ex.id}
                        className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-mono-tabular font-semibold truncate">
                            {ex.exchange_code} · Buyer {ex.buyer_uid || '—'}
                          </p>
                          <p className="text-[11px] text-stone-500 truncate">
                            {ex.points_requested} KRM ({ex.cash_amount} {ex.currency}) · Proof:{' '}
                            {ex.payment_proof || 'Provided'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={async () => {
                            if (!validateClientFields()) return;
                            setSubmitting(true);
                            try {
                              const ok = await releasePointExchange(ex.id);
                              if (ok) {
                                await emitRecordedSuccess({
                                  receiptNumber: resolveReceiptNumber(ex.receipt_number, ex.exchange_code),
                                  service: 'point_exchange',
                                  serviceLabel: 'Escrow Released',
                                  targetUid: ex.buyer_uid || myUid,
                                  points: ex.points_requested,
                                  status: 'Released',
                                  detail: `Confirmed cash receipt & released ${ex.points_requested} KRM from ${ex.exchange_code} to ${ex.buyer_uid}.`,
                                });
                              }
                            } finally {
                              setSubmitting(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold whitespace-nowrap shrink-0"
                        >
                          Confirm Cash &amp; Release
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
