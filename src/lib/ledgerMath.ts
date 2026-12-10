import {
  AliradaProfile,
  BatchPayment,
  CooperativeEntity,
  Delivery,
  Investment,
  LedgerMetrics,
  Listing,
  ObligationBoundaryStatus,
  Order,
  PointExchange,
  PoolLiquidityMetrics,
  Project,
  ProjectInvestmentReport,
  RecognitionTrustSummary,
  RecognitionVote,
  RequestedServantLog,
  ServiceLog,
  SystemConfigState,
  TransactionRef,
} from '../types/alirada';

export const DEFAULT_KARAM_USD_REFERENCE = 2.1333;

export function generateReceiptNumber(prefix = 'RCP'): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export function resolveReceiptNumber(
  explicit?: string,
  fallbackCode?: string,
  suffix?: string
): string {
  if (explicit && explicit.trim().length > 0) return explicit.trim();
  const cleanCode = (fallbackCode || 'TXN').replace(/[^A-Z0-9-]/gi, '').toUpperCase();
  return `RCP-${cleanCode}${suffix ? `-${suffix}` : ''}`;
}

export function deriveServiceTier(scoreEarned: number, upwardVotes: number): string {
  const weighted = scoreEarned + upwardVotes * 25;
  if (weighted >= 1500) return 'Patron Steward';
  if (weighted >= 700) return 'Master Servant';
  if (weighted >= 250) return 'Guild Steward';
  if (weighted >= 60) return 'Active Contributor';
  return 'Initiate';
}

function normUid(uid?: string): string {
  return (uid || '').trim().toUpperCase();
}

const NON_PERSONAL_IDS = new Set([
  '',
  'GUEST',
  'PENDING',
  'OPEN',
  'POOL',
  'ANY PAYER',
  'PLATFORM-FEES',
  'ADMIN',
]);

function isRealLiveAuthUid(authUid?: string): boolean {
  const clean = (authUid || '').trim();
  if (!clean) return false;
  const upper = clean.toUpperCase();
  if (NON_PERSONAL_IDS.has(upper)) return false;
  if (clean.startsWith('seed_')) return false;
  return true;
}

export function isSameAccount(
  authUidA?: string,
  uidA?: string,
  authUidB?: string,
  uidB?: string
): boolean {
  const cleanAuthA = (authUidA || '').trim();
  const cleanAuthB = (authUidB || '').trim();
  if (isRealLiveAuthUid(cleanAuthA) && isRealLiveAuthUid(cleanAuthB)) {
    return cleanAuthA === cleanAuthB;
  }
  if (
    cleanAuthA &&
    cleanAuthB &&
    cleanAuthA === cleanAuthB &&
    !NON_PERSONAL_IDS.has(cleanAuthA.toUpperCase())
  ) {
    return true;
  }
  const na = normUid(uidA);
  const nb = normUid(uidB);
  if (NON_PERSONAL_IDS.has(na) || NON_PERSONAL_IDS.has(nb)) {
    return false;
  }
  return na === nb;
}

export function matchesProfileAccount(
  profile: Pick<AliradaProfile, 'uid' | 'universal_id'>,
  recordAuthUid?: string,
  recordUid?: string
): boolean {
  return isSameAccount(profile.uid, profile.universal_id, recordAuthUid, recordUid);
}

export function isControllerOfProjectOrEntity(
  actor: Pick<AliradaProfile, 'uid' | 'universal_id'> | null | undefined,
  project?: Partial<Project> | null,
  entity?: Partial<CooperativeEntity> | null
): boolean {
  if (!actor) return false;
  const actorAuth = (actor.uid || '').trim();
  const actorUidNorm = normUid(actor.universal_id);
  const hasActorRealAuth = isRealLiveAuthUid(actorAuth);
  const hasActorRealUid = !NON_PERSONAL_IDS.has(actorUidNorm);
  if (!hasActorRealAuth && !hasActorRealUid) return false;

  const checkPair = (targetAuth?: string, targetUid?: string) =>
    isSameAccount(actorAuth, actorUidNorm, targetAuth, targetUid);

  if (project) {
    if (
      checkPair(project.owner_auth_uid, project.owner_uid) ||
      checkPair(project.founder_auth_uid, project.founder_uid) ||
      checkPair(project.elected_ceo_auth_uid, project.elected_ceo_uid)
    ) {
      return true;
    }
    const ctrlAuths = (project.controlling_auth_uids || []).map((x) => x.trim()).filter(Boolean);
    if (hasActorRealAuth && ctrlAuths.some(isRealLiveAuthUid)) {
      if (ctrlAuths.includes(actorAuth)) return true;
    } else if (
      hasActorRealUid &&
      (project.controlling_uids || []).some((u) => normUid(u) === actorUidNorm)
    ) {
      return true;
    }
    if (
      (project.delegates || []).some((d) => checkPair(d.auth_uid, d.uid))
    ) {
      return true;
    }
  }

  if (entity) {
    if (
      checkPair(entity.creator_auth_uid, entity.creator_uid) ||
      checkPair(entity.founder_auth_uid, entity.founder_uid) ||
      checkPair(entity.ceo_auth_uid, entity.ceo_uid)
    ) {
      return true;
    }
    const entCtrlAuths = (entity.controlling_auth_uids || []).map((x) => x.trim()).filter(Boolean);
    if (hasActorRealAuth && entCtrlAuths.some(isRealLiveAuthUid)) {
      if (entCtrlAuths.includes(actorAuth)) return true;
    } else if (
      hasActorRealUid &&
      (entity.controlling_uids || []).some((u) => normUid(u) === actorUidNorm)
    ) {
      return true;
    }
    if (
      (entity.delegates || []).some((d) => checkPair(d.auth_uid, d.uid))
    ) {
      return true;
    }
  }

  return false;
}

export function isCeoOrOwnerOfProjectOrEntity(
  actor: Pick<AliradaProfile, 'uid' | 'universal_id'> | null | undefined,
  project?: Partial<Project> | null,
  entity?: Partial<CooperativeEntity> | null
): boolean {
  if (!actor) return false;
  const actorAuth = (actor.uid || '').trim();
  const actorUidNorm = normUid(actor.universal_id);
  const hasActorRealAuth = isRealLiveAuthUid(actorAuth);
  const hasActorRealUid = !NON_PERSONAL_IDS.has(actorUidNorm);
  if (!hasActorRealAuth && !hasActorRealUid) return false;

  const checkPair = (targetAuth?: string, targetUid?: string) =>
    isSameAccount(actorAuth, actorUidNorm, targetAuth, targetUid);

  if (project) {
    if (
      checkPair(project.owner_auth_uid, project.owner_uid) ||
      checkPair(project.founder_auth_uid, project.founder_uid) ||
      checkPair(project.elected_ceo_auth_uid, project.elected_ceo_uid)
    ) {
      return true;
    }
  }

  if (entity) {
    if (
      checkPair(entity.creator_auth_uid, entity.creator_uid) ||
      checkPair(entity.founder_auth_uid, entity.founder_uid) ||
      checkPair(entity.ceo_auth_uid, entity.ceo_uid)
    ) {
      return true;
    }
  }

  return false;
}

function round2(value: number): number {
  return Number((Number.isFinite(value) ? value : 0).toFixed(2));
}

export function calculateKaramEquation(
  hours: number,
  appreciationScore: number,
  availabilityScore: number
): number {
  const safeHours = Math.min(12, Math.max(0, Number(hours) || 0));
  const safeAppreciation = Math.min(10, Math.max(1, Number(appreciationScore) || 1));
  const safeAvailability = Math.min(10, Math.max(1, Number(availabilityScore) || 1));
  return round2((safeHours * safeAppreciation) / safeAvailability);
}

function findMajorityScore(values: number[], fallback: number): { majority: number; matchCount: number } {
  if (values.length === 0) return { majority: fallback, matchCount: 0 };
  const counts: Record<number, number> = {};
  for (const v of values) {
    const rounded = Math.min(10, Math.max(1, Math.round(v)));
    counts[rounded] = (counts[rounded] || 0) + 1;
  }
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  let bestScore = fallback;
  let bestCount = -1;
  for (const [scoreStr, count] of Object.entries(counts)) {
    const score = Number(scoreStr);
    if (
      count > bestCount ||
      (count === bestCount && Math.abs(score - mean) < Math.abs(bestScore - mean))
    ) {
      bestScore = score;
      bestCount = count;
    }
  }
  return { majority: bestScore, matchCount: bestCount };
}

export function computeRecognitionTrust(
  targetUid: string,
  recognitionVotes: RecognitionVote[],
  categoryFilter?: string
): RecognitionTrustSummary {
  const normalizedTarget = normUid(targetUid);
  const relevantVotes = recognitionVotes.filter(
    (v) =>
      normUid(v.target_uid) === normalizedTarget &&
      (!categoryFilter || !v.service_category || v.service_category === categoryFilter)
  );
  const ratedVotes = relevantVotes.filter(
    (v) =>
      Number(v.appreciation_score) >= 1 &&
      Number(v.appreciation_score) <= 10 &&
      Number(v.availability_score) >= 1 &&
      Number(v.availability_score) <= 10
  );

  const appValues = ratedVotes.map((v) => Number(v.appreciation_score));
  const availValues = ratedVotes.map((v) => Number(v.availability_score));

  const meanAppreciation =
    appValues.length > 0 ? round2(appValues.reduce((a, b) => a + b, 0) / appValues.length) : 5;
  const meanAvailability =
    availValues.length > 0 ? round2(availValues.reduce((a, b) => a + b, 0) / availValues.length) : 5;

  const pairCounts: Record<string, { app: number; avail: number; count: number }> = {};
  for (const v of ratedVotes) {
    const a = Math.min(10, Math.max(1, Math.round(Number(v.appreciation_score))));
    const av = Math.min(10, Math.max(1, Math.round(Number(v.availability_score))));
    const key = `${a}:${av}`;
    if (!pairCounts[key]) pairCounts[key] = { app: a, avail: av, count: 0 };
    pairCounts[key].count += 1;
  }

  let majorityAppreciation = findMajorityScore(appValues, 5).majority;
  let majorityAvailability = findMajorityScore(availValues, 5).majority;
  let consensusCount = 0;

  const sortedPairs = Object.values(pairCounts).sort((x, y) => y.count - x.count);
  if (sortedPairs.length > 0 && sortedPairs[0].count > 1) {
    majorityAppreciation = sortedPairs[0].app;
    majorityAvailability = sortedPairs[0].avail;
    consensusCount = sortedPairs[0].count;
  } else if (ratedVotes.length > 0) {
    const appMaj = findMajorityScore(appValues, Math.round(meanAppreciation));
    const availMaj = findMajorityScore(availValues, Math.round(meanAvailability));
    majorityAppreciation = appMaj.majority;
    majorityAvailability = availMaj.majority;
    consensusCount = Math.min(appMaj.matchCount, availMaj.matchCount);
  }

  const trustedHourlyKaram = calculateKaramEquation(1, majorityAppreciation, majorityAvailability);
  const consensusSharePct =
    ratedVotes.length > 0 ? Math.round((consensusCount / ratedVotes.length) * 100) : 0;

  const categoryBreakdown: RecognitionTrustSummary['categoryBreakdown'] = {};
  const categories = Array.from(
    new Set(ratedVotes.map((v) => (v.service_category || '').trim()).filter(Boolean))
  );
  for (const cat of categories) {
    const catVotes = ratedVotes.filter((v) => v.service_category === cat);
    const catApps = catVotes.map((v) => Number(v.appreciation_score));
    const catAvails = catVotes.map((v) => Number(v.availability_score));
    const majA = findMajorityScore(catApps, 5).majority;
    const majAv = findMajorityScore(catAvails, 5).majority;
    categoryBreakdown[cat] = {
      voteCount: catVotes.length,
      majorityAppreciation: majA,
      majorityAvailability: majAv,
      trustedHourlyKaram: calculateKaramEquation(1, majA, majAv),
    };
  }

  return {
    targetUid: normalizedTarget,
    voteCount: ratedVotes.length,
    majorityAppreciation,
    majorityAvailability,
    meanAppreciation,
    meanAvailability,
    trustedHourlyKaram,
    consensusSharePct,
    categoryBreakdown,
  };
}

export function isC2POrderConnectedRef(r: TransactionRef, orders?: Order[]): boolean {
  if (r.ref_type !== 'C2P') return false;
  if (orders) {
    const orderIds = new Set(orders.map((o) => o.id));
    if (r.linked_order_id && orderIds.has(r.linked_order_id)) return true;
    if ((r.c2p_settlements || []).some((s) => Boolean(s.order_id && orderIds.has(s.order_id)))) {
      return true;
    }
    return orders.some((o) => o.c2p_ref_code === r.ref_code);
  }
  return Boolean(r.linked_listing_code || r.linked_order_id);
}

export function computeUserLedgerMetrics(
  profile: AliradaProfile,
  serviceLogs: ServiceLog[],
  deductionLogs: RequestedServantLog[],
  orders: Order[],
  investments: Investment[],
  transactionRefs: TransactionRef[],
  batchPayments: BatchPayment[],
  pointExchanges: PointExchange[],
  recognitionVotes: RecognitionVote[],
  config: SystemConfigState,
  todayIsoDate: string
): LedgerMetrics {
  const uid = profile.universal_id;
  const isMe = (recAuthUid?: string, recUid?: string) =>
    matchesProfileAccount(profile, recAuthUid, recUid);

  const givenLogs = serviceLogs.filter((l) => isMe(l.provider_auth_uid, l.provider_uid));
  const confirmedGivenLogs = givenLogs.filter(
    (l) => l.confirmation_status !== 'Pending Confirmation' && l.confirmation_status !== 'Disputed'
  );
  const receivedLogs = serviceLogs.filter((l) => isMe(undefined, l.recipient_uid));
  const services_given = confirmedGivenLogs.length;
  const hours_served = confirmedGivenLogs.reduce((acc, l) => acc + (Number(l.hours) || 0), 0);
  const score_earned = round2(
    confirmedGivenLogs.reduce((acc, l) => acc + (Number(l.final_score) || 0), 0)
  );
  const today_hours = givenLogs
    .filter((l) => l.logged_date === todayIsoDate && l.confirmation_status !== 'Disputed')
    .reduce((acc, l) => acc + (Number(l.hours) || 0), 0);

  const average_hardship =
    services_given > 0
      ? round2(
          confirmedGivenLogs.reduce((acc, l) => acc + (Number(l.hardship) || 0), 0) / services_given
        )
      : 0;

  // Exclude Disputed servant deduction entries
  const requestedDeductions = round2(
    deductionLogs
      .filter((d) => isMe(undefined, d.requested_servant_uid) && d.status !== 'Disputed')
      .reduce((acc, d) => acc + (Number(d.deducted_score) || 0), 0)
  );

  // Exclude Rejected/Cancelled orders for buyer spend; credit seller strictly when Delivered & not Rejected/Cancelled
  const ordersSpent = round2(
    orders
      .filter(
        (o) =>
          isMe(o.buyer_auth_uid, o.buyer_uid) &&
          o.order_status !== 'Rejected' &&
          o.order_status !== 'Cancelled' &&
          o.delivery_status !== 'Rejected' &&
          o.delivery_status !== 'Cancelled'
      )
      .reduce((acc, o) => acc + (Number(o.total_points) || 0), 0)
  );

  const ordersEarned = round2(
    orders
      .filter(
        (o) =>
          isMe(o.seller_auth_uid, o.seller_uid) &&
          o.order_status !== 'Rejected' &&
          o.order_status !== 'Cancelled' &&
          o.delivery_status === 'Delivered'
      )
      .reduce((acc, o) => acc + (Number(o.total_points) || 0), 0)
  );

  const deliveryFeesSpent = round2(
    orders
      .filter(
        (o) =>
          isMe(o.buyer_auth_uid, o.buyer_uid) &&
          o.delivery_option === 'Delivery Service' &&
          o.delivery_payment_status === 'Confirmed Completed' &&
          o.order_status !== 'Rejected' &&
          o.order_status !== 'Cancelled'
      )
      .reduce((acc, o) => acc + (Number(o.delivery_fee_points) || 0), 0)
  );

  const deliveryFeesEarned = round2(
    orders
      .filter(
        (o) =>
          isMe(o.logistics_provider_auth_uid, o.logistics_provider_uid) &&
          o.delivery_option === 'Delivery Service' &&
          o.delivery_payment_status === 'Confirmed Completed' &&
          o.order_status !== 'Rejected' &&
          o.order_status !== 'Cancelled'
      )
      .reduce((acc, o) => acc + (Number(o.delivery_fee_points) || 0), 0)
  );

  const investmentsOut = round2(
    investments
      .filter((i) => isMe(i.investor_auth_uid, i.investor_uid) && i.status === 'Active')
      .reduce((acc, i) => acc + (Number(i.invested_points) || 0), 0)
  );

  const dividendsIn = round2(
    investments
      .filter((i) => isMe(i.investor_auth_uid, i.investor_uid))
      .reduce((acc, i) => acc + (Number(i.dividends_earned) || 0), 0)
  );

  // P2P settles directly via status === 'Confirmed'.
  // C2P settlements backed by an actual Order settle via Orders (never double-counted).
  // Standalone C2P settlements settle via c2p_settlements[] (or fallback Confirmed if no settlements array).
  const orderIds = new Set(orders.map((o) => o.id));
  let refsOut = 0;
  let refsIn = 0;

  for (const r of transactionRefs) {
    if (r.ref_type === 'P2P') {
      if (r.status === 'Confirmed') {
        const amt = Number(r.points_amount) || 0;
        if (isMe(r.issuer_auth_uid, r.issuer_uid)) refsOut += amt;
        if (isMe(undefined, r.counterparty_uid)) refsIn += amt;
      }
      continue;
    }

    const settlements = r.c2p_settlements || [];
    if (settlements.length > 0) {
      for (const s of settlements) {
        const amt = Number(s.points_amount) || 0;
        const settledViaOrder = Boolean(
          (s.order_id && orderIds.has(s.order_id)) ||
            (!s.order_id && r.linked_order_id && orderIds.has(r.linked_order_id)) ||
            (!s.order_id &&
              orders.some(
                (o) =>
                  o.c2p_ref_code === r.ref_code &&
                  normUid(o.buyer_uid) === normUid(s.payer_uid) &&
                  Math.abs((Number(o.total_points) || 0) - amt) < 0.01
              ))
        );
        if (settledViaOrder) continue;
        if (isMe(s.payer_auth_uid, s.payer_uid)) refsOut += amt;
        if (isMe(r.issuer_auth_uid, r.issuer_uid)) refsIn += amt;
      }
    } else if (r.status === 'Confirmed') {
      const hasMatchingOrder = Boolean(
        (r.linked_order_id && orderIds.has(r.linked_order_id)) ||
          orders.some((o) => o.c2p_ref_code === r.ref_code)
      );
      if (hasMatchingOrder) continue;
      const amt = Number(r.points_amount) || 0;
      if (isMe(undefined, r.counterparty_uid)) refsOut += amt;
      if (isMe(r.issuer_auth_uid, r.issuer_uid)) refsIn += amt;
    }
  }
  refsOut = round2(refsOut);
  refsIn = round2(refsIn);

  const batchOut = round2(
    batchPayments
      .filter(
        (b) =>
          b.funding_source !== 'PLATFORM_FEES' &&
          isMe(b.creator_auth_uid, b.creator_uid) &&
          (Number(b.send_count) || 0) > 0
      )
      .reduce(
        (acc, b) =>
          acc +
          (Number(b.send_count) || 0) *
            b.recipients.reduce((s, r) => s + (Number(r.points) || 0), 0),
        0
      )
  );

  // Sum ALL matching recipient rows (fixes multi-row loss when same UID appears multiple times)
  const batchIn = round2(
    batchPayments
      .filter((b) => (Number(b.send_count) || 0) > 0)
      .reduce((acc, b) => {
        const matchedTotal = b.recipients
          .filter((r) => isMe(undefined, r.uid))
          .reduce((s, r) => s + (Number(r.points) || 0), 0);
        return acc + matchedTotal * (Number(b.send_count) || 0);
      }, 0)
  );

  // Deactivated or Cancelled exchanges release escrow back to seller
  const exchangeOut = round2(
    pointExchanges
      .filter(
        (e) =>
          isMe(e.seller_auth_uid, e.seller_uid) &&
          (e.status === 'Escrow Locked' ||
            e.status === 'Proof Submitted' ||
            e.status === 'Released')
      )
      .reduce((acc, e) => acc + (Number(e.points_requested) || 0), 0)
  );

  const exchangeIn = round2(
    pointExchanges
      .filter((e) => isMe(e.buyer_auth_uid, e.buyer_uid) && e.status === 'Released')
      .reduce((acc, e) => acc + (Number(e.points_requested) || 0), 0)
  );

  const penaltyScore = round2(Number(profile.penalty_score) || 0);
  const carriedBalance = round2(Number(profile.carried_balance) || 0);

  const deductions = round2(
    requestedDeductions +
      ordersSpent +
      deliveryFeesSpent +
      investmentsOut +
      refsOut +
      batchOut +
      exchangeOut
  );
  const credits_in = round2(
    ordersEarned + deliveryFeesEarned + dividendsIn + refsIn + batchIn + exchangeIn
  );

  const total_earned = round2(score_earned + credits_in);
  const total_deductions = round2(deductions + penaltyScore);

  const raw_balance = round2(carriedBalance + total_earned - total_deductions);
  const balance = round2(Math.max(config.negative_points_floor, raw_balance));

  const upward_votes = recognitionVotes.filter(
    (v) => isMe(undefined, v.target_uid) && v.direction === 'UPWARD'
  ).length;
  const compensate_votes = recognitionVotes.filter(
    (v) => isMe(undefined, v.target_uid) && v.direction === 'COMPENSATE'
  ).length;

  return {
    universal_id: uid,
    services_given,
    hours_served: round2(hours_served),
    score_earned,
    credits_in,
    total_earned,
    services_received: receivedLogs.length,
    deductions,
    penalty_score: penaltyScore,
    total_deductions,
    carried_balance: carriedBalance,
    raw_balance,
    balance,
    average_hardship,
    service_tier: deriveServiceTier(score_earned, upward_votes),
    upward_votes,
    compensate_votes,
    today_hours: round2(today_hours),
    earning_breakdown: {
      services: score_earned,
      orders_sold: ordersEarned,
      delivery_fees_in: deliveryFeesEarned,
      dividends: dividendsIn,
      c2p_p2p_in: refsIn,
      batch_in: batchIn,
      exchange_in: exchangeIn,
    },
    deduction_breakdown: {
      requested_servants: requestedDeductions,
      orders_spent: ordersSpent,
      delivery_fees_out: deliveryFeesSpent,
      investments_out: investmentsOut,
      c2p_p2p_out: refsOut,
      batch_out: batchOut,
      exchange_escrow_out: exchangeOut,
      penalty: penaltyScore,
    },
  };
}

export function computeListingDemandCount(listingId: string, orders: Order[]): number {
  return orders.filter(
    (o) => o.listing_id === listingId && o.order_status !== 'Rejected' && o.order_status !== 'Cancelled'
  ).length;
}

export interface RecognitionSimilarityMatch {
  otherUid: string;
  identicalPct: number;
  overlapOfTargetPct: number;
  sharedUids: string[];
  sharedIncomingUids: string[];
  sharedOutgoingUids: string[];
  mutualReciprocal: boolean;
  otherTotalRecognizers: number;
  otherTotalOutgoing: number;
}

export interface RecognitionIntegrityResult {
  targetUid: string;
  totalVotes: number;
  uniqueExclusiveCount: number;
  uniquenessPct: number;
  recognizerUids: string[];
  recognizedUids: string[];
  mutualUids: string[];
  combinedPeerUids: string[];
  sharedEdgePeerUids: string[];
  topMatches: RecognitionSimilarityMatch[];
  highestSimilarityPct: number;
}

export function computeRecognitionIntegrity(
  targetUid: string,
  recognitionVotes: RecognitionVote[]
): RecognitionIntegrityResult {
  const normalizedTarget = targetUid.trim().toUpperCase();
  const byTarget = new Map<string, Set<string>>();
  const recognizerTargets = new Map<string, Set<string>>();
  const allUids = new Set<string>();

  for (const v of recognitionVotes) {
    const t = v.target_uid.trim().toUpperCase();
    const r = v.recognizer_uid.trim().toUpperCase();
    if (!t || !r) continue;
    allUids.add(t);
    allUids.add(r);
    if (!byTarget.has(t)) byTarget.set(t, new Set());
    byTarget.get(t)!.add(r);
    if (!recognizerTargets.has(r)) recognizerTargets.set(r, new Set());
    recognizerTargets.get(r)!.add(t);
  }

  const targetIncomingSet = byTarget.get(normalizedTarget) || new Set<string>();
  const targetOutgoingSet = recognizerTargets.get(normalizedTarget) || new Set<string>();

  const recognizerUids = Array.from(targetIncomingSet);
  const recognizedUids = Array.from(targetOutgoingSet);
  const mutualUids = recognizerUids.filter((u) => targetOutgoingSet.has(u));
  const mutualSet = new Set(mutualUids);
  const combinedPeerUids = Array.from(new Set([...recognizerUids, ...recognizedUids]));

  const totalVotes = recognitionVotes.filter(
    (v) => v.target_uid.trim().toUpperCase() === normalizedTarget
  ).length;

  // Uniqueness checks BOTH incoming recognizers AND outgoing recognized peers:
  // If recognizer and recognized share each other (mutual A <-> B) OR a peer connects to any other UID
  // across incoming or outgoing recognition edges, that edge is NOT exclusively unique to targetUid.
  let uniqueExclusiveCount = 0;
  const sharedEdgePeerUids: string[] = [];
  for (const pUid of combinedPeerUids) {
    const isMutual = mutualSet.has(pUid);
    const otherOutgoing = Array.from(recognizerTargets.get(pUid) || []).filter(
      (t) => t !== normalizedTarget
    );
    const otherIncoming = Array.from(byTarget.get(pUid) || []).filter(
      (r) => r !== normalizedTarget
    );
    if (!isMutual && otherOutgoing.length === 0 && otherIncoming.length === 0) {
      uniqueExclusiveCount += 1;
    } else {
      sharedEdgePeerUids.push(pUid);
    }
  }

  const uniquenessPct =
    combinedPeerUids.length > 0
      ? Math.round((uniqueExclusiveCount / combinedPeerUids.length) * 100)
      : 100;

  const topMatches: RecognitionSimilarityMatch[] = [];
  for (const otherUid of allUids) {
    if (otherUid === normalizedTarget) continue;
    const otherIncoming = byTarget.get(otherUid) || new Set<string>();
    const otherOutgoing = recognizerTargets.get(otherUid) || new Set<string>();
    const otherCombined = new Set([...otherIncoming, ...otherOutgoing]);
    if (combinedPeerUids.length === 0 || otherCombined.size === 0) continue;

    const sharedIncomingUids = recognizerUids.filter((r) => otherIncoming.has(r));
    const sharedOutgoingUids = recognizedUids.filter((t) => otherOutgoing.has(t));
    const mutualReciprocal = mutualSet.has(otherUid);
    const sharedUids = Array.from(
      new Set([
        ...sharedIncomingUids,
        ...sharedOutgoingUids,
        ...(mutualReciprocal ? [otherUid] : []),
      ])
    );
    if (sharedUids.length === 0) continue;

    const unionSize = new Set([...combinedPeerUids, ...otherCombined]).size;
    const identicalPct = unionSize > 0 ? Math.round((sharedUids.length / unionSize) * 100) : 0;
    const overlapOfTargetPct = Math.round((sharedUids.length / combinedPeerUids.length) * 100);
    topMatches.push({
      otherUid,
      identicalPct,
      overlapOfTargetPct,
      sharedUids,
      sharedIncomingUids,
      sharedOutgoingUids,
      mutualReciprocal,
      otherTotalRecognizers: otherIncoming.size,
      otherTotalOutgoing: otherOutgoing.size,
    });
  }

  topMatches.sort(
    (a, b) =>
      b.identicalPct - a.identicalPct ||
      Number(b.mutualReciprocal) - Number(a.mutualReciprocal) ||
      b.sharedUids.length - a.sharedUids.length
  );

  return {
    targetUid: normalizedTarget,
    totalVotes,
    uniqueExclusiveCount,
    uniquenessPct,
    recognizerUids,
    recognizedUids,
    mutualUids,
    combinedPeerUids,
    sharedEdgePeerUids,
    topMatches,
    highestSimilarityPct: topMatches[0]?.identicalPct || 0,
  };
}

export function computeAllRecognitionFraudAlerts(
  recognitionVotes: RecognitionVote[]
): RecognitionIntegrityResult[] {
  const uids = Array.from(
    new Set(
      recognitionVotes.flatMap((v) => [
        v.target_uid.trim().toUpperCase(),
        v.recognizer_uid.trim().toUpperCase(),
      ])
    )
  ).filter(Boolean);
  return uids
    .map((uid) => computeRecognitionIntegrity(uid, recognitionVotes))
    .sort(
      (a, b) =>
        b.highestSimilarityPct - a.highestSimilarityPct ||
        a.uniquenessPct - b.uniquenessPct ||
        b.mutualUids.length - a.mutualUids.length ||
        b.totalVotes - a.totalVotes
    );
}

export interface ProjectInvestmentMetrics {
  totalInvested: number;
  shareCount: number;
  reportedCost: number;
  reportedIncome: number;
  realTimeListingIncome: number;
  pendingListingIncome: number;
  totalAccumulatedIncome: number;
  netPosition: number;
}

export function computeProjectInvestmentMetrics(
  projectId: string,
  listings: Listing[],
  orders: Order[],
  investments: Investment[],
  projectReports: ProjectInvestmentReport[]
): ProjectInvestmentMetrics {
  const projInvestments = investments.filter(
    (i) => (i.project_id === projectId || i.listing_id === projectId) && i.status !== 'Cancelled'
  );
  const totalInvested = Number(
    projInvestments.reduce((acc, i) => acc + i.invested_points, 0).toFixed(2)
  );
  const shareCount = projInvestments.length;

  const reports = projectReports.filter((r) => r.project_id === projectId);
  const reportedCost = Number(
    reports.reduce((acc, r) => acc + r.period_cost_points, 0).toFixed(2)
  );
  const reportedIncome = Number(
    reports.reduce((acc, r) => acc + r.period_income_points, 0).toFixed(2)
  );

  const linkedListingIds = new Set(
    listings.filter((l) => l.linked_project_id === projectId).map((l) => l.id)
  );
  const realTimeListingIncome = Number(
    orders
      .filter((o) => linkedListingIds.has(o.listing_id) && o.delivery_status === 'Delivered')
      .reduce((acc, o) => acc + o.total_points, 0)
      .toFixed(2)
  );
  const pendingListingIncome = Number(
    orders
      .filter(
        (o) =>
          linkedListingIds.has(o.listing_id) &&
          o.order_status !== 'Rejected' &&
          o.delivery_status !== 'Delivered'
      )
      .reduce((acc, o) => acc + o.total_points, 0)
      .toFixed(2)
  );

  const totalAccumulatedIncome = Number((reportedIncome + realTimeListingIncome).toFixed(2));
  const netPosition = Number((totalAccumulatedIncome - reportedCost).toFixed(2));

  return {
    totalInvested,
    shareCount,
    reportedCost,
    reportedIncome,
    realTimeListingIncome,
    pendingListingIncome,
    totalAccumulatedIncome,
    netPosition,
  };
}

export interface InvestmentChartPoint {
  label: string;
  date: string;
  invested: number;
  cost: number;
  income: number;
  net: number;
}

export function buildProjectChartSeries(
  projectId: string,
  projectCreatedAt: string,
  listings: Listing[],
  orders: Order[],
  investments: Investment[],
  projectReports: ProjectInvestmentReport[]
): InvestmentChartPoint[] {
  const projInvs = investments
    .filter(
      (i) => (i.project_id === projectId || i.listing_id === projectId) && i.status !== 'Cancelled'
    )
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const totalInvested = projInvs.reduce((acc, i) => acc + i.invested_points, 0);

  const reports = projectReports
    .filter((r) => r.project_id === projectId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  const linkedListingIds = new Set(
    listings.filter((l) => l.linked_project_id === projectId).map((l) => l.id)
  );
  const liveOrdersIncome = orders
    .filter((o) => linkedListingIds.has(o.listing_id) && o.delivery_status === 'Delivered')
    .reduce((acc, o) => acc + o.total_points, 0);

  const points: InvestmentChartPoint[] = [
    {
      label: 'Start',
      date: (projInvs[0]?.created_at || projectCreatedAt).slice(0, 10),
      invested: Number(totalInvested.toFixed(2)),
      cost: 0,
      income: 0,
      net: 0,
    },
  ];

  let cumCost = 0;
  let cumIncome = 0;

  reports.forEach((rep) => {
    cumCost = Number((cumCost + rep.period_cost_points).toFixed(2));
    cumIncome = Number((cumIncome + rep.period_income_points).toFixed(2));
    const investedAtDate = projInvs
      .filter((i) => i.created_at <= rep.created_at)
      .reduce((acc, i) => acc + i.invested_points, 0);
    points.push({
      label: rep.report_code,
      date: rep.created_at.slice(0, 10),
      invested: Number((investedAtDate || totalInvested).toFixed(2)),
      cost: cumCost,
      income: cumIncome,
      net: Number((cumIncome - cumCost).toFixed(2)),
    });
  });

  if (liveOrdersIncome > 0 || points.length === 1) {
    const finalIncome = Number((cumIncome + liveOrdersIncome).toFixed(2));
    points.push({
      label: 'Now (Live)',
      date: new Date().toISOString().slice(0, 10),
      invested: Number(totalInvested.toFixed(2)),
      cost: cumCost,
      income: finalIncome,
      net: Number((finalIncome - cumCost).toFixed(2)),
    });
  }

  return points;
}

export function buildPlatformInvestmentSeries(
  investments: Investment[],
  projectReports: ProjectInvestmentReport[],
  orders: Order[],
  listings: Listing[]
): {
  totalInvested: number;
  totalCost: number;
  totalIncome: number;
  realTimeListingIncome: number;
  points: InvestmentChartPoint[];
} {
  const activeInvs = investments.filter((i) => i.status !== 'Cancelled');
  const totalInvested = Number(
    activeInvs.reduce((acc, i) => acc + i.invested_points, 0).toFixed(2)
  );
  const totalCost = Number(
    projectReports.reduce((acc, r) => acc + r.period_cost_points, 0).toFixed(2)
  );
  const reportedIncome = Number(
    projectReports.reduce((acc, r) => acc + r.period_income_points, 0).toFixed(2)
  );

  const linkedListingIds = new Set(
    listings.filter((l) => Boolean(l.linked_project_id)).map((l) => l.id)
  );
  const linkedDeliveredOrders = orders.filter(
    (o) => linkedListingIds.has(o.listing_id) && o.delivery_status === 'Delivered'
  );
  const realTimeListingIncome = Number(
    linkedDeliveredOrders.reduce((acc, o) => acc + o.total_points, 0).toFixed(2)
  );
  const totalIncome = Number((reportedIncome + realTimeListingIncome).toFixed(2));

  type RawEvent = {
    date: string;
    label: string;
    invDelta: number;
    costDelta: number;
    incDelta: number;
  };
  const events: RawEvent[] = [];

  activeInvs.forEach((inv) => {
    events.push({
      date: inv.created_at,
      label: inv.investment_code,
      invDelta: inv.invested_points,
      costDelta: 0,
      incDelta: 0,
    });
  });

  projectReports.forEach((rep) => {
    events.push({
      date: rep.created_at,
      label: rep.report_code,
      invDelta: 0,
      costDelta: rep.period_cost_points,
      incDelta: rep.period_income_points,
    });
  });

  linkedDeliveredOrders.forEach((ord) => {
    events.push({
      date: ord.created_at,
      label: ord.order_number,
      invDelta: 0,
      costDelta: 0,
      incDelta: ord.total_points,
    });
  });

  events.sort((a, b) => a.date.localeCompare(b.date));

  const points: InvestmentChartPoint[] = [];
  if (events.length === 0) {
    return {
      totalInvested: 0,
      totalCost: 0,
      totalIncome: 0,
      realTimeListingIncome: 0,
      points: [
        {
          label: 'Platform Start',
          date: new Date().toISOString().slice(0, 10),
          invested: 0,
          cost: 0,
          income: 0,
          net: 0,
        },
      ],
    };
  }

  let runInv = 0;
  let runCost = 0;
  let runInc = 0;
  points.push({
    label: 'Origin',
    date: events[0].date.slice(0, 10),
    invested: 0,
    cost: 0,
    income: 0,
    net: 0,
  });

  events.forEach((ev) => {
    runInv = Number((runInv + ev.invDelta).toFixed(2));
    runCost = Number((runCost + ev.costDelta).toFixed(2));
    runInc = Number((runInc + ev.incDelta).toFixed(2));
    points.push({
      label: ev.label,
      date: ev.date.slice(0, 10),
      invested: runInv,
      cost: runCost,
      income: runInc,
      net: Number((runInc - runCost).toFixed(2)),
    });
  });

  return {
    totalInvested,
    totalCost,
    totalIncome,
    realTimeListingIncome,
    points,
  };
}

export interface UnifiedTransactionRecord {
  id: string;
  rawId?: string;
  recordType?:
    | 'service_log'
    | 'requested_servant'
    | 'order'
    | 'transaction_ref'
    | 'batch_payment'
    | 'point_exchange'
    | 'investment'
    | 'dividend';
  receipt_number: string;
  code: string;
  category: 'Service' | 'Deduction' | 'Order' | 'C2P' | 'P2P' | 'Batch' | 'Exchange' | 'Investment';
  role: 'Issuer / Sender' | 'Receiver / Counterparty';
  issuerUid: string;
  receiverUid: string;
  counterpartyUid: string;
  amount: number;
  direction: '+' | '-' | 'Escrow';
  status: string;
  payment_model?: string;
  confirmation_status?: string;
  confirmed_by_uid?: string;
  confirmed_at?: string;
  logged_date?: string;
  linked_order_number?: string;
  linked_listing_code?: string;
  linked_project_code?: string;
  listingId?: string;
  projectId?: string;
  obligationStatus?: 'None' | 'HasObligations';
  isUnfulfilled?: boolean;
  isOrphanedListing?: boolean;
  delivery_number?: string;
  widget_name?: string;
  trigger_type?: string;
  trigger_payload?: string;
  evidence_link?: string;
  google_map_link?: string;
  notes?: string;
  summary: string;
  created_at: string;
}

export interface UnifiedTransactionInput {
  serviceLogs: ServiceLog[];
  deductionLogs: RequestedServantLog[];
  orders: Order[];
  deliveries?: Delivery[];
  investments: Investment[];
  transactionRefs: TransactionRef[];
  batchPayments: BatchPayment[];
  pointExchanges: PointExchange[];
  listings?: { id: string; listing_code: string }[];
  projects?: { id: string; project_code: string }[];
}

export function buildUidUnifiedTransactions(
  uid: string,
  data: UnifiedTransactionInput
): UnifiedTransactionRecord[] {
  const normalized = normUid(uid);
  if (!normalized) return [];

  const orderById = new Map(data.orders.map((o) => [o.id, o]));
  const deliveryByOrderId = new Map((data.deliveries || []).map((d) => [d.order_id, d]));
  const listingIds = new Set((data.listings || []).map((l) => l.id));
  const projectIds = new Set((data.projects || []).map((p) => p.id));
  const hasListingsCatalog = Boolean(data.listings);
  const rows: UnifiedTransactionRecord[] = [];

  for (const l of data.serviceLogs) {
    const rcp = resolveReceiptNumber(l.receipt_number, l.log_number);
    const confStatus = l.confirmation_status || 'Confirmed';
    const isConfirmed = confStatus === 'Confirmed';
    const isDisputed = confStatus === 'Disputed';
    const isPendingConf = confStatus === 'Pending Confirmation';
    const equationLabel =
      l.appreciation_score && l.availability_score
        ? `Karam Equation (${l.hours}h × A${l.appreciation_score} ÷ Av${l.availability_score})`
        : `Service Score (${l.hours}h × H${l.hardship})`;
    const equationShort =
      l.appreciation_score && l.availability_score
        ? `${l.hours}h × A${l.appreciation_score}/Av${l.availability_score}`
        : `${l.hours}h × H${l.hardship}`;
    if (normUid(l.provider_uid) === normalized) {
      rows.push({
        id: `srv_p_${l.id}`,
        rawId: l.id,
        recordType: 'service_log',
        receipt_number: rcp,
        code: l.log_number,
        category: 'Service',
        role: 'Issuer / Sender',
        issuerUid: l.provider_uid,
        receiverUid: l.recipient_uid,
        counterpartyUid: l.recipient_uid,
        amount: l.final_score,
        direction: isConfirmed ? '+' : 'Escrow',
        status: confStatus,
        payment_model: equationLabel,
        confirmation_status: confStatus,
        confirmed_by_uid: l.confirmed_by_uid || (isConfirmed ? l.recipient_uid : undefined),
        confirmed_at: l.confirmed_at,
        logged_date: l.logged_date,
        linked_project_code: l.project_context,
        obligationStatus: isPendingConf ? 'HasObligations' : 'None',
        isUnfulfilled: isPendingConf,
        evidence_link: l.evidence_link,
        google_map_link: l.google_map_link,
        notes: l.notes,
        summary: `Served: ${l.service_type} (${equationShort}) · ${confStatus}`,
        created_at: l.created_at,
      });
    }
    if (normUid(l.recipient_uid) === normalized) {
      rows.push({
        id: `srv_r_${l.id}`,
        rawId: l.id,
        recordType: 'service_log',
        receipt_number: rcp,
        code: l.log_number,
        category: 'Service',
        role: 'Receiver / Counterparty',
        issuerUid: l.provider_uid,
        receiverUid: l.recipient_uid,
        counterpartyUid: l.provider_uid,
        amount: l.final_score,
        direction: 'Escrow',
        status: isDisputed ? 'Disputed' : isConfirmed ? 'Confirmed Received' : 'Pending Receiver Confirmation',
        payment_model: equationLabel,
        confirmation_status: confStatus,
        confirmed_by_uid: l.confirmed_by_uid || (isConfirmed ? l.recipient_uid : undefined),
        confirmed_at: l.confirmed_at,
        logged_date: l.logged_date,
        linked_project_code: l.project_context,
        obligationStatus: isPendingConf ? 'HasObligations' : 'None',
        isUnfulfilled: isPendingConf,
        evidence_link: l.evidence_link,
        google_map_link: l.google_map_link,
        notes: l.notes,
        summary: `Received: ${l.service_type} (${equationShort}) · ${confStatus}`,
        created_at: l.created_at,
      });
    }
  }

  for (const d of data.deductionLogs) {
    const rcp = resolveReceiptNumber(d.receipt_number, d.request_number);
    if (normUid(d.requester_uid) === normalized) {
      rows.push({
        id: `ded_i_${d.id}`,
        rawId: d.id,
        recordType: 'requested_servant',
        receipt_number: rcp,
        code: d.request_number,
        category: 'Deduction',
        role: 'Issuer / Sender',
        issuerUid: d.requester_uid,
        receiverUid: d.requested_servant_uid,
        counterpartyUid: d.requested_servant_uid,
        amount: d.deducted_score,
        direction: 'Escrow',
        status: d.status,
        payment_model: 'Requested Servant Deduction',
        confirmation_status: d.status,
        confirmed_by_uid: d.requester_uid,
        logged_date: d.logged_date,
        obligationStatus: d.status === 'Disputed' ? 'HasObligations' : 'None',
        isUnfulfilled: false,
        evidence_link: d.evidence_link,
        notes: d.notes,
        summary: `Requested servant deduction${d.related_service_log_id ? ` (${d.related_service_log_id})` : ''}`,
        created_at: d.created_at,
      });
    }
    if (normUid(d.requested_servant_uid) === normalized) {
      rows.push({
        id: `ded_r_${d.id}`,
        rawId: d.id,
        recordType: 'requested_servant',
        receipt_number: rcp,
        code: d.request_number,
        category: 'Deduction',
        role: 'Receiver / Counterparty',
        issuerUid: d.requester_uid,
        receiverUid: d.requested_servant_uid,
        counterpartyUid: d.requester_uid,
        amount: d.deducted_score,
        direction: d.status === 'Disputed' ? 'Escrow' : '-',
        status: d.status,
        payment_model: 'Requested Servant Deduction',
        confirmation_status: d.status,
        confirmed_by_uid: d.requester_uid,
        logged_date: d.logged_date,
        obligationStatus: d.status === 'Disputed' ? 'HasObligations' : 'None',
        isUnfulfilled: false,
        evidence_link: d.evidence_link,
        notes: d.notes,
        summary: d.status === 'Disputed' ? 'Servant deduction (Disputed)' : 'Servant deduction recorded',
        created_at: d.created_at,
      });
    }
  }

  for (const o of data.orders) {
    const isRejectedOrCancelled =
      o.order_status === 'Rejected' ||
      o.order_status === 'Cancelled' ||
      o.delivery_status === 'Rejected' ||
      o.delivery_status === 'Cancelled';
    const isOrderUnfulfilled =
      !isRejectedOrCancelled &&
      o.order_status !== 'Completed' &&
      (o.delivery_status === 'Awaiting' || o.delivery_status === 'Partially Delivered');
    const isOrphaned = hasListingsCatalog && Boolean(o.listing_id) && !listingIds.has(o.listing_id);
    const deliv = deliveryByOrderId.get(o.id);
    const rcp = resolveReceiptNumber(o.receipt_number || deliv?.receipt_number, o.order_number);
    const confStatus =
      o.delivery_status === 'Delivered' || o.delivery_status === 'Partially Delivered'
        ? `Confirmed by Receiver (${o.buyer_uid})`
        : o.delivery_status === 'Rejected'
          ? `Rejected by Receiver (${o.buyer_uid})`
          : o.order_status === 'Cancelled' || o.delivery_status === 'Cancelled'
            ? 'Cancelled · Points Released'
            : 'Awaiting Buyer Confirmation';

    if (normUid(o.buyer_uid) === normalized) {
      rows.push({
        id: `ord_b_${o.id}`,
        rawId: o.id,
        recordType: 'order',
        receipt_number: rcp,
        code: o.order_number,
        category: 'Order',
        role: 'Issuer / Sender',
        issuerUid: o.buyer_uid,
        receiverUid: o.seller_uid,
        counterpartyUid: o.seller_uid,
        amount: o.total_points,
        direction: isRejectedOrCancelled ? 'Escrow' : '-',
        status: `${o.order_status} · ${o.delivery_status}`,
        payment_model: o.payment_model,
        confirmation_status: confStatus,
        confirmed_by_uid: deliv?.receiver_uid || (o.delivery_status !== 'Awaiting' ? o.buyer_uid : undefined),
        confirmed_at: deliv?.created_at,
        logged_date: o.order_date,
        linked_order_number: o.order_number,
        linked_listing_code: o.listing_code,
        listingId: o.listing_id,
        obligationStatus: o.obligation_status,
        isUnfulfilled: isOrderUnfulfilled,
        isOrphanedListing: isOrphaned,
        delivery_number: deliv?.delivery_number,
        trigger_type: o.trigger_type,
        trigger_payload: o.trigger_payload,
        evidence_link: deliv?.delivery_evidence,
        google_map_link: o.google_map_link,
        notes: o.notes || deliv?.notes,
        summary: `Order ${o.listing_code} × ${o.quantity}${o.c2p_ref_code ? ` · Ref ${o.c2p_ref_code}` : ''}${isOrphaned ? ` · Orphaned listing_id: ${o.listing_id}` : ''}`,
        created_at: o.created_at,
      });
    }
    if (normUid(o.seller_uid) === normalized) {
      rows.push({
        id: `ord_s_${o.id}`,
        rawId: o.id,
        recordType: 'order',
        receipt_number: rcp,
        code: o.order_number,
        category: 'Order',
        role: 'Receiver / Counterparty',
        issuerUid: o.buyer_uid,
        receiverUid: o.seller_uid,
        counterpartyUid: o.buyer_uid,
        amount: o.total_points,
        direction: !isRejectedOrCancelled && o.delivery_status === 'Delivered' ? '+' : 'Escrow',
        status: `${o.order_status} · ${o.delivery_status}`,
        payment_model: o.payment_model,
        confirmation_status: confStatus,
        confirmed_by_uid: deliv?.receiver_uid || (o.delivery_status !== 'Awaiting' ? o.buyer_uid : undefined),
        confirmed_at: deliv?.created_at,
        logged_date: o.order_date,
        linked_order_number: o.order_number,
        linked_listing_code: o.listing_code,
        listingId: o.listing_id,
        obligationStatus: o.obligation_status,
        isUnfulfilled: isOrderUnfulfilled,
        isOrphanedListing: isOrphaned,
        delivery_number: deliv?.delivery_number,
        trigger_type: o.trigger_type,
        trigger_payload: o.trigger_payload,
        evidence_link: deliv?.delivery_evidence,
        google_map_link: o.google_map_link,
        notes: o.notes || deliv?.notes,
        summary: `Sale ${o.listing_code} × ${o.quantity}${o.c2p_ref_code ? ` · Ref ${o.c2p_ref_code}` : ''}${isOrphaned ? ` · Orphaned listing_id: ${o.listing_id}` : ''}`,
        created_at: o.created_at,
      });
    }
    if (
      o.delivery_option === 'Delivery Service' &&
      (Number(o.delivery_fee_points) || 0) > 0 &&
      o.logistics_provider_uid &&
      !isRejectedOrCancelled
    ) {
      const fee = round2(Number(o.delivery_fee_points) || 0);
      const feeConfirmed = o.delivery_payment_status === 'Confirmed Completed';
      const feeStatusLabel = o.delivery_payment_status || 'Pending On Delivery';
      if (normUid(o.buyer_uid) === normalized) {
        rows.push({
          id: `deliv_fee_b_${o.id}`,
          rawId: o.id,
          recordType: 'order',
          receipt_number: `${rcp}-DLV`,
          code: `${o.order_number}-DLV`,
          category: 'Order',
          role: 'Issuer / Sender',
          issuerUid: o.buyer_uid,
          receiverUid: o.logistics_provider_uid,
          counterpartyUid: o.logistics_provider_uid,
          amount: fee,
          direction: feeConfirmed ? '-' : 'Escrow',
          status: `Delivery Fee · ${feeStatusLabel}`,
          payment_model: `Logistics Delivery (${o.delivery_coverage_scope || 'City'})`,
          confirmation_status: feeConfirmed
            ? `Confirmed by ${o.logistics_provider_uid}`
            : feeStatusLabel,
          confirmed_by_uid: feeConfirmed ? o.logistics_provider_uid : undefined,
          logged_date: o.order_date,
          linked_order_number: o.order_number,
          linked_listing_code: o.listing_code,
          listingId: o.listing_id,
          obligationStatus: feeConfirmed ? 'None' : 'HasObligations',
          isUnfulfilled: !feeConfirmed,
          summary: `Logistics Delivery by ${o.logistics_provider_name || o.logistics_provider_uid} (${o.order_number})`,
          created_at: o.created_at,
        });
      }
      if (normUid(o.logistics_provider_uid) === normalized) {
        rows.push({
          id: `deliv_fee_l_${o.id}`,
          rawId: o.id,
          recordType: 'order',
          receipt_number: `${rcp}-DLV`,
          code: `${o.order_number}-DLV`,
          category: 'Order',
          role: 'Receiver / Counterparty',
          issuerUid: o.buyer_uid,
          receiverUid: o.logistics_provider_uid,
          counterpartyUid: o.buyer_uid,
          amount: fee,
          direction: feeConfirmed ? '+' : 'Escrow',
          status: `Delivery Fee · ${feeStatusLabel}`,
          payment_model: `Logistics Delivery (${o.delivery_coverage_scope || 'City'})`,
          confirmation_status: feeConfirmed
            ? `Confirmed by ${o.logistics_provider_uid}`
            : feeStatusLabel,
          confirmed_by_uid: feeConfirmed ? o.logistics_provider_uid : undefined,
          logged_date: o.order_date,
          linked_order_number: o.order_number,
          linked_listing_code: o.listing_code,
          listingId: o.listing_id,
          obligationStatus: feeConfirmed ? 'None' : 'HasObligations',
          isUnfulfilled: !feeConfirmed,
          summary: `Logistics Delivery payout for ${o.order_number} (Buyer ${o.buyer_uid})`,
          created_at: o.created_at,
        });
      }
    }
  }

  for (const r of data.transactionRefs) {
    if (r.ref_type === 'P2P') {
      const rcp = resolveReceiptNumber(r.receipt_number, r.ref_code);
      const isPendingP2P = r.status === 'Pending' && !r.is_deactivated;
      const confStatus =
        r.status === 'Confirmed'
          ? `Confirmed by Receiver (${r.counterparty_uid || 'Counterparty'})`
          : r.status;
      if (normUid(r.issuer_uid) === normalized) {
        rows.push({
          id: `ref_i_${r.id}`,
          rawId: r.id,
          recordType: 'transaction_ref',
          receipt_number: rcp,
          code: r.ref_code,
          category: 'P2P',
          role: 'Issuer / Sender',
          issuerUid: r.issuer_uid,
          receiverUid: r.counterparty_uid || 'OPEN',
          counterpartyUid: r.counterparty_uid || 'OPEN',
          amount: r.points_amount,
          direction: r.status === 'Confirmed' ? '-' : 'Escrow',
          status: r.status,
          payment_model: r.payment_model,
          confirmation_status: confStatus,
          confirmed_by_uid: r.status === 'Confirmed' ? r.counterparty_uid : undefined,
          confirmed_at: r.confirmed_at,
          linked_listing_code: r.linked_listing_code,
          obligationStatus: r.obligation_status,
          isUnfulfilled: isPendingP2P,
          widget_name: r.widget_name,
          trigger_type: r.trigger_type,
          trigger_payload: r.trigger_payload,
          notes: r.description,
          summary: r.description || `P2P Ref (${r.trigger_type})`,
          created_at: r.created_at,
        });
      }
      if (normUid(r.counterparty_uid) === normalized) {
        rows.push({
          id: `ref_c_${r.id}`,
          rawId: r.id,
          recordType: 'transaction_ref',
          receipt_number: rcp,
          code: r.ref_code,
          category: 'P2P',
          role: 'Receiver / Counterparty',
          issuerUid: r.issuer_uid,
          receiverUid: r.counterparty_uid || normalized,
          counterpartyUid: r.issuer_uid,
          amount: r.points_amount,
          direction: r.status === 'Confirmed' ? '+' : 'Escrow',
          status: r.status,
          payment_model: r.payment_model,
          confirmation_status: confStatus,
          confirmed_by_uid: r.status === 'Confirmed' ? r.counterparty_uid : undefined,
          confirmed_at: r.confirmed_at,
          linked_listing_code: r.linked_listing_code,
          obligationStatus: r.obligation_status,
          isUnfulfilled: isPendingP2P,
          widget_name: r.widget_name,
          trigger_type: r.trigger_type,
          trigger_payload: r.trigger_payload,
          notes: r.description,
          summary: r.description || `P2P Transfer Received`,
          created_at: r.confirmed_at || r.created_at,
        });
      }
    }
  }

  for (const r of data.transactionRefs.filter((x) => x.ref_type === 'C2P')) {
    const settlements = r.c2p_settlements || [];
    if (settlements.length > 0) {
      settlements.forEach((s, idx) => {
        const linkedOrd =
          (s.order_id ? orderById.get(s.order_id) : undefined) ||
          (!s.order_id && r.linked_order_id ? orderById.get(r.linked_order_id) : undefined) ||
          (!s.order_id
            ? data.orders.find(
                (o) =>
                  o.c2p_ref_code === r.ref_code &&
                  normUid(o.buyer_uid) === normUid(s.payer_uid) &&
                  Math.abs((Number(o.total_points) || 0) - (Number(s.points_amount) || 0)) < 0.01
              )
            : undefined);
        const rcp = resolveReceiptNumber(
          s.receipt_number || linkedOrd?.receipt_number || r.receipt_number,
          r.ref_code,
          `S${idx + 1}`
        );
        const isUnfulfilledC2P = Boolean(
          linkedOrd &&
            linkedOrd.order_status !== 'Completed' &&
            linkedOrd.order_status !== 'Rejected' &&
            linkedOrd.order_status !== 'Cancelled' &&
            (linkedOrd.delivery_status === 'Awaiting' || linkedOrd.delivery_status === 'Partially Delivered')
        );
        if (normUid(r.issuer_uid) === normalized) {
          rows.push({
            id: `c2p_i_${r.id}_${idx}`,
            rawId: r.id,
            recordType: 'transaction_ref',
            receipt_number: rcp,
            code: r.ref_code,
            category: 'C2P',
            role: 'Receiver / Counterparty',
            issuerUid: s.payer_uid,
            receiverUid: r.issuer_uid,
            counterpartyUid: s.payer_uid,
            amount: s.points_amount,
            direction: linkedOrd ? 'Escrow' : '+',
            status: linkedOrd
              ? `Via ${linkedOrd.order_number} · ${linkedOrd.delivery_status}`
              : `${r.status} · Settlement #${idx + 1}`,
            payment_model: r.payment_model,
            confirmation_status: linkedOrd ? linkedOrd.delivery_status : 'Settled by Payer',
            confirmed_by_uid: r.issuer_uid,
            confirmed_at: s.paid_at,
            linked_order_number: linkedOrd?.order_number,
            linked_listing_code: r.linked_listing_code,
            listingId: linkedOrd?.listing_id,
            obligationStatus: isUnfulfilledC2P ? 'HasObligations' : 'None',
            isUnfulfilled: isUnfulfilledC2P,
            widget_name: r.widget_name,
            trigger_type: r.trigger_type,
            trigger_payload: r.trigger_payload,
            notes: r.description,
            summary: `${r.widget_name || 'C2P Widget'}${linkedOrd ? ` · Counted under ${linkedOrd.order_number}` : ''}`,
            created_at: s.paid_at,
          });
        }
        if (normUid(s.payer_uid) === normalized) {
          rows.push({
            id: `c2p_p_${r.id}_${idx}`,
            rawId: r.id,
            recordType: 'transaction_ref',
            receipt_number: rcp,
            code: r.ref_code,
            category: 'C2P',
            role: 'Issuer / Sender',
            issuerUid: s.payer_uid,
            receiverUid: r.issuer_uid,
            counterpartyUid: r.issuer_uid,
            amount: s.points_amount,
            direction: linkedOrd ? 'Escrow' : '-',
            status: linkedOrd ? `Via ${linkedOrd.order_number}` : `Paid · ${r.status}`,
            payment_model: r.payment_model,
            confirmation_status: linkedOrd ? linkedOrd.delivery_status : 'Settled by Payer',
            confirmed_by_uid: r.issuer_uid,
            confirmed_at: s.paid_at,
            linked_order_number: linkedOrd?.order_number,
            linked_listing_code: r.linked_listing_code,
            listingId: linkedOrd?.listing_id,
            obligationStatus: isUnfulfilledC2P ? 'HasObligations' : 'None',
            isUnfulfilled: isUnfulfilledC2P,
            widget_name: r.widget_name,
            trigger_type: r.trigger_type,
            trigger_payload: r.trigger_payload,
            notes: r.description,
            summary: `${r.widget_name || 'C2P Checkout'}${linkedOrd ? ` · Counted under ${linkedOrd.order_number}` : ''}`,
            created_at: s.paid_at,
          });
        }
      });
    } else {
      const linkedLegacyOrd =
        (r.linked_order_id ? orderById.get(r.linked_order_id) : undefined) ||
        data.orders.find((o) => o.c2p_ref_code === r.ref_code);
      const rcp = resolveReceiptNumber(
        r.receipt_number || linkedLegacyOrd?.receipt_number,
        r.ref_code
      );
      if (normUid(r.issuer_uid) === normalized) {
        rows.push({
          id: `c2p_open_${r.id}`,
          rawId: r.id,
          recordType: 'transaction_ref',
          receipt_number: rcp,
          code: r.ref_code,
          category: 'C2P',
          role: 'Receiver / Counterparty',
          issuerUid: r.counterparty_uid || 'ANY PAYER',
          receiverUid: r.issuer_uid,
          counterpartyUid: r.counterparty_uid || 'ANY PAYER',
          amount: r.points_amount,
          direction: r.status === 'Confirmed' && !linkedLegacyOrd ? '+' : 'Escrow',
          status: linkedLegacyOrd ? `Via ${linkedLegacyOrd.order_number}` : r.status,
          payment_model: r.payment_model,
          confirmation_status: r.status,
          confirmed_at: r.confirmed_at,
          linked_order_number: linkedLegacyOrd?.order_number,
          linked_listing_code: r.linked_listing_code,
          listingId: linkedLegacyOrd?.listing_id,
          obligationStatus: r.obligation_status,
          isUnfulfilled: false,
          widget_name: r.widget_name,
          trigger_type: r.trigger_type,
          trigger_payload: r.trigger_payload,
          notes: r.description,
          summary: r.widget_name || r.description || 'C2P Checkout Widget',
          created_at: r.created_at,
        });
      }
      if (normUid(r.counterparty_uid) === normalized) {
        rows.push({
          id: `c2p_pay_${r.id}`,
          rawId: r.id,
          recordType: 'transaction_ref',
          receipt_number: rcp,
          code: r.ref_code,
          category: 'C2P',
          role: 'Issuer / Sender',
          issuerUid: r.counterparty_uid || normalized,
          receiverUid: r.issuer_uid,
          counterpartyUid: r.issuer_uid,
          amount: r.points_amount,
          direction: r.status === 'Confirmed' && !linkedLegacyOrd ? '-' : 'Escrow',
          status: linkedLegacyOrd ? `Via ${linkedLegacyOrd.order_number}` : r.status,
          payment_model: r.payment_model,
          confirmation_status: r.status,
          confirmed_at: r.confirmed_at,
          linked_order_number: linkedLegacyOrd?.order_number,
          linked_listing_code: r.linked_listing_code,
          listingId: linkedLegacyOrd?.listing_id,
          obligationStatus: r.obligation_status,
          isUnfulfilled: false,
          widget_name: r.widget_name,
          trigger_type: r.trigger_type,
          trigger_payload: r.trigger_payload,
          notes: r.description,
          summary: r.widget_name || r.description || 'C2P Checkout',
          created_at: r.confirmed_at || r.created_at,
        });
      }
    }
  }

  for (const b of data.batchPayments) {
    const isFeePool = b.funding_source === 'PLATFORM_FEES';
    const rcp = resolveReceiptNumber(b.receipt_number, b.batch_code);
    const totalBatch =
      b.recipients.reduce((acc, r) => acc + (Number(r.points) || 0), 0) * Math.max(1, b.send_count);
    if (normUid(b.creator_uid) === normalized && b.send_count > 0) {
      rows.push({
        id: `bat_s_${b.id}`,
        rawId: b.id,
        recordType: 'batch_payment',
        receipt_number: rcp,
        code: b.batch_code,
        category: 'Batch',
        role: 'Issuer / Sender',
        issuerUid: b.creator_uid,
        receiverUid: `${b.recipients.length} UIDs`,
        counterpartyUid: `${b.recipients.length} UIDs`,
        amount: round2(totalBatch),
        direction: isFeePool ? 'Escrow' : '-',
        status: `${isFeePool ? 'Fee Pool · ' : ''}${b.status} (${b.send_count}×)`,
        payment_model: b.recurrence,
        confirmation_status: b.status,
        confirmed_at: b.last_sent_at,
        obligationStatus: b.obligation_status,
        isUnfulfilled: b.status === 'Scheduled',
        notes: b.notes,
        summary: isFeePool ? `Platform Fee Pool: ${b.batch_name}` : b.batch_name,
        created_at: b.last_sent_at || b.created_at,
      });
    }
    if (b.send_count > 0) {
      b.recipients.forEach((rec, idx) => {
        if (normUid(rec.uid) === normalized) {
          rows.push({
            id: `bat_r_${b.id}_${idx}`,
            rawId: b.id,
            recordType: 'batch_payment',
            receipt_number: `${rcp}-${idx + 1}`,
            code: b.batch_code,
            category: 'Batch',
            role: 'Receiver / Counterparty',
            issuerUid: isFeePool ? 'PLATFORM-FEES' : b.creator_uid,
            receiverUid: rec.uid,
            counterpartyUid: isFeePool ? 'PLATFORM-FEES' : b.creator_uid,
            amount: round2((Number(rec.points) || 0) * b.send_count),
            direction: '+',
            status: `${isFeePool ? 'Fee Pool · ' : ''}${b.status} (${b.send_count}×)`,
            payment_model: b.recurrence,
            confirmation_status: b.status,
            confirmed_at: b.last_sent_at,
            obligationStatus: b.obligation_status,
            isUnfulfilled: false,
            notes: rec.note || b.notes,
            summary: `${b.batch_name}${rec.note ? ` · ${rec.note}` : ''}`,
            created_at: b.last_sent_at || b.created_at,
          });
        }
      });
    }
  }

  for (const e of data.pointExchanges) {
    const rcp = resolveReceiptNumber(e.receipt_number, e.exchange_code);
    const mode = e.exchange_mode || 'P2P_CASH_OUT';
    const isCashIn = mode === 'P2P_CASH_IN';
    const sellerDeducted =
      e.status === 'Escrow Locked' || e.status === 'Proof Submitted' || e.status === 'Released';
    const isUnfulfilledExc =
      e.status === 'Open' || e.status === 'Escrow Locked' || e.status === 'Proof Submitted';
    const usdEq = round2(Number(e.usd_amount) || e.points_requested * 10);
    const rateLabel = Number(e.pool_rate_usd) > 0 ? Number(e.pool_rate_usd) : 10;
    const confStatus =
      e.status === 'Open'
        ? `Open Cash-In Request ($${rateLabel.toFixed(2)}/KRM) · Awaiting KRM Seller`
        : e.status === 'Escrow Locked'
          ? isCashIn
            ? `KRM Locked by ${e.seller_uid} · Awaiting Buyer Cash Proof`
            : 'KRM Locked in Escrow · Open for User Cash-In'
          : e.status === 'Proof Submitted'
            ? `Cash Proof Submitted · Awaiting Seller (${e.seller_uid}) Release`
            : e.status === 'Released'
              ? `Cash Confirmed by KRM Seller (${e.seller_uid})`
              : e.status;
    const summaryText = isCashIn
      ? `P2P Cash-In: +${e.points_requested} KRM ↔ $${usdEq} USD (${e.cash_amount} ${e.currency} @ $${rateLabel}/KRM)`
      : `P2P Cash-Out: ${e.points_requested} KRM ↔ $${usdEq} USD (${e.cash_amount} ${e.currency} @ $${rateLabel}/KRM)`;
    const paymentModelText = `${isCashIn ? 'P2P Cash-In' : 'P2P Cash-Out'} @ $${rateLabel}/KRM (${e.cash_amount} ${e.currency})`;

    if (normUid(e.seller_uid) === normalized && normUid(e.seller_uid) !== 'OPEN') {
      rows.push({
        id: `exc_s_${e.id}`,
        rawId: e.id,
        recordType: 'point_exchange',
        receipt_number: rcp,
        code: e.exchange_code,
        category: 'Exchange',
        role: 'Issuer / Sender',
        issuerUid: e.seller_uid,
        receiverUid: e.buyer_uid || 'OPEN',
        counterpartyUid: e.buyer_uid || 'OPEN',
        amount: e.points_requested,
        direction: sellerDeducted ? '-' : 'Escrow',
        status: e.status,
        payment_model: paymentModelText,
        confirmation_status: confStatus,
        confirmed_by_uid: e.status === 'Released' ? e.seller_uid : undefined,
        obligationStatus: e.obligation_status,
        isUnfulfilled: isUnfulfilledExc,
        evidence_link: e.payment_proof,
        notes: e.notes,
        summary: summaryText,
        created_at: e.created_at,
      });
    }
    if (normUid(e.buyer_uid) === normalized && normUid(e.buyer_uid) !== 'POOL') {
      rows.push({
        id: `exc_b_${e.id}`,
        rawId: e.id,
        recordType: 'point_exchange',
        receipt_number: rcp,
        code: e.exchange_code,
        category: 'Exchange',
        role: 'Receiver / Counterparty',
        issuerUid: e.seller_uid,
        receiverUid: e.buyer_uid || normalized,
        counterpartyUid: e.seller_uid,
        amount: e.points_requested,
        direction: e.status === 'Released' ? '+' : 'Escrow',
        status: e.status,
        payment_model: paymentModelText,
        confirmation_status: confStatus,
        confirmed_by_uid: e.status === 'Released' ? e.seller_uid : undefined,
        obligationStatus: e.obligation_status,
        isUnfulfilled: isUnfulfilledExc,
        evidence_link: e.payment_proof,
        notes: e.notes,
        summary: summaryText,
        created_at: e.created_at,
      });
    }
  }

  for (const inv of data.investments) {
    const rcp = resolveReceiptNumber(inv.receipt_number, inv.investment_code);
    const matchesProjectOrListing =
      !data.projects && !data.listings
        ? false
        : !projectIds.has(inv.project_id || inv.listing_id) && !listingIds.has(inv.listing_id);
    if (normUid(inv.investor_uid) === normalized) {
      rows.push({
        id: `inv_${inv.id}`,
        rawId: inv.id,
        recordType: 'investment',
        receipt_number: rcp,
        code: inv.investment_code,
        category: 'Investment',
        role: 'Issuer / Sender',
        issuerUid: inv.investor_uid,
        receiverUid: inv.project_code || inv.listing_code,
        counterpartyUid: inv.project_code || inv.listing_code,
        amount: inv.invested_points,
        direction: inv.status === 'Active' ? '-' : 'Escrow',
        status: `${inv.status} (${inv.share_percentage}%)`,
        payment_model: 'Crowdfunding Share',
        confirmation_status: inv.status,
        linked_project_code: inv.project_code,
        linked_listing_code: inv.listing_code,
        listingId: inv.listing_id,
        projectId: inv.project_id || inv.listing_id,
        obligationStatus: inv.obligation_status,
        isUnfulfilled: inv.status === 'Active',
        isOrphanedListing: matchesProjectOrListing,
        evidence_link: inv.budget_doc_link || inv.presentation_link,
        summary: inv.status === 'Returned'
          ? `Project investment · Principal returned`
          : inv.status === 'Cancelled'
            ? `Project investment · Cancelled & refunded`
            : `Project investment · Principal active`,
        created_at: inv.created_at,
      });
      if ((Number(inv.dividends_earned) || 0) > 0) {
        rows.push({
          id: `div_${inv.id}`,
          rawId: inv.id,
          recordType: 'dividend',
          receipt_number: `${rcp}-DIV`,
          code: inv.investment_code,
          category: 'Investment',
          role: 'Receiver / Counterparty',
          issuerUid: inv.project_code || inv.listing_code,
          receiverUid: inv.investor_uid,
          counterpartyUid: inv.project_code || inv.listing_code,
          amount: inv.dividends_earned,
          direction: '+',
          status: 'Dividend Earned',
          payment_model: 'Proportional Shareholder Dividend',
          confirmation_status: 'Delivered Order Triggered',
          linked_project_code: inv.project_code,
          linked_listing_code: inv.listing_code,
          listingId: inv.listing_id,
          projectId: inv.project_id || inv.listing_id,
          obligationStatus: 'None',
          isUnfulfilled: false,
          summary: `Shareholder dividend payout (${inv.share_percentage}% share)`,
          created_at: inv.created_at,
        });
      }
    }
  }

  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/**
 * Canonical single-platform ledger builder: one clean row per issued service, order,
 * payment ref settlement slice, batch run, exchange, or investment across the whole cooperative.
 */
export function buildAllUnifiedTransactions(
  data: UnifiedTransactionInput
): UnifiedTransactionRecord[] {
  const orderById = new Map(data.orders.map((o) => [o.id, o]));
  const deliveryByOrderId = new Map((data.deliveries || []).map((d) => [d.order_id, d]));
  const listingIds = new Set((data.listings || []).map((l) => l.id));
  const projectIds = new Set((data.projects || []).map((p) => p.id));
  const hasListingsCatalog = Boolean(data.listings);
  const rows: UnifiedTransactionRecord[] = [];

  for (const l of data.serviceLogs) {
    const rcp = resolveReceiptNumber(l.receipt_number, l.log_number);
    const confStatus = l.confirmation_status || 'Confirmed';
    const isPending = confStatus === 'Pending Confirmation';
    const equationLabel =
      l.appreciation_score && l.availability_score
        ? `Karam Equation (${l.hours}h × A${l.appreciation_score} ÷ Av${l.availability_score})`
        : `Service Score (${l.hours}h × H${l.hardship})`;
    const equationShort =
      l.appreciation_score && l.availability_score
        ? `${l.hours}h × A${l.appreciation_score}/Av${l.availability_score}`
        : `${l.hours}h × H${l.hardship}`;
    rows.push({
      id: `all_srv_${l.id}`,
      rawId: l.id,
      recordType: 'service_log',
      receipt_number: rcp,
      code: l.log_number,
      category: 'Service',
      role: 'Issuer / Sender',
      issuerUid: l.provider_uid,
      receiverUid: l.recipient_uid,
      counterpartyUid: l.recipient_uid,
      amount: l.final_score,
      direction: confStatus === 'Confirmed' ? '+' : 'Escrow',
      status: confStatus,
      payment_model: equationLabel,
      confirmation_status: confStatus,
      confirmed_by_uid: l.confirmed_by_uid || (confStatus === 'Confirmed' ? l.recipient_uid : undefined),
      confirmed_at: l.confirmed_at,
      logged_date: l.logged_date,
      linked_project_code: l.project_context,
      obligationStatus: isPending ? 'HasObligations' : 'None',
      isUnfulfilled: isPending,
      evidence_link: l.evidence_link,
      google_map_link: l.google_map_link,
      notes: l.notes,
      summary: `${l.service_type} (${equationShort}) · ${confStatus}`,
      created_at: l.created_at,
    });
  }

  for (const d of data.deductionLogs) {
    const rcp = resolveReceiptNumber(d.receipt_number, d.request_number);
    rows.push({
      id: `all_ded_${d.id}`,
      rawId: d.id,
      recordType: 'requested_servant',
      receipt_number: rcp,
      code: d.request_number,
      category: 'Deduction',
      role: 'Issuer / Sender',
      issuerUid: d.requester_uid,
      receiverUid: d.requested_servant_uid,
      counterpartyUid: d.requested_servant_uid,
      amount: d.deducted_score,
      direction: d.status === 'Disputed' ? 'Escrow' : '-',
      status: d.status,
      payment_model: 'Requested Servant Deduction',
      confirmation_status: d.status,
      confirmed_by_uid: d.requester_uid,
      logged_date: d.logged_date,
      obligationStatus: d.status === 'Disputed' ? 'HasObligations' : 'None',
      isUnfulfilled: false,
      evidence_link: d.evidence_link,
      notes: d.notes,
      summary: `Requested servant deduction${d.related_service_log_id ? ` (${d.related_service_log_id})` : ''}`,
      created_at: d.created_at,
    });
  }

  for (const o of data.orders) {
    const isRejectedOrCancelled =
      o.order_status === 'Rejected' ||
      o.order_status === 'Cancelled' ||
      o.delivery_status === 'Rejected' ||
      o.delivery_status === 'Cancelled';
    const isUnfulfilled =
      !isRejectedOrCancelled &&
      o.order_status !== 'Completed' &&
      (o.delivery_status === 'Awaiting' || o.delivery_status === 'Partially Delivered');
    const isOrphaned = hasListingsCatalog && Boolean(o.listing_id) && !listingIds.has(o.listing_id);
    const deliv = deliveryByOrderId.get(o.id);
    const rcp = resolveReceiptNumber(o.receipt_number || deliv?.receipt_number, o.order_number);
    const confStatus =
      o.delivery_status === 'Delivered' || o.delivery_status === 'Partially Delivered'
        ? `Confirmed by Receiver (${o.buyer_uid})`
        : o.delivery_status === 'Rejected'
          ? `Rejected by Receiver (${o.buyer_uid})`
          : o.order_status === 'Cancelled' || o.delivery_status === 'Cancelled'
            ? 'Cancelled · Points Released'
            : 'Awaiting Buyer Confirmation';
    rows.push({
      id: `all_ord_${o.id}`,
      rawId: o.id,
      recordType: 'order',
      receipt_number: rcp,
      code: o.order_number,
      category: 'Order',
      role: 'Issuer / Sender',
      issuerUid: o.buyer_uid,
      receiverUid: o.seller_uid,
      counterpartyUid: o.seller_uid,
      amount: o.total_points,
      direction: isRejectedOrCancelled ? 'Escrow' : o.delivery_status === 'Delivered' ? '+' : 'Escrow',
      status: `${o.order_status} · ${o.delivery_status}`,
      payment_model: o.payment_model,
      confirmation_status: confStatus,
      confirmed_by_uid: deliv?.receiver_uid || (o.delivery_status !== 'Awaiting' ? o.buyer_uid : undefined),
      confirmed_at: deliv?.created_at,
      logged_date: o.order_date,
      linked_order_number: o.order_number,
      linked_listing_code: o.listing_code,
      listingId: o.listing_id,
      obligationStatus: o.obligation_status,
      isUnfulfilled,
      isOrphanedListing: isOrphaned,
      delivery_number: deliv?.delivery_number,
      trigger_type: o.trigger_type,
      trigger_payload: o.trigger_payload,
      evidence_link: deliv?.delivery_evidence,
      google_map_link: o.google_map_link,
      notes: o.notes || deliv?.notes,
      summary: `Order ${o.listing_code} × ${o.quantity}${o.c2p_ref_code ? ` · Ref ${o.c2p_ref_code}` : ''}${isOrphaned ? ` · Orphaned listing_id: ${o.listing_id}` : ''}`,
      created_at: o.created_at,
    });
    if (
      o.delivery_option === 'Delivery Service' &&
      (Number(o.delivery_fee_points) || 0) > 0 &&
      o.logistics_provider_uid &&
      !isRejectedOrCancelled
    ) {
      const fee = round2(Number(o.delivery_fee_points) || 0);
      const feeConfirmed = o.delivery_payment_status === 'Confirmed Completed';
      const feeStatusLabel = o.delivery_payment_status || 'Pending On Delivery';
      rows.push({
        id: `all_dlv_${o.id}`,
        rawId: o.id,
        recordType: 'order',
        receipt_number: `${rcp}-DLV`,
        code: `${o.order_number}-DLV`,
        category: 'Order',
        role: 'Issuer / Sender',
        issuerUid: o.buyer_uid,
        receiverUid: o.logistics_provider_uid,
        counterpartyUid: o.logistics_provider_uid,
        amount: fee,
        direction: feeConfirmed ? '+' : 'Escrow',
        status: `Delivery Fee · ${feeStatusLabel}`,
        payment_model: `Logistics Delivery (${o.delivery_coverage_scope || 'City'})`,
        confirmation_status: feeConfirmed
          ? `Confirmed by ${o.logistics_provider_uid}`
          : feeStatusLabel,
        confirmed_by_uid: feeConfirmed ? o.logistics_provider_uid : undefined,
        logged_date: o.order_date,
        linked_order_number: o.order_number,
        linked_listing_code: o.listing_code,
        listingId: o.listing_id,
        obligationStatus: feeConfirmed ? 'None' : 'HasObligations',
        isUnfulfilled: !feeConfirmed,
        summary: `Logistics Delivery: ${o.buyer_uid} → ${o.logistics_provider_uid} (${o.logistics_provider_name || 'Courier'})`,
        created_at: o.created_at,
      });
    }
  }

  for (const r of data.transactionRefs) {
    if (r.ref_type === 'P2P') {
      const rcp = resolveReceiptNumber(r.receipt_number, r.ref_code);
      const isPending = r.status === 'Pending' && !r.is_deactivated;
      rows.push({
        id: `all_p2p_${r.id}`,
        rawId: r.id,
        recordType: 'transaction_ref',
        receipt_number: rcp,
        code: r.ref_code,
        category: 'P2P',
        role: 'Issuer / Sender',
        issuerUid: r.issuer_uid,
        receiverUid: r.counterparty_uid || 'OPEN',
        counterpartyUid: r.counterparty_uid || 'OPEN',
        amount: r.points_amount,
        direction: r.status === 'Confirmed' ? '+' : 'Escrow',
        status: r.status,
        payment_model: r.payment_model,
        confirmation_status:
          r.status === 'Confirmed'
            ? `Confirmed by Receiver (${r.counterparty_uid || 'Counterparty'})`
            : r.status,
        confirmed_by_uid: r.status === 'Confirmed' ? r.counterparty_uid : undefined,
        confirmed_at: r.confirmed_at,
        linked_listing_code: r.linked_listing_code,
        obligationStatus: r.obligation_status,
        isUnfulfilled: isPending,
        widget_name: r.widget_name,
        trigger_type: r.trigger_type,
        trigger_payload: r.trigger_payload,
        notes: r.description,
        summary: r.description || `P2P Ref (${r.trigger_type})`,
        created_at: r.confirmed_at || r.created_at,
      });
    } else {
      const settlements = r.c2p_settlements || [];
      if (settlements.length > 0) {
        settlements.forEach((s, idx) => {
          const linkedOrd =
            (s.order_id ? orderById.get(s.order_id) : undefined) ||
            (!s.order_id && r.linked_order_id ? orderById.get(r.linked_order_id) : undefined) ||
            data.orders.find(
              (o) =>
                o.c2p_ref_code === r.ref_code &&
                normUid(o.buyer_uid) === normUid(s.payer_uid) &&
                Math.abs((Number(o.total_points) || 0) - (Number(s.points_amount) || 0)) < 0.01
            );
          const rcp = resolveReceiptNumber(
            s.receipt_number || linkedOrd?.receipt_number || r.receipt_number,
            r.ref_code,
            `S${idx + 1}`
          );
          const isUnfulfilledC2P = Boolean(
            linkedOrd &&
              linkedOrd.order_status !== 'Completed' &&
              linkedOrd.order_status !== 'Rejected' &&
              linkedOrd.order_status !== 'Cancelled' &&
              (linkedOrd.delivery_status === 'Awaiting' || linkedOrd.delivery_status === 'Partially Delivered')
          );
          rows.push({
            id: `all_c2p_${r.id}_${idx}`,
            rawId: r.id,
            recordType: 'transaction_ref',
            receipt_number: rcp,
            code: r.ref_code,
            category: 'C2P',
            role: 'Issuer / Sender',
            issuerUid: s.payer_uid,
            receiverUid: r.issuer_uid,
            counterpartyUid: r.issuer_uid,
            amount: s.points_amount,
            direction: linkedOrd ? 'Escrow' : '+',
            status: linkedOrd
              ? `Via ${linkedOrd.order_number} · ${linkedOrd.delivery_status}`
              : `${r.status} · Settlement #${idx + 1}`,
            payment_model: r.payment_model,
            confirmation_status: linkedOrd ? linkedOrd.delivery_status : 'Settled by Payer',
            confirmed_by_uid: r.issuer_uid,
            confirmed_at: s.paid_at,
            linked_order_number: linkedOrd?.order_number,
            linked_listing_code: r.linked_listing_code,
            listingId: linkedOrd?.listing_id,
            obligationStatus: isUnfulfilledC2P ? 'HasObligations' : 'None',
            isUnfulfilled: isUnfulfilledC2P,
            widget_name: r.widget_name,
            trigger_type: r.trigger_type,
            trigger_payload: r.trigger_payload,
            notes: r.description,
            summary: `${r.widget_name || 'C2P Widget'}${linkedOrd ? ` · Counted under ${linkedOrd.order_number}` : ''}`,
            created_at: s.paid_at,
          });
        });
      } else {
        const linkedLegacyOrd =
          (r.linked_order_id ? orderById.get(r.linked_order_id) : undefined) ||
          data.orders.find((o) => o.c2p_ref_code === r.ref_code);
        const rcp = resolveReceiptNumber(
          r.receipt_number || linkedLegacyOrd?.receipt_number,
          r.ref_code
        );
        rows.push({
          id: `all_c2p_open_${r.id}`,
          rawId: r.id,
          recordType: 'transaction_ref',
          receipt_number: rcp,
          code: r.ref_code,
          category: 'C2P',
          role: 'Receiver / Counterparty',
          issuerUid: r.counterparty_uid || 'ANY PAYER',
          receiverUid: r.issuer_uid,
          counterpartyUid: r.counterparty_uid || 'ANY PAYER',
          amount: r.points_amount,
          direction: r.status === 'Confirmed' && !linkedLegacyOrd ? '+' : 'Escrow',
          status: linkedLegacyOrd ? `Via ${linkedLegacyOrd.order_number}` : r.status,
          payment_model: r.payment_model,
          confirmation_status: r.status,
          confirmed_at: r.confirmed_at,
          linked_order_number: linkedLegacyOrd?.order_number,
          linked_listing_code: r.linked_listing_code,
          listingId: linkedLegacyOrd?.listing_id,
          obligationStatus: r.obligation_status,
          isUnfulfilled: false,
          widget_name: r.widget_name,
          trigger_type: r.trigger_type,
          trigger_payload: r.trigger_payload,
          notes: r.description,
          summary: r.widget_name || r.description || 'C2P Checkout Widget',
          created_at: r.created_at,
        });
      }
    }
  }

  for (const b of data.batchPayments) {
    const isFeePool = b.funding_source === 'PLATFORM_FEES';
    const rcp = resolveReceiptNumber(b.receipt_number, b.batch_code);
    const totalBatch =
      b.recipients.reduce((acc, r) => acc + (Number(r.points) || 0), 0) * Math.max(1, b.send_count);
    rows.push({
      id: `all_bat_${b.id}`,
      rawId: b.id,
      recordType: 'batch_payment',
      receipt_number: rcp,
      code: b.batch_code,
      category: 'Batch',
      role: 'Issuer / Sender',
      issuerUid: isFeePool ? 'PLATFORM-FEES' : b.creator_uid,
      receiverUid: `${b.recipients.length} UIDs`,
      counterpartyUid: b.recipients.map((r) => r.uid).join(', '),
      amount: round2(totalBatch),
      direction: b.send_count > 0 ? (isFeePool ? 'Escrow' : '-') : 'Escrow',
      status: `${isFeePool ? 'Fee Pool · ' : ''}${b.status} (${b.send_count}×)`,
      payment_model: b.recurrence,
      confirmation_status: b.status,
      confirmed_at: b.last_sent_at,
      obligationStatus: b.obligation_status,
      isUnfulfilled: b.status === 'Scheduled',
      notes: b.notes,
      summary: `${b.batch_name} → ${b.recipients.map((r) => `${r.uid}:${r.points}`).join(', ')}`,
      created_at: b.last_sent_at || b.created_at,
    });
  }

  for (const e of data.pointExchanges) {
    const rcp = resolveReceiptNumber(e.receipt_number, e.exchange_code);
    const mode = e.exchange_mode || 'P2P_CASH_OUT';
    const isCashIn = mode === 'P2P_CASH_IN';
    const isUnfulfilledExc =
      e.status === 'Open' || e.status === 'Escrow Locked' || e.status === 'Proof Submitted';
    const usdEq = round2(Number(e.usd_amount) || e.points_requested * 10);
    const rateLabel = Number(e.pool_rate_usd) > 0 ? Number(e.pool_rate_usd) : 10;
    const confStatus =
      e.status === 'Open'
        ? `Open Cash-In Request ($${rateLabel.toFixed(2)}/KRM) · Awaiting KRM Seller`
        : e.status === 'Escrow Locked'
          ? isCashIn
            ? `KRM Locked by ${e.seller_uid} · Awaiting Buyer Cash Proof`
            : 'KRM Locked in Escrow · Open for User Cash-In'
          : e.status === 'Proof Submitted'
            ? `Cash Proof Submitted · Awaiting Seller (${e.seller_uid}) Release`
            : e.status === 'Released'
              ? `Cash Confirmed by KRM Seller (${e.seller_uid})`
              : e.status;
    rows.push({
      id: `all_exc_${e.id}`,
      rawId: e.id,
      recordType: 'point_exchange',
      receipt_number: rcp,
      code: e.exchange_code,
      category: 'Exchange',
      role: isCashIn ? 'Receiver / Counterparty' : 'Issuer / Sender',
      issuerUid: e.seller_uid,
      receiverUid: e.buyer_uid || 'OPEN',
      counterpartyUid: isCashIn ? e.buyer_uid || 'OPEN' : e.buyer_uid || 'OPEN',
      amount: e.points_requested,
      direction: e.status === 'Released' ? '+' : 'Escrow',
      status: e.status,
      payment_model: `${isCashIn ? 'P2P Cash-In' : 'P2P Cash-Out'} @ $${rateLabel}/KRM (${e.cash_amount} ${e.currency})`,
      confirmation_status: confStatus,
      confirmed_by_uid: e.status === 'Released' ? e.seller_uid : undefined,
      obligationStatus: e.obligation_status,
      isUnfulfilled: isUnfulfilledExc,
      evidence_link: e.payment_proof,
      notes: e.notes,
      summary: isCashIn
        ? `P2P Cash-In: +${e.points_requested} KRM ↔ $${usdEq} USD (${e.cash_amount} ${e.currency})`
        : `P2P Cash-Out: ${e.points_requested} KRM ↔ $${usdEq} USD (${e.cash_amount} ${e.currency})`,
      created_at: e.created_at,
    });
  }

  for (const inv of data.investments) {
    const rcp = resolveReceiptNumber(inv.receipt_number, inv.investment_code);
    const isOrphaned =
      Boolean(data.projects || data.listings) &&
      !projectIds.has(inv.project_id || inv.listing_id) &&
      !listingIds.has(inv.listing_id);
    rows.push({
      id: `all_inv_${inv.id}`,
      rawId: inv.id,
      recordType: 'investment',
      receipt_number: rcp,
      code: inv.investment_code,
      category: 'Investment',
      role: 'Issuer / Sender',
      issuerUid: inv.investor_uid,
      receiverUid: inv.project_code || inv.listing_code,
      counterpartyUid: inv.project_code || inv.listing_code,
      amount: inv.invested_points,
      direction: inv.status === 'Active' ? '-' : 'Escrow',
      status: `${inv.status} (${inv.share_percentage}%)`,
      payment_model: 'Crowdfunding Share',
      confirmation_status: inv.status,
      linked_project_code: inv.project_code,
      linked_listing_code: inv.listing_code,
      listingId: inv.listing_id,
      projectId: inv.project_id || inv.listing_id,
      obligationStatus: inv.obligation_status,
      isUnfulfilled: inv.status === 'Active',
      isOrphanedListing: isOrphaned,
      evidence_link: inv.budget_doc_link || inv.presentation_link,
      summary:
        inv.status === 'Returned'
          ? `Project investment · Principal returned (+${inv.dividends_earned} div)`
          : inv.status === 'Cancelled'
            ? `Project investment · Cancelled & refunded`
            : `Project investment · Active (+${inv.dividends_earned} div)`,
      created_at: inv.created_at,
    });
  }

  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function trackTransactionsByCodeOrReceipt(
  queryStr: string,
  data: UnifiedTransactionInput
): UnifiedTransactionRecord[] {
  const q = queryStr.trim().toUpperCase();
  if (!q) return [];

  return buildAllUnifiedTransactions(data).filter((row) => {
    const haystack = [
      row.receipt_number,
      row.code,
      row.linked_order_number,
      row.linked_listing_code,
      row.linked_project_code,
      row.listingId,
      row.projectId,
      row.delivery_number,
      row.issuerUid,
      row.receiverUid,
      row.widget_name,
      row.notes,
      row.summary,
    ]
      .filter(Boolean)
      .join(' ')
      .toUpperCase();
    return haystack.includes(q);
  });
}

export interface DealingGraphInput {
  serviceLogs: ServiceLog[];
  deductionLogs: RequestedServantLog[];
  orders: Order[];
  transactionRefs: TransactionRef[];
  batchPayments: BatchPayment[];
  pointExchanges: PointExchange[];
}

export function getDealtCounterpartyUids(
  myUid: string,
  data: DealingGraphInput
): string[] {
  const me = normUid(myUid);
  if (!me || me === 'GUEST') return [];
  const counterparties = new Set<string>();
  const addOther = (a?: string, b?: string) => {
    const na = normUid(a);
    const nb = normUid(b);
    if (na === me && nb && nb.startsWith('UID-') && nb !== me) counterparties.add(nb);
    if (nb === me && na && na.startsWith('UID-') && na !== me) counterparties.add(na);
  };

  for (const l of data.serviceLogs) addOther(l.provider_uid, l.recipient_uid);
  for (const d of data.deductionLogs) addOther(d.requested_servant_uid, d.requester_uid);
  for (const o of data.orders) {
    if (o.order_status === 'Cancelled' || o.order_status === 'Rejected') continue;
    addOther(o.buyer_uid, o.seller_uid);
  }
  for (const e of data.pointExchanges) {
    if (e.status === 'Cancelled' || e.status === 'Deactivated') continue;
    addOther(e.seller_uid, e.buyer_uid);
  }

  for (const r of data.transactionRefs) {
    const hasSettlements = (r.c2p_settlements || []).length > 0;
    if ((r.status === 'Cancelled' || r.status === 'Deactivated') && !hasSettlements) continue;
    if (r.status === 'Confirmed' || r.ref_type === 'C2P') {
      addOther(r.issuer_uid, r.counterparty_uid);
    }
    for (const s of r.c2p_settlements || []) {
      addOther(r.issuer_uid, s.payer_uid);
    }
  }

  for (const b of data.batchPayments) {
    if ((Number(b.send_count) || 0) <= 0) continue;
    const creator = normUid(b.creator_uid);
    for (const rec of b.recipients) {
      addOther(creator, rec.uid);
    }
  }

  return Array.from(counterparties).sort();
}

export function hasDealtWithUid(
  myUid: string,
  targetUid: string,
  data: DealingGraphInput
): boolean {
  const me = normUid(myUid);
  const target = normUid(targetUid);
  if (!me || !target || me === target || me === 'GUEST') return false;
  return getDealtCounterpartyUids(me, data).includes(target);
}

export function getPendingRecognitionUids(
  myUid: string,
  data: DealingGraphInput,
  recognitionVotes: RecognitionVote[],
  eligibleCounterpartyUids?: Set<string>
): string[] {
  const me = normUid(myUid);
  if (!me || me === 'GUEST') return [];
  const recognized = new Set(
    recognitionVotes
      .filter((v) => normUid(v.recognizer_uid) === me)
      .map((v) => normUid(v.target_uid))
  );
  return getDealtCounterpartyUids(me, data).filter((uid) => {
    if (recognized.has(uid)) return false;
    if (eligibleCounterpartyUids && !eligibleCounterpartyUids.has(uid)) return false;
    return true;
  });
}

export const DEFAULT_CURRENCY_RATES_PER_USD: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  JOD: 0.709,
  SAR: 3.75,
  AED: 3.6725,
  EGP: 49.5,
};

export function getAlignedCurrencyRates(
  config?: Partial<SystemConfigState>
): Record<string, number> {
  const custom = config?.currency_rates_per_usd || {};
  const merged: Record<string, number> = { ...DEFAULT_CURRENCY_RATES_PER_USD };
  for (const [cur, val] of Object.entries(custom)) {
    const n = Number(val);
    if (cur.trim() && Number.isFinite(n) && n > 0) {
      merged[cur.trim().toUpperCase()] = n;
    }
  }
  merged.USD = 1;
  return merged;
}

export function convertUsdToCurrency(
  usdAmount: number,
  currency: string,
  config?: Partial<SystemConfigState>
): number {
  const rates = getAlignedCurrencyRates(config);
  const rate = rates[(currency || 'USD').toUpperCase()] ?? 1;
  return round2((Number(usdAmount) || 0) * rate);
}

export function karamToUsd(
  karam: number,
  config?: Partial<SystemConfigState>
): number {
  const peg = Math.max(0.01, Number(config?.karam_usd_peg) || DEFAULT_KARAM_USD_REFERENCE);
  return round2((Number(karam) || 0) * peg);
}

export function computePoolLiquidityMetrics(
  profiles: AliradaProfile[],
  metricsMap: Record<string, LedgerMetrics>,
  pointExchanges: PointExchange[],
  config: Partial<SystemConfigState>
): PoolLiquidityMetrics {
  const karamUsdPeg = Math.max(0.01, Number(config.karam_usd_peg) || DEFAULT_KARAM_USD_REFERENCE);
  const currencyRates = getAlignedCurrencyRates(config);

  const openCashOutOffers = pointExchanges.filter(
    (e) =>
      !e.is_deactivated &&
      (e.status === 'Escrow Locked' || e.status === 'Proof Submitted') &&
      e.seller_uid !== 'POOL' &&
      e.seller_uid !== 'OPEN'
  );
  const openCashOutKaram = round2(
    openCashOutOffers.reduce((acc, e) => acc + (Number(e.points_requested) || 0), 0)
  );
  const openCashOutUsd = round2(openCashOutKaram * karamUsdPeg);

  const openCashInRequests = pointExchanges.filter(
    (e) => !e.is_deactivated && e.exchange_mode === 'P2P_CASH_IN' && e.status === 'Open'
  );
  const openCashInKaram = round2(
    openCashInRequests.reduce((acc, e) => acc + (Number(e.points_requested) || 0), 0)
  );
  const openCashInUsd = round2(openCashInKaram * karamUsdPeg);

  const completedP2pExchanges = pointExchanges.filter((e) => e.status === 'Released');
  const completedP2pKaram = round2(
    completedP2pExchanges.reduce((acc, e) => acc + (Number(e.points_requested) || 0), 0)
  );
  const completedP2pUsd = round2(
    completedP2pExchanges.reduce(
      (acc, e) => acc + (Number(e.usd_amount) || (Number(e.points_requested) || 0) * karamUsdPeg),
      0
    )
  );

  const totalActivePositiveKaram = round2(
    profiles
      .filter((p) => p.user_status !== 'Blocked' && p.user_status !== 'Frozen')
      .reduce(
        (acc, p) =>
          acc +
          Math.max(
            0,
            Number(metricsMap[p.uid]?.balance ?? metricsMap[p.universal_id]?.balance) || 0
          ),
        0
      )
  );

  return {
    karamUsdPeg,
    buyRateUsd: karamUsdPeg,
    poolInflowUsd: completedP2pUsd,
    poolOutflowUsd: 0,
    seedReserveUsd: 0,
    reservePoolUsd: openCashOutUsd,
    pendingCashOutCommittedUsd: openCashInUsd,
    availablePoolUsd: openCashOutUsd,
    totalActivePositiveKaram,
    rawBackingUsdPerKaram: karamUsdPeg,
    cashOutRateUsd: karamUsdPeg,
    pegRatioPct: 100,
    openCashOutKaram,
    openCashOutUsd,
    openCashInKaram,
    openCashInUsd,
    completedP2pKaram,
    completedP2pUsd,
    currencyRates,
  };
}

export function computeUserObligationBoundary(
  uid: string,
  orders: Order[],
  transactionRefs: TransactionRef[],
  config: Partial<SystemConfigState>
): ObligationBoundaryStatus {
  const uidNorm = normUid(uid);
  const dailyMaxHours = Math.max(1, Number(config.obligation_daily_max_hours) || 4);
  const dailyMaxHardship = Math.max(1, Number(config.obligation_daily_max_hardship) || 4);
  const dailyCapKaram = round2(dailyMaxHours * dailyMaxHardship);
  const cycleDays = 30;
  const cycleCapKaram = round2(dailyCapKaram * cycleDays);

  const recurringOrders = orders.filter(
    (o) =>
      normUid(o.buyer_uid) === uidNorm &&
      (o.payment_model === 'Monthly Installment' || o.payment_model === 'Monthly Subscription') &&
      o.order_status !== 'Cancelled' &&
      o.order_status !== 'Rejected' &&
      o.order_status !== 'Completed' &&
      o.delivery_status !== 'Cancelled' &&
      o.delivery_status !== 'Rejected'
  );
  const recurringRefs = transactionRefs.filter(
    (r) =>
      normUid(r.issuer_uid) === uidNorm &&
      r.ref_type === 'P2P' &&
      r.status === 'Pending' &&
      !r.is_deactivated &&
      (r.payment_model === 'Monthly Installment' || r.payment_model === 'Monthly Subscription')
  );

  const activeRecurringKaram = round2(
    recurringOrders.reduce((acc, o) => acc + (Number(o.total_points) || 0), 0) +
      recurringRefs.reduce((acc, r) => acc + (Number(r.points_amount) || 0), 0)
  );
  const remainingRecurringKaram = round2(Math.max(0, cycleCapKaram - activeRecurringKaram));
  const utilizationPct =
    cycleCapKaram > 0 ? round2(Math.min(100, (activeRecurringKaram / cycleCapKaram) * 100)) : 0;

  return {
    dailyMaxHours,
    dailyMaxHardship,
    dailyCapKaram,
    cycleDays,
    cycleCapKaram,
    activeRecurringKaram,
    remainingRecurringKaram,
    utilizationPct,
    activeRecurringCount: recurringOrders.length + recurringRefs.length,
  };
}

export async function sha256Hex(input: string): Promise<string> {
  const normalized = input.trim().toLowerCase();
  const data = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
