import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Filter,
  Flag,
  LockOpen,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { SEED_IDS, useAlirada } from '../context/AliradaContext';
import {
  buildAllUnifiedTransactions,
  buildUidUnifiedTransactions,
  hasDealtWithUid,
  UnifiedTransactionRecord,
} from '../lib/ledgerMath';
import { sanitizeExternalLink } from '../lib/mediaUtils';
import { UserAvatar } from './UserAvatar';

export const UnifiedLedgerPanel: React.FC = () => {
  const {
    firebaseUser,
    isLiveFirestore,
    isAdmin,
    currentProfile,
    profiles,
    metricsMap,
    authMetricsMap,
    currentMetrics,
    listings,
    projects,
    serviceLogs,
    deductionLogs,
    orders,
    deliveries,
    investments,
    transactionRefs,
    batchPayments,
    pointExchanges,
    recognitionVotes,
    ledgerPreset,
    confirmServiceLogReceipt,
    confirmOrderDelivery,
    cancelPendingOrder,
    redeemTransactionRef,
    deactivateTransactionRef,
    releasePointExchange,
    deactivatePointExchange,
    submitExchangeProof,
    fulfillP2pCashIn,
    settleOrCancelInvestment,
    adminResolveObligation,
    castRecognitionVote,
    setActiveCheckoutRefCode,
    setInspectedUid,
    setReportModalTarget,
  } = useAlirada();

  const [scope, setScope] = useState<'all' | 'uid'>('all');
  const [selectedUid, setSelectedUid] = useState<string>(currentProfile.universal_id || 'UID-1');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [fulfillmentFilter, setFulfillmentFilter] = useState<
    'ALL' | 'UNFULFILLED' | 'FULFILLED' | 'CANCELLED' | 'HAS_OBLIGATIONS' | 'ORPHANED'
  >('ALL');
  const [directionFilter, setDirectionFilter] = useState<'ALL' | '+' | '-' | 'Escrow'>('ALL');
  const [modelFilter, setModelFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null);
  const [proofDraftMap, setProofDraftMap] = useState<Record<string, string>>({});
  const [lookupUidInput, setLookupUidInput] = useState('');

  // Quick Recognition Modal
  const [recTargetUid, setRecTargetUid] = useState<string | null>(null);
  const [recDirection, setRecDirection] = useState<'UPWARD' | 'COMPENSATE'>('UPWARD');
  const [recComment, setRecComment] = useState('');
  const [submittingRec, setSubmittingRec] = useState(false);

  useEffect(() => {
    if (!ledgerPreset) return;
    if (ledgerPreset.scope) setScope(ledgerPreset.scope);
    if (ledgerPreset.uid) setSelectedUid(ledgerPreset.uid);
    if (ledgerPreset.search !== undefined) setSearchQuery(ledgerPreset.search);
    if (ledgerPreset.category) setCategoryFilter(ledgerPreset.category);
    if (ledgerPreset.fulfillment) setFulfillmentFilter(ledgerPreset.fulfillment);
  }, [ledgerPreset]);

  useEffect(() => {
    if (!selectedUid && currentProfile.universal_id) {
      setSelectedUid(currentProfile.universal_id);
    }
  }, [selectedUid, currentProfile.universal_id]);

  const txInput = useMemo(
    () => ({
      serviceLogs,
      deductionLogs,
      orders,
      deliveries,
      investments,
      transactionRefs,
      batchPayments,
      pointExchanges,
      listings,
      projects,
    }),
    [
      serviceLogs,
      deductionLogs,
      orders,
      deliveries,
      investments,
      transactionRefs,
      batchPayments,
      pointExchanges,
      listings,
      projects,
    ]
  );

  const baseTransactions = useMemo(() => {
    if (scope === 'uid') {
      const target = selectedUid || currentProfile.universal_id;
      return buildUidUnifiedTransactions(target, txInput);
    }
    return buildAllUnifiedTransactions(txInput);
  }, [scope, selectedUid, currentProfile.universal_id, txInput]);

  const resetFilters = () => {
    setScope('all');
    setSearchQuery('');
    setCategoryFilter('ALL');
    setFulfillmentFilter('ALL');
    setDirectionFilter('ALL');
    setModelFilter('ALL');
    setDateFrom('');
    setDateTo('');
  };

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return baseTransactions.filter((tx) => {
      if (categoryFilter !== 'ALL' && tx.category !== categoryFilter) return false;
      if (directionFilter !== 'ALL' && tx.direction !== directionFilter) return false;

      if (modelFilter === 'One-Time' && tx.payment_model !== 'One-Time') return false;
      if (modelFilter === 'Monthly Installment' && tx.payment_model !== 'Monthly Installment') return false;
      if (modelFilter === 'Monthly Subscription' && tx.payment_model !== 'Monthly Subscription') return false;
      if (
        modelFilter === 'Other' &&
        ['One-Time', 'Monthly Installment', 'Monthly Subscription'].includes(tx.payment_model || '')
      ) {
        return false;
      }

      const lowerStatus = `${tx.status} ${tx.confirmation_status || ''}`.toLowerCase();
      const isCancelledOrRejected =
        lowerStatus.includes('cancelled') ||
        lowerStatus.includes('rejected') ||
        lowerStatus.includes('disputed') ||
        lowerStatus.includes('deactivated');

      if (fulfillmentFilter === 'UNFULFILLED' && !tx.isUnfulfilled) return false;
      if (fulfillmentFilter === 'FULFILLED' && (tx.isUnfulfilled || isCancelledOrRejected)) return false;
      if (fulfillmentFilter === 'CANCELLED' && !isCancelledOrRejected) return false;
      if (
        fulfillmentFilter === 'HAS_OBLIGATIONS' &&
        tx.obligationStatus !== 'HasObligations' &&
        !tx.isUnfulfilled
      ) {
        return false;
      }
      if (fulfillmentFilter === 'ORPHANED' && !tx.isOrphanedListing) return false;

      const txDate = (tx.logged_date || tx.created_at || '').slice(0, 10);
      if (dateFrom && txDate && txDate < dateFrom) return false;
      if (dateTo && txDate && txDate > dateTo) return false;

      if (q) {
        const haystack = [
          tx.receipt_number,
          tx.code,
          tx.category,
          tx.issuerUid,
          tx.receiverUid,
          tx.status,
          tx.confirmation_status,
          tx.summary,
          tx.notes,
          tx.linked_order_number,
          tx.linked_listing_code,
          tx.listingId,
          tx.projectId,
          tx.linked_project_code,
          tx.delivery_number,
          tx.widget_name,
          tx.trigger_type,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    baseTransactions,
    categoryFilter,
    directionFilter,
    modelFilter,
    fulfillmentFilter,
    dateFrom,
    dateTo,
    searchQuery,
  ]);

  const unfulfilledTotal = useMemo(
    () => baseTransactions.filter((t) => t.isUnfulfilled).length,
    [baseTransactions]
  );
  const obligationsTotal = useMemo(
    () => baseTransactions.filter((t) => t.obligationStatus === 'HasObligations' || t.isUnfulfilled).length,
    [baseTransactions]
  );
  const orphanedTotal = useMemo(
    () => baseTransactions.filter((t) => t.isOrphanedListing).length,
    [baseTransactions]
  );

  const activeUidMetrics = useMemo(() => {
    if (scope !== 'uid') return currentMetrics;
    const targetUid = (selectedUid || currentProfile.universal_id || '').trim().toUpperCase();
    if (targetUid === (currentProfile.universal_id || '').trim().toUpperCase()) {
      return currentMetrics;
    }
    const matchedProfile = profiles.find(
      (p) => (p.universal_id || '').trim().toUpperCase() === targetUid
    );
    return (matchedProfile?.uid ? authMetricsMap[matchedProfile.uid] : undefined) ?? metricsMap[targetUid];
  }, [scope, selectedUid, currentProfile.universal_id, currentMetrics, profiles, authMetricsMap, metricsMap]);

  const dealingInput = useMemo(
    () => ({
      serviceLogs,
      deductionLogs,
      orders,
      transactionRefs,
      batchPayments,
      pointExchanges,
    }),
    [serviceLogs, deductionLogs, orders, transactionRefs, batchPayments, pointExchanges]
  );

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

  const openQuickRecognize = (tx: UnifiedTransactionRecord) => {
    const me = currentProfile.universal_id.toUpperCase();
    const candidates = [tx.issuerUid, tx.receiverUid].filter(
      (u) =>
        u &&
        u.startsWith('UID-') &&
        u.toUpperCase() !== me &&
        eligibleCounterpartyUids.has(u.toUpperCase()) &&
        hasDealtWithUid(currentProfile.universal_id, u, dealingInput)
    );
    const chosen = candidates[0];
    if (!chosen) return;
    const existingVote = recognitionVotes.find(
      (v) =>
        v.target_uid.toUpperCase() === chosen.toUpperCase() &&
        v.recognizer_uid.toUpperCase() === me
    );
    setRecTargetUid(chosen);
    setRecDirection(existingVote?.direction || 'UPWARD');
    setRecComment(existingVote?.comment || '');
  };

  const renderInlineActions = (tx: UnifiedTransactionRecord) => {
    const me = currentProfile.universal_id.toUpperCase();
    const rawId = tx.rawId;

    if (tx.recordType === 'service_log' && rawId) {
      const log = serviceLogs.find((l) => l.id === rawId);
      if (!log) return null;
      const conf = log.confirmation_status || 'Confirmed';
      const isRecipient =
        firebaseUser &&
        log.recipient_uid.toUpperCase() === me &&
        log.provider_uid.toUpperCase() !== me;
      return (
        <>
          {conf === 'Pending Confirmation' && isRecipient && (
            <>
              <button
                type="button"
                onClick={() => confirmServiceLogReceipt(log.id, 'Confirmed')}
                className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
              >
                Confirm Received
              </button>
              <button
                type="button"
                onClick={() => confirmServiceLogReceipt(log.id, 'Disputed')}
                className="px-2 py-1 rounded border border-rose-400 text-rose-700 dark:text-rose-400 text-[11px]"
              >
                Dispute
              </button>
            </>
          )}
          {isAdmin && conf === 'Pending Confirmation' && (
            <>
              <button
                type="button"
                onClick={() => adminResolveObligation('service_log', log.id, 'FULFILL')}
                className="px-2 py-1 rounded bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-[11px] font-medium"
              >
                Admin Confirm
              </button>
              <button
                type="button"
                onClick={() => adminResolveObligation('service_log', log.id, 'CANCEL_AND_UNLOCK')}
                className="px-2 py-1 rounded border border-rose-400 text-rose-700 dark:text-rose-400 text-[11px]"
              >
                Admin Dispute
              </button>
            </>
          )}
        </>
      );
    }

    if (tx.recordType === 'order' && rawId) {
      const ord = orders.find((o) => o.id === rawId);
      if (!ord) return null;
      const isAwaiting =
        ord.delivery_status === 'Awaiting' &&
        ord.order_status !== 'Completed' &&
        ord.order_status !== 'Rejected' &&
        ord.order_status !== 'Cancelled';
      const isPartial = ord.delivery_status === 'Partially Delivered';
      const isBuyer = ord.buyer_uid.toUpperCase() === me;
      const isSeller = ord.seller_uid.toUpperCase() === me;
      return (
        <>
          {(isAwaiting || isPartial) && isBuyer && (
            <>
              <button
                type="button"
                onClick={() => confirmOrderDelivery({ order: ord, status: 'Delivered' })}
                className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
              >
                Confirm Delivered
              </button>
              <button
                type="button"
                onClick={() =>
                  confirmOrderDelivery({
                    order: ord,
                    status: 'Rejected',
                    rejection_reason: 'Rejected by receiver from Unified Ledger',
                  })
                }
                className="px-2 py-1 rounded border border-rose-400 text-rose-700 dark:text-rose-400 text-[11px]"
              >
                Reject
              </button>
            </>
          )}
          {isAwaiting && (isBuyer || isSeller) && (
            <button
              type="button"
              onClick={() => cancelPendingOrder(ord.id)}
              className="px-2 py-1 rounded border border-amber-500/60 text-amber-700 dark:text-amber-400 text-[11px] font-medium"
            >
              {isSeller && !isBuyer ? 'Refund & Cancel' : 'Cancel Pending'}
            </button>
          )}
          {isAdmin && (isAwaiting || isPartial || ord.obligation_status === 'HasObligations') && (
            <>
              {(isAwaiting || isPartial) && (
                <button
                  type="button"
                  onClick={() => adminResolveObligation('order', ord.id, 'FULFILL')}
                  className="px-2 py-1 rounded bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-[11px] font-medium"
                >
                  Admin Fulfill
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  adminResolveObligation(
                    'order',
                    ord.id,
                    isAwaiting ? 'CANCEL_AND_UNLOCK' : 'UNLOCK_ONLY'
                  )
                }
                className="px-2 py-1 rounded border border-[#B88B1E]/60 text-[#B88B1E] dark:text-[#D4AF37] text-[11px] font-medium"
              >
                {isAwaiting ? 'Admin Cancel & Unlock' : 'Admin Unlock'}
              </button>
            </>
          )}
        </>
      );
    }

    if (tx.recordType === 'transaction_ref' && rawId) {
      const ref = transactionRefs.find((r) => r.id === rawId);
      if (!ref) return null;
      const isIssuer = ref.issuer_uid.toUpperCase() === me;
      const canConfirmP2P =
        ref.ref_type === 'P2P' &&
        ref.status === 'Pending' &&
        !isIssuer &&
        (!ref.counterparty_uid || ref.counterparty_uid.toUpperCase() === me);
      return (
        <>
          {canConfirmP2P && (
            <button
              type="button"
              onClick={() => redeemTransactionRef(ref.ref_code)}
              className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
            >
              Confirm P2P Received
            </button>
          )}
          {ref.ref_type === 'C2P' && (ref.status === 'Open' || ref.status === 'Pending') && (
            <button
              type="button"
              onClick={() => setActiveCheckoutRefCode(ref.ref_code)}
              className="px-2 py-1 rounded bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 text-[11px] font-semibold"
            >
              Open Pay Card
            </button>
          )}
          {(ref.status === 'Open' || ref.status === 'Pending') && (isIssuer || isAdmin) && (
            <button
              type="button"
              onClick={() =>
                deactivateTransactionRef(
                  ref.id,
                  ref.ref_type === 'P2P' ? 'Cancelled' : 'Deactivated'
                )
              }
              className="px-2 py-1 rounded border border-rose-400 text-rose-700 dark:text-rose-400 text-[11px]"
            >
              {ref.ref_type === 'P2P' ? 'Recall / Cancel' : 'Deactivate'}
            </button>
          )}
          {isAdmin && ref.ref_type === 'P2P' && ref.status === 'Pending' && (
            <button
              type="button"
              onClick={() => adminResolveObligation('transaction_ref', ref.id, 'FULFILL')}
              className="px-2 py-1 rounded bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-[11px] font-medium"
            >
              Admin Fulfill
            </button>
          )}
          {isAdmin && ref.obligation_status === 'HasObligations' && (
            <button
              type="button"
              onClick={() => adminResolveObligation('transaction_ref', ref.id, 'UNLOCK_ONLY')}
              className="px-2 py-1 rounded border border-[#B88B1E]/60 text-[#B88B1E] dark:text-[#D4AF37] text-[11px]"
            >
              Admin Unlock
            </button>
          )}
        </>
      );
    }

    if (tx.recordType === 'point_exchange' && rawId) {
      const exc = pointExchanges.find((e) => e.id === rawId);
      if (!exc) return null;
      const isSeller = exc.seller_uid.toUpperCase() === me;
      const isBuyer = (exc.buyer_uid || '').toUpperCase() === me;
      const isCashInReq = exc.exchange_mode === 'P2P_CASH_IN';
      return (
        <>
          {isCashInReq && exc.status === 'Open' && !isBuyer && (
            <button
              type="button"
              onClick={() => fulfillP2pCashIn(exc.id)}
              className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
            >
              Lock KRM &amp; Cash Out
            </button>
          )}
          {exc.status === 'Proof Submitted' && isSeller && (
            <button
              type="button"
              onClick={() => releasePointExchange(exc.id)}
              className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
            >
              Confirm Cash &amp; Release
            </button>
          )}
          {exc.status === 'Escrow Locked' && !isSeller && (!isCashInReq || isBuyer) && (
            <button
              type="button"
              onClick={() =>
                submitExchangeProof(exc.id, proofDraftMap[exc.id] || 'Cash Transfer Verified')
              }
              className="px-2 py-1 rounded bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 text-[11px] font-semibold"
            >
              Submit Cash Proof
            </button>
          )}
          {((isCashInReq && exc.status === 'Open' && (isBuyer || isAdmin)) ||
            ((exc.status === 'Escrow Locked' || exc.status === 'Proof Submitted') && (isSeller || isAdmin))) && (
            <button
              type="button"
              onClick={() => deactivatePointExchange(exc.id)}
              className="px-2 py-1 rounded border border-rose-400 text-rose-700 dark:text-rose-400 text-[11px]"
            >
              Cancel &amp; Unlock Escrow
            </button>
          )}
          {isAdmin && (exc.status === 'Escrow Locked' || exc.status === 'Proof Submitted') && (
            <>
              <button
                type="button"
                onClick={() => adminResolveObligation('point_exchange', exc.id, 'FULFILL')}
                className="px-2 py-1 rounded bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-[11px]"
              >
                Admin Release
              </button>
              <button
                type="button"
                onClick={() => adminResolveObligation('point_exchange', exc.id, 'CANCEL_AND_UNLOCK')}
                className="px-2 py-1 rounded border border-amber-500/60 text-amber-700 dark:text-amber-400 text-[11px]"
              >
                Admin Cancel
              </button>
            </>
          )}
        </>
      );
    }

    if (tx.recordType === 'investment' && rawId) {
      const inv = investments.find((i) => i.id === rawId);
      if (!inv) return null;
      const prj = projects.find((p) => p.id === (inv.project_id || inv.listing_id));
      const isStewardOrCeo =
        prj &&
        (prj.owner_uid.toUpperCase() === me || (prj.elected_ceo_uid || '').toUpperCase() === me);
      const isInvestor = inv.investor_uid.toUpperCase() === me;
      return (
        <>
          {inv.status === 'Active' && (isStewardOrCeo || isAdmin) && (
            <button
              type="button"
              onClick={() => settleOrCancelInvestment(inv.id, 'Returned')}
              className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
            >
              Mark Principal Returned
            </button>
          )}
          {inv.status === 'Active' && (isStewardOrCeo || isInvestor || isAdmin) && (
            <button
              type="button"
              onClick={() => settleOrCancelInvestment(inv.id, 'Cancelled')}
              className="px-2 py-1 rounded border border-rose-400 text-rose-700 dark:text-rose-400 text-[11px]"
            >
              Cancel & Refund
            </button>
          )}
        </>
      );
    }

    return null;
  };

  return (
    <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-5">
      {/* Header & Direct UID Lookup */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Receipt className="w-5 h-5 text-[#B88B1E] dark:text-[#D4AF37]" />
            Alirada Single Unified Ledger ({filteredTransactions.length})
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            One complete ledger across the entire cooperative: track every Receipt #, Reference Code, Order, Delivery, Listing ID, Widget Checkout, P2P/C2P Transfer, Batch Payout, Point Exchange, and Investment with inline fulfillment controls.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const clean = lookupUidInput.trim().toUpperCase();
            if (clean) setInspectedUid(clean);
          }}
          className="flex items-center gap-1.5 shrink-0"
        >
          <input
            type="text"
            value={lookupUidInput}
            onChange={(e) => setLookupUidInput(e.target.value)}
            placeholder="Inspect UID (e.g. UID-2)"
            className="w-40 px-2.5 py-2 text-xs font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10] text-stone-900 dark:text-stone-100"
          />
          <button
            type="submit"
            disabled={!lookupUidInput.trim()}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:border-[#B88B1E] dark:hover:border-[#D4AF37] disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <User className="w-3.5 h-3.5" />
            Inspect Profile
          </button>
        </form>
      </div>

      {/* Unified Search + Comprehensive Filters */}
      <div className="p-4 rounded-xl bg-stone-50 dark:bg-[#0B0D10] border border-stone-200 dark:border-stone-800 space-y-3 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-stone-400 absolute start-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Track Receipt # (RCP-...), Code (ORD/C2P/P2P/SRV/EXC/INV), listing_id, UID, notes..."
              className="w-full ps-9 pe-3 py-2 text-xs font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] text-stone-900 dark:text-stone-100"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={scope === 'all' ? '__ALL__' : selectedUid}
              onChange={(e) => {
                const v = e.target.value;
                if (v === '__ALL__') {
                  setScope('all');
                } else {
                  setScope('uid');
                  setSelectedUid(v);
                }
              }}
              className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] text-stone-900 dark:text-stone-100"
              aria-label="Scope and UID Filter"
            >
              <option value="__ALL__">All Platform Transactions (Canonical)</option>
              <option value={currentProfile.universal_id}>
                My UID ({currentProfile.universal_id} — {currentProfile.full_name})
              </option>
              {profiles
                .filter((p) => p.universal_id !== currentProfile.universal_id)
                .map((p) => (
                  <option key={p.id} value={p.universal_id}>
                    {p.universal_id} — {p.full_name}
                  </option>
                ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] text-stone-900 dark:text-stone-100"
              aria-label="Category Filter"
            >
              <option value="ALL">All Categories</option>
              <option value="Service">Service Log</option>
              <option value="Deduction">Deduction (Servant)</option>
              <option value="Order">Marketplace Order</option>
              <option value="C2P">C2P Checkout</option>
              <option value="P2P">P2P Transfer</option>
              <option value="Batch">Batch Disbursement</option>
              <option value="Exchange">Point Exchange</option>
              <option value="Investment">Project Investment</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={fulfillmentFilter}
              onChange={(e) =>
                setFulfillmentFilter(
                  e.target.value as
                    | 'ALL'
                    | 'UNFULFILLED'
                    | 'FULFILLED'
                    | 'CANCELLED'
                    | 'HAS_OBLIGATIONS'
                    | 'ORPHANED'
                )
              }
              className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B] text-stone-900 dark:text-stone-100"
              aria-label="Fulfillment State Filter"
            >
              <option value="ALL">All Fulfillment States</option>
              <option value="UNFULFILLED">Unfulfilled / Pending ({unfulfilledTotal})</option>
              <option value="HAS_OBLIGATIONS">HasObligations Locked ({obligationsTotal})</option>
              <option value="ORPHANED">Orphaned listing_id Trace ({orphanedTotal})</option>
              <option value="FULFILLED">Fulfilled / Settled</option>
              <option value="CANCELLED">Cancelled / Rejected / Disputed</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-stone-500">
            <Filter className="w-3.5 h-3.5" />
            <span>Refine:</span>
          </div>
          <select
            value={directionFilter}
            onChange={(e) => setDirectionFilter(e.target.value as 'ALL' | '+' | '-' | 'Escrow')}
            className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
          >
            <option value="ALL">All Directions</option>
            <option value="+">Earned / Credit (+)</option>
            <option value="-">Issued / Deduction (-)</option>
            <option value="Escrow">Escrow / Pending</option>
          </select>

          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
          >
            <option value="ALL">All Payment Models</option>
            <option value="One-Time">One-Time</option>
            <option value="Monthly Installment">Monthly Installment</option>
            <option value="Monthly Subscription">Monthly Subscription</option>
            <option value="Other">Service / Crowdfunding / Escrow</option>
          </select>

          <div className="flex items-center gap-1.5">
            <span className="text-stone-500">From:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-stone-500">To:</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#12151B]"
            />
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center gap-1 ms-auto"
          >
            <RotateCcw className="w-3 h-3" />
            Reset Filters
          </button>
        </div>

        {/* Interactive Summary Metrics & Quick Obligation Pills */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-200 dark:border-stone-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setFulfillmentFilter(fulfillmentFilter === 'UNFULFILLED' ? 'ALL' : 'UNFULFILLED')
              }
              className={`px-2.5 py-1 rounded border font-mono-tabular transition-colors ${
                fulfillmentFilter === 'UNFULFILLED'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'border-amber-500/40 text-amber-700 dark:text-amber-400 bg-amber-500/5'
              }`}
            >
              Unfulfilled / Pending: {unfulfilledTotal}
            </button>
            <button
              type="button"
              onClick={() =>
                setFulfillmentFilter(
                  fulfillmentFilter === 'HAS_OBLIGATIONS' ? 'ALL' : 'HAS_OBLIGATIONS'
                )
              }
              className={`px-2.5 py-1 rounded border font-mono-tabular transition-colors ${
                fulfillmentFilter === 'HAS_OBLIGATIONS'
                  ? 'bg-[#B88B1E] text-white border-[#B88B1E]'
                  : 'border-[#B88B1E]/40 text-[#B88B1E] dark:text-[#D4AF37]'
              }`}
            >
              HasObligations: {obligationsTotal}
            </button>
            {orphanedTotal > 0 && (
              <button
                type="button"
                onClick={() =>
                  setFulfillmentFilter(fulfillmentFilter === 'ORPHANED' ? 'ALL' : 'ORPHANED')
                }
                className={`px-2.5 py-1 rounded border font-mono-tabular inline-flex items-center gap-1 ${
                  fulfillmentFilter === 'ORPHANED'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'border-rose-500/50 text-rose-700 dark:text-rose-400 bg-rose-500/10'
                }`}
              >
                <AlertTriangle className="w-3 h-3" />
                Orphaned listing_id Trace: {orphanedTotal}
              </button>
            )}
          </div>

          {activeUidMetrics && (
            <div className="flex flex-wrap items-center gap-4 font-mono-tabular">
              <span className="text-stone-500">
                {scope === 'uid' ? `${selectedUid} Metrics:` : `${currentProfile.universal_id}:`}
              </span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                +{activeUidMetrics.total_earned} Earned
              </span>
              <span className="text-rose-700 dark:text-rose-400 font-semibold">
                -{activeUidMetrics.total_deductions} Deducted
              </span>
              <span className="font-bold text-stone-900 dark:text-stone-100">
                Net: {activeUidMetrics.balance} KRM
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Unified Transaction Table */}
      {filteredTransactions.length === 0 ? (
        <div className="py-12 text-center text-xs text-stone-500 dark:text-stone-400 space-y-2">
          <p>No ledger records match the active search or filters.</p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:border-[#B88B1E]"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400">
                <th className="py-2 pe-3 font-medium">Date</th>
                <th className="py-2 pe-3 font-medium">Receipt # &amp; Code</th>
                <th className="py-2 pe-3 font-medium">Category &amp; Model</th>
                <th className="py-2 pe-3 font-medium">Issuer → Receiver</th>
                <th className="py-2 pe-3 font-medium">Confirmation &amp; Obligations</th>
                <th className="py-2 pe-3 font-medium">Details &amp; Actions</th>
                <th className="py-2 text-end font-medium">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
              {filteredTransactions.map((tx) => {
                const isExpanded = expandedTxId === tx.id;
                const safeEvidence = sanitizeExternalLink(tx.evidence_link);
                const safeMap = sanitizeExternalLink(tx.google_map_link);
                const me = currentProfile.universal_id.toUpperCase();
                const canRecognizeRow =
                  (tx.issuerUid.startsWith('UID-') &&
                    tx.issuerUid.toUpperCase() !== me &&
                    eligibleCounterpartyUids.has(tx.issuerUid.toUpperCase()) &&
                    hasDealtWithUid(currentProfile.universal_id, tx.issuerUid, dealingInput)) ||
                  (tx.receiverUid.startsWith('UID-') &&
                    tx.receiverUid.toUpperCase() !== me &&
                    eligibleCounterpartyUids.has(tx.receiverUid.toUpperCase()) &&
                    hasDealtWithUid(currentProfile.universal_id, tx.receiverUid, dealingInput));

                return (
                  <React.Fragment key={tx.id}>
                    <tr className="hover:bg-stone-50 dark:hover:bg-stone-900/40 align-top">
                      <td className="py-3 pe-3 font-mono-tabular text-stone-500 whitespace-nowrap">
                        <span className="block">{(tx.logged_date || tx.created_at).slice(0, 10)}</span>
                        <span className="text-[10px]">{tx.created_at.slice(11, 16)}</span>
                      </td>
                      <td className="py-3 pe-3 font-mono-tabular whitespace-nowrap">
                        <span className="block font-semibold text-emerald-700 dark:text-emerald-400">
                          {tx.receipt_number}
                        </span>
                        <span className="block font-semibold text-stone-900 dark:text-stone-100">
                          {tx.code}
                        </span>
                      </td>
                      <td className="py-3 pe-3">
                        <span className="block font-medium text-stone-900 dark:text-stone-100">
                          {tx.category}
                          {scope === 'uid' ? ` · ${tx.role.split(' ')[0]}` : ''}
                        </span>
                        {tx.payment_model && (
                          <span className="block text-[11px] text-stone-500">{tx.payment_model}</span>
                        )}
                      </td>
                      <td className="py-3 pe-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {tx.issuerUid.startsWith('UID-') ? (
                            <UserAvatar universalId={tx.issuerUid} showUid />
                          ) : (
                            <span className="font-mono-tabular font-semibold text-stone-600 dark:text-stone-300">
                              {tx.issuerUid}
                            </span>
                          )}
                          <span className="text-stone-400">→</span>
                          {tx.receiverUid.startsWith('UID-') ? (
                            <UserAvatar universalId={tx.receiverUid} showUid />
                          ) : (
                            <span className="font-mono-tabular font-semibold text-stone-600 dark:text-stone-300">
                              {tx.receiverUid}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pe-3">
                        <span
                          className={`block font-medium ${
                            tx.isUnfulfilled
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-stone-800 dark:text-stone-200'
                          }`}
                        >
                          {tx.status}
                        </span>
                        {tx.confirmation_status && (
                          <span className="block text-[11px] text-stone-500">
                            {tx.confirmation_status}
                          </span>
                        )}
                        {tx.obligationStatus === 'HasObligations' && (
                          <span className="inline-block mt-0.5 text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                            HasObligations
                          </span>
                        )}
                        {tx.isOrphanedListing && (
                          <span className="inline-flex items-center gap-1 mt-0.5 text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/40">
                            <AlertTriangle className="w-3 h-3" />
                            Orphaned listing_id: {tx.listingId}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pe-3 max-w-sm space-y-1.5">
                        <div className="flex items-start gap-1.5">
                          <span className="text-stone-700 dark:text-stone-300">{tx.summary}</span>
                          <button
                            type="button"
                            onClick={() => setExpandedTxId(isExpanded ? null : tx.id)}
                            className="p-0.5 text-[#B88B1E] dark:text-[#D4AF37] shrink-0"
                            title="Inspect complete trace & fulfillment fields"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>

                        {tx.recordType === 'point_exchange' &&
                          tx.status === 'Escrow Locked' &&
                          tx.issuerUid.toUpperCase() !== me && (
                            <input
                              type="text"
                              value={proofDraftMap[tx.rawId || ''] || ''}
                              onChange={(e) =>
                                setProofDraftMap((prev) => ({
                                  ...prev,
                                  [tx.rawId || '']: e.target.value,
                                }))
                              }
                              placeholder="Optional wire/payment proof link..."
                              className="w-full px-2 py-1 text-[11px] rounded border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
                            />
                          )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          {renderInlineActions(tx)}
                          {canRecognizeRow && (
                            <button
                              type="button"
                              onClick={() => openQuickRecognize(tx)}
                              className="px-2 py-1 rounded border border-[#B88B1E]/50 text-[#B88B1E] dark:text-[#D4AF37] text-[11px] inline-flex items-center gap-1"
                            >
                              <Award className="w-3 h-3" />
                              Recognize
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setReportModalTarget({
                                type:
                                  tx.category === 'Order'
                                    ? 'Order'
                                    : tx.category === 'Service'
                                      ? 'Service Log'
                                      : 'User',
                                id: tx.code,
                              })
                            }
                            className="p-1 text-stone-400 hover:text-rose-600 dark:hover:text-rose-400"
                            title="Report transaction"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td
                        className={`py-3 text-end font-mono-tabular font-semibold whitespace-nowrap ${
                          tx.direction === '+'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : tx.direction === '-'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-stone-600 dark:text-stone-300'
                        }`}
                      >
                        {tx.direction === 'Escrow'
                          ? `${tx.amount} (Escrow)`
                          : `${tx.direction}${tx.amount}`}
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-stone-50/90 dark:bg-[#0B0D10]/90">
                        <td
                          colSpan={7}
                          className="px-4 py-3 text-[11px] text-stone-600 dark:text-stone-300 space-y-1.5"
                        >
                          <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono-tabular">
                            <span>Receipt: {tx.receipt_number}</span>
                            <span>Ref Code: {tx.code}</span>
                            {tx.listingId && <span>Raw listing_id: {tx.listingId}</span>}
                            {tx.projectId && <span>Raw project_id: {tx.projectId}</span>}
                            {tx.logged_date && <span>Logged Date: {tx.logged_date}</span>}
                            {tx.confirmed_by_uid && <span>Confirmed By: {tx.confirmed_by_uid}</span>}
                            {tx.confirmed_at && (
                              <span>Confirmed At: {tx.confirmed_at.slice(0, 16).replace('T', ' ')}</span>
                            )}
                            {tx.linked_order_number && <span>Order: {tx.linked_order_number}</span>}
                            {tx.delivery_number && <span>Delivery: {tx.delivery_number}</span>}
                            {tx.linked_listing_code && <span>Listing: {tx.linked_listing_code}</span>}
                            {tx.linked_project_code && <span>Project: {tx.linked_project_code}</span>}
                            {tx.widget_name && <span>Widget: {tx.widget_name}</span>}
                            <span>Obligation: {tx.obligationStatus || 'None'}</span>
                          </div>
                          {(tx.trigger_type || tx.trigger_payload || tx.notes) && (
                            <p>
                              {tx.trigger_type ? `Trigger: ${tx.trigger_type}` : ''}
                              {tx.trigger_payload ? ` (${tx.trigger_payload})` : ''}
                              {tx.notes ? `${tx.trigger_type ? ' · ' : ''}Notes: ${tx.notes}` : ''}
                            </p>
                          )}
                          {(safeEvidence || safeMap) && (
                            <div className="flex items-center gap-4">
                              {safeEvidence && (
                                <a
                                  href={safeEvidence}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#B88B1E] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1"
                                >
                                  <ExternalLink className="w-3 h-3" /> Evidence Link
                                </a>
                              )}
                              {safeMap && (
                                <a
                                  href={safeMap}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#B88B1E] dark:text-[#D4AF37] hover:underline inline-flex items-center gap-1"
                                >
                                  <ExternalLink className="w-3 h-3" /> Google Map Link
                                </a>
                              )}
                            </div>
                          )}
                          {isAdmin && tx.obligationStatus === 'HasObligations' && tx.rawId && (
                            <div className="pt-1 flex items-center gap-2 flex-wrap">
                              <ShieldCheck className="w-3.5 h-3.5 text-[#B88B1E] dark:text-[#D4AF37]" />
                              <span className="font-semibold">Admin Safe Unlock:</span>
                              <button
                                type="button"
                                onClick={() => {
                                  const kind =
                                    tx.recordType === 'order'
                                      ? 'order'
                                      : tx.recordType === 'transaction_ref'
                                        ? 'transaction_ref'
                                        : tx.recordType === 'point_exchange'
                                          ? 'point_exchange'
                                          : tx.recordType === 'investment'
                                            ? 'investment'
                                            : tx.recordType === 'service_log'
                                              ? 'service_log'
                                              : null;
                                  if (kind && tx.rawId) {
                                    adminResolveObligation(kind, tx.rawId, 'UNLOCK_ONLY');
                                  }
                                }}
                                className="px-2 py-0.5 rounded border border-[#B88B1E]/60 text-[#B88B1E] dark:text-[#D4AF37] inline-flex items-center gap-1"
                              >
                                <LockOpen className="w-3 h-3" />
                                Clear Stuck Obligation
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Quick Recognition Modal */}
      {recTargetUid && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#12151B] border border-stone-200 dark:border-stone-800 rounded-xl max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <h3 className="font-semibold text-sm text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Award className="w-4 h-4 text-[#B88B1E] dark:text-[#D4AF37]" />
                Recognize {recTargetUid}
              </h3>
              <button
                type="button"
                onClick={() => setRecTargetUid(null)}
                className="p-1 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-2">
              {(['UPWARD', 'COMPENSATE'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setRecDirection(dir)}
                  className={`flex-1 py-2 rounded-lg border font-medium ${
                    recDirection === dir
                      ? dir === 'UPWARD'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-amber-600 text-white border-amber-600'
                      : 'border-stone-300 dark:border-stone-700'
                  }`}
                >
                  {dir === 'UPWARD' ? 'Upward Recognition' : 'Compensate'}
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={recComment}
              onChange={(e) => setRecComment(e.target.value)}
              placeholder="Audit reason..."
              className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-[#0B0D10]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRecTargetUid(null)}
                className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!recComment.trim() || submittingRec}
                onClick={async () => {
                  if (!recTargetUid || !recComment.trim()) return;
                  setSubmittingRec(true);
                  const ok = await castRecognitionVote(recTargetUid, recDirection, recComment);
                  setSubmittingRec(false);
                  if (ok) setRecTargetUid(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#B88B1E] dark:bg-[#D4AF37] text-white dark:text-stone-950 font-semibold disabled:opacity-40"
              >
                {submittingRec ? 'Saving...' : 'Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
