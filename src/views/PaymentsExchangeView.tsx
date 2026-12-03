import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Code2,
  Copy,
  ExternalLink,
  PauseCircle,
  Percent,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { getEffectiveListingAvailability, useAlirada } from '../context/AliradaContext';
import { BatchPayment, BatchRecipient, PaymentModel, TransactionRef, TriggerType } from '../types/alirada';
import { UserAvatar } from '../components/UserAvatar';
import { GeneralWidgetBuilder } from '../components/GeneralWidgetBuilder';
import { convertUsdToCurrency, karamToUsd, resolveReceiptNumber } from '../lib/ledgerMath';
import { encodeWidgetPreview } from '../lib/widgetPreview';

export const PaymentsExchangeView: React.FC = () => {
  const {
    currentProfile,
    isAdmin,
    profiles,
    listings,
    projects,
    orders,
    deliveries,
    metricsMap,
    poolMetrics,
    myObligationBoundary,
    systemConfig,
    transactionRefs,
    batchPayments,
    pointExchanges,
    paymentWidgets,
    issueTransactionRef,
    redeemTransactionRef,
    deactivateTransactionRef,
    deleteTransactionRef,
    confirmOrderDelivery,
    cancelPendingOrder,
    adminResolveObligation,
    saveBatchPayment,
    sendBatchPayment,
    deleteBatchPayment,
    requestBuyKaramFromPool,
    requestSellKaramToPool,
    submitExchangeProof,
    releasePointExchange,
    deactivatePointExchange,
    openUnifiedLedger,
    pushToast,
    setInspectedUid,
    setActiveCheckoutRefCode,
    pendingPayRef,
    clearPendingPayRef,
  } = useAlirada();

  const [subTab, setSubTab] = useState<'refs' | 'widgets' | 'batches' | 'exchange'>('refs');

  // C2P / P2P Issue Form
  const [refType, setRefType] = useState<'C2P' | 'P2P'>('C2P');
  const [pointsAmount, setPointsAmount] = useState(listings[0]?.price_points || 50);
  const [paymentModel, setPaymentModel] = useState<PaymentModel>(
    listings[0]?.payment_model || 'One-Time'
  );
  const [p2pTargetUid, setP2pTargetUid] = useState(
    profiles.find((p) => p.universal_id !== currentProfile.universal_id)?.universal_id || ''
  );
  const [p2pOpenVoucher, setP2pOpenVoucher] = useState(false);
  const [endDate, setEndDate] = useState('');
  const [linkedListingCode, setLinkedListingCode] = useState(listings[0]?.listing_code || '');
  const [widgetName, setWidgetName] = useState('Alirada Direct Checkout');
  const [refDesc, setRefDesc] = useState('');
  const [triggerType, setTriggerType] = useState<TriggerType>('Order Creation');
  const [triggerPayload, setTriggerPayload] = useState('');
  const [issuedRef, setIssuedRef] = useState<TransactionRef | null>(null);
  const [selectedApiRefCode, setSelectedApiRefCode] = useState<string | null>(null);
  const [apiTab, setApiTab] = useState<'sdk' | 'embed' | 'url'>('sdk');
  const [refFilter, setRefFilter] = useState<'ALL' | 'UNFULFILLED' | 'C2P' | 'P2P'>('ALL');

  // Redeem Ref Form
  const [redeemCode, setRedeemCode] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const otherMembers = useMemo(
    () => profiles.filter((p) => p.universal_id !== currentProfile.universal_id),
    [profiles, currentProfile.universal_id]
  );

  useEffect(() => {
    if (otherMembers.length > 0 && (!p2pTargetUid || p2pTargetUid === currentProfile.universal_id)) {
      setP2pTargetUid(otherMembers[0].universal_id);
    }
  }, [otherMembers, p2pTargetUid, currentProfile.universal_id]);

  useEffect(() => {
    if (pendingPayRef) {
      setSubTab('refs');
      setRedeemCode(pendingPayRef);
      clearPendingPayRef();
    }
  }, [pendingPayRef, clearPendingPayRef]);

  const selectedLinkedListing = listings.find((l) => l.listing_code === linkedListingCode);

  // Keep C2P payment amount & model matched to the selected Marketplace listing
  useEffect(() => {
    if (refType === 'C2P' && selectedLinkedListing) {
      setPointsAmount(selectedLinkedListing.price_points);
      setPaymentModel(selectedLinkedListing.payment_model);
    }
  }, [refType, selectedLinkedListing]);

  const linkedListingDeactivated = Boolean(
    selectedLinkedListing && getEffectiveListingAvailability(selectedLinkedListing) === 'Deactivated'
  );

  const filteredRefs = useMemo(() => {
    return transactionRefs.filter((r) => {
      if (refFilter === 'C2P') return r.ref_type === 'C2P';
      if (refFilter === 'P2P') return r.ref_type === 'P2P';
      if (refFilter === 'UNFULFILLED') {
        const linkedOrders = orders.filter(
          (o) => o.c2p_ref_code === r.ref_code || o.id === r.linked_order_id
        );
        const hasAwaiting = linkedOrders.some((o) => o.delivery_status === 'Awaiting');
        return (
          r.obligation_status === 'HasObligations' ||
          (r.ref_type === 'P2P' && r.status === 'Pending') ||
          hasAwaiting
        );
      }
      return true;
    });
  }, [transactionRefs, refFilter, orders]);

  // Batch Payments Form
  const [editingBatchId, setEditingBatchId] = useState<string | undefined>(undefined);
  const [batchName, setBatchName] = useState('');
  const [batchMode, setBatchMode] = useState<'points' | 'percentage'>('points');
  const [batchPoolPoints, setBatchPoolPoints] = useState<number>(100);
  const [batchRecurrence, setBatchRecurrence] = useState<'Once' | 'Weekly' | 'Monthly'>('Monthly');
  const [batchSchedule, setBatchSchedule] = useState('');
  const [batchNotes, setBatchNotes] = useState('');
  const [recipients, setRecipients] = useState<BatchRecipient[]>([
    { uid: 'UID-2', points: 25, percentage: 100, note: 'Field support' },
  ]);

  // Karam Reserve Pool Exchange Form
  const [poolMode, setPoolMode] = useState<'BUY' | 'SELL'>('BUY');
  const [excPoints, setExcPoints] = useState(10);
  const [excCurrency, setExcCurrency] = useState('USD');
  const [excBuyProof, setExcBuyProof] = useState('');
  const [excNotes, setExcNotes] = useState('');
  const [proofInputMap, setProofInputMap] = useState<Record<string, string>>({});

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    pushToast('success', 'Copied to clipboard.');
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleIssueRef = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetReceiver =
      refType === 'P2P' && !p2pOpenVoucher ? p2pTargetUid.trim().toUpperCase() : '';
    if (refType === 'P2P' && !p2pOpenVoucher && !targetReceiver) {
      pushToast('warning', 'Select a Receiver UID for P2P or enable Open Claim Voucher.');
      return;
    }
    const created = await issueTransactionRef({
      ref_type: refType,
      points_amount:
        refType === 'C2P' && selectedLinkedListing
          ? selectedLinkedListing.price_points
          : Number(pointsAmount),
      payment_model:
        refType === 'C2P' && selectedLinkedListing
          ? selectedLinkedListing.payment_model
          : paymentModel,
      counterparty_uid: targetReceiver || undefined,
      end_date: endDate || undefined,
      linked_listing_code: refType === 'C2P' && linkedListingCode ? linkedListingCode : undefined,
      widget_name: refType === 'C2P' ? widgetName : undefined,
      description: refDesc,
      trigger_type: triggerType,
      trigger_payload: triggerPayload,
    });
    if (created) setIssuedRef(created);
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = redeemCode.trim().toUpperCase();
    const matched = transactionRefs.find((r) => r.ref_code.toUpperCase() === clean);
    if (matched && matched.ref_type === 'C2P') {
      setActiveCheckoutRefCode(matched.ref_code);
      return;
    }
    const res = await redeemTransactionRef(redeemCode);
    if (!res.ok) {
      pushToast('error', res.message);
    } else {
      setRedeemCode('');
    }
  };

  const buildBatchPayload = () => ({
    id: editingBatchId,
    batch_name: batchName,
    recipients: recipients.map((r) => ({
      uid: r.uid.trim().toUpperCase(),
      points:
        batchMode === 'percentage'
          ? Number((((Number(batchPoolPoints) || 0) * (Number(r.percentage) || 0)) / 100).toFixed(2))
          : Number((Number(r.points) || 0).toFixed(2)),
      ...(batchMode === 'percentage' ? { percentage: Number(r.percentage) || 0 } : {}),
      note: r.note,
    })),
    distribution_mode: batchMode,
    pool_points:
      batchMode === 'percentage'
        ? Number(batchPoolPoints) || 0
        : Number(recipients.reduce((s, r) => s + (Number(r.points) || 0), 0).toFixed(2)),
    funding_source: 'PERSONAL' as const,
    scheduled_time: batchSchedule || undefined,
    recurrence: batchRecurrence,
    notes: batchNotes,
  });

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await saveBatchPayment(buildBatchPayload());
    if (saved) {
      setEditingBatchId(undefined);
      setBatchName('');
      setBatchNotes('');
    }
  };

  const handleSaveAndSendBatch = async () => {
    const saved = await saveBatchPayment(buildBatchPayload());
    if (saved) {
      await sendBatchPayment(saved.id, saved);
      setEditingBatchId(undefined);
      setBatchName('');
      setBatchNotes('');
    }
  };

  const handleLoadBatchTemplate = (b: BatchPayment) => {
    setEditingBatchId(b.obligation_status === 'None' ? b.id : undefined);
    setBatchName(b.batch_name);
    setBatchMode(b.distribution_mode || 'points');
    setBatchPoolPoints(b.pool_points || b.recipients.reduce((s, r) => s + r.points, 0));
    setBatchRecurrence(b.recurrence);
    setBatchSchedule(b.scheduled_time || '');
    setBatchNotes(b.notes || '');
    setRecipients(
      b.recipients.map((r) => ({
        uid: r.uid,
        points: r.points,
        percentage: r.percentage ?? 0,
        note: r.note || '',
      }))
    );
    pushToast('success', `Loaded "${b.batch_name}" into batch composer.`);
  };

  const splitBatchEquallyPct = () => {
    if (recipients.length === 0) return;
    const base = Math.floor(10000 / recipients.length) / 100;
    const remainder = Number((100 - base * (recipients.length - 1)).toFixed(2));
    setBatchMode('percentage');
    setRecipients((prev) =>
      prev.map((r, idx) => ({
        ...r,
        percentage: idx === 0 ? remainder : base,
      }))
    );
  };

  const handleCreatePoolExchange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (poolMode === 'BUY') {
      const ok = await requestBuyKaramFromPool(
        Number(excPoints),
        excCurrency,
        excBuyProof,
        excNotes
      );
      if (ok) {
        setExcBuyProof('');
        setExcNotes('');
      }
      return;
    }
    const ok = await requestSellKaramToPool(Number(excPoints), excCurrency, excNotes);
    if (ok) setExcNotes('');
  };

  const buildWidgetSnippet = (ref: TransactionRef) => {
    const linked = ref.linked_listing_code
      ? listings.find(
          (l) => l.listing_code.trim().toUpperCase() === ref.linked_listing_code?.trim().toUpperCase()
        )
      : undefined;
    const linkedProj = linked?.linked_project_id
      ? projects.find((p) => p.id === linked.linked_project_id)
      : undefined;
    const wp = encodeWidgetPreview(ref, linked, linkedProj?.name);
    const wpSuffix = wp ? `&wp=${encodeURIComponent(wp)}` : '';
    const unitPts = linked ? linked.price_points : ref.points_amount;
    const directUrl = `${window.location.origin}/?pay_ref=${encodeURIComponent(ref.ref_code)}${wpSuffix}`;
    const prodUrl = `https://alirada.com/?pay_ref=${encodeURIComponent(ref.ref_code)}`;
    const urlApi = `https://alirada.com/?pay_ref=${encodeURIComponent(ref.ref_code)}&qty=1&ext_ref=YOUR_ORDER_ID&return_url=${encodeURIComponent('https://your-service.com/payment-callback')}`;
    const embedUrl = `https://alirada.com/?pay_ref=${encodeURIComponent(ref.ref_code)}&embed=1${wpSuffix}`;
    const localEmbedUrl = `${window.location.origin}/?pay_ref=${encodeURIComponent(ref.ref_code)}&embed=1${wpSuffix}`;
    const iframeId = `alirada-c2p-${ref.ref_code.toLowerCase().replace(/[^a-z0-9-]/g, '')}`;

    const sdkSnippet = `<script src="https://alirada.com/c2p-sdk.js"></script>\n<button type="button" id="alirada-pay-btn-${ref.ref_code.toLowerCase()}">Pay ${unitPts} KRM via Alirada</button>\n<script>\n  document.getElementById('alirada-pay-btn-${ref.ref_code.toLowerCase()}').addEventListener('click', async function () {\n    try {\n      const receipt = await window.AliradaC2P.pay({\n        refCode: '${ref.ref_code}',\n        previewToken: '${wp}',\n        quantity: 1,\n        externalOrderId: 'EXT-ORD-' + Date.now(),\n        note: 'Checkout from external service',\n        returnUrl: window.location.href\n      });\n      console.log('Alirada C2P Paid:', receipt);\n      // receipt = { ref_code, order_id, order_number, points_amount, payer_uid, issuer_uid, external_order_id, paid_at }\n    } catch (err) {\n      console.warn('Payment cancelled or incomplete:', err.message);\n    }\n  });\n</script>`;

    const html = `<iframe\n  id="${iframeId}"\n  src="${embedUrl}"\n  title="${(linked?.title || ref.widget_name || 'Alirada C2P Checkout').replace(/"/g, '&quot;')}"\n  width="100%"\n  height="680"\n  style="border:0;max-width:560px;border-radius:12px;overflow:hidden"\n  allow="clipboard-write"\n></iframe>\n<script>\n// Trigger or configure from your external service:\n// document.getElementById('${iframeId}').contentWindow.postMessage({ type: 'ALIRADA_C2P_TRIGGER_PAY', ref_code: '${ref.ref_code}', quantity: 1, external_order_id: 'ORD-101' }, 'https://alirada.com');\nwindow.addEventListener('message', function (e) {\n  if (!e.data || e.data.ref_code !== '${ref.ref_code}') return;\n  if (e.data.type === 'ALIRADA_C2P_HEIGHT' && e.data.height) {\n    var el = document.getElementById('${iframeId}');\n    if (el) el.style.height = e.data.height + 'px';\n  }\n  if (e.data.type === 'ALIRADA_C2P_PAID' || e.data.type === 'ALIRADA_C2P_PAYMENT_CONFIRMED') {\n    console.log('Alirada C2P Paid:', e.data);\n  }\n});\n</script>`;
    return { directUrl, prodUrl, urlApi, embedUrl, localEmbedUrl, sdkSnippet, html };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-cinzel text-2xl font-bold text-stone-900 dark:text-stone-100">
            Payments, Batches &amp; Reserve Pool Exchange
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Open C2P checkout widgets &amp; API triggers, P2P transfers, batch payouts, and Karam Reserve Liquidity Pool exchange (1 KRM = ${poolMetrics.karamUsdPeg.toFixed(2)} USD)
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-lg self-start flex-wrap">
          {(
            [
              ['refs', `C2P / P2P Refs (${transactionRefs.length})`],
              ['widgets', `Quick-Pay Widget (${paymentWidgets.length})`],
              ['batches', `Batches (${batchPayments.length})`],
              ['exchange', `Reserve Pool (${pointExchanges.length})`],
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
          <button
            type="button"
            onClick={() =>
              openUnifiedLedger(
                currentProfile.universal_id && currentProfile.universal_id !== 'GUEST'
                  ? { scope: 'uid', uid: currentProfile.universal_id }
                  : { scope: 'all' }
              )
            }
            className="px-3 py-1.5 text-xs font-semibold rounded-md text-[#B88B1E] dark:text-[#D4AF37] hover:bg-white dark:hover:bg-[#1D222C] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
          >
            Unified Ledger <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {subTab === 'refs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Issue C2P / P2P Form */}
          <form
            onSubmit={handleIssueRef}
            className="lg:col-span-6 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs"
          >
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              Issue P2P / C2P Payment Reference
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Reference Type</label>
                <select
                  value={refType}
                  onChange={(e) => setRefType(e.target.value as 'C2P' | 'P2P')}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  <option value="C2P">C2P (Customer-to-Platform / Widget)</option>
                  <option value="P2P">P2P (Peer-to-Peer Transfer)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">
                  Amount (KRM)
                  {refType === 'C2P' && selectedLinkedListing && (
                    <span className="ms-1 text-[11px] text-[#B88B1E] dark:text-[#D4AF37]">
                      · Synced to {selectedLinkedListing.listing_code}
                    </span>
                  )}
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  readOnly={refType === 'C2P' && Boolean(selectedLinkedListing)}
                  value={pointsAmount}
                  onChange={(e) => setPointsAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] read-only:opacity-75"
                />
              </div>
            </div>

            {refType === 'P2P' && (
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="font-medium text-stone-800 dark:text-stone-200">
                    Intended Receiver UID {p2pOpenVoucher ? '(Optional Voucher Mode)' : '(Required)'}
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={p2pOpenVoucher}
                      onChange={(e) => setP2pOpenVoucher(e.target.checked)}
                      className="accent-[#B88B1E]"
                    />
                    Issue as Open Claim Voucher (No Fixed Receiver UID)
                  </label>
                </div>
                {!p2pOpenVoucher ? (
                  otherMembers.length > 0 ? (
                    <select
                      required
                      value={p2pTargetUid}
                      onChange={(e) => setP2pTargetUid(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                    >
                      {otherMembers.map((m) => (
                        <option key={m.universal_id} value={m.universal_id}>
                          {m.universal_id} — {m.full_name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      value={p2pTargetUid}
                      onChange={(e) => setP2pTargetUid(e.target.value)}
                      placeholder="Receiver UID (e.g. UID-2)"
                      className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                    />
                  )
                ) : (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    Open voucher mode: any verified member other than you may claim this P2P code until redeemed or recalled/cancelled.
                  </p>
                )}
              </div>
            )}

            {refType === 'C2P' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Linked Listing (Optional)</label>
                  <select
                    value={linkedListingCode}
                    onChange={(e) => setLinkedListingCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  >
                    <option value="">Standalone C2P (Custom Amount)</option>
                    {listings.map((l) => (
                      <option key={l.listing_code} value={l.listing_code}>
                        {l.listing_code} — {l.title} ({l.price_points} KRM)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Widget Title</label>
                  <input
                    type="text"
                    value={widgetName}
                    onChange={(e) => setWidgetName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Payment Model</label>
                <select
                  value={paymentModel}
                  disabled={refType === 'C2P' && Boolean(selectedLinkedListing)}
                  onChange={(e) => setPaymentModel(e.target.value as PaymentModel)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] disabled:opacity-75"
                >
                  <option value="One-Time">One-Time</option>
                  <option value="Monthly Installment">Monthly Installment</option>
                  <option value="Monthly Subscription">Monthly Subscription</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">End Date (Optional)</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Post-Payment Trigger</label>
                <select
                  value={triggerType}
                  onChange={(e) => setTriggerType(e.target.value as TriggerType)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  <option value="None">None</option>
                  <option value="Redirect URL">Redirect URL</option>
                  <option value="Webhook/Notification">Webhook/Notification</option>
                  <option value="Access Grant">Access Grant</option>
                  <option value="Order Creation">Order Creation</option>
                  <option value="Manual Verification Request">Manual Verification Request</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Trigger Payload / URL</label>
                <input
                  type="text"
                  value={triggerPayload}
                  onChange={(e) => setTriggerPayload(e.target.value)}
                  placeholder="https://... or Course ID"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              </div>
            </div>

            <input
              type="text"
              value={refDesc}
              onChange={(e) => setRefDesc(e.target.value)}
              placeholder="Reference description..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
            />

            {paymentModel !== 'One-Time' && (
              <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1 text-[11px]">
                <p className="font-semibold text-stone-800 dark:text-stone-200">
                  Obligation Boundary ({myObligationBoundary.dailyMaxHours}h/day × H
                  {myObligationBoundary.dailyMaxHardship} = {myObligationBoundary.cycleCapKaram} KRM/cycle)
                </p>
                <p className="font-mono-tabular text-stone-500">
                  Used: {myObligationBoundary.activeRecurringKaram} KRM · Remaining:{' '}
                  {myObligationBoundary.remainingRecurringKaram} KRM · Excess requires One-Time payment
                </p>
              </div>
            )}

            {refType === 'C2P' && linkedListingDeactivated && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                Note: {linkedListingCode} is currently deactivated. Existing orders must still be fulfilled, but new checkouts are paused until reactivated.
              </p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950"
            >
              {refType === 'C2P' ? 'Generate Open C2P Reference' : 'Generate P2P Reference'}
            </button>

            {issuedRef && (
              <div className="p-4 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-mono-tabular font-bold text-[#B88B1E] dark:text-[#D4AF37]">
                    {issuedRef.ref_code} ({issuedRef.status})
                  </span>
                  <div className="flex items-center gap-3">
                    {issuedRef.ref_type === 'C2P' && (
                      <button
                        type="button"
                        onClick={() => setActiveCheckoutRefCode(issuedRef.ref_code)}
                        className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Preview Checkout Card
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => copyText('refcode', issuedRef.ref_code)}
                      className="inline-flex items-center gap-1 text-xs hover:underline"
                    >
                      {copiedId === 'refcode' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      Copy Code
                    </button>
                  </div>
                </div>
                {issuedRef.ref_type === 'C2P' && (
                  <div className="space-y-2.5 pt-2 border-t border-stone-200 dark:border-stone-800">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Code2 className="w-3.5 h-3.5" /> External Service C2P API & Embed
                      </span>
                      <div className="flex items-center gap-3 flex-wrap">
                        <a
                          href={buildWidgetSnippet(issuedRef).localEmbedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" /> Open Embed View
                        </a>
                        <button
                          type="button"
                          onClick={() => copyText('payurl', buildWidgetSnippet(issuedRef).prodUrl)}
                          className="text-xs text-stone-600 dark:text-stone-300 hover:underline"
                        >
                          Copy alirada.com Link
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1 p-0.5 rounded-md bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800">
                        {(
                          [
                            ['sdk', 'JS Trigger API (SDK)'],
                            ['embed', 'Embed + PostMessage'],
                            ['url', 'Redirect Query API'],
                          ] as const
                        ).map(([tabKey, label]) => (
                          <button
                            key={tabKey}
                            type="button"
                            onClick={() => setApiTab(tabKey)}
                            className={`px-2 py-1 text-[11px] font-medium rounded ${
                              apiTab === tabKey
                                ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950'
                                : 'text-stone-600 dark:text-stone-300'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const s = buildWidgetSnippet(issuedRef);
                          copyText(
                            'snippet',
                            apiTab === 'sdk' ? s.sdkSnippet : apiTab === 'embed' ? s.html : s.urlApi
                          );
                        }}
                        className="text-xs text-[#B88B1E] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1"
                      >
                        {copiedId === 'snippet' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        Copy Active Code
                      </button>
                    </div>

                    <pre className="text-[11px] font-mono-tabular p-2.5 rounded bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 overflow-x-auto max-h-60">
                      {apiTab === 'sdk'
                        ? buildWidgetSnippet(issuedRef).sdkSnippet
                        : apiTab === 'embed'
                          ? buildWidgetSnippet(issuedRef).html
                          : buildWidgetSnippet(issuedRef).urlApi}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </form>

          {/* Redeem + Reference Ledger */}
          <div className="lg:col-span-6 space-y-6">
            <form
              onSubmit={handleRedeem}
              className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-3"
            >
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Redeem / Pay Reference Code
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Enter a P2P or C2P code issued by another member (self-redemption is blocked).
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={redeemCode}
                  onChange={(e) => setRedeemCode(e.target.value)}
                  placeholder="C2P-SOLAR-8841 or P2P-GIFT-3310"
                  className="flex-1 px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 whitespace-nowrap"
                >
                  Confirm & Settle
                </button>
              </div>
            </form>

            <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                  Reference Registry ({filteredRefs.length})
                </h2>
                <div className="flex items-center gap-1 flex-wrap text-[11px]">
                  {(
                    [
                      ['ALL', 'All'],
                      ['UNFULFILLED', 'Pending / Obligations'],
                      ['C2P', 'C2P'],
                      ['P2P', 'P2P'],
                    ] as const
                  ).map(([fk, fl]) => (
                    <button
                      key={fk}
                      type="button"
                      onClick={() => setRefFilter(fk)}
                      className={`px-2 py-1 rounded border font-medium ${
                        refFilter === fk
                          ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 border-transparent'
                          : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      {fl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="divide-y divide-stone-100 dark:divide-stone-800/70 max-h-[680px] overflow-y-auto pe-1">
                {filteredRefs.map((ref) => {
                  const isOwnerOrAdmin = ref.issuer_uid === currentProfile.universal_id || isAdmin;
                  const canPay =
                    (ref.status === 'Open' || ref.status === 'Pending') &&
                    ref.issuer_uid !== currentProfile.universal_id &&
                    (ref.ref_type === 'C2P' ||
                      !ref.counterparty_uid ||
                      ref.counterparty_uid.toUpperCase() === currentProfile.universal_id.toUpperCase());
                  const canDeactivateOrCancel =
                    isOwnerOrAdmin && (ref.status === 'Open' || ref.status === 'Pending');
                  const refReceipt = resolveReceiptNumber(ref.receipt_number, ref.ref_code);
                  const linkedRefOrders = orders.filter(
                    (o) =>
                      (o.c2p_ref_code && o.c2p_ref_code.toUpperCase() === ref.ref_code.toUpperCase()) ||
                      (ref.linked_order_id && o.id === ref.linked_order_id)
                  );
                  const settlements = ref.c2p_settlements || [];
                  const hasOpenObligation = ref.obligation_status === 'HasObligations';

                  return (
                    <div key={ref.id} className="py-3.5 space-y-2.5 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                              {ref.ref_code} · {ref.ref_type} · {ref.points_amount} KRM ($
                              {karamToUsd(ref.points_amount, systemConfig).toFixed(2)})
                              {ref.linked_listing_code ? ` · ${ref.linked_listing_code}` : ''}
                            </p>
                            {hasOpenObligation && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-mono-tabular text-[10px] font-semibold">
                                HasObligations
                              </span>
                            )}
                            {ref.ref_type === 'P2P' && ref.status === 'Pending' && !ref.counterparty_uid && (
                              <span className="px-1.5 py-0.5 rounded bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 text-[10px]">
                                Open Claim Voucher
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-mono-tabular text-emerald-700 dark:text-emerald-400">
                            Receipt: {refReceipt}
                          </p>
                          <p className="text-stone-500 dark:text-stone-400">
                            Issuer:{' '}
                            <button
                              type="button"
                              onClick={() => setInspectedUid(ref.issuer_uid)}
                              className="notranslate font-mono-tabular text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                              title="View Issuer UID Profile"
                            >
                              {ref.issuer_uid}
                            </button>{' '}
                            {ref.counterparty_uid ? `→ Receiver: ${ref.counterparty_uid} ` : ''}
                            · Trigger: {ref.trigger_type} · Status:{' '}
                            <span className="font-semibold text-stone-800 dark:text-stone-200">
                              {ref.status}
                            </span>
                            {ref.ref_type === 'C2P' && ` · Paid ${ref.payments_count || 0}×`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                          {ref.ref_type === 'C2P' && (ref.status === 'Open' || ref.status === 'Pending') && (
                            <>
                              <button
                                type="button"
                                onClick={() => setActiveCheckoutRefCode(ref.ref_code)}
                                className="px-2.5 py-1 rounded-md bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-medium inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                {canPay ? 'Pay Checkout' : 'Preview Card'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedApiRefCode((prev) =>
                                    prev === ref.ref_code ? null : ref.ref_code
                                  )
                                }
                                className={`px-2 py-1 rounded-md border inline-flex items-center gap-1 ${
                                  selectedApiRefCode === ref.ref_code
                                    ? 'border-[#B88B1E] dark:border-[#D4AF37] text-[#B88B1E] dark:text-[#D4AF37] bg-[#B88B1E]/10'
                                    : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                                }`}
                                title="View JS SDK, Embed HTML, and Query API Docs"
                              >
                                <Code2 className="w-3 h-3" />
                                API / Embed
                              </button>
                            </>
                          )}
                          {ref.ref_type === 'P2P' && canPay && (
                            <button
                              type="button"
                              onClick={() => redeemTransactionRef(ref.ref_code)}
                              className="px-2.5 py-1 rounded-md bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-medium"
                            >
                              Confirm Received (+{ref.points_amount} KRM)
                            </button>
                          )}
                          {canDeactivateOrCancel && (
                            <>
                              <button
                                type="button"
                                onClick={() => deactivateTransactionRef(ref.id, 'Deactivated')}
                                className="px-2 py-1 rounded-md border border-amber-400/50 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 inline-flex items-center gap-1"
                                title="Deactivate Reference (Active orders remain fulfillable)"
                              >
                                <PauseCircle className="w-3 h-3" /> Deactivate
                              </button>
                              <button
                                type="button"
                                onClick={() => deactivateTransactionRef(ref.id, 'Cancelled')}
                                className="px-2 py-1 rounded-md border border-rose-400/50 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10"
                                title="Cancel Reference"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                          {isAdmin && hasOpenObligation && (
                            <button
                              type="button"
                              onClick={() =>
                                adminResolveObligation('transaction_ref', ref.id, 'UNLOCK_ONLY', `Unlocked ${ref.ref_code} from Reference Registry`)
                              }
                              className="px-2 py-1 rounded-md border border-emerald-500/50 text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1"
                            >
                              <ShieldCheck className="w-3 h-3" /> Admin Unlock
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openUnifiedLedger({ search: ref.ref_code })}
                            className="px-2 py-1 rounded-md border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300"
                            title="Inspect in Unified Ledger"
                          >
                            Ledger
                          </button>
                          {isOwnerOrAdmin && ref.obligation_status === 'None' && (
                            <button
                              type="button"
                              onClick={() => deleteTransactionRef(ref.id)}
                              className="p-1 text-stone-400 hover:text-rose-600"
                              title="Delete Reference"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* All Issued Transactions & Fulfillment Controls Under This Reference Card */}
                      {(linkedRefOrders.length > 0 || settlements.length > 0) && (
                        <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1.5 text-[11px]">
                          <p className="font-semibold text-stone-700 dark:text-stone-300">
                            Issued Transactions under {ref.ref_code} ({linkedRefOrders.length} orders · {settlements.length} payments)
                          </p>
                          {linkedRefOrders.map((ord) => {
                            const ordRcp = resolveReceiptNumber(ord.receipt_number, ord.order_number);
                            const isBuyer = ord.buyer_uid === currentProfile.universal_id;
                            const isSeller = ord.seller_uid === currentProfile.universal_id;
                            const isAwaiting =
                              ord.delivery_status === 'Awaiting' &&
                              ord.order_status !== 'Completed' &&
                              ord.order_status !== 'Rejected' &&
                              ord.order_status !== 'Cancelled';
                            const linkedDel = deliveries.find((d) => d.order_id === ord.id);
                            return (
                              <div
                                key={ord.id}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1.5 border-t border-stone-200/70 dark:border-stone-800"
                              >
                                <div className="font-mono-tabular space-y-0.5">
                                  <span className="text-stone-900 dark:text-stone-100 font-semibold">
                                    {ord.order_number}
                                  </span>{' '}
                                  <span className="text-emerald-700 dark:text-emerald-400">
                                    ({ordRcp})
                                  </span>{' '}
                                  · {ord.buyer_uid} → {ord.seller_uid} · {ord.total_points} KRM ·{' '}
                                  <span
                                    className={
                                      ord.delivery_status === 'Delivered'
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : isAwaiting
                                          ? 'text-amber-700 dark:text-amber-400'
                                          : 'text-rose-700 dark:text-rose-400'
                                    }
                                  >
                                    {ord.delivery_status}
                                  </span>
                                  {linkedDel && ` · ${linkedDel.delivery_number}`}
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {isAwaiting && isBuyer && ord.buyer_uid !== ord.seller_uid && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        confirmOrderDelivery({
                                          order: ord,
                                          status: 'Delivered',
                                          notes: `Delivered against ${ref.ref_code}`,
                                        })
                                      }
                                      className="px-2 py-0.5 rounded bg-emerald-600 text-white font-semibold"
                                    >
                                      Confirm Delivered
                                    </button>
                                  )}
                                  {isAwaiting && (isBuyer || isSeller || isAdmin) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        cancelPendingOrder(ord.id, `Cancelled from ${ref.ref_code}`)
                                      }
                                      className="px-2 py-0.5 rounded border border-rose-400/60 text-rose-700 dark:text-rose-400 font-medium"
                                    >
                                      Cancel Pending
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                          {linkedRefOrders.length === 0 &&
                            settlements.map((st, idx) => (
                              <div
                                key={`${ref.id}_st_${idx}`}
                                className="flex items-center justify-between gap-2 pt-1.5 border-t border-stone-200/70 dark:border-stone-800 font-mono-tabular"
                              >
                                <span>
                                  {st.receipt_number || st.order_number} · Payer {st.payer_uid} · {st.points_amount} KRM ·{' '}
                                  {st.paid_at.slice(0, 10)}
                                </span>
                                <span className="text-emerald-700 dark:text-emerald-400">Settled</span>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {selectedApiRefCode && (() => {
                const targetRef = transactionRefs.find((r) => r.ref_code === selectedApiRefCode);
                if (!targetRef || targetRef.ref_type !== 'C2P') return null;
                const s = buildWidgetSnippet(targetRef);
                const codeContent =
                  apiTab === 'sdk' ? s.sdkSnippet : apiTab === 'embed' ? s.html : s.urlApi;
                return (
                  <div className="mt-3 p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10] space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                        External API Integration · {targetRef.ref_code}
                      </span>
                      <div className="flex items-center gap-2">
                        <a
                          href={s.localEmbedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" /> Test Embed
                        </a>
                        <button
                          type="button"
                          onClick={() => setSelectedApiRefCode(null)}
                          className="p-1 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
                          aria-label="Close API panel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1 p-0.5 rounded-md bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800">
                        {(
                          [
                            ['sdk', 'JS SDK (AliradaC2P.pay)'],
                            ['embed', 'Embed + Trigger API'],
                            ['url', 'Direct Query URL'],
                          ] as const
                        ).map(([tabKey, label]) => (
                          <button
                            key={tabKey}
                            type="button"
                            onClick={() => setApiTab(tabKey)}
                            className={`px-2 py-1 text-[11px] font-medium rounded ${
                              apiTab === tabKey
                                ? 'bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950'
                                : 'text-stone-600 dark:text-stone-300'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(`api_${targetRef.id}`, codeContent)}
                        className="text-xs text-[#B88B1E] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1"
                      >
                        {copiedId === `api_${targetRef.id}` ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        Copy Code
                      </button>
                    </div>
                    <pre className="text-[11px] font-mono-tabular p-2.5 rounded bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 overflow-x-auto max-h-60">
                      {codeContent}
                    </pre>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {subTab === 'batches' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveBatch}
            className="lg:col-span-5 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs"
          >
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              Create &amp; Save Batch Transfer
            </h2>
            <input
              type="text"
              required
              placeholder="Batch Name (e.g. Monthly Workshop Stipend)"
              value={batchName}
              onChange={(e) => setBatchName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
            />

            {/* Distribution Mode Switch */}
            <div className="space-y-2">
              <label className="block font-medium">Allocation Mode</label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-stone-100 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setBatchMode('points')}
                  className={`py-1.5 px-2 rounded text-xs font-medium ${
                    batchMode === 'points'
                      ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                      : 'text-stone-500 dark:text-stone-400'
                  }`}
                >
                  Specified Karam (KRM)
                </button>
                <button
                  type="button"
                  onClick={() => setBatchMode('percentage')}
                  className={`py-1.5 px-2 rounded text-xs font-medium inline-flex items-center justify-center gap-1 ${
                    batchMode === 'percentage'
                      ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                      : 'text-stone-500 dark:text-stone-400'
                  }`}
                >
                  <Percent className="w-3 h-3" /> Percentage (%) of Pool
                </button>
              </div>
            </div>

            {batchMode === 'percentage' && (
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-medium">Total Pool Karam to Divide (KRM)</label>
                  <button
                    type="button"
                    onClick={splitBatchEquallyPct}
                    className="text-[11px] font-medium text-[#B88B1E] dark:text-[#D4AF37] hover:underline"
                  >
                    Split 100% Equally
                  </button>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  value={batchPoolPoints}
                  onChange={(e) => setBatchPoolPoints(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <select
                value={batchRecurrence}
                onChange={(e) => setBatchRecurrence(e.target.value as 'Once' | 'Weekly' | 'Monthly')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              >
                <option value="Once">Once</option>
                <option value="Weekly">Weekly</option>
                <option value="Monthly">Monthly</option>
              </select>
              <input
                type="datetime-local"
                value={batchSchedule}
                onChange={(e) => setBatchSchedule(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium">Recipients ({recipients.length})</span>
                <button
                  type="button"
                  onClick={() =>
                    setRecipients((prev) => [
                      ...prev,
                      { uid: 'UID-4', points: 15, percentage: 0, note: '' },
                    ])
                  }
                  className="text-[#B88B1E] dark:text-[#D4AF37] inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Row
                </button>
              </div>
              {recipients.map((rec, idx) => {
                const rowPts =
                  batchMode === 'percentage'
                    ? Number(
                        (
                          ((Number(batchPoolPoints) || 0) * (Number(rec.percentage) || 0)) /
                          100
                        ).toFixed(2)
                      )
                    : Number(rec.points) || 0;
                return (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      placeholder="UID-2"
                      value={rec.uid}
                      onChange={(e) =>
                        setRecipients((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, uid: e.target.value } : r))
                        )
                      }
                      className="col-span-3 px-2 py-1.5 font-mono-tabular rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                    {batchMode === 'percentage' ? (
                      <div className="col-span-4 flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.1"
                          placeholder="%"
                          value={rec.percentage ?? 0}
                          onChange={(e) =>
                            setRecipients((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, percentage: Number(e.target.value) } : r
                              )
                            )
                          }
                          className="w-16 px-2 py-1.5 font-mono-tabular rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                        />
                        <span className="font-mono-tabular text-[11px] text-stone-500 whitespace-nowrap">
                          ={rowPts}
                        </span>
                      </div>
                    ) : (
                      <input
                        type="number"
                        min={0.01}
                        step="0.01"
                        placeholder="KRM"
                        value={rec.points}
                        onChange={(e) =>
                          setRecipients((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, points: Number(e.target.value) } : r
                            )
                          )
                        }
                        className="col-span-4 px-2 py-1.5 font-mono-tabular rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                      />
                    )}
                    <input
                      type="text"
                      placeholder="Note"
                      value={rec.note || ''}
                      onChange={(e) =>
                        setRecipients((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, note: e.target.value } : r))
                        )
                      }
                      className="col-span-4 px-2 py-1.5 rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                    />
                    <div className="col-span-1 text-end">
                      {recipients.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setRecipients((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1 text-stone-400 hover:text-rose-600"
                          title="Remove recipient"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              <p className="text-[11px] font-mono-tabular text-stone-500 dark:text-stone-400 pt-1">
                {batchMode === 'percentage'
                  ? `Allocated: ${recipients
                      .reduce((s, r) => s + (Number(r.percentage) || 0), 0)
                      .toFixed(1)}% = ${recipients
                      .reduce(
                        (s, r) =>
                          s + ((Number(batchPoolPoints) || 0) * (Number(r.percentage) || 0)) / 100,
                        0
                      )
                      .toFixed(2)} KRM`
                  : `Total Batch Payout: ${recipients
                      .reduce((s, r) => s + (Number(r.points) || 0), 0)
                      .toFixed(2)} KRM`}
              </p>
            </div>

            <input
              type="text"
              placeholder="Batch notes..."
              value={batchNotes}
              onChange={(e) => setBatchNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="submit"
                className="w-full py-2.5 px-3 text-xs font-semibold rounded-lg border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> Save for Future Transfer
              </button>
              <button
                type="button"
                onClick={handleSaveAndSendBatch}
                className="w-full py-2.5 px-3 text-xs font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 inline-flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" /> Save &amp; Send Now
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              Saved Templates &amp; Disbursed Batches
            </h2>
            <div className="divide-y divide-stone-100 dark:divide-stone-800/70">
              {batchPayments.map((b) => {
                const sum = b.recipients.reduce((acc, r) => acc + (Number(r.points) || 0), 0);
                const isFeePool = b.funding_source === 'PLATFORM_FEES';
                const canSend = !isFeePool || isAdmin;
                return (
                  <div key={b.id} className="py-3.5 space-y-2.5 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <p className="font-semibold text-sm text-stone-900 dark:text-stone-100">
                          {b.batch_name}{' '}
                          <span className="font-mono-tabular text-xs font-normal text-stone-500">
                            ({b.batch_code}){isFeePool ? ' · Platform Fee Pool' : ''}
                          </span>
                        </p>
                        <p className="text-stone-500 dark:text-stone-400 font-mono-tabular">
                          Issuer: {b.creator_uid} · Receipt:{' '}
                          {resolveReceiptNumber(b.receipt_number, b.batch_code)} ·{' '}
                          {b.recipients.length} recipients · {sum} KRM/run ·{' '}
                          {b.distribution_mode === 'percentage'
                            ? `% of ${b.pool_points || sum} KRM`
                            : 'Specified KRM'}{' '}
                          · {b.recurrence} · Sent {b.send_count}× · Obligation: {b.obligation_status}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {!isFeePool && (
                          <button
                            type="button"
                            onClick={() => handleLoadBatchTemplate(b)}
                            className="px-2.5 py-1.5 rounded-md border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 font-medium inline-flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" /> Load
                          </button>
                        )}
                        {canSend && (
                          <button
                            type="button"
                            onClick={() => sendBatchPayment(b.id)}
                            className="px-3 py-1.5 rounded-md bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold inline-flex items-center gap-1"
                          >
                            <Send className="w-3.5 h-3.5" />
                            {b.send_count > 0 ? 'Re-Send Batch' : 'Send Now'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openUnifiedLedger({ search: b.batch_code, category: 'Batch' })}
                          className="px-2 py-1.5 rounded-md border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300"
                        >
                          Ledger
                        </button>
                        {b.obligation_status === 'None' && (
                          <button
                            type="button"
                            onClick={() => deleteBatchPayment(b.id)}
                            className="p-1.5 text-stone-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1 text-[11px]">
                      <p className="font-semibold text-stone-700 dark:text-stone-300">
                        Disbursement Splits Under {b.batch_code} ({b.recipients.length} recipients ·{' '}
                        {b.send_count > 0 ? `Disbursed ${b.send_count}×` : 'Saved Template (Awaiting Send)'})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {b.recipients.map((rec, idx) => (
                          <span
                            key={`${b.id}-rec-${idx}`}
                            className="px-2 py-0.5 rounded border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#12151B] font-mono-tabular"
                          >
                            {rec.uid}: +{rec.points} KRM
                            {rec.percentage !== undefined ? ` (${rec.percentage}%)` : ''}
                            {rec.note ? ` · ${rec.note}` : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {subTab === 'exchange' && (
        <div className="space-y-6">
          {/* Reserve Pool Liquidity & Aligned Currency Peg Header */}
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4 text-xs">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p className="text-stone-500 dark:text-stone-400">Reserve Pool Cash Liquidity</p>
                <p className="text-xl font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                  ${poolMetrics.reservePoolUsd.toFixed(2)} USD
                </p>
                <p className="text-[11px] font-mono-tabular text-stone-500">
                  Available: ${poolMetrics.availablePoolUsd.toFixed(2)} (Locked: $
                  {poolMetrics.pendingCashOutCommittedUsd.toFixed(2)})
                </p>
              </div>
              <div>
                <p className="text-stone-500 dark:text-stone-400">Active Positive Karam</p>
                <p className="text-xl font-mono-tabular font-bold text-stone-900 dark:text-stone-100">
                  {poolMetrics.totalActivePositiveKaram.toFixed(2)} KRM
                </p>
                <p className="text-[11px] font-mono-tabular text-stone-500">
                  Sum of positive balances across active UIDs
                </p>
              </div>
              <div>
                <p className="text-stone-500 dark:text-stone-400">Cash-Out Value (Backed Rate)</p>
                <p className="text-xl font-mono-tabular font-bold text-[#B88B1E] dark:text-[#D4AF37]">
                  ${poolMetrics.cashOutRateUsd.toFixed(4)} / KRM
                </p>
                <p className="text-[11px] font-mono-tabular text-stone-500">
                  min(${poolMetrics.karamUsdPeg.toFixed(2)}, Reserve ÷ Active +KRM) · {poolMetrics.pegRatioPct}% peg
                </p>
              </div>
              <div>
                <p className="text-stone-500 dark:text-stone-400">Buy-In Fixed Price</p>
                <p className="text-xl font-mono-tabular font-bold text-stone-900 dark:text-stone-100">
                  ${poolMetrics.buyRateUsd.toFixed(2)} USD / KRM
                </p>
                <p className="text-[11px] text-stone-500">
                  Cash buy-ins fund the shared Reserve Pool
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center gap-2 font-mono-tabular">
              <span className="font-sans font-semibold text-stone-700 dark:text-stone-300 me-1">
                1 Karam (${poolMetrics.karamUsdPeg.toFixed(2)} USD) Aligned World Rates:
              </span>
              {Object.entries(poolMetrics.currencyRates).map(([cur, rate]) => (
                <span
                  key={cur}
                  className="px-2 py-0.5 rounded border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-[#0B0D10]"
                >
                  {(poolMetrics.karamUsdPeg * rate).toFixed(2)} {cur}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreatePoolExchange}
              className="lg:col-span-5 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4 text-xs"
            >
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Karam Reserve Liquidity Pool Exchange
              </h2>
              <p className="text-stone-500 dark:text-stone-400 leading-relaxed">
                Buy Karam at the fixed <strong>${poolMetrics.buyRateUsd.toFixed(2)} USD/KRM</strong> rate (your cash adds to the shared Reserve Pool), or redeem positive earned Karam at the live pool-backed cash-out rate (capped at the $10.00 USD anchor). Peer-to-peer work &amp; transfers continue freely via Service Ledger and P2P/C2P.
              </p>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-stone-100 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setPoolMode('BUY')}
                  className={`py-2 px-3 rounded-md font-semibold transition-colors ${
                    poolMode === 'BUY'
                      ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                      : 'text-stone-500 dark:text-stone-400'
                  }`}
                >
                  Buy Karam (${poolMetrics.buyRateUsd}/KRM)
                </button>
                <button
                  type="button"
                  onClick={() => setPoolMode('SELL')}
                  className={`py-2 px-3 rounded-md font-semibold transition-colors ${
                    poolMode === 'SELL'
                      ? 'bg-white dark:bg-[#1D222C] text-stone-900 dark:text-stone-100 shadow-sm'
                      : 'text-stone-500 dark:text-stone-400'
                  }`}
                >
                  Cash Out Karam
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Karam Amount (KRM)</label>
                  <input
                    type="number"
                    min={0.5}
                    step="0.5"
                    required
                    value={excPoints}
                    onChange={(e) => setExcPoints(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Settlement Currency</label>
                  <select
                    value={excCurrency}
                    onChange={(e) => setExcCurrency(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                  >
                    {Object.keys(poolMetrics.currencyRates).map((c) => (
                      <option key={c} value={c}>
                        {c} (1 USD = {poolMetrics.currencyRates[c]} {c})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {poolMode === 'BUY' ? (
                <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1.5 font-mono-tabular">
                  <p className="font-sans font-semibold text-stone-800 dark:text-stone-200">
                    Fixed Buy-In Summary
                  </p>
                  <p className="text-lg font-bold text-[#B88B1E] dark:text-[#D4AF37]">
                    ${(excPoints * poolMetrics.buyRateUsd).toFixed(2)} USD ({convertUsdToCurrency(excPoints * poolMetrics.buyRateUsd, excCurrency, systemConfig)} {excCurrency})
                  </p>
                  <p className="text-[11px] text-stone-500 font-sans">
                    Cash deposit enters Reserve Pool upon Admin verification and credits +{excPoints} KRM to {currentProfile.universal_id}.
                  </p>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1.5 font-mono-tabular">
                  <p className="font-sans font-semibold text-stone-800 dark:text-stone-200">
                    Reserve Pool Cash-Out Quote
                  </p>
                  <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
                    ${(excPoints * poolMetrics.cashOutRateUsd).toFixed(2)} USD ({convertUsdToCurrency(excPoints * poolMetrics.cashOutRateUsd, excCurrency, systemConfig)} {excCurrency})
                  </p>
                  <p className="text-[11px] text-stone-500">
                    Your positive balance: {Math.max(0, metricsMap[currentProfile.universal_id]?.balance ?? 0).toFixed(2)} KRM · Rate: ${poolMetrics.cashOutRateUsd.toFixed(4)}/KRM
                  </p>
                </div>
              )}

              {poolMode === 'BUY' && (
                <input
                  type="text"
                  required
                  placeholder="Wire / Bank deposit reference or proof URL..."
                  value={excBuyProof}
                  onChange={(e) => setExcBuyProof(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                />
              )}

              <input
                type="text"
                placeholder={
                  poolMode === 'BUY'
                    ? 'Deposit bank / transfer reference notes...'
                    : 'Payout destination (IBAN, Wise, bank reference)...'
                }
                value={excNotes}
                onChange={(e) => setExcNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
              />
              <button
                type="submit"
                className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950"
              >
                {poolMode === 'BUY'
                  ? `Submit $${(excPoints * poolMetrics.buyRateUsd).toFixed(2)} Buy-In for +${excPoints} KRM`
                  : `Lock ${excPoints} KRM for Pool Cash-Out ($${(excPoints * poolMetrics.cashOutRateUsd).toFixed(2)})`}
              </button>
            </form>

            <div className="lg:col-span-7 bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Reserve Pool Exchange &amp; Settlement Ledger
              </h2>
              <div className="divide-y divide-stone-100 dark:divide-stone-800/70">
                {pointExchanges.map((exc) => {
                  const mode = exc.exchange_mode || 'P2P_SWAP';
                  const isBuyPool = mode === 'BUY_FROM_POOL';
                  const isSellPool = mode === 'SELL_TO_POOL';
                  const isSeller = exc.seller_uid === currentProfile.universal_id;
                  const isBuyer = exc.buyer_uid === currentProfile.universal_id;
                  const ownerUid = isBuyPool ? exc.buyer_uid || currentProfile.universal_id : exc.seller_uid;
                  const usdEq = Number(exc.usd_amount ?? (isBuyPool ? exc.points_requested * poolMetrics.karamUsdPeg : 0)).toFixed(2);
                  return (
                    <div key={exc.id} className="py-3.5 space-y-2 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <UserAvatar universalId={ownerUid === 'POOL' ? currentProfile.universal_id : ownerUid} showUid />
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  isBuyPool
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                    : isSellPool
                                      ? 'bg-[#B88B1E]/15 text-[#B88B1E] dark:text-[#D4AF37]'
                                      : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                                }`}
                              >
                                {isBuyPool ? 'POOL BUY-IN' : isSellPool ? 'POOL CASH-OUT' : 'P2P SWAP'}
                              </span>
                              <p className="font-mono-tabular font-semibold text-sm text-stone-900 dark:text-stone-100">
                                {exc.points_requested} KRM · ${usdEq} USD ({exc.cash_amount} {exc.currency})
                              </p>
                            </div>
                            <p className="text-stone-500 font-mono-tabular">
                              {exc.exchange_code} · Receipt: {resolveReceiptNumber(exc.receipt_number, exc.exchange_code)} · Status: {exc.status}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {((isSellPool && (isSeller || isAdmin) && exc.status === 'Escrow Locked') ||
                            (isBuyPool && (isBuyer || isAdmin) && exc.status === 'Proof Submitted') ||
                            (!isBuyPool && !isSellPool && (isSeller || isAdmin) && (exc.status === 'Escrow Locked' || exc.status === 'Proof Submitted'))) && (
                              <button
                                type="button"
                                onClick={() => deactivatePointExchange(exc.id)}
                                className="px-3 py-1.5 rounded-md border border-amber-400/50 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 inline-flex items-center gap-1 font-medium"
                              >
                                <X className="w-3.5 h-3.5" />
                                Cancel &amp; Unlock
                              </button>
                            )}
                          {isAdmin &&
                            ((isBuyPool && exc.status === 'Proof Submitted') ||
                              (isSellPool && (exc.status === 'Escrow Locked' || exc.status === 'Proof Submitted'))) && (
                              <button
                                type="button"
                                onClick={() => releasePointExchange(exc.id)}
                                className="px-3 py-1.5 rounded-md bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                {isBuyPool ? 'Verify Cash-In & Issue KRM' : 'Confirm Payout & Redeem'}
                              </button>
                            )}
                          {!isBuyPool && !isSellPool && isSeller && exc.status === 'Proof Submitted' && (
                            <button
                              type="button"
                              onClick={() => releasePointExchange(exc.id)}
                              className="px-3 py-1.5 rounded-md bg-emerald-600 text-white font-semibold"
                            >
                              Confirm Cash &amp; Release
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openUnifiedLedger({ search: exc.exchange_code, category: 'Exchange' })}
                            className="px-2 py-1.5 rounded-md border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300"
                          >
                            Ledger
                          </button>
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-1 text-[11px] font-mono-tabular">
                        <p className="text-stone-700 dark:text-stone-300">
                          {isBuyPool
                            ? `Buyer ${exc.buyer_uid} → Reserve Pool (+$${usdEq} USD @ $${exc.pool_rate_usd ?? 10}/KRM)`
                            : isSellPool
                              ? `Seller ${exc.seller_uid} → Reserve Pool Cash-Out ($${usdEq} USD @ $${exc.pool_rate_usd ?? 0}/KRM)`
                              : `Seller ${exc.seller_uid} ↔ Buyer ${exc.buyer_uid || 'Open'}`}{' '}
                          · Obligation: {exc.obligation_status}
                        </p>
                        {exc.notes && <p className="text-stone-500">Notes: {exc.notes}</p>}
                        {exc.payment_proof && (
                          <p className="text-emerald-700 dark:text-emerald-400">
                            Proof: {exc.payment_proof}
                          </p>
                        )}
                      </div>
                      {!isBuyPool && !isSellPool && !isSeller && exc.status === 'Escrow Locked' && (
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={proofInputMap[exc.id] || ''}
                            onChange={(e) =>
                              setProofInputMap((prev) => ({ ...prev, [exc.id]: e.target.value }))
                            }
                            placeholder="Paste wire/payment proof reference URL..."
                            className="flex-1 px-2.5 py-1.5 rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                          />
                          <button
                            type="button"
                            onClick={() => submitExchangeProof(exc.id, proofInputMap[exc.id] || 'Bank Transfer Verified')}
                            className="px-3 py-1.5 rounded bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold"
                          >
                            Submit Cash Proof
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'widgets' && <GeneralWidgetBuilder />}
    </div>
  );
};
