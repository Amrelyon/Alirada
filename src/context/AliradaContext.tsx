import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth as firebaseAuth,
  createUserWithEmailAndPassword,
  db as firebaseDb,
  googleAuthProvider,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  testConnection,
} from '../lib/firebase';
import {
  DEFAULT_SYSTEM_CONFIG,
  INITIAL_KARAM_USD_REFERENCE,
  LEVEL_1_SERVICE_CATEGORIES,
  SEED_BATCH_PAYMENTS,
  SEED_DEDUCTION_LOGS,
  SEED_EMPLOYMENT,
  SEED_ENTITIES,
  SEED_GOVERNANCE,
  SEED_HIERARCHY_ITEMS,
  SEED_INVESTMENTS,
  SEED_LISTINGS,
  SEED_LOGISTICS_PROVIDERS,
  SEED_MAP_SERVICE_PINS,
  SEED_ORDERS,
  SEED_POINT_EXCHANGES,
  SEED_PROFILES,
  SEED_PROJECTS,
  SEED_PROJECT_REPORTS,
  SEED_RECOGNITION_VOTES,
  SEED_SERVICE_DEMANDS,
  SEED_SERVICE_LOGS,
  SEED_TRANSACTION_REFS,
} from '../data/masterData';
import {
  AdminDelegate,
  AliradaProfile,
  BatchPayment,
  BatchRecipient,
  C2PSettlementRecord,
  CooperativeEntity,
  CooperativeEntityType,
  Delivery,
  DeliveryCoverageScope,
  DirectMessage,
  EmploymentPosting,
  EntityType,
  EntityVerificationStatus,
  GovernanceDelegate,
  ImageVerifiedStatus,
  Investment,
  LedgerMetrics,
  LegacyBeneficiary,
  Listing,
  LogisticsProvider,
  MapServicePin,
  ObligationBoundaryStatus,
  Order,
  PaymentModel,
  PaymentWidgetConfig,
  PaymentWidgetServiceType,
  PlatformNotification,
  PointExchange,
  PoolLiquidityMetrics,
  ProfileContactRecord,
  ProfilePictureLog,
  Project,
  ProjectHierarchyItem,
  ProjectInvestmentReport,
  ProjectInvestmentReportLink,
  RecognitionVote,
  RequestedServantLog,
  ServiceDemandItem,
  ServiceLog,
  SystemConfigState,
  TransactionRef,
  TriggerType,
  UserReport,
  VisibilityScope,
  WidgetRequiredField,
  WidgetTargetBusinessConfig,
} from '../types/alirada';
import {
  calculateKaramEquation,
  computePoolLiquidityMetrics,
  computeUserLedgerMetrics,
  computeUserObligationBoundary,
  generateReceiptNumber,
  getAlignedCurrencyRates,
  hasDealtWithUid,
  isCeoOrOwnerOfProjectOrEntity,
  isControllerOfProjectOrEntity,
  isSameAccount,
  resolveReceiptNumber,
  sha256Hex,
} from '../lib/ledgerMath';
import { isSafeCameraDataImageUrl, sanitizeExternalLink } from '../lib/mediaUtils';
import { normalizePlatformUrlInput } from '../lib/widgetPreview';

export const ROOT_ADMIN_EMAIL = 'amrelyon@gmail.com';

export type AppSection =
  | 'home'
  | 'ledger'
  | 'marketplace'
  | 'projects'
  | 'payments'
  | 'governance'
  | 'guide'
  | 'admin';

export interface LedgerPreset {
  scope?: 'all' | 'uid';
  uid?: string;
  search?: string;
  category?: string;
  fulfillment?: 'ALL' | 'UNFULFILLED' | 'FULFILLED' | 'CANCELLED' | 'HAS_OBLIGATIONS' | 'ORPHANED';
  nonce?: number;
}

interface ToastMessage {
  id: string;
  kind: 'success' | 'warning' | 'error';
  text: string;
}

export function getEffectiveListingAvailability(
  listing: Listing,
  _investments?: Investment[]
): 'Active' | 'Deactivated' {
  if (listing.is_deactivated || listing.availability_status === 'Deactivated') {
    return 'Deactivated';
  }
  return 'Active';
}

interface AliradaContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  isFirebaseConfigured: boolean;
  isLiveFirestore: boolean;
  isRootAdmin: boolean;
  isAdmin: boolean;
  adminDelegates: AdminDelegate[];
  myDelegatedTasks: string[];
  mockDataCleared: boolean;
  mockRecordCount: number;
  currentProfile: AliradaProfile;
  profiles: AliradaProfile[];
  uidCollisions: {
    universalId: string;
    reason: 'DUPLICATE_LIVE' | 'RESERVED_RANGE';
    profiles: AliradaProfile[];
  }[];
  pictureLogs: ProfilePictureLog[];
  authMetricsMap: Record<string, LedgerMetrics>;
  metricsMap: Record<string, LedgerMetrics>;
  currentMetrics: LedgerMetrics;
  poolMetrics: PoolLiquidityMetrics;
  myObligationBoundary: ObligationBoundaryStatus;
  getUidObligationBoundary: (uid: string) => ObligationBoundaryStatus;
  serviceLogs: ServiceLog[];
  deductionLogs: RequestedServantLog[];
  recognitionVotes: RecognitionVote[];
  mapPins: MapServicePin[];
  serviceDemands: ServiceDemandItem[];
  logisticsProviders: LogisticsProvider[];
  entities: CooperativeEntity[];
  listings: Listing[];
  projects: Project[];
  hierarchyItems: ProjectHierarchyItem[];
  employmentPostings: EmploymentPosting[];
  orders: Order[];
  deliveries: Delivery[];
  investments: Investment[];
  projectReports: ProjectInvestmentReport[];
  pointExchanges: PointExchange[];
  transactionRefs: TransactionRef[];
  batchPayments: BatchPayment[];
  paymentWidgets: PaymentWidgetConfig[];
  widgetTargetConfigs: WidgetTargetBusinessConfig[];
  governanceDelegates: GovernanceDelegate[];
  userReports: UserReport[];
  notifications: PlatformNotification[];
  directMessages: DirectMessage[];
  systemConfig: SystemConfigState;
  activeSection: AppSection;
  setActiveSection: (s: AppSection) => void;
  theme: 'dark' | 'light';
  setTheme: (next: 'dark' | 'light') => void;
  toggleTheme: () => void;
  inspectedUid: string | null;
  setInspectedUid: (uid: string | null) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  reportModalTarget: { type: UserReport['target_type']; id: string } | null;
  setReportModalTarget: (t: { type: UserReport['target_type']; id: string } | null) => void;
  activeCheckoutRefCode: string | null;
  setActiveCheckoutRefCode: (code: string | null) => void;
  activeGeneralWidgetCode: string | null;
  setActiveGeneralWidgetCode: (code: string | null) => void;
  toasts: ToastMessage[];
  pushToast: (kind: ToastMessage['kind'], text: string) => void;
  dismissToast: (id: string) => void;
  pendingPayRef: string;
  clearPendingPayRef: () => void;
  isEmbedMode: boolean;
  exitEmbedMode: () => void;
  // Auth methods
  signInWithGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  registerEmail: (
    email: string,
    password: string,
    fullName: string,
    entityType: EntityType,
    avatarUrl: string,
    securityQuestion: string,
    securityAnswer: string
  ) => Promise<void>;
  recoverViaSecurityQuestion: (
    email: string,
    answer: string
  ) => Promise<{ verified: boolean; message: string }>;
  signOutUser: () => Promise<void>;
  updateOwnProfile: (patch: Partial<AliradaProfile>) => Promise<boolean>;
  addCameraProfilePicture: (imageDataUrl: string, note?: string) => Promise<boolean>;
  saveLegacyProtocol: (
    absentDays: number,
    successorEmail: string,
    beneficiaries: LegacyBeneficiary[]
  ) => Promise<void>;
  // Economy Actions
  logService: (payload: {
    recipient_uid: string;
    service_type: string;
    hours: number;
    hardship: number;
    appreciation_score?: number;
    availability_score?: number;
    online_available?: boolean;
    actor_mode?: 'Individual' | 'Entity';
    entity_id?: string;
    entity_name?: string;
    map_pin_id?: string;
    service_categories?: string[];
    logged_date: string;
    project_context?: string;
    evidence_link?: string;
    google_map_link?: string;
    notes?: string;
  }) => Promise<boolean>;
  confirmServiceLogReceipt: (
    logId: string,
    status: 'Confirmed' | 'Disputed',
    note?: string
  ) => Promise<boolean>;
  canViewContact: (target: AliradaProfile) => boolean;
  canMessageUser: (target: AliradaProfile) => boolean;
  sendDirectMessage: (recipientUid: string, subject: string, body: string) => Promise<boolean>;
  markDirectMessageRead: (messageId: string) => Promise<void>;
  logRequestedServant: (payload: {
    requested_servant_uid: string;
    related_service_log_id?: string;
    deducted_score: number;
    logged_date: string;
    evidence_link?: string;
    notes?: string;
  }) => Promise<boolean>;
  castRecognitionVote: (
    targetUid: string,
    direction: 'UPWARD' | 'COMPENSATE',
    comment: string,
    options?: {
      appreciation_score?: number;
      availability_score?: number;
      service_category?: string;
      map_pin_id?: string;
    }
  ) => Promise<boolean>;
  replyToRecognition: (voteId: string, replyText: string) => Promise<boolean>;
  // Map Pins, Demand List & Logistics Delivery
  saveMapServicePin: (payload: {
    id?: string;
    actor_mode: 'Individual' | 'Entity';
    entity_id?: string;
    title: string;
    categories: string[];
    description: string;
    country: string;
    city: string;
    district?: string;
    address_label?: string;
    lat: number;
    lng: number;
    online_available: boolean;
    daily_hours_limit: number;
    on_location_available: boolean;
    delivery_available: boolean;
    image_urls?: string[];
    video_url?: string;
    evidence_link?: string;
    linked_listing_id?: string;
    contact_info?: string;
  }) => Promise<MapServicePin | null>;
  toggleMapPinOnline: (pinId: string, nextOnline: boolean) => Promise<boolean>;
  deleteMapServicePin: (pinId: string) => Promise<boolean>;
  addToDemandList: (payload: {
    target_type: 'MapPin' | 'Listing' | 'Service';
    target_id: string;
    target_title: string;
    provider_uid?: string;
    category: string;
    notes?: string;
  }) => Promise<boolean>;
  removeFromDemandList: (demandId: string) => Promise<boolean>;
  saveLogisticsProvider: (payload: {
    id?: string;
    provider_name: string;
    provider_mode: 'Individual' | 'Association';
    entity_id?: string;
    coverage_scope: DeliveryCoverageScope;
    coverage_areas: string[];
    country?: string;
    city?: string;
    district?: string;
    fee_points: number;
    delivered_categories: string[];
    vehicle_or_method: string;
    notes?: string;
    active: boolean;
  }) => Promise<LogisticsProvider | null>;
  toggleLogisticsProviderActive: (providerId: string, nextActive: boolean) => Promise<boolean>;
  deleteLogisticsProvider: (providerId: string) => Promise<boolean>;
  assignOrderLogistics: (orderId: string, logisticsProviderId: string) => Promise<boolean>;
  payLogisticsFeeOnDelivery: (orderId: string) => Promise<boolean>;
  confirmLogisticsDeliveryCompletion: (orderId: string) => Promise<boolean>;
  // Marketplace & Project Investments
  createListing: (payload: Omit<Listing, 'id' | 'listing_code' | 'owner_uid' | 'owner_auth_uid' | 'obligation_status' | 'created_at'>) => Promise<boolean>;
  updateListing: (id: string, patch: Partial<Listing>) => Promise<boolean>;
  deactivateListing: (listingId: string, deactivated: boolean) => Promise<boolean>;
  deleteListing: (id: string) => Promise<boolean>;
  activateListingForOrders: (listingId: string) => Promise<boolean>;
  placeOrder: (payload: {
    listing: Listing;
    quantity: number;
    google_map_link?: string;
    notes?: string;
    c2p_ref_code?: string;
    c2p_payment_link?: string;
    trigger_type?: string;
    trigger_payload?: string;
    delivery_option?: 'On Location' | 'Delivery Service';
    logistics_provider?: LogisticsProvider;
  }) => Promise<Order | null>;
  confirmOrderDelivery: (payload: {
    order: Order;
    status: 'Delivered' | 'Partially Delivered' | 'Rejected';
    evidence?: string;
    notes?: string;
    rejection_reason?: string;
  }) => Promise<boolean>;
  cancelPendingOrder: (orderId: string, reason?: string) => Promise<boolean>;
  settleOrCancelInvestment: (investmentId: string, nextStatus: 'Returned' | 'Cancelled') => Promise<boolean>;
  adminResolveObligation: (
    targetKind: 'order' | 'service_log' | 'transaction_ref' | 'point_exchange' | 'investment' | 'listing' | 'project',
    id: string,
    resolution: 'FULFILL' | 'CANCEL_AND_UNLOCK' | 'UNLOCK_ONLY',
    note?: string
  ) => Promise<boolean>;
  ledgerPreset: LedgerPreset | null;
  setLedgerPreset: React.Dispatch<React.SetStateAction<LedgerPreset | null>>;
  openUnifiedLedger: (preset?: Omit<LedgerPreset, 'nonce'>) => void;
  investInProject: (project: Project, amountPoints: number) => Promise<boolean>;
  updateProjectInvestmentConfig: (
    projectId: string,
    patch: {
      investment_goal_points?: number;
      budget_doc_url?: string;
      presentation_url?: string;
      investment_status?: 'Open' | 'Deactivated' | 'Closed';
    }
  ) => Promise<boolean>;
  submitProjectInvestmentReport: (payload: {
    project: Project;
    title: string;
    summary_text: string;
    links: ProjectInvestmentReportLink[];
    period_cost_points: number;
    period_income_points: number;
  }) => Promise<boolean>;
  // Projects & Employment
  createProject: (payload: {
    entity_id: string;
    name: string;
    category: string;
    project_type?: string;
    description: string;
    visibility: 'Public' | 'Private';
    district?: string;
    city?: string;
    country?: string;
    location?: string;
    google_map_link?: string;
    contact_info?: string;
    investment_goal_points?: number;
    budget_doc_url?: string;
    presentation_url?: string;
  }) => Promise<boolean>;
  updateProject: (
    projectId: string,
    patch: {
      entity_id?: string;
      name?: string;
      category?: string;
      project_type?: string;
      description?: string;
      visibility?: 'Public' | 'Private';
      district?: string;
      city?: string;
      country?: string;
      location?: string;
      google_map_link?: string;
      contact_info?: string;
      video_url?: string;
      evidence_link?: string;
      investment_goal_points?: number;
      budget_doc_url?: string;
      presentation_url?: string;
      investment_status?: 'Open' | 'Deactivated' | 'Closed';
    }
  ) => Promise<boolean>;
  joinOrRequestProject: (project: Project) => Promise<boolean>;
  approveProjectMember: (projectId: string, applicantUid: string) => Promise<void>;
  addHierarchyItem: (payload: {
    project_id: string;
    function_name: string;
    step_title?: string;
    fix_title?: string;
    description?: string;
    estimated_cost?: number;
    doc_url?: string;
    video_url?: string;
    image_url?: string;
  }) => Promise<boolean>;
  voteHierarchyItem: (itemId: string, vote: 'Agree' | 'Disagree') => Promise<void>;
  assignHierarchyUids: (itemId: string, uids: string[]) => Promise<void>;
  submitExecutionReport: (
    item: ProjectHierarchyItem,
    project: Project,
    hoursSpent: number,
    hardshipRating: number,
    summary: string
  ) => Promise<boolean>;
  createJobPosting: (payload: {
    project_id: string;
    position_title: string;
    qualifications: string;
    tasks_summary: string;
    required_course_ids: string[];
    location: string;
  }) => Promise<boolean>;
  applyToJob: (jobId: string, contactNumber: string, cvLink: string) => Promise<boolean>;
  inviteToJob: (jobId: string, targetUid: string) => Promise<void>;
  updateJobApplicantStatus: (
    jobId: string,
    applicantUid: string,
    status: 'Shortlisted' | 'Accepted' | 'Declined'
  ) => Promise<boolean>;
  // Payments, Batches & Point Exchange
  issueTransactionRef: (payload: {
    ref_type: 'P2P' | 'C2P';
    points_amount: number;
    payment_model: PaymentModel;
    counterparty_uid?: string;
    end_date?: string;
    linked_listing_code?: string;
    widget_name?: string;
    description?: string;
    trigger_type: TriggerType;
    trigger_payload?: string;
  }) => Promise<TransactionRef | null>;
  redeemTransactionRef: (
    refCode: string,
    quantity?: number,
    orderDetails?: {
      google_map_link?: string;
      notes?: string;
      external_order_id?: string;
      return_url?: string;
    }
  ) => Promise<{
    ok: boolean;
    ref?: TransactionRef;
    order?: Order;
    settledPoints?: number;
    receiptNumber?: string;
    externalOrderId?: string;
    triggerExecuted?: { type: string; payload?: string; returnUrl?: string };
    message: string;
  }>;
  deactivateTransactionRef: (id: string, nextStatus: 'Deactivated' | 'Cancelled') => Promise<boolean>;
  deleteTransactionRef: (id: string) => Promise<boolean>;
  saveBatchPayment: (payload: {
    id?: string;
    batch_name: string;
    recipients: BatchRecipient[];
    distribution_mode?: 'points' | 'percentage';
    pool_points?: number;
    funding_source?: 'PERSONAL' | 'PLATFORM_FEES';
    scheduled_time?: string;
    recurrence: 'Once' | 'Weekly' | 'Monthly';
    notes?: string;
  }) => Promise<BatchPayment | null>;
  sendBatchPayment: (batchId: string, overrideBatch?: BatchPayment) => Promise<boolean>;
  deleteBatchPayment: (batchId: string) => Promise<boolean>;
  createPointExchange: (pointsRequested: number, cashAmount: number, currency: string, notes?: string) => Promise<boolean>;
  requestP2pCashIn: (karamAmount: number, currency: string, notes?: string) => Promise<boolean>;
  requestP2pCashOut: (karamAmount: number, currency: string, notes?: string) => Promise<boolean>;
  fulfillP2pCashIn: (exchangeId: string) => Promise<boolean>;
  submitExchangeProof: (exchangeId: string, paymentProof: string) => Promise<boolean>;
  releasePointExchange: (exchangeId: string) => Promise<boolean>;
  deactivatePointExchange: (exchangeId: string) => Promise<boolean>;
  cancelPointExchange: (exchangeId: string) => Promise<boolean>;
  savePaymentWidget: (payload: {
    id?: string;
    title: string;
    description?: string;
    enabled_services: PaymentWidgetServiceType[];
    allowed_platform_urls: string[];
    service_platform_map?: Partial<Record<PaymentWidgetServiceType, string[]>>;
    target_lock_mode: 'flexible' | 'locked_to_owner';
    trigger_type?: TriggerType;
    trigger_payload?: string;
    required_client_fields?: WidgetRequiredField[];
  }) => Promise<PaymentWidgetConfig | null>;
  deactivatePaymentWidget: (widgetId: string, deactivated: boolean) => Promise<boolean>;
  deletePaymentWidget: (widgetId: string) => Promise<boolean>;
  recordWidgetUsage: (widgetId: string) => Promise<void>;
  notifyWidgetTriggerExecution: (payload: {
    widget_code: string;
    target_uid: string;
    service: string;
    points: number;
    trigger_type: string;
    trigger_payload?: string;
    client_info?: Record<string, string>;
  }) => Promise<void>;
  saveWidgetTargetConfig: (payload: {
    id?: string;
    widget_code: string;
    platform_url?: string;
    business_title?: string;
    description?: string;
    enabled_services: PaymentWidgetServiceType[];
    trigger_type?: TriggerType;
    trigger_payload?: string;
    required_client_fields?: WidgetRequiredField[];
  }) => Promise<WidgetTargetBusinessConfig | null>;
  deactivateWidgetTargetConfig: (configId: string, deactivated: boolean) => Promise<boolean>;
  deleteWidgetTargetConfig: (configId: string) => Promise<boolean>;
  // Cooperative Entities, Governance, Reports & Admin
  createEntity: (payload: {
    entity_type: CooperativeEntityType;
    name: string;
    registration_number?: string;
    mission_summary: string;
    country: string;
    city: string;
    district?: string;
    location?: string;
    google_map_link?: string;
    contact_info?: string;
    evidence_link: string;
    absent_period_days?: number;
    successor_uid?: string;
    successor_email?: string;
  }) => Promise<CooperativeEntity | null>;
  updateEntity: (entityId: string, patch: Partial<CooperativeEntity>) => Promise<boolean>;
  addEntityDelegate: (
    entityId: string,
    delegateUid: string,
    delegateEmail: string,
    role: string
  ) => Promise<boolean>;
  removeEntityDelegate: (entityId: string, delegateUid: string) => Promise<boolean>;
  voteEntityCeo: (entityId: string, candidateUid: string) => Promise<boolean>;
  triggerEntityAbsentSuccession: (entityId: string) => Promise<boolean>;
  sendEntityVideoCallInvite: (entityId: string, roomUrl: string, note?: string) => Promise<boolean>;
  recordEntityVideoVerification: (
    entityId: string,
    status: EntityVerificationStatus,
    roomUrl?: string,
    note?: string
  ) => Promise<boolean>;
  saveGovernanceDelegate: (payload: {
    scope: 'INSTITUTIONAL' | 'PLATFORM';
    entity_name: string;
    delegate_email: string;
    delegate_uid?: string;
    delegated_tasks: string[];
    successor_email?: string;
    absent_period_days: number;
  }) => Promise<boolean>;
  voteForCeo: (governanceId: string, candidateUid: string) => Promise<void>;
  submitUserReport: (
    targetType: UserReport['target_type'],
    targetId: string,
    reason: string,
    options?: { reportedUid?: string; snapshot?: string }
  ) => Promise<boolean>;
  resolveUserReport: (
    reportId: string,
    status: UserReport['status'],
    adminComment?: string,
    actionTaken?: string
  ) => Promise<void>;
  updateSystemConfig: (patch: Partial<SystemConfigState>) => Promise<void>;
  applyAdminDiscipline: (
    targetProfileId: string,
    action: 'PENALTY' | 'FREEZE' | 'LEGAL_BLOCK' | 'RESTORE',
    penaltyPoints?: number,
    reason?: string
  ) => Promise<void>;
  sendVideoCallInvite: (targetProfileId: string, roomUrl: string, note?: string) => Promise<boolean>;
  recordVideoVerification: (
    targetProfileId: string,
    status: ImageVerifiedStatus,
    roomUrl?: string,
    note?: string
  ) => Promise<boolean>;
  runDailyMicroFeeCycle: () => Promise<void>;
  approveCharityGrant: (
    targetProfileId: string,
    grantType: 'One-Time' | 'Monthly',
    amountPoints: number
  ) => Promise<void>;
  archiveCurrentCycle: (nextCycleName: string) => Promise<void>;
  grantAdminDelegation: (delegateEmail: string, delegateUid: string, tasks: string[]) => Promise<boolean>;
  revokeAdminDelegation: (delegateId: string) => Promise<boolean>;
  repairDuplicateProfileUid: (targetAuthUid: string, nextUniversalId?: string) => Promise<string | null>;
  deleteMockData: () => Promise<boolean>;
  markNotificationRead: (id: string) => Promise<void>;
}

const AliradaContext = createContext<AliradaContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function mergeById<T extends { id: string }>(live: T[], seed: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of seed) map.set(item.id, item);
  for (const item of live) map.set(item.id, item);
  return Array.from(map.values());
}

const GUEST_PROFILE: AliradaProfile = {
  id: 'guest',
  uid: 'guest',
  universal_id: 'GUEST',
  full_name: 'Guest Visitor',
  entity_type: 'Individual',
  country: '',
  city: '',
  profile_image_url: '/src/assets/images/avatar_member_portrait_1795619024258.jpg',
  image_verified_status: 'Pending',
  user_status: 'Active',
  penalty_score: 0,
  carried_balance: 0,
  absent_period_days: 365,
  created_at: '2026-01-01T00:00:00Z',
};

export const SEED_IDS = {
  profiles: new Set(SEED_PROFILES.map((x) => x.id)),
  serviceLogs: new Set(SEED_SERVICE_LOGS.map((x) => x.id)),
  deductions: new Set(SEED_DEDUCTION_LOGS.map((x) => x.id)),
  votes: new Set(SEED_RECOGNITION_VOTES.map((x) => x.id)),
  entities: new Set(SEED_ENTITIES.map((x) => x.id)),
  listings: new Set(SEED_LISTINGS.map((x) => x.id)),
  projects: new Set(SEED_PROJECTS.map((x) => x.id)),
  hierarchy: new Set(SEED_HIERARCHY_ITEMS.map((x) => x.id)),
  jobs: new Set(SEED_EMPLOYMENT.map((x) => x.id)),
  orders: new Set(SEED_ORDERS.map((x) => x.id)),
  investments: new Set(SEED_INVESTMENTS.map((x) => x.id)),
  projectReports: new Set(SEED_PROJECT_REPORTS.map((x) => x.id)),
  exchanges: new Set(SEED_POINT_EXCHANGES.map((x) => x.id)),
  refs: new Set(SEED_TRANSACTION_REFS.map((x) => x.id)),
  batches: new Set(SEED_BATCH_PAYMENTS.map((x) => x.id)),
  gov: new Set(SEED_GOVERNANCE.map((x) => x.id)),
  mapPins: new Set(SEED_MAP_SERVICE_PINS.map((x) => x.id)),
  demands: new Set(SEED_SERVICE_DEMANDS.map((x) => x.id)),
  logistics: new Set(SEED_LOGISTICS_PROVIDERS.map((x) => x.id)),
  notifs: new Set(['notif_seed_1']),
};

function stripSeedsWhenCleared<T extends { id: string }>(
  items: T[],
  seedIds: Set<string>,
  mockCleared: boolean
): T[] {
  return mockCleared ? items.filter((item) => !seedIds.has(item.id)) : items;
}

function parseUniversalIdNumber(universalId?: string): number | null {
  const match = /^UID-(\d+)$/i.exec((universalId || '').trim());
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : null;
}

function mergeProfilesSafely(
  live: AliradaProfile[],
  seed: AliradaProfile[],
  mockCleared: boolean
): AliradaProfile[] {
  // Always preserve every live Firestore account by unique auth uid / doc id so colliding universal_ids never drop users.
  // Force personal accounts strictly to 'Individual'.
  const byDocKey = new Map<string, AliradaProfile>();
  const liveUniversalIds = new Set<string>();

  for (const item of live) {
    const cleanUid = (item.universal_id || '').trim().toUpperCase();
    const normalizedItem: AliradaProfile = {
      ...item,
      entity_type: 'Individual',
      universal_id: cleanUid || 'PENDING',
    };
    const key = normalizedItem.uid || normalizedItem.id;
    byDocKey.set(key, normalizedItem);
    if (cleanUid) liveUniversalIds.add(cleanUid);
  }

  if (!mockCleared) {
    for (const item of seed) {
      if (SEED_IDS.profiles.has(item.id)) {
        const seedUid = (item.universal_id || '').trim().toUpperCase();
        const key = item.uid || item.id;
        if (!byDocKey.has(key) && !liveUniversalIds.has(seedUid)) {
          byDocKey.set(key, item);
        }
      }
    }
  }

  return Array.from(byDocKey.values()).sort((a, b) => {
    const na = parseUniversalIdNumber(a.universal_id);
    const nb = parseUniversalIdNumber(b.universal_id);
    if (na !== null && nb !== null && na !== nb) return na - nb;
    if (na !== null && nb === null) return -1;
    if (na === null && nb !== null) return 1;
    return (a.universal_id || '').localeCompare(b.universal_id || '');
  });
}

export const AliradaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [activeSection, setActiveSection] = useState<AppSection>('home');
  const [ledgerPreset, setLedgerPreset] = useState<LedgerPreset | null>(null);
  const openUnifiedLedger = (preset?: Omit<LedgerPreset, 'nonce'>) => {
    setLedgerPreset({ ...(preset || {}), nonce: Date.now() });
    setActiveSection('ledger');
  };
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('theme');
      if (param === 'light' || param === 'dark') return param;
    }
    return 'dark';
  });
  const [inspectedUid, setInspectedUid] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [reportModalTarget, setReportModalTarget] = useState<{
    type: UserReport['target_type'];
    id: string;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [pendingPayRef, setPendingPayRef] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('pay_ref');
      return param ? param.trim().toUpperCase() : '';
    }
    return '';
  });
  const [activeCheckoutRefCode, setActiveCheckoutRefCode] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('pay_ref');
      return param ? param.trim().toUpperCase() : null;
    }
    return null;
  });
  const [activeGeneralWidgetCode, setActiveGeneralWidgetCode] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('gpw');
      return param ? param.trim().toUpperCase() : null;
    }
    return null;
  });

  const [isEmbedMode, setIsEmbedMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const embedVal = (params.get('embed') || '').trim().toLowerCase();
      return (
        (embedVal === '1' || embedVal === 'true') &&
        (Boolean(params.get('pay_ref')) || Boolean(params.get('gpw')))
      );
    }
    return false;
  });

  useEffect(() => {
    if (pendingPayRef) {
      setActiveCheckoutRefCode(pendingPayRef);
    }
  }, [pendingPayRef]);

  const clearPendingPayRef = () => {
    setPendingPayRef('');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      let changed = false;
      if (url.searchParams.has('pay_ref')) {
        url.searchParams.delete('pay_ref');
        changed = true;
      }
      if (url.searchParams.has('wp')) {
        url.searchParams.delete('wp');
        changed = true;
      }
      if (changed) {
        window.history.replaceState({}, '', url.pathname + url.search);
      }
    }
  };

  const exitEmbedMode = () => {
    setIsEmbedMode(false);
    setActiveCheckoutRefCode(null);
    setActiveGeneralWidgetCode(null);
    setPendingPayRef('');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('embed');
      url.searchParams.delete('pay_ref');
      url.searchParams.delete('wp');
      url.searchParams.delete('gpw');
      url.searchParams.delete('gwp');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  };

  // Local state backed by Firestore when signed in & verified
  const [liveProfiles, setLiveProfiles] = useState<AliradaProfile[]>([]);
  const [privateProfileMap, setPrivateProfileMap] = useState<Record<string, Partial<AliradaProfile>>>({});
  const [profileContactMap, setProfileContactMap] = useState<Record<string, ProfileContactRecord>>({});
  const [localProfiles, setLocalProfiles] = useState<AliradaProfile[]>(SEED_PROFILES);
  const [livePictureLogs, setLivePictureLogs] = useState<ProfilePictureLog[]>([]);
  const [localPictureLogs, setLocalPictureLogs] = useState<ProfilePictureLog[]>([]);
  const [liveDirectMessages, setLiveDirectMessages] = useState<DirectMessage[]>([]);
  const [localDirectMessages, setLocalDirectMessages] = useState<DirectMessage[]>([]);

  const [liveServiceLogs, setLiveServiceLogs] = useState<ServiceLog[]>([]);
  const [localServiceLogs, setLocalServiceLogs] = useState<ServiceLog[]>(SEED_SERVICE_LOGS);

  const [liveDeductionLogs, setLiveDeductionLogs] = useState<RequestedServantLog[]>([]);
  const [localDeductionLogs, setLocalDeductionLogs] = useState<RequestedServantLog[]>(SEED_DEDUCTION_LOGS);

  const [liveVotes, setLiveVotes] = useState<RecognitionVote[]>([]);
  const [localVotes, setLocalVotes] = useState<RecognitionVote[]>(SEED_RECOGNITION_VOTES);

  const [liveMapPins, setLiveMapPins] = useState<MapServicePin[]>([]);
  const [localMapPins, setLocalMapPins] = useState<MapServicePin[]>(SEED_MAP_SERVICE_PINS);

  const [liveServiceDemands, setLiveServiceDemands] = useState<ServiceDemandItem[]>([]);
  const [localServiceDemands, setLocalServiceDemands] = useState<ServiceDemandItem[]>(SEED_SERVICE_DEMANDS);

  const [liveLogisticsProviders, setLiveLogisticsProviders] = useState<LogisticsProvider[]>([]);
  const [localLogisticsProviders, setLocalLogisticsProviders] = useState<LogisticsProvider[]>(SEED_LOGISTICS_PROVIDERS);

  const [liveEntities, setLiveEntities] = useState<CooperativeEntity[]>([]);
  const [localEntities, setLocalEntities] = useState<CooperativeEntity[]>(SEED_ENTITIES);

  const [liveListings, setLiveListings] = useState<Listing[]>([]);
  const [localListings, setLocalListings] = useState<Listing[]>(() => {
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem('alirada_activated_seed_listings') : null;
      if (raw) {
        const ids = new Set<string>(JSON.parse(raw));
        return SEED_LISTINGS.map((l) => (ids.has(l.id) ? { ...l, availability_status: 'Active' } : l));
      }
    } catch {
      // ignore storage errors
    }
    return SEED_LISTINGS;
  });

  const [liveProjects, setLiveProjects] = useState<Project[]>([]);
  const [localProjects, setLocalProjects] = useState<Project[]>(SEED_PROJECTS);

  const [liveHierarchy, setLiveHierarchy] = useState<ProjectHierarchyItem[]>([]);
  const [localHierarchy, setLocalHierarchy] = useState<ProjectHierarchyItem[]>(SEED_HIERARCHY_ITEMS);

  const [liveEmployment, setLiveEmployment] = useState<EmploymentPosting[]>([]);
  const [localEmployment, setLocalEmployment] = useState<EmploymentPosting[]>(SEED_EMPLOYMENT);

  const [liveOrders, setLiveOrders] = useState<Order[]>([]);
  const [localOrders, setLocalOrders] = useState<Order[]>(SEED_ORDERS);

  const [liveDeliveries, setLiveDeliveries] = useState<Delivery[]>([]);
  const [localDeliveries, setLocalDeliveries] = useState<Delivery[]>([]);

  const [liveInvestments, setLiveInvestments] = useState<Investment[]>([]);
  const [localInvestments, setLocalInvestments] = useState<Investment[]>(SEED_INVESTMENTS);

  const [liveProjectReports, setLiveProjectReports] = useState<ProjectInvestmentReport[]>([]);
  const [localProjectReports, setLocalProjectReports] = useState<ProjectInvestmentReport[]>(SEED_PROJECT_REPORTS);

  const [liveExchanges, setLiveExchanges] = useState<PointExchange[]>([]);
  const [localExchanges, setLocalExchanges] = useState<PointExchange[]>(SEED_POINT_EXCHANGES);

  const [liveRefs, setLiveRefs] = useState<TransactionRef[]>([]);
  const [localRefs, setLocalRefs] = useState<TransactionRef[]>(() => {
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem('alirada_seed_ref_overrides') : null;
      if (raw) {
        const overrides = JSON.parse(raw) as Record<string, Partial<TransactionRef>>;
        return SEED_TRANSACTION_REFS.map((r) =>
          overrides[r.id] ? { ...r, ...overrides[r.id] } : r
        );
      }
    } catch {
      // ignore storage errors
    }
    return SEED_TRANSACTION_REFS;
  });

  const [liveBatches, setLiveBatches] = useState<BatchPayment[]>([]);
  const [localBatches, setLocalBatches] = useState<BatchPayment[]>(SEED_BATCH_PAYMENTS);

  const [liveWidgets, setLiveWidgets] = useState<PaymentWidgetConfig[]>([]);
  const [localWidgets, setLocalWidgets] = useState<PaymentWidgetConfig[]>([]);

  const [liveTargetConfigs, setLiveTargetConfigs] = useState<WidgetTargetBusinessConfig[]>([]);
  const [localTargetConfigs, setLocalTargetConfigs] = useState<WidgetTargetBusinessConfig[]>([]);

  const [liveGov, setLiveGov] = useState<GovernanceDelegate[]>([]);
  const [localGov, setLocalGov] = useState<GovernanceDelegate[]>(SEED_GOVERNANCE);

  const [liveReports, setLiveReports] = useState<UserReport[]>([]);
  const [localReports, setLocalReports] = useState<UserReport[]>([]);

  const [liveNotifications, setLiveNotifications] = useState<PlatformNotification[]>([]);
  const [localNotifications, setLocalNotifications] = useState<PlatformNotification[]>([
    {
      id: 'notif_seed_1',
      actor_uid: 'UID-2',
      target_uid: 'ADMIN',
      target_auth_uid: '',
      title: 'Daily Hours Threshold Notice',
      message: 'UID-2 logged 8.5 hours on 2026-11-23 (exceeded 8h threshold).',
      is_admin_alert: true,
      read: false,
      created_at: '2026-11-23T19:01:00Z',
    },
  ]);

  const [systemConfig, setSystemConfig] = useState<SystemConfigState>(() => {
    const localCleared =
      typeof window !== 'undefined' && localStorage.getItem('alirada_mock_cleared') === 'true';
    return localCleared
      ? { ...DEFAULT_SYSTEM_CONFIG, total_micro_fees_collected: 0, mock_data_cleared: true }
      : DEFAULT_SYSTEM_CONFIG;
  });
  const [adminDocExists, setAdminDocExists] = useState(false);
  const [adminDelegates, setAdminDelegates] = useState<AdminDelegate[]>([]);

  const pushToast = (kind: ToastMessage['kind'], text: string) => {
    const id = makeId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Sync HTML dark class
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  // Load public platform system_config (intro video & mock_data_cleared) before auth resolves
  useEffect(() => {
    if (!isFirebaseConfigured || !firebaseDb) return;
    getDoc(doc(firebaseDb, 'system_config', 'platform'))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data() as { value?: Partial<SystemConfigState> };
          if (data.value) {
            setSystemConfig((prev) => ({
              ...prev,
              ...data.value,
              karam_peg_initial_usd:
                data.value?.karam_peg_initial_usd ?? prev.karam_peg_initial_usd ?? 10,
              karam_peg_history: Array.isArray(data.value?.karam_peg_history)
                ? data.value.karam_peg_history
                : prev.karam_peg_history || [],
              currency_rates_per_usd: {
                ...DEFAULT_SYSTEM_CONFIG.currency_rates_per_usd,
                ...(data.value?.currency_rates_per_usd || {}),
              },
              project_standards:
                Array.isArray(data.value?.project_standards) && data.value.project_standards.length > 0
                  ? data.value.project_standards
                  : prev.project_standards || DEFAULT_SYSTEM_CONFIG.project_standards,
            }));
            if (data.value.mock_data_cleared) {
              try {
                localStorage.setItem('alirada_mock_cleared', 'true');
              } catch {
                // ignore storage errors
              }
            }
          }
        }
      })
      .catch(() => {
        // fallback cleanly to default/localStorage
      });
  }, []);

  // Boot connection test & Auth listener
  useEffect(() => {
    if (!isFirebaseConfigured || !firebaseAuth || !firebaseDb) {
      setAuthReady(true);
      return;
    }
    const db = firebaseDb;
    testConnection();
    const unsub = onAuthStateChanged(firebaseAuth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (user && user.emailVerified) {
        try {
          const profRef = doc(db, 'profiles', user.uid);
          const snap = await getDoc(profRef);
          if (!snap.exists()) {
            const isBootAdmin = (user.email || '').toLowerCase() === ROOT_ADMIN_EMAIL;
            let assignedUid = 'UID-1';
            if (!isBootAdmin) {
              // Permanently reserve UID-1..UID-9 so live signups start at UID-10+ and never collide with UID-4 or seed profiles
              const usedNums = new Set<number>([1, 2, 3, 4, 5, 6, 7, 8, 9]);
              let maxNum = 9;
              try {
                const existingSnap = await getDocs(
                  query(collection(db, 'profiles'), where('user_status', 'in', ['Active', 'Warning', 'Frozen']))
                );
                existingSnap.docs.forEach((d) => {
                  const u = String((d.data() as { universal_id?: string }).universal_id || '');
                  const n = parseUniversalIdNumber(u);
                  if (n !== null) {
                    usedNums.add(n);
                    if (n > maxNum) maxNum = n;
                  }
                });
              } catch {
                maxNum = Math.max(100, Math.floor(100 + Math.random() * 800));
              }
              let candidate = Math.max(10, maxNum + 1);
              while (usedNums.has(candidate)) {
                candidate += 1;
              }
              assignedUid = `UID-${candidate}`;
            }

            const defaultAvatar =
              user.photoURL && user.photoURL.length <= 500
                ? user.photoURL
                : '/src/assets/images/avatar_member_portrait_1795619024258.jpg';

            let pendingMeta: {
              fullName?: string;
              entityType?: EntityType;
              cleanAvatar?: string;
              securityQuestion?: string;
              ansHash?: string;
            } = {};
            try {
              const rawPending = localStorage.getItem(`alirada_pending_${user.uid}`);
              if (rawPending) {
                pendingMeta = JSON.parse(rawPending);
                localStorage.removeItem(`alirada_pending_${user.uid}`);
              }
            } catch {
              // ignore malformed storage
            }

            const initialAvatar = pendingMeta.cleanAvatar || defaultAvatar;
            await setDoc(profRef, {
              uid: user.uid,
              universal_id: assignedUid,
              full_name:
                pendingMeta.fullName ||
                user.displayName ||
                user.email?.split('@')[0] ||
                'Cooperative Member',
              entity_type: 'Individual',
              country: '',
              city: '',
              profile_image_url: initialAvatar,
              image_verified_status: 'Pending',
              user_status: 'Active',
              penalty_score: 0,
              carried_balance: 0,
              absent_period_days: 365,
              contact_visibility: 'hidden',
              messaging_visibility: 'hidden',
              charity_requested: false,
              charity_evidence_link: '',
              charity_reason: '',
              charity_requested_at: '',
              last_active_at: new Date().toISOString(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });

            const initPicId = makeId('pic');
            await setDoc(doc(db, 'profile_pictures', initPicId), {
              user_uid: assignedUid,
              auth_uid: user.uid,
              image_data: initialAvatar.slice(0, 45000),
              capture_source: isSafeCameraDataImageUrl(initialAvatar)
                ? 'LIVE_CAMERA'
                : 'INITIAL_DEFAULT',
              verification_status: 'Pending',
              note: 'Initial onboarding portrait',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });

            await setDoc(doc(db, 'profiles_private', user.uid), {
              uid: user.uid,
              email: (user.email || '').toLowerCase(),
              contact_info: '',
              contact_visibility: 'hidden',
              messaging_visibility: 'hidden',
              registration_evidence: '',
              evidence_approved: false,
              security_question: pendingMeta.securityQuestion || '',
              security_answer_hash: pendingMeta.ansHash || '',
              successor_email: '',
              legacy_beneficiaries: [],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });

            await setDoc(doc(db, 'profile_contacts', user.uid), {
              uid: user.uid,
              universal_id: assignedUid,
              contact_visibility: 'hidden',
              contact_info: '',
              authorized_viewer_auth_uids: [],
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn('Profile sync note:', err);
        }
      } else {
        setAdminDocExists(false);
        setAdminDelegates([]);
      }
    });
    return () => unsub();
  }, []);

  const isLiveFirestore = Boolean(
    isFirebaseConfigured && firebaseDb && firebaseAuth && firebaseUser && firebaseUser.emailVerified
  );
  // Safe client reference only used inside isLiveFirestore / isFirebaseConfigured branches
  const db = firebaseDb!;
  const signedEmailLower = (firebaseUser?.email || '').toLowerCase();
  const isRootAdmin = Boolean(isLiveFirestore && signedEmailLower === ROOT_ADMIN_EMAIL);

  const myActiveAdminDelegation = useMemo(() => {
    if (!isLiveFirestore || !signedEmailLower) return undefined;
    return adminDelegates.find(
      (d) => d.active && d.delegate_email.toLowerCase() === signedEmailLower
    );
  }, [isLiveFirestore, signedEmailLower, adminDelegates]);

  const isAdmin = Boolean(
    isRootAdmin || (isLiveFirestore && adminDocExists && Boolean(myActiveAdminDelegation))
  );

  const myDelegatedTasks = useMemo(
    () => (isRootAdmin ? ['ALL_ROOT_ADMIN_TASKS'] : myActiveAdminDelegation?.tasks || []),
    [isRootAdmin, myActiveAdminDelegation]
  );

  // Guard admin section route strictly
  useEffect(() => {
    if (activeSection === 'admin' && !isAdmin) {
      setActiveSection('home');
    }
  }, [activeSection, isAdmin]);

  // Subscribe to own /admins/{uid} doc & /admin_delegates when verified signed in
  useEffect(() => {
    if (!isLiveFirestore || !firebaseUser || !firebaseDb) return;
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'admins', firebaseUser.uid),
        (snap) => {
          setAdminDocExists(snap.exists());
        },
        () => {
          setAdminDocExists(false);
        }
      )
    );

    const delegatesQuery = isRootAdmin
      ? collection(db, 'admin_delegates')
      : query(
          collection(db, 'admin_delegates'),
          where('delegate_email', '==', firebaseUser.email || signedEmailLower)
        );

    unsubs.push(
      onSnapshot(
        delegatesQuery,
        (snap) => {
          const rows: AdminDelegate[] = snap.docs.map((d) => {
            const raw = d.data() as Record<string, unknown>;
            const createdIso =
              raw.createdAt && typeof (raw.createdAt as { toDate?: () => Date }).toDate === 'function'
                ? (raw.createdAt as { toDate: () => Date }).toDate().toISOString()
                : new Date().toISOString();
            return {
              id: d.id,
              delegate_email: String(raw.delegate_email || ''),
              delegate_uid: raw.delegate_uid ? String(raw.delegate_uid) : undefined,
              tasks: Array.isArray(raw.tasks) ? raw.tasks.map(String) : [],
              delegated_by: String(raw.delegated_by || ROOT_ADMIN_EMAIL),
              active: Boolean(raw.active),
              created_at: createdIso,
            };
          });
          setAdminDelegates(rows);
        },
        () => {
          setAdminDelegates([]);
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isLiveFirestore, firebaseUser, isRootAdmin, signedEmailLower]);

  // Auto-claim /admins/{uid} when verified user has an active delegation invite from amrelyon@gmail.com
  useEffect(() => {
    if (!isLiveFirestore || !firebaseUser || isRootAdmin || adminDocExists || !myActiveAdminDelegation) {
      return;
    }
    setDoc(doc(db, 'admins', firebaseUser.uid), {
      uid: firebaseUser.uid,
      email: firebaseUser.email || signedEmailLower,
      invite_id: myActiveAdminDelegation.id,
      granted_by: ROOT_ADMIN_EMAIL,
      createdAt: serverTimestamp(),
    }).catch((err) => {
      console.warn('Admin delegation claim pending:', err);
    });
  }, [isLiveFirestore, firebaseUser, isRootAdmin, adminDocExists, myActiveAdminDelegation, signedEmailLower]);

  const mockDataCleared = Boolean(systemConfig.mock_data_cleared);

  // Strip seed data immediately whenever mockDataCleared becomes true
  useEffect(() => {
    if (!mockDataCleared) return;
    setLocalProfiles((prev) => prev.filter((x) => !SEED_IDS.profiles.has(x.id)));
    setLocalServiceLogs((prev) => prev.filter((x) => !SEED_IDS.serviceLogs.has(x.id)));
    setLocalDeductionLogs((prev) => prev.filter((x) => !SEED_IDS.deductions.has(x.id)));
    setLocalVotes((prev) => prev.filter((x) => !SEED_IDS.votes.has(x.id)));
    setLocalEntities((prev) => prev.filter((x) => !SEED_IDS.entities.has(x.id)));
    setLocalListings((prev) => prev.filter((x) => !SEED_IDS.listings.has(x.id)));
    setLocalProjects((prev) => prev.filter((x) => !SEED_IDS.projects.has(x.id)));
    setLocalHierarchy((prev) => prev.filter((x) => !SEED_IDS.hierarchy.has(x.id)));
    setLocalEmployment((prev) => prev.filter((x) => !SEED_IDS.jobs.has(x.id)));
    setLocalOrders((prev) => prev.filter((x) => !SEED_IDS.orders.has(x.id)));
    setLocalInvestments((prev) => prev.filter((x) => !SEED_IDS.investments.has(x.id)));
    setLocalProjectReports((prev) => prev.filter((x) => !SEED_IDS.projectReports.has(x.id)));
    setLocalExchanges((prev) => prev.filter((x) => !SEED_IDS.exchanges.has(x.id)));
    setLocalRefs((prev) => prev.filter((x) => !SEED_IDS.refs.has(x.id)));
    setLocalBatches((prev) => prev.filter((x) => !SEED_IDS.batches.has(x.id)));
    setLocalGov((prev) => prev.filter((x) => !SEED_IDS.gov.has(x.id)));
    setLocalMapPins((prev) => prev.filter((x) => !SEED_IDS.mapPins.has(x.id)));
    setLocalServiceDemands((prev) => prev.filter((x) => !SEED_IDS.demands.has(x.id)));
    setLocalLogisticsProviders((prev) => prev.filter((x) => !SEED_IDS.logistics.has(x.id)));
    setLocalNotifications((prev) => prev.filter((x) => !SEED_IDS.notifs.has(x.id)));
  }, [mockDataCleared]);

  // Subscribe to Firestore collections when authenticated & verified
  useEffect(() => {
    if (!isLiveFirestore || !firebaseUser) return;

    const unsubs: (() => void)[] = [];

    const mapDocRow = <T extends { id: string }>(d: { id: string; data: () => unknown }): T => {
      const raw = (d.data() || {}) as Record<string, unknown>;
      const createdIso =
        raw.createdAt && typeof (raw.createdAt as { toDate?: () => Date }).toDate === 'function'
          ? (raw.createdAt as { toDate: () => Date }).toDate().toISOString()
          : (raw.created_at as string) || '1970-01-01T00:00:00.000Z';
      const updatedIso =
        raw.updatedAt && typeof (raw.updatedAt as { toDate?: () => Date }).toDate === 'function'
          ? (raw.updatedAt as { toDate: () => Date }).toDate().toISOString()
          : (raw.updated_at as string) || createdIso;
      return {
        ...(raw as object),
        id: d.id,
        created_at: createdIso,
        updated_at: updatedIso,
      } as unknown as T;
    };

    const bindCollection = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      customQuery?: ReturnType<typeof query>
    ) => {
      const target = customQuery || collection(db, colName);
      const unsub = onSnapshot(
        target,
        (snap) => {
          setter(snap.docs.map((d) => mapDocRow<T>(d)));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, colName);
        }
      );
      unsubs.push(unsub);
    };

    const bindMultiCollection = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      queries: ReturnType<typeof query>[]
    ) => {
      const buckets: T[][] = queries.map(() => []);
      const flush = () => {
        const merged = new Map<string, T>();
        buckets.forEach((rows) => {
          rows.forEach((item) => merged.set(item.id, item));
        });
        setter(Array.from(merged.values()));
      };
      queries.forEach((q, idx) => {
        unsubs.push(
          onSnapshot(
            q,
            (snap) => {
              buckets[idx] = snap.docs.map((d) => mapDocRow<T>(d));
              flush();
            },
            (err) => handleFirestoreError(err, OperationType.LIST, colName)
          )
        );
      });
    };

    const bindDualCollection = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      q1: ReturnType<typeof query>,
      q2: ReturnType<typeof query>
    ) => bindMultiCollection<T>(colName, setter, [q1, q2]);

    if (isAdmin) {
      bindCollection<AliradaProfile>('profiles', setLiveProfiles);
    } else {
      bindDualCollection<AliradaProfile>(
        'profiles',
        setLiveProfiles,
        query(collection(db, 'profiles'), where('user_status', 'in', ['Active', 'Warning', 'Frozen'])),
        query(collection(db, 'profiles'), where('uid', '==', firebaseUser.uid))
      );
    }

    bindCollection<ProfilePictureLog>(
      'profile_pictures',
      setLivePictureLogs,
      query(
        collection(db, 'profile_pictures'),
        where('capture_source', 'in', ['LIVE_CAMERA', 'INITIAL_DEFAULT'])
      )
    );

    // Owner/admin private profile subscription
    const privQuery = isAdmin
      ? collection(db, 'profiles_private')
      : query(collection(db, 'profiles_private'), where('uid', '==', firebaseUser.uid));
    unsubs.push(
      onSnapshot(
        privQuery,
        (snap) => {
          const map: Record<string, Partial<AliradaProfile>> = {};
          snap.docs.forEach((d) => {
            map[d.id] = d.data() as Partial<AliradaProfile>;
          });
          setPrivateProfileMap(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'profiles_private')
      )
    );

    // Privacy-filtered contact projection subscription (no get()/exists() in allow list)
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'profile_contacts'),
          (snap) => {
            const map: Record<string, ProfileContactRecord> = {};
            snap.docs.forEach((d) => {
              const raw = d.data() as Omit<ProfileContactRecord, 'id'>;
              map[d.id] = { ...raw, id: d.id };
            });
            setProfileContactMap(map);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'profile_contacts')
        )
      );
      bindCollection<DirectMessage>('direct_messages', setLiveDirectMessages);
    } else {
      const contactBuckets: Record<string, ProfileContactRecord>[] = [{}, {}, {}];
      const flushContacts = () => {
        const merged: Record<string, ProfileContactRecord> = {};
        contactBuckets.forEach((b) => {
          Object.entries(b).forEach(([k, v]) => {
            merged[k] = v;
          });
        });
        setProfileContactMap(merged);
      };
      [
        query(collection(db, 'profile_contacts'), where('uid', '==', firebaseUser.uid)),
        query(collection(db, 'profile_contacts'), where('contact_visibility', '==', 'public')),
        query(
          collection(db, 'profile_contacts'),
          where('authorized_viewer_auth_uids', 'array-contains', firebaseUser.uid)
        ),
      ].forEach((cq, idx) => {
        unsubs.push(
          onSnapshot(
            cq,
            (snap) => {
              const next: Record<string, ProfileContactRecord> = {};
              snap.docs.forEach((d) => {
                const raw = d.data() as Omit<ProfileContactRecord, 'id'>;
                next[d.id] = { ...raw, id: d.id };
              });
              contactBuckets[idx] = next;
              flushContacts();
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'profile_contacts')
          )
        );
      });

      bindDualCollection<DirectMessage>(
        'direct_messages',
        setLiveDirectMessages,
        query(collection(db, 'direct_messages'), where('sender_auth_uid', '==', firebaseUser.uid)),
        query(collection(db, 'direct_messages'), where('recipient_auth_uid', '==', firebaseUser.uid))
      );
    }

    bindCollection<ServiceLog>(
      'service_logs',
      setLiveServiceLogs,
      query(collection(db, 'service_logs'), where('final_score', '>=', 0))
    );
    bindCollection<RequestedServantLog>(
      'requested_servant_logs',
      setLiveDeductionLogs,
      query(collection(db, 'requested_servant_logs'), where('deducted_score', '>=', 0))
    );
    bindCollection<RecognitionVote>(
      'recognition_votes',
      setLiveVotes,
      query(collection(db, 'recognition_votes'), where('direction', 'in', ['UPWARD', 'COMPENSATE']))
    );
    bindCollection<CooperativeEntity>(
      'entities',
      setLiveEntities,
      query(collection(db, 'entities'), where('entity_type', 'in', ['Family', 'Organization', 'Governmental']))
    );
    bindCollection<Listing>(
      'listings',
      setLiveListings,
      query(collection(db, 'listings'), where('price_points', '>=', 0))
    );
    if (isAdmin) {
      bindCollection<Project>('projects', setLiveProjects);
    } else {
      bindMultiCollection<Project>('projects', setLiveProjects, [
        query(collection(db, 'projects'), where('visibility', '==', 'Public')),
        query(collection(db, 'projects'), where('owner_auth_uid', '==', firebaseUser.uid)),
        query(
          collection(db, 'projects'),
          where('controlling_auth_uids', 'array-contains', firebaseUser.uid)
        ),
      ]);
    }
    bindCollection<ProjectHierarchyItem>(
      'project_hierarchy_items',
      setLiveHierarchy,
      query(
        collection(db, 'project_hierarchy_items'),
        where('approval_status', 'in', ['Pending', 'Approved', 'Rejected'])
      )
    );
    bindCollection<EmploymentPosting>(
      'employment_postings',
      setLiveEmployment,
      query(collection(db, 'employment_postings'), where('status', 'in', ['Open', 'Filled', 'Closed']))
    );

    if (isAdmin) {
      bindCollection<Order>('orders', setLiveOrders);
      bindCollection<Delivery>('deliveries', setLiveDeliveries);
      bindCollection<TransactionRef>('transaction_refs', setLiveRefs);
      bindCollection<BatchPayment>('batch_payments', setLiveBatches);
      bindCollection<PaymentWidgetConfig>('payment_widgets', setLiveWidgets);
      bindCollection<WidgetTargetBusinessConfig>('widget_target_configs', setLiveTargetConfigs);
      bindCollection<UserReport>('user_reports', setLiveReports);
      bindDualCollection<PlatformNotification>(
        'notifications',
        setLiveNotifications,
        query(collection(db, 'notifications'), where('target_auth_uid', '==', firebaseUser.uid)),
        query(collection(db, 'notifications'), where('is_admin_alert', '==', true))
      );
    } else {
      bindMultiCollection<Order>('orders', setLiveOrders, [
        query(collection(db, 'orders'), where('buyer_auth_uid', '==', firebaseUser.uid)),
        query(collection(db, 'orders'), where('seller_auth_uid', '==', firebaseUser.uid)),
        query(collection(db, 'orders'), where('logistics_provider_auth_uid', '==', firebaseUser.uid)),
      ]);
      bindDualCollection<Delivery>(
        'deliveries',
        setLiveDeliveries,
        query(collection(db, 'deliveries'), where('receiver_auth_uid', '==', firebaseUser.uid)),
        query(collection(db, 'deliveries'), where('seller_auth_uid', '==', firebaseUser.uid))
      );
      bindMultiCollection<TransactionRef>('transaction_refs', setLiveRefs, [
        query(collection(db, 'transaction_refs'), where('issuer_auth_uid', '==', firebaseUser.uid)),
        query(collection(db, 'transaction_refs'), where('counterparty_auth_uid', '==', firebaseUser.uid)),
        query(
          collection(db, 'transaction_refs'),
          where('participant_auth_uids', 'array-contains', firebaseUser.uid)
        ),
        query(collection(db, 'transaction_refs'), where('status', '==', 'Open')),
      ]);
      bindDualCollection<BatchPayment>(
        'batch_payments',
        setLiveBatches,
        query(collection(db, 'batch_payments'), where('creator_auth_uid', '==', firebaseUser.uid)),
        query(
          collection(db, 'batch_payments'),
          where('recipient_auth_uids', 'array-contains', firebaseUser.uid)
        )
      );
      bindDualCollection<PaymentWidgetConfig>(
        'payment_widgets',
        setLiveWidgets,
        query(collection(db, 'payment_widgets'), where('status', '==', 'Active')),
        query(collection(db, 'payment_widgets'), where('owner_auth_uid', '==', firebaseUser.uid))
      );
      bindDualCollection<WidgetTargetBusinessConfig>(
        'widget_target_configs',
        setLiveTargetConfigs,
        query(collection(db, 'widget_target_configs'), where('status', '==', 'Active')),
        query(
          collection(db, 'widget_target_configs'),
          where('target_auth_uid', '==', firebaseUser.uid)
        )
      );
      bindCollection<UserReport>(
        'user_reports',
        setLiveReports,
        query(collection(db, 'user_reports'), where('reporter_auth_uid', '==', firebaseUser.uid))
      );
      bindCollection<PlatformNotification>(
        'notifications',
        setLiveNotifications,
        query(collection(db, 'notifications'), where('target_auth_uid', '==', firebaseUser.uid))
      );
    }

    bindCollection<Investment>(
      'investments',
      setLiveInvestments,
      query(collection(db, 'investments'), where('invested_points', '>', 0))
    );
    bindCollection<ProjectInvestmentReport>(
      'project_investment_reports',
      setLiveProjectReports,
      query(collection(db, 'project_investment_reports'), where('period_cost_points', '>=', 0))
    );
    bindCollection<PointExchange>(
      'point_exchanges',
      setLiveExchanges,
      query(collection(db, 'point_exchanges'), where('points_requested', '>', 0))
    );
    bindCollection<GovernanceDelegate>(
      'governance_delegates',
      setLiveGov,
      query(
        collection(db, 'governance_delegates'),
        where('scope', 'in', ['INSTITUTIONAL', 'PLATFORM'])
      )
    );
    bindCollection<MapServicePin>(
      'map_service_pins',
      setLiveMapPins,
      query(collection(db, 'map_service_pins'), where('daily_hours_limit', '>', 0))
    );
    bindCollection<ServiceDemandItem>(
      'service_demands',
      setLiveServiceDemands,
      query(collection(db, 'service_demands'), where('target_type', 'in', ['MapPin', 'Listing', 'Service']))
    );
    bindCollection<LogisticsProvider>(
      'logistics_providers',
      setLiveLogisticsProviders,
      query(collection(db, 'logistics_providers'), where('coverage_scope', 'in', ['District', 'City', 'Country', 'Global']))
    );

    // System Config doc
    unsubs.push(
      onSnapshot(
        doc(db, 'system_config', 'platform'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as { value?: Partial<SystemConfigState> };
            if (data.value) {
              setSystemConfig((prev) => ({
                ...prev,
                ...data.value,
                karam_peg_initial_usd:
                  data.value?.karam_peg_initial_usd ?? prev.karam_peg_initial_usd ?? 10,
                karam_peg_history: Array.isArray(data.value?.karam_peg_history)
                  ? data.value.karam_peg_history
                  : prev.karam_peg_history || [],
                currency_rates_per_usd: {
                  ...DEFAULT_SYSTEM_CONFIG.currency_rates_per_usd,
                  ...(data.value?.currency_rates_per_usd || {}),
                },
                project_standards:
                  Array.isArray(data.value?.project_standards) &&
                  data.value.project_standards.length > 0
                    ? data.value.project_standards
                    : prev.project_standards || DEFAULT_SYSTEM_CONFIG.project_standards,
              }));
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'system_config/platform')
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isLiveFirestore, firebaseUser, isAdmin]);

  const recognitionVotes = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localVotes, SEED_IDS.votes, mockDataCleared);
    return isLiveFirestore ? mergeById(liveVotes, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveVotes, localVotes, mockDataCleared]);

  const hasRecognitionLink = (uidA?: string, uidB?: string): boolean => {
    const a = (uidA || '').trim().toUpperCase();
    const b = (uidB || '').trim().toUpperCase();
    if (!a || !b || a === b) return false;
    return recognitionVotes.some(
      (v) =>
        (v.target_uid.trim().toUpperCase() === a && v.recognizer_uid.trim().toUpperCase() === b) ||
        (v.target_uid.trim().toUpperCase() === b && v.recognizer_uid.trim().toUpperCase() === a)
    );
  };

  // Combined merged collections (Live Firestore accounts preserved by unique uid; seed records stripped when mockDataCleared)
  const rawMergedProfiles = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localProfiles, SEED_IDS.profiles, mockDataCleared);
    const merged = isLiveFirestore
      ? mergeProfilesSafely(liveProfiles, cleanLocal, mockDataCleared)
      : cleanLocal;
    return merged.map((p) => {
      const priv = privateProfileMap[p.uid];
      const pubContact = profileContactMap[p.uid];
      const contactVis: VisibilityScope =
        priv?.contact_visibility || p.contact_visibility || pubContact?.contact_visibility || 'hidden';
      const msgVis: VisibilityScope =
        priv?.messaging_visibility || p.messaging_visibility || 'hidden';
      return {
        ...p,
        ...(priv || {}),
        entity_type: 'Individual' as const,
        contact_visibility: contactVis,
        messaging_visibility: msgVis,
        contact_info: priv?.contact_info ?? pubContact?.contact_info ?? p.contact_info ?? '',
      };
    });
  }, [isLiveFirestore, liveProfiles, localProfiles, privateProfileMap, profileContactMap, mockDataCleared]);

  const activeViewerAuthUid = firebaseUser?.uid || '';
  const activeViewerProfile = useMemo(
    () =>
      (activeViewerAuthUid
        ? rawMergedProfiles.find((p) => p.uid === activeViewerAuthUid)
        : undefined) || GUEST_PROFILE,
    [activeViewerAuthUid, rawMergedProfiles]
  );

  const canViewContact: AliradaContextValue['canViewContact'] = (target) => {
    if (isAdmin) return true;
    if (target.uid === activeViewerProfile.uid || target.universal_id === activeViewerProfile.universal_id) {
      return true;
    }
    const vis: VisibilityScope = target.contact_visibility || 'hidden';
    if (vis === 'public') return true;
    if (vis === 'recognizers') {
      return hasRecognitionLink(activeViewerProfile.universal_id, target.universal_id);
    }
    return false;
  };

  const canMessageUser: AliradaContextValue['canMessageUser'] = (target) => {
    if (!target || target.universal_id === activeViewerProfile.universal_id) return false;
    if (isAdmin) return true;
    const vis: VisibilityScope = target.messaging_visibility || 'hidden';
    if (vis === 'public') return true;
    if (vis === 'recognizers') {
      return hasRecognitionLink(activeViewerProfile.universal_id, target.universal_id);
    }
    return false;
  };

  const profiles = useMemo(() => {
    return rawMergedProfiles.map((p) => {
      const priv = privateProfileMap[p.uid];
      const pubContact = profileContactMap[p.uid];
      const allowed =
        isAdmin ||
        p.uid === activeViewerProfile.uid ||
        p.contact_visibility === 'public' ||
        (p.contact_visibility === 'recognizers' &&
          hasRecognitionLink(activeViewerProfile.universal_id, p.universal_id));
      return {
        ...p,
        contact_info: allowed
          ? priv?.contact_info ?? pubContact?.contact_info ?? p.contact_info ?? ''
          : '',
      };
    });
  }, [
    rawMergedProfiles,
    privateProfileMap,
    profileContactMap,
    isAdmin,
    activeViewerProfile.uid,
    activeViewerProfile.universal_id,
    recognitionVotes,
  ]);

  const directMessages = useMemo(() => {
    const merged = isLiveFirestore
      ? mergeById(liveDirectMessages, localDirectMessages)
      : localDirectMessages;
    return [...merged].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [isLiveFirestore, liveDirectMessages, localDirectMessages]);

  const getAuthorizedRecognizerAuthUids = (targetUniversalId: string): string[] => {
    const targetNorm = targetUniversalId.trim().toUpperCase();
    const peerUids = new Set<string>();
    recognitionVotes.forEach((v) => {
      const t = v.target_uid.trim().toUpperCase();
      const r = v.recognizer_uid.trim().toUpperCase();
      if (t === targetNorm && r) peerUids.add(r);
      if (r === targetNorm && t) peerUids.add(t);
    });
    const authUids = new Set<string>();
    rawMergedProfiles.forEach((p) => {
      if (peerUids.has(p.universal_id.trim().toUpperCase()) && p.uid) {
        authUids.add(p.uid);
      }
    });
    return Array.from(authUids).slice(0, 500);
  };

  // Auto-sync owner's /profile_contacts/{uid} authorized_viewer_auth_uids when recognizers change or doc missing
  useEffect(() => {
    if (!isLiveFirestore || !firebaseUser) return;
    const ownerProf = rawMergedProfiles.find((p) => p.uid === firebaseUser.uid);
    if (!ownerProf) return;
    const vis: VisibilityScope = ownerProf.contact_visibility || 'hidden';
    const nextInfo = vis === 'hidden' ? '' : (ownerProf.contact_info || '').slice(0, 240);
    const nextAuthList =
      vis === 'recognizers' ? getAuthorizedRecognizerAuthUids(ownerProf.universal_id) : [];
    const existingProj = profileContactMap[firebaseUser.uid];
    const existingListStr = JSON.stringify([...(existingProj?.authorized_viewer_auth_uids || [])].sort());
    const nextListStr = JSON.stringify([...nextAuthList].sort());
    if (
      existingProj &&
      existingProj.contact_visibility === vis &&
      (existingProj.contact_info || '') === nextInfo &&
      existingListStr === nextListStr
    ) {
      return;
    }
    setDoc(doc(db, 'profile_contacts', firebaseUser.uid), {
      uid: firebaseUser.uid,
      universal_id: ownerProf.universal_id,
      contact_visibility: vis,
      contact_info: nextInfo,
      authorized_viewer_auth_uids: nextAuthList,
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // ignore background projection sync errors during initial boot
    });
  }, [isLiveFirestore, firebaseUser, rawMergedProfiles, recognitionVotes, profileContactMap]);

  const uidCollisions = useMemo(() => {
    if (!isLiveFirestore) return [];
    const grouped = new Map<string, AliradaProfile[]>();
    const results: {
      universalId: string;
      reason: 'DUPLICATE_LIVE' | 'RESERVED_RANGE';
      profiles: AliradaProfile[];
    }[] = [];

    liveProfiles.forEach((p) => {
      const uidNorm = (p.universal_id || '').trim().toUpperCase();
      if (!uidNorm) return;
      const list = grouped.get(uidNorm) || [];
      list.push(p);
      grouped.set(uidNorm, list);
    });

    grouped.forEach((list, uidNorm) => {
      if (list.length > 1) {
        results.push({ universalId: uidNorm, reason: 'DUPLICATE_LIVE', profiles: list });
        return;
      }
      const num = parseUniversalIdNumber(uidNorm);
      const sole = list[0];
      const soleEmail = (privateProfileMap[sole.uid]?.email || sole.email || '').toLowerCase();
      const isCurrentRootAdmin = Boolean(isRootAdmin && firebaseUser && sole.uid === firebaseUser.uid);
      if (num !== null && num >= 2 && num <= 9) {
        results.push({ universalId: uidNorm, reason: 'RESERVED_RANGE', profiles: list });
      } else if (
        num === 1 &&
        !isCurrentRootAdmin &&
        soleEmail !== '' &&
        soleEmail !== ROOT_ADMIN_EMAIL
      ) {
        results.push({ universalId: uidNorm, reason: 'RESERVED_RANGE', profiles: list });
      }
    });

    return results;
  }, [isLiveFirestore, liveProfiles, privateProfileMap, isRootAdmin, firebaseUser]);

  const pictureLogs = useMemo(() => {
    const merged = isLiveFirestore ? mergeById(livePictureLogs, localPictureLogs) : localPictureLogs;
    return [...merged].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [isLiveFirestore, livePictureLogs, localPictureLogs]);

  const serviceLogs = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localServiceLogs, SEED_IDS.serviceLogs, mockDataCleared);
    return isLiveFirestore ? mergeById(liveServiceLogs, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveServiceLogs, localServiceLogs, mockDataCleared]);
  const deductionLogs = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localDeductionLogs, SEED_IDS.deductions, mockDataCleared);
    return isLiveFirestore ? mergeById(liveDeductionLogs, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveDeductionLogs, localDeductionLogs, mockDataCleared]);
  const mapPins = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localMapPins, SEED_IDS.mapPins, mockDataCleared);
    return isLiveFirestore ? mergeById(liveMapPins, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveMapPins, localMapPins, mockDataCleared]);
  const serviceDemands = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localServiceDemands, SEED_IDS.demands, mockDataCleared);
    return isLiveFirestore ? mergeById(liveServiceDemands, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveServiceDemands, localServiceDemands, mockDataCleared]);
  const logisticsProviders = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localLogisticsProviders, SEED_IDS.logistics, mockDataCleared);
    return isLiveFirestore ? mergeById(liveLogisticsProviders, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveLogisticsProviders, localLogisticsProviders, mockDataCleared]);
  const entities = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localEntities, SEED_IDS.entities, mockDataCleared);
    return isLiveFirestore ? mergeById(liveEntities, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveEntities, localEntities, mockDataCleared]);
  const listings = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localListings, SEED_IDS.listings, mockDataCleared);
    return isLiveFirestore ? mergeById(liveListings, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveListings, localListings, mockDataCleared]);
  const projects = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localProjects, SEED_IDS.projects, mockDataCleared);
    return isLiveFirestore ? mergeById(liveProjects, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveProjects, localProjects, mockDataCleared]);
  const hierarchyItems = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localHierarchy, SEED_IDS.hierarchy, mockDataCleared);
    return isLiveFirestore ? mergeById(liveHierarchy, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveHierarchy, localHierarchy, mockDataCleared]);
  const employmentPostings = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localEmployment, SEED_IDS.jobs, mockDataCleared);
    return isLiveFirestore ? mergeById(liveEmployment, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveEmployment, localEmployment, mockDataCleared]);
  const orders = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localOrders, SEED_IDS.orders, mockDataCleared);
    return isLiveFirestore ? mergeById(liveOrders, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveOrders, localOrders, mockDataCleared]);
  const deliveries = useMemo(
    () => (isLiveFirestore ? mergeById(liveDeliveries, localDeliveries) : localDeliveries),
    [isLiveFirestore, liveDeliveries, localDeliveries]
  );
  const investments = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localInvestments, SEED_IDS.investments, mockDataCleared);
    return isLiveFirestore ? mergeById(liveInvestments, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveInvestments, localInvestments, mockDataCleared]);
  const projectReports = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localProjectReports, SEED_IDS.projectReports, mockDataCleared);
    return isLiveFirestore ? mergeById(liveProjectReports, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveProjectReports, localProjectReports, mockDataCleared]);
  const pointExchanges = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localExchanges, SEED_IDS.exchanges, mockDataCleared);
    return isLiveFirestore ? mergeById(liveExchanges, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveExchanges, localExchanges, mockDataCleared]);
  const transactionRefs = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localRefs, SEED_IDS.refs, mockDataCleared);
    return isLiveFirestore ? mergeById(liveRefs, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveRefs, localRefs, mockDataCleared]);
  const batchPayments = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localBatches, SEED_IDS.batches, mockDataCleared);
    return isLiveFirestore ? mergeById(liveBatches, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveBatches, localBatches, mockDataCleared]);
  const paymentWidgets = useMemo(
    () => (isLiveFirestore ? mergeById(liveWidgets, localWidgets) : localWidgets),
    [isLiveFirestore, liveWidgets, localWidgets]
  );
  const widgetTargetConfigs = useMemo(
    () => (isLiveFirestore ? mergeById(liveTargetConfigs, localTargetConfigs) : localTargetConfigs),
    [isLiveFirestore, liveTargetConfigs, localTargetConfigs]
  );
  const governanceDelegates = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localGov, SEED_IDS.gov, mockDataCleared);
    return isLiveFirestore ? mergeById(liveGov, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveGov, localGov, mockDataCleared]);
  const userReports = useMemo(
    () => (isLiveFirestore ? mergeById(liveReports, localReports) : localReports),
    [isLiveFirestore, liveReports, localReports]
  );
  const notifications = useMemo(() => {
    const cleanLocal = stripSeedsWhenCleared(localNotifications, SEED_IDS.notifs, mockDataCleared);
    return isLiveFirestore ? mergeById(liveNotifications, cleanLocal) : cleanLocal;
  }, [isLiveFirestore, liveNotifications, localNotifications, mockDataCleared]);

  const mockRecordCount = useMemo(() => {
    return (
      localProfiles.filter((x) => SEED_IDS.profiles.has(x.id)).length +
      localServiceLogs.filter((x) => SEED_IDS.serviceLogs.has(x.id)).length +
      localDeductionLogs.filter((x) => SEED_IDS.deductions.has(x.id)).length +
      localVotes.filter((x) => SEED_IDS.votes.has(x.id)).length +
      localEntities.filter((x) => SEED_IDS.entities.has(x.id)).length +
      localListings.filter((x) => SEED_IDS.listings.has(x.id)).length +
      localProjects.filter((x) => SEED_IDS.projects.has(x.id)).length +
      localHierarchy.filter((x) => SEED_IDS.hierarchy.has(x.id)).length +
      localEmployment.filter((x) => SEED_IDS.jobs.has(x.id)).length +
      localOrders.filter((x) => SEED_IDS.orders.has(x.id)).length +
      localInvestments.filter((x) => SEED_IDS.investments.has(x.id)).length +
      localProjectReports.filter((x) => SEED_IDS.projectReports.has(x.id)).length +
      localExchanges.filter((x) => SEED_IDS.exchanges.has(x.id)).length +
      localRefs.filter((x) => SEED_IDS.refs.has(x.id)).length +
      localBatches.filter((x) => SEED_IDS.batches.has(x.id)).length +
      localGov.filter((x) => SEED_IDS.gov.has(x.id)).length +
      localMapPins.filter((x) => SEED_IDS.mapPins.has(x.id)).length +
      localServiceDemands.filter((x) => SEED_IDS.demands.has(x.id)).length +
      localLogisticsProviders.filter((x) => SEED_IDS.logistics.has(x.id)).length +
      localNotifications.filter((x) => SEED_IDS.notifs.has(x.id)).length
    );
  }, [
    localProfiles,
    localServiceLogs,
    localDeductionLogs,
    localVotes,
    localEntities,
    localListings,
    localProjects,
    localHierarchy,
    localEmployment,
    localOrders,
    localInvestments,
    localProjectReports,
    localExchanges,
    localRefs,
    localBatches,
    localGov,
    localMapPins,
    localServiceDemands,
    localLogisticsProviders,
    localNotifications,
  ]);

  const currentProfile: AliradaProfile = useMemo(() => {
    if (isLiveFirestore && firebaseUser) {
      const found = profiles.find((p) => p.uid === firebaseUser.uid);
      if (found) return { ...found, entity_type: 'Individual' };
      return {
        ...GUEST_PROFILE,
        id: firebaseUser.uid,
        uid: firebaseUser.uid,
        universal_id: signedEmailLower === ROOT_ADMIN_EMAIL ? 'UID-1' : 'PENDING',
        full_name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Member',
        email: firebaseUser.email || '',
      };
    }
    return GUEST_PROFILE;
  }, [isLiveFirestore, firebaseUser, profiles, signedEmailLower]);

  const requireVerifiedAuth = (allowPendingUid = false): boolean => {
    if (!isLiveFirestore || !firebaseUser) {
      setAuthModalOpen(true);
      pushToast('warning', 'Please sign in with a verified email account to perform this action.');
      return false;
    }
    if (!allowPendingUid) {
      const myUidNorm = (currentProfile.universal_id || '').trim().toUpperCase();
      if (!myUidNorm || myUidNorm === 'PENDING' || myUidNorm === 'GUEST') {
        pushToast(
          'warning',
          'Account UID assignment is still syncing or pending. Please wait a moment or ask Administrator to assign a valid UID.'
        );
        return false;
      }
      const inCollision = uidCollisions.some((col) =>
        col.profiles.some((p) => p.uid === firebaseUser.uid)
      );
      if (inCollision) {
        pushToast(
          'error',
          `Account isolation guard: Universal ID ${myUidNorm} has a conflict in Firestore. An Administrator must repair the duplicate UID before transactions are permitted.`
        );
        return false;
      }
    }
    return true;
  };

  const { authMetricsMap, metricsMap } = useMemo(() => {
    const today = todayIso();
    const byAuth: Record<string, LedgerMetrics> = {};
    const byUniversalId: Record<string, LedgerMetrics> = {};
    const ownerPriority = (p: AliradaProfile): number => {
      const email = (privateProfileMap[p.uid]?.email || p.email || '').toLowerCase();
      const uidNorm = p.universal_id.trim().toUpperCase();
      if (uidNorm === 'UID-1' && email === ROOT_ADMIN_EMAIL) return 3;
      if (!SEED_IDS.profiles.has(p.id) && uidNorm !== 'PENDING') return 2;
      if (SEED_IDS.profiles.has(p.id)) return 1;
      return 0;
    };
    const winningPriority: Record<string, number> = {};

    profiles.forEach((p) => {
      const metrics = computeUserLedgerMetrics(
        p,
        serviceLogs,
        deductionLogs,
        orders,
        investments,
        transactionRefs,
        batchPayments,
        pointExchanges,
        recognitionVotes,
        systemConfig,
        today
      );
      if (p.uid) byAuth[p.uid] = metrics;
      const uidKey = p.universal_id.trim().toUpperCase();
      if (uidKey && uidKey !== 'PENDING') {
        const prio = ownerPriority(p);
        if (winningPriority[uidKey] === undefined || prio > winningPriority[uidKey]) {
          winningPriority[uidKey] = prio;
          byUniversalId[p.universal_id] = metrics;
        }
      }
    });
    return { authMetricsMap: byAuth, metricsMap: byUniversalId };
  }, [
    profiles,
    privateProfileMap,
    serviceLogs,
    deductionLogs,
    orders,
    investments,
    transactionRefs,
    batchPayments,
    pointExchanges,
    recognitionVotes,
    systemConfig,
  ]);

  const currentMetrics: LedgerMetrics = useMemo(() => {
    return (
      authMetricsMap[currentProfile.uid] ||
      metricsMap[currentProfile.universal_id] ||
      computeUserLedgerMetrics(
        currentProfile,
        serviceLogs,
        deductionLogs,
        orders,
        investments,
        transactionRefs,
        batchPayments,
        pointExchanges,
        recognitionVotes,
        systemConfig,
        todayIso()
      )
    );
  }, [
    authMetricsMap,
    metricsMap,
    currentProfile,
    serviceLogs,
    deductionLogs,
    orders,
    investments,
    transactionRefs,
    batchPayments,
    pointExchanges,
    recognitionVotes,
    systemConfig,
  ]);

  const poolMetrics = useMemo(
    () => computePoolLiquidityMetrics(profiles, authMetricsMap, pointExchanges, systemConfig),
    [profiles, authMetricsMap, pointExchanges, systemConfig]
  );

  const getUidObligationBoundary = (uid: string): ObligationBoundaryStatus =>
    computeUserObligationBoundary(uid, orders, transactionRefs, systemConfig);

  const myObligationBoundary = useMemo(
    () =>
      computeUserObligationBoundary(
        currentProfile.universal_id,
        orders,
        transactionRefs,
        systemConfig
      ),
    [currentProfile.universal_id, orders, transactionRefs, systemConfig]
  );

  const checkRecurringObligationBoundary = (
    uid: string,
    paymentModel: PaymentModel,
    additionalKaram: number
  ): string | null => {
    if (paymentModel !== 'Monthly Installment' && paymentModel !== 'Monthly Subscription') {
      return null;
    }
    const boundary = getUidObligationBoundary(uid);
    if (
      additionalKaram > boundary.cycleCapKaram ||
      boundary.activeRecurringKaram + additionalKaram > boundary.cycleCapKaram
    ) {
      return `Obligation Boundary exceeded: max recurring obligation is ${boundary.dailyMaxHours}h/day × H${boundary.dailyMaxHardship} (${boundary.dailyCapKaram} KRM/day = ${boundary.cycleCapKaram} KRM/30-day cycle; used ${boundary.activeRecurringKaram} KRM, remaining ${boundary.remainingRecurringKaram} KRM). Use One-Time payment instead.`;
    }
    return null;
  };

  // Auth Methods
  const signInWithGoogle = async () => {
    if (!isFirebaseConfigured || !firebaseAuth) {
      pushToast(
        'warning',
        'Firebase config is not set in this build. Add VITE_FIREBASE_* or FIREBASE_APPLET_CONFIG in GitHub Secrets.'
      );
      return;
    }
    try {
      await signInWithPopup(firebaseAuth, googleAuthProvider);
      setAuthModalOpen(false);
      pushToast('success', 'Signed in to Alirada with Google.');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Google sign-in failed.';
      pushToast('error', msg);
    }
  };

  const signInEmail = async (email: string, password: string) => {
    if (!isFirebaseConfigured || !firebaseAuth) {
      pushToast(
        'warning',
        'Firebase config is not set in this build. Add VITE_FIREBASE_* or FIREBASE_APPLET_CONFIG in GitHub Secrets.'
      );
      return;
    }
    try {
      const cred = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user);
        pushToast('warning', 'Verification email sent. Please verify your email before writing records.');
      } else {
        setAuthModalOpen(false);
        pushToast('success', 'Signed in successfully.');
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Email sign-in error.';
      pushToast('error', msg);
    }
  };

  const registerEmail = async (
    email: string,
    password: string,
    fullName: string,
    _entityType: EntityType,
    avatarUrl: string,
    securityQuestion: string,
    securityAnswer: string
  ) => {
    if (!isFirebaseConfigured || !firebaseAuth) {
      pushToast(
        'warning',
        'Firebase config is not set in this build. Add VITE_FIREBASE_* or FIREBASE_APPLET_CONFIG in GitHub Secrets.'
      );
      return;
    }
    try {
      const cred = await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password);
      await sendEmailVerification(cred.user);
      const ansHash = securityAnswer ? await sha256Hex(securityAnswer) : '';
      const cleanAvatar = isSafeCameraDataImageUrl(avatarUrl)
        ? avatarUrl.trim()
        : sanitizeExternalLink(avatarUrl) || '/src/assets/images/avatar_member_portrait_1795619024258.jpg';

      // Store local/pending profile info for when verification completes (strictly Individual UID)
      localStorage.setItem(
        `alirada_pending_${cred.user.uid}`,
        JSON.stringify({ fullName, entityType: 'Individual', cleanAvatar, securityQuestion, ansHash })
      );
      pushToast(
        'success',
        'Account created. Check your inbox to verify your email, then sign in.'
      );
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Registration error.';
      pushToast('error', msg);
    }
  };

  const recoverViaSecurityQuestion = async (
    email: string,
    answer: string
  ): Promise<{ verified: boolean; message: string }> => {
    if (!isFirebaseConfigured || !firebaseAuth) {
      return {
        verified: false,
        message: 'Firebase config is not set in this build. Add VITE_FIREBASE_* or FIREBASE_APPLET_CONFIG in GitHub Secrets.',
      };
    }
    const cleanEmail = email.trim().toLowerCase();
    const target = profiles.find((p) => (p.email || '').toLowerCase() === cleanEmail);
    if (target && target.security_answer_hash) {
      const hashed = await sha256Hex(answer);
      if (hashed !== target.security_answer_hash) {
        return { verified: false, message: 'Security answer does not match our records.' };
      }
    }
    try {
      await sendPasswordResetEmail(firebaseAuth, cleanEmail);
      return {
        verified: true,
        message: 'Security check passed. A password reset link has been dispatched to your email.',
      };
    } catch (err: unknown) {
      return {
        verified: false,
        message:
          err instanceof Error
            ? err.message
            : 'Unable to send reset email right now. Ensure Email/Password provider is enabled.',
      };
    }
  };

  const signOutUser = async () => {
    if (!firebaseAuth) return;
    await signOut(firebaseAuth);
    pushToast('success', 'Signed out cleanly.');
  };

  const updateOwnProfile: AliradaContextValue['updateOwnProfile'] = async (patch) => {
    if (!requireVerifiedAuth(true)) return false;
    const uid = currentProfile.uid;
    const prevProfiles = localProfiles;
    const updatedAt = new Date().toISOString();
    const nextContactVis: VisibilityScope =
      patch.contact_visibility ?? currentProfile.contact_visibility ?? 'hidden';
    const nextMsgVis: VisibilityScope =
      patch.messaging_visibility ?? currentProfile.messaging_visibility ?? 'hidden';
    const nextContactInfo = (patch.contact_info ?? currentProfile.contact_info ?? '').slice(0, 240);

    const nextCharityRequested =
      patch.charity_requested !== undefined
        ? Boolean(patch.charity_requested)
        : Boolean(currentProfile.charity_requested);
    const rawCharityEvidence =
      patch.charity_evidence_link !== undefined
        ? patch.charity_evidence_link
        : currentProfile.charity_evidence_link || '';
    const nextCharityEvidence = rawCharityEvidence.trim()
      ? sanitizeExternalLink(rawCharityEvidence)
      : '';
    if (nextCharityRequested && rawCharityEvidence.trim() && !nextCharityEvidence) {
      pushToast('error', 'Charity evidence link must be a valid https:// URL.');
      return false;
    }
    if (nextCharityRequested && !nextCharityEvidence) {
      pushToast('error', 'Submitting a Charity / Aid request requires an https:// evidence link for Admin verification.');
      return false;
    }
    const nextCharityReason = (
      patch.charity_reason !== undefined ? patch.charity_reason : currentProfile.charity_reason || ''
    )
      .trim()
      .slice(0, 1000);
    const nextCharityRequestedAt = nextCharityRequested
      ? currentProfile.charity_requested_at || updatedAt
      : '';

    const normalizedPatch: Partial<AliradaProfile> = {
      ...patch,
      entity_type: 'Individual',
      contact_visibility: nextContactVis,
      messaging_visibility: nextMsgVis,
      charity_requested: nextCharityRequested,
      charity_evidence_link: nextCharityEvidence,
      charity_reason: nextCharityReason,
      charity_requested_at: nextCharityRequestedAt,
    };

    setLocalProfiles((prev) =>
      prev.map((p) => (p.uid === uid ? { ...p, ...normalizedPatch } : p))
    );
    if (isLiveFirestore && firebaseUser && firebaseUser.uid === uid) {
      try {
        await updateDoc(doc(db, 'profiles', uid), {
          full_name: patch.full_name ?? currentProfile.full_name,
          entity_type: 'Individual',
          country: patch.country ?? currentProfile.country,
          city: patch.city ?? currentProfile.city,
          profile_image_url: patch.profile_image_url ?? currentProfile.profile_image_url,
          absent_period_days: patch.absent_period_days ?? currentProfile.absent_period_days,
          contact_visibility: nextContactVis,
          messaging_visibility: nextMsgVis,
          charity_requested: nextCharityRequested,
          charity_evidence_link: nextCharityEvidence,
          charity_reason: nextCharityReason,
          charity_requested_at: nextCharityRequestedAt,
          last_active_at: updatedAt,
          updatedAt: serverTimestamp(),
        });
        if (
          patch.contact_info !== undefined ||
          patch.contact_visibility !== undefined ||
          patch.messaging_visibility !== undefined ||
          patch.security_question !== undefined ||
          patch.security_answer_hash !== undefined ||
          patch.registration_evidence !== undefined ||
          patch.charity_requested !== undefined ||
          patch.charity_evidence_link !== undefined ||
          patch.charity_reason !== undefined
        ) {
          await updateDoc(doc(db, 'profiles_private', uid), {
            contact_info: nextContactInfo,
            contact_visibility: nextContactVis,
            messaging_visibility: nextMsgVis,
            registration_evidence:
              patch.registration_evidence ?? currentProfile.registration_evidence ?? '',
            security_question:
              patch.security_question ?? currentProfile.security_question ?? '',
            security_answer_hash:
              patch.security_answer_hash ?? currentProfile.security_answer_hash ?? '',
            charity_requested: nextCharityRequested,
            charity_evidence_link: nextCharityEvidence,
            charity_reason: nextCharityReason,
            charity_requested_at: nextCharityRequestedAt,
            updatedAt: serverTimestamp(),
          });
        }
        await setDoc(doc(db, 'profile_contacts', uid), {
          uid,
          universal_id: currentProfile.universal_id,
          contact_visibility: nextContactVis,
          contact_info: nextContactVis === 'hidden' ? '' : nextContactInfo,
          authorized_viewer_auth_uids:
            nextContactVis === 'recognizers'
              ? getAuthorizedRecognizerAuthUids(currentProfile.universal_id)
              : [],
          updatedAt: serverTimestamp(),
        });
        if (nextCharityRequested && !currentProfile.charity_requested) {
          await emitAdminAlert(
            `Charity Aid Request (${currentProfile.universal_id})`,
            `${currentProfile.full_name} (${currentProfile.universal_id}) submitted a Charity / Aid toggle request with evidence: ${nextCharityEvidence}`
          );
        }
      } catch (err) {
        setLocalProfiles(prevProfiles);
        console.error('updateOwnProfile error:', err);
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Unable to save profile changes.'
        );
        return false;
      }
    }
    pushToast('success', 'Individual profile & preferences updated.');
    return true;
  };

  const addCameraProfilePicture: AliradaContextValue['addCameraProfilePicture'] = async (
    imageDataUrl,
    note
  ) => {
    if (!requireVerifiedAuth()) return false;
    if (!isSafeCameraDataImageUrl(imageDataUrl)) {
      pushToast('error', 'Real-time camera capture must produce a valid JPEG/PNG/WebP image snapshot.');
      return false;
    }
    const uid = currentProfile.uid;
    const nowIso = new Date().toISOString();
    const picId = makeId('pic');
    const cleanNote = (note || 'Live camera snapshot').trim().slice(0, 300);

    const logEntry: ProfilePictureLog = {
      id: picId,
      user_uid: currentProfile.universal_id,
      auth_uid: firebaseUser?.uid || uid,
      image_data: imageDataUrl,
      capture_source: 'LIVE_CAMERA',
      verification_status: 'Pending',
      note: cleanNote,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const prevLogs = localPictureLogs;
    const prevProfiles = localProfiles;
    setLocalPictureLogs((prev) => [logEntry, ...prev]);
    setLocalProfiles((prev) =>
      prev.map((p) =>
        p.uid === uid
          ? {
              ...p,
              profile_image_url: imageDataUrl,
              image_verified_status: 'Pending',
              last_active_at: nowIso,
            }
          : p
      )
    );

    if (isLiveFirestore && firebaseUser && firebaseUser.uid === uid) {
      try {
        await updateDoc(doc(db, 'profiles', uid), {
          profile_image_url: imageDataUrl,
          image_verified_status: 'Pending',
          last_active_at: nowIso,
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'profile_pictures', picId), {
          user_uid: currentProfile.universal_id,
          auth_uid: firebaseUser.uid,
          image_data: imageDataUrl,
          capture_source: 'LIVE_CAMERA',
          verification_status: 'Pending',
          note: cleanNote,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        setLocalPictureLogs(prevLogs);
        setLocalProfiles(prevProfiles);
        console.error('addCameraProfilePicture error:', err);
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Unable to save real-time camera picture.'
        );
        return false;
      }
    }

    pushToast('success', 'Real-time camera photo saved to your portrait & Picture Log History.');
    return true;
  };

  const saveLegacyProtocol = async (
    absentDays: number,
    successorEmail: string,
    beneficiaries: LegacyBeneficiary[]
  ) => {
    if (!requireVerifiedAuth()) return;
    const totalPct = beneficiaries.reduce((acc, b) => acc + b.percentage, 0);
    if (beneficiaries.length > 0 && Math.abs(totalPct - 100) > 0.01) {
      pushToast('error', 'Legacy beneficiary percentages must sum to 100%.');
      return;
    }
    const uid = currentProfile.uid;
    setLocalProfiles((prev) =>
      prev.map((p) =>
        p.uid === uid
          ? {
              ...p,
              absent_period_days: absentDays,
              successor_email: successorEmail,
              legacy_beneficiaries: beneficiaries,
            }
          : p
      )
    );
    if (isLiveFirestore && firebaseUser) {
      try {
        await updateDoc(doc(db, 'profiles', uid), {
          absent_period_days: absentDays,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'profiles_private', uid), {
          successor_email: successorEmail,
          legacy_beneficiaries: beneficiaries,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `profiles_private/${uid}`);
      }
    }
    pushToast('success', 'Absent-Period Legacy Protocol saved.');
  };

  const emitAdminAlert = async (title: string, message: string) => {
    const id = makeId('notif');
    const record: PlatformNotification = {
      id,
      actor_uid: currentProfile.universal_id,
      target_uid: 'ADMIN',
      target_auth_uid: firebaseUser?.uid || 'seed_uid_1',
      title,
      message,
      is_admin_alert: true,
      read: false,
      created_at: new Date().toISOString(),
    };
    setLocalNotifications((prev) => [record, ...prev]);
    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'notifications', id), {
          actor_uid: record.actor_uid,
          target_uid: record.target_uid,
          target_auth_uid: record.target_auth_uid,
          title: record.title,
          message: record.message,
          is_admin_alert: true,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Notification write warning:', err);
      }
    }
  };

  // Core Service Log (12h/day cap + Equation of Karam Currency)
  const logService: AliradaContextValue['logService'] = async (payload) => {
    if (!requireVerifiedAuth()) return false;
    if (currentProfile.user_status === 'Frozen' || currentProfile.user_status === 'Blocked') {
      pushToast('error', `Account is ${currentProfile.user_status}. Service logging is disabled.`);
      return false;
    }
    const providerUid = currentProfile.universal_id;
    const providerAuthUid = firebaseUser?.uid || currentProfile.uid;
    const recipientUid = payload.recipient_uid.trim().toUpperCase();
    const recipientProfile = profiles.find((p) => p.universal_id.toUpperCase() === recipientUid);
    if (
      !recipientUid ||
      recipientUid === providerUid ||
      isSameAccount(providerAuthUid, providerUid, recipientProfile?.uid, recipientUid)
    ) {
      pushToast('error', 'Self-service prohibited: Provider and Recipient must be distinct accounts.');
      return false;
    }
    const maxDailyHours = Math.min(12, Math.max(1, Number(systemConfig.daily_max_hours || 12)));
    const appreciation = Math.min(10, Math.max(1, Math.round(payload.appreciation_score ?? payload.hardship ?? 5)));
    const availability = Math.min(10, Math.max(1, Math.round(payload.availability_score ?? 1)));
    const actorMode = payload.actor_mode === 'Entity' ? 'Entity' : 'Individual';
    const linkedEntity = payload.entity_id ? entities.find((e) => e.id === payload.entity_id) : undefined;
    if (actorMode === 'Entity' && !linkedEntity) {
      pushToast('error', 'Please select a valid Cooperative Entity when logging under an Entity.');
      return false;
    }
    if (payload.hours <= 0 || payload.hours > maxDailyHours || appreciation < 1 || appreciation > 10 || availability < 1 || availability > 10) {
      pushToast('error', `Hours must be > 0 and <= ${maxDailyHours}h/day; Appreciation and Availability must be between 1 and 10.`);
      return false;
    }

    const dayHoursBefore = serviceLogs
      .filter(
        (l) =>
          isSameAccount(providerAuthUid, providerUid, l.provider_auth_uid, l.provider_uid) &&
          l.logged_date === payload.logged_date
      )
      .reduce((acc, l) => acc + l.hours, 0);

    if (dayHoursBefore + payload.hours > maxDailyHours) {
      pushToast(
        'error',
        `Daily cap exceeded (${dayHoursBefore}h logged + ${payload.hours}h > ${maxDailyHours}h max).`
      );
      return false;
    }

    const exceedsWarn = dayHoursBefore + payload.hours > systemConfig.daily_warn_hours;
    const useEquation = payload.appreciation_score !== undefined || payload.availability_score !== undefined;
    const finalScore = useEquation
      ? calculateKaramEquation(payload.hours, appreciation, availability)
      : Number((payload.hours * Math.round(payload.hardship)).toFixed(2));
    const id = makeId('srv');
    const logNumber = `SRV-${new Date().getFullYear()}-${String(serviceLogs.length + 105).padStart(4, '0')}`;
    const receiptNumber = generateReceiptNumber('RCP');
    const cleanCategories = (payload.service_categories || []).map((c) => c.trim()).filter(Boolean).slice(0, 22);

    const entry: ServiceLog = {
      id,
      log_number: logNumber,
      receipt_number: receiptNumber,
      logged_date: payload.logged_date,
      provider_uid: providerUid,
      provider_auth_uid: firebaseUser?.uid || currentProfile.uid,
      recipient_uid: recipientUid,
      service_type: payload.service_type,
      hours: payload.hours,
      hardship: appreciation,
      ...(useEquation ? { appreciation_score: appreciation, availability_score: availability } : {}),
      final_score: finalScore,
      online_available: Boolean(payload.online_available),
      actor_mode: actorMode,
      ...(linkedEntity ? { entity_id: linkedEntity.id, entity_name: linkedEntity.name } : {}),
      ...(payload.map_pin_id ? { map_pin_id: payload.map_pin_id } : {}),
      ...(cleanCategories.length > 0 ? { service_categories: cleanCategories } : {}),
      confirmation_status: 'Pending Confirmation',
      evidence_link: sanitizeExternalLink(payload.evidence_link),
      google_map_link: sanitizeExternalLink(payload.google_map_link),
      notes: payload.notes?.trim() || '',
      project_context: payload.project_context?.trim() || '',
      entity_type: linkedEntity?.entity_type || currentProfile.entity_type,
      daily_exceed_flag: exceedsWarn,
      created_at: new Date().toISOString(),
    };

    setLocalServiceLogs((prev) => [entry, ...prev]);

    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'service_logs', id), {
          log_number: entry.log_number,
          receipt_number: entry.receipt_number,
          logged_date: entry.logged_date,
          provider_uid: entry.provider_uid,
          provider_auth_uid: firebaseUser.uid,
          recipient_uid: entry.recipient_uid,
          service_type: entry.service_type,
          hours: entry.hours,
          hardship: entry.hardship,
          ...(useEquation ? { appreciation_score: appreciation, availability_score: availability } : {}),
          final_score: entry.final_score,
          online_available: Boolean(payload.online_available),
          actor_mode: actorMode,
          ...(linkedEntity ? { entity_id: linkedEntity.id, entity_name: linkedEntity.name } : {}),
          ...(payload.map_pin_id ? { map_pin_id: payload.map_pin_id } : {}),
          ...(cleanCategories.length > 0 ? { service_categories: cleanCategories } : {}),
          confirmation_status: 'Pending Confirmation',
          evidence_link: entry.evidence_link || '',
          google_map_link: entry.google_map_link || '',
          notes: entry.notes || '',
          project_context: entry.project_context || '',
          entity_type: entry.entity_type || 'Individual',
          daily_exceed_flag: entry.daily_exceed_flag,
          createdAt: serverTimestamp(),
        });
        const recipientProf = profiles.find(
          (p) => p.universal_id.toUpperCase() === recipientUid
        );
        if (recipientProf?.uid && !SEED_IDS.profiles.has(recipientProf.id)) {
          await setDoc(doc(db, 'notifications', makeId('ntf')), {
            actor_uid: providerUid,
            target_uid: recipientUid,
            target_auth_uid: recipientProf.uid,
            title: `Service Receipt Pending Confirmation (${receiptNumber})`,
            message: `${providerUid} logged ${payload.service_type} (+${finalScore} KRM) under ${logNumber}. Confirm receipt as the service receiver.`,
            is_admin_alert: false,
            read: false,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `service_logs/${id}`);
      }
    }

    if (exceedsWarn) {
      await emitAdminAlert(
        'Daily Hours Threshold Exceeded',
        `${providerUid} reached ${(dayHoursBefore + payload.hours).toFixed(1)}h on ${payload.logged_date} (threshold ${systemConfig.daily_warn_hours}h) · Receipt ${receiptNumber}.`
      );
      pushToast('warning', `Logged ${logNumber} (Receipt ${receiptNumber}, +${finalScore} KRM) awaiting ${recipientUid} confirmation. Daily threshold alert sent.`);
    } else {
      pushToast('success', `Service logged (${logNumber} · Receipt ${receiptNumber} · +${finalScore} KRM). Points unlock once ${recipientUid} confirms receipt.`);
    }

    return true;
  };

  const confirmServiceLogReceipt: AliradaContextValue['confirmServiceLogReceipt'] = async (
    logId,
    status,
    note
  ) => {
    if (!requireVerifiedAuth()) return false;
    const log = serviceLogs.find((l) => l.id === logId);
    if (!log) return false;
    if (
      isSameAccount(
        log.provider_auth_uid,
        log.provider_uid,
        currentProfile.uid,
        currentProfile.universal_id
      )
    ) {
      pushToast('error', 'Confirmation is strictly restricted to the service receiver, not the provider.');
      return false;
    }
    const targetRecipientProf = profiles.find(
      (p) => p.universal_id.toUpperCase() === log.recipient_uid.toUpperCase()
    );
    if (
      targetRecipientProf
        ? !isSameAccount(
            targetRecipientProf.uid,
            targetRecipientProf.universal_id,
            currentProfile.uid,
            currentProfile.universal_id
          )
        : log.recipient_uid.toUpperCase() !== currentProfile.universal_id.toUpperCase()
    ) {
      pushToast('error', 'Only the designated service receiver UID can confirm or dispute this service.');
      return false;
    }
    if (log.confirmation_status && log.confirmation_status !== 'Pending Confirmation') {
      pushToast('warning', `Service ${log.log_number} is already ${log.confirmation_status}.`);
      return false;
    }
    const confirmedAt = new Date().toISOString();
    const mergedNotes = note?.trim()
      ? [log.notes, `Receiver note: ${note.trim()}`].filter(Boolean).join(' · ').slice(0, 1000)
      : log.notes || '';

    setLocalServiceLogs((prev) =>
      prev.map((l) =>
        l.id === logId
          ? {
              ...l,
              confirmation_status: status,
              confirmed_by_uid: currentProfile.universal_id,
              confirmed_at: confirmedAt,
              notes: mergedNotes,
            }
          : l
      )
    );

    if (isLiveFirestore && firebaseUser && !SEED_IDS.serviceLogs.has(logId)) {
      try {
        await updateDoc(doc(db, 'service_logs', logId), {
          confirmation_status: status,
          confirmed_by_uid: currentProfile.universal_id,
          confirmed_at: confirmedAt,
          notes: mergedNotes,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `service_logs/${logId}`);
        return false;
      }
    }

    pushToast(
      status === 'Confirmed' ? 'success' : 'warning',
      status === 'Confirmed'
        ? `Service ${log.log_number} confirmed by receiver (+${log.final_score} KRM credited to ${log.provider_uid}).`
        : `Service ${log.log_number} disputed by receiver.`
    );
    return true;
  };

  const sendDirectMessage: AliradaContextValue['sendDirectMessage'] = async (
    recipientUid,
    subject,
    body
  ) => {
    if (!requireVerifiedAuth()) return false;
    const cleanUid = recipientUid.trim().toUpperCase();
    const target = profiles.find((p) => p.universal_id.toUpperCase() === cleanUid);
    if (!target) {
      pushToast('error', `Recipient ${cleanUid} not found.`);
      return false;
    }
    if (target.universal_id.toUpperCase() === currentProfile.universal_id.toUpperCase()) {
      pushToast('error', 'Cannot send a direct message to yourself.');
      return false;
    }
    if (!canMessageUser(target)) {
      const vis = target.messaging_visibility || 'hidden';
      pushToast(
        'error',
        vis === 'hidden'
          ? `${target.universal_id} has direct messaging hidden (Admin access only).`
          : `${target.universal_id} accepts direct messages only from recognized peers.`
      );
      return false;
    }
    const cleanSubj = subject.trim().slice(0, 160);
    const cleanBody = body.trim().slice(0, 2000);
    if (!cleanSubj || !cleanBody) {
      pushToast('error', 'Subject and message body are required.');
      return false;
    }
    const id = makeId('msg');
    const nowIso = new Date().toISOString();
    const record: DirectMessage = {
      id,
      message_code: `MSG-${new Date().getFullYear()}-${String(directMessages.length + 101).padStart(4, '0')}`,
      sender_uid: currentProfile.universal_id,
      sender_auth_uid: firebaseUser?.uid || currentProfile.uid,
      recipient_uid: target.universal_id,
      recipient_auth_uid: target.uid,
      subject: cleanSubj,
      body: cleanBody,
      read: false,
      created_at: nowIso,
    };
    const prevMsgs = localDirectMessages;
    setLocalDirectMessages((prev) => [record, ...prev]);

    if (isLiveFirestore && firebaseUser && !SEED_IDS.profiles.has(target.id)) {
      try {
        await setDoc(doc(db, 'direct_messages', id), {
          message_code: record.message_code,
          sender_uid: record.sender_uid,
          sender_auth_uid: firebaseUser.uid,
          recipient_uid: record.recipient_uid,
          recipient_auth_uid: record.recipient_auth_uid,
          subject: record.subject,
          body: record.body,
          read: false,
          created_at: nowIso,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'notifications', makeId('ntf')), {
          actor_uid: record.sender_uid,
          target_uid: record.recipient_uid,
          target_auth_uid: record.recipient_auth_uid,
          title: `Direct Message from ${record.sender_uid}`,
          message: cleanSubj,
          is_admin_alert: false,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        setLocalDirectMessages(prevMsgs);
        handleFirestoreError(err, OperationType.CREATE, `direct_messages/${id}`);
        return false;
      }
    }
    pushToast('success', `Direct message sent to ${target.universal_id} (${record.message_code}).`);
    return true;
  };

  const markDirectMessageRead: AliradaContextValue['markDirectMessageRead'] = async (messageId) => {
    setLocalDirectMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, read: true } : m))
    );
    if (isLiveFirestore && firebaseUser) {
      try {
        await updateDoc(doc(db, 'direct_messages', messageId), {
          read: true,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore if message is local seed or not readable
      }
    }
  };

  const logRequestedServant: AliradaContextValue['logRequestedServant'] = async (payload) => {
    if (!requireVerifiedAuth()) return false;
    const requesterUid = currentProfile.universal_id;
    const servantUid = payload.requested_servant_uid.trim().toUpperCase();
    const servantProf = profiles.find((p) => p.universal_id.toUpperCase() === servantUid);
    if (
      !servantUid ||
      isSameAccount(
        servantProf?.uid,
        servantUid,
        currentProfile.uid,
        currentProfile.universal_id
      )
    ) {
      pushToast('error', 'Servant UID and Requester UID cannot be identical.');
      return false;
    }
    if (!Number.isFinite(payload.deducted_score) || payload.deducted_score <= 0) {
      pushToast('error', 'Deducted score must be greater than zero.');
      return false;
    }
    const servantMetrics =
      (servantProf?.uid ? authMetricsMap[servantProf.uid] : undefined) ?? metricsMap[servantUid];
    if (
      servantMetrics &&
      servantMetrics.balance - payload.deducted_score < systemConfig.negative_points_floor
    ) {
      pushToast(
        'error',
        `Deduction blocked: ${servantUid} would fall below the ${systemConfig.negative_points_floor} points floor.`
      );
      return false;
    }
    const id = makeId('req');
    const receiptNumber = generateReceiptNumber('RCP');
    const entry: RequestedServantLog = {
      id,
      request_number: `REQ-${new Date().getFullYear()}-${String(deductionLogs.length + 45).padStart(4, '0')}`,
      receipt_number: receiptNumber,
      logged_date: payload.logged_date,
      requested_servant_uid: servantUid,
      requester_uid: requesterUid,
      requester_auth_uid: firebaseUser?.uid || currentProfile.uid,
      related_service_log_id: payload.related_service_log_id || '',
      deducted_score: payload.deducted_score,
      evidence_link: sanitizeExternalLink(payload.evidence_link),
      notes: payload.notes?.trim() || '',
      entity_type: currentProfile.entity_type,
      status: 'Recorded',
      created_at: new Date().toISOString(),
    };
    setLocalDeductionLogs((prev) => [entry, ...prev]);

    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'requested_servant_logs', id), {
          request_number: entry.request_number,
          receipt_number: entry.receipt_number,
          logged_date: entry.logged_date,
          requested_servant_uid: entry.requested_servant_uid,
          requester_uid: entry.requester_uid,
          requester_auth_uid: firebaseUser.uid,
          related_service_log_id: entry.related_service_log_id || '',
          deducted_score: entry.deducted_score,
          evidence_link: entry.evidence_link || '',
          notes: entry.notes || '',
          entity_type: entry.entity_type || 'Individual',
          status: 'Recorded',
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `requested_servant_logs/${id}`);
      }
    }

    pushToast('success', `Deduction of ${payload.deducted_score} KRM recorded for ${servantUid} (Receipt ${receiptNumber}).`);
    return true;
  };

  const castRecognitionVote: AliradaContextValue['castRecognitionVote'] = async (
    targetUid,
    direction,
    comment,
    options
  ) => {
    if (!requireVerifiedAuth()) return false;
    const cleanTarget = targetUid.trim().toUpperCase();
    if (!cleanTarget || cleanTarget === currentProfile.universal_id) {
      pushToast('error', 'Self-recognition voting is strictly prohibited.');
      return false;
    }
    const dealtWithTarget = hasDealtWithUid(currentProfile.universal_id, cleanTarget, {
      serviceLogs,
      deductionLogs,
      orders,
      transactionRefs,
      batchPayments,
      pointExchanges,
    });
    if (!dealtWithTarget) {
      pushToast(
        'error',
        `You can recognize members you are dealing with (${cleanTarget} has no shared transaction/service record with you yet).`
      );
      return false;
    }
    if (!comment.trim()) {
      pushToast('error', 'Please provide an audit reason/comment for recognition.');
      return false;
    }
    const appreciation = Math.min(10, Math.max(1, Math.round(options?.appreciation_score ?? (direction === 'UPWARD' ? 6 : 2))));
    const availability = Math.min(10, Math.max(1, Math.round(options?.availability_score ?? 4)));
    const serviceCategory = (options?.service_category || '').trim().slice(0, 100);
    const mapPinId = (options?.map_pin_id || '').trim().slice(0, 128);

    const voteId = `${cleanTarget}_${currentProfile.universal_id}`;
    const existingVote = recognitionVotes.find(
      (v) =>
        v.id === voteId ||
        (v.target_uid.toUpperCase() === cleanTarget &&
          v.recognizer_uid.toUpperCase() === currentProfile.universal_id.toUpperCase())
    );
    const targetDocId = existingVote && !SEED_IDS.votes.has(existingVote.id) ? existingVote.id : voteId;
    const nowIso = new Date().toISOString();
    const vote: RecognitionVote = {
      id: targetDocId,
      target_uid: cleanTarget,
      recognizer_uid: currentProfile.universal_id,
      recognizer_auth_uid: firebaseUser?.uid || currentProfile.uid,
      direction,
      appreciation_score: appreciation,
      availability_score: availability,
      ...(serviceCategory ? { service_category: serviceCategory } : {}),
      ...(mapPinId ? { map_pin_id: mapPinId } : {}),
      comment: comment.trim(),
      reply: existingVote?.reply,
      replied_at: existingVote?.replied_at,
      created_at: existingVote?.created_at || nowIso,
      updated_at: nowIso,
    };
    const prevVotes = localVotes;
    setLocalVotes((prev) => [
      vote,
      ...prev.filter(
        (v) =>
          v.id !== targetDocId &&
          !(
            v.target_uid.toUpperCase() === cleanTarget &&
            v.recognizer_uid.toUpperCase() === currentProfile.universal_id.toUpperCase()
          )
      ),
    ]);

    if (isLiveFirestore && firebaseUser) {
      try {
        const voteRef = doc(db, 'recognition_votes', targetDocId);
        const snap = await getDoc(voteRef);
        if (snap.exists()) {
          await updateDoc(voteRef, {
            direction: vote.direction,
            appreciation_score: appreciation,
            availability_score: availability,
            ...(serviceCategory ? { service_category: serviceCategory } : {}),
            ...(mapPinId ? { map_pin_id: mapPinId } : {}),
            comment: vote.comment,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(voteRef, {
            target_uid: vote.target_uid,
            recognizer_uid: vote.recognizer_uid,
            recognizer_auth_uid: firebaseUser.uid,
            direction: vote.direction,
            appreciation_score: appreciation,
            availability_score: availability,
            ...(serviceCategory ? { service_category: serviceCategory } : {}),
            ...(mapPinId ? { map_pin_id: mapPinId } : {}),
            comment: vote.comment,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        setLocalVotes(prevVotes);
        console.error('castRecognitionVote error:', err);
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Unable to save recognition vote.'
        );
        return false;
      }
    }

    pushToast(
      'success',
      existingVote
        ? `Recognition updated (${direction === 'UPWARD' ? 'Upward' : 'Compensate'} · App ${appreciation} / Avail ${availability}) for ${cleanTarget}.`
        : `${direction === 'UPWARD' ? 'Upward' : 'Compensate'} recognition saved (App ${appreciation} / Avail ${availability}) for ${cleanTarget}.`
    );
    return true;
  };

  const replyToRecognition: AliradaContextValue['replyToRecognition'] = async (voteId, replyText) => {
    if (!requireVerifiedAuth()) return false;
    const targetVote = recognitionVotes.find((v) => v.id === voteId);
    if (!targetVote) return false;
    if (
      targetVote.target_uid.toUpperCase() !== currentProfile.universal_id.toUpperCase() &&
      !isAdmin
    ) {
      pushToast('error', 'Only the member who received this recognition can reply to it.');
      return false;
    }
    const cleanReply = replyText.trim().slice(0, 500);
    if (!cleanReply) {
      pushToast('error', 'Reply text cannot be empty.');
      return false;
    }
    const repliedAt = new Date().toISOString();
    setLocalVotes((prev) =>
      prev.map((v) =>
        v.id === voteId ? { ...v, reply: cleanReply, replied_at: repliedAt } : v
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.votes.has(voteId)) {
      try {
        await updateDoc(doc(db, 'recognition_votes', voteId), {
          reply: cleanReply,
          replied_at: repliedAt,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `recognition_votes/${voteId}`);
      }
    }
    pushToast('success', 'Reply recorded on peer recognition.');
    return true;
  };

  // Front-Page Map Pins, Demand List & Logistics Delivery Actions
  const saveMapServicePin: AliradaContextValue['saveMapServicePin'] = async (payload) => {
    if (!requireVerifiedAuth()) return null;
    const cleanTitle = payload.title.trim().slice(0, 160);
    const cleanDescription = payload.description.trim().slice(0, 2000);
    const cleanCountry = payload.country.trim().slice(0, 80);
    const cleanCity = payload.city.trim().slice(0, 80);
    const cleanDistrict = (payload.district || '').trim().slice(0, 100);
    const cleanAddress = (payload.address_label || '').trim().slice(0, 200);
    const cleanCategories = Array.from(new Set(payload.categories.map((c) => c.trim()).filter(Boolean))).slice(0, 22);
    const cleanHours = Math.min(12, Math.max(0.5, Number(payload.daily_hours_limit || 8)));
    if (!cleanTitle || !cleanDescription || !cleanCountry || !cleanCity || cleanCategories.length === 0) {
      pushToast('error', 'Map pin requires a title, description, country, city, and at least 1 category.');
      return null;
    }
    if (!Number.isFinite(payload.lat) || !Number.isFinite(payload.lng) || payload.lat < -90 || payload.lat > 90 || payload.lng < -180 || payload.lng > 180) {
      pushToast('error', 'Please choose valid map coordinates.');
      return null;
    }

    const actorMode = payload.actor_mode === 'Entity' ? 'Entity' : 'Individual';
    const linkedEntity = payload.entity_id ? entities.find((e) => e.id === payload.entity_id) : undefined;
    if (actorMode === 'Entity') {
      if (!linkedEntity) {
        pushToast('error', 'Select a registered Cooperative Entity (Family, Organization, or Governmental).');
        return null;
      }
      if (!isAdmin && !isControllerOfProjectOrEntity(currentProfile, undefined, linkedEntity)) {
        pushToast('error', `Only the CEO, Founder, or controlling UID of ${linkedEntity.name} can pin on its behalf.`);
        return null;
      }
      if (isLiveFirestore && SEED_IDS.entities.has(linkedEntity.id) && !isAdmin) {
        pushToast('error', 'Cannot bind a live map pin to a demo seed entity. Register your own Entity first.');
        return null;
      }
    }

    const existing = payload.id ? mapPins.find((p) => p.id === payload.id) : undefined;
    if (existing && existing.owner_auth_uid !== currentProfile.uid && !isAdmin && !(existing.actor_mode === 'Entity' && linkedEntity && isControllerOfProjectOrEntity(currentProfile, undefined, linkedEntity))) {
      pushToast('error', 'You do not have permission to edit this map pin.');
      return null;
    }

    const id = existing && !SEED_IDS.mapPins.has(existing.id) ? existing.id : makeId('pin');
    const nowIso = new Date().toISOString();
    const cleanImages = (payload.image_urls || []).map((u) => u.trim()).filter(Boolean).slice(0, 10);
    const cleanVideo = sanitizeExternalLink(payload.video_url) || '';
    const cleanEvidence = sanitizeExternalLink(payload.evidence_link) || '';
    const cleanContact = (payload.contact_info || '').trim().slice(0, 200);
    const pin: MapServicePin = {
      id,
      pin_code: existing?.pin_code || `PIN-${new Date().getFullYear()}-${String(mapPins.length + 101)}`,
      owner_uid: existing?.owner_uid || currentProfile.universal_id,
      owner_auth_uid: existing?.owner_auth_uid || firebaseUser?.uid || currentProfile.uid,
      actor_mode: actorMode,
      ...(actorMode === 'Entity' && linkedEntity
        ? {
            entity_id: linkedEntity.id,
            entity_code: linkedEntity.entity_code,
            entity_name: linkedEntity.name,
            entity_type: linkedEntity.entity_type,
          }
        : {}),
      title: cleanTitle,
      categories: cleanCategories,
      description: cleanDescription,
      country: cleanCountry,
      city: cleanCity,
      district: cleanDistrict,
      address_label: cleanAddress,
      lat: Number(payload.lat.toFixed(6)),
      lng: Number(payload.lng.toFixed(6)),
      online_available: Boolean(payload.online_available),
      daily_hours_limit: cleanHours,
      on_location_available: Boolean(payload.on_location_available),
      delivery_available: Boolean(payload.delivery_available),
      image_urls: cleanImages,
      video_url: cleanVideo,
      evidence_link: cleanEvidence,
      ...(payload.linked_listing_id ? { linked_listing_id: payload.linked_listing_id } : {}),
      contact_info: cleanContact,
      created_at: existing?.created_at || nowIso,
      updated_at: nowIso,
    };

    const prevPins = localMapPins;
    setLocalMapPins((prev) => [pin, ...prev.filter((p) => p.id !== id)]);

    if (isLiveFirestore && firebaseUser) {
      try {
        const docPayload = {
          pin_code: pin.pin_code,
          owner_uid: pin.owner_uid,
          owner_auth_uid: existing ? existing.owner_auth_uid : firebaseUser.uid,
          actor_mode: pin.actor_mode,
          ...(pin.entity_id
            ? {
                entity_id: pin.entity_id,
                entity_code: pin.entity_code || '',
                entity_name: pin.entity_name || '',
                entity_type: pin.entity_type || 'Organization',
              }
            : {}),
          title: pin.title,
          categories: pin.categories,
          description: pin.description,
          country: pin.country,
          city: pin.city,
          district: pin.district || '',
          address_label: pin.address_label || '',
          lat: pin.lat,
          lng: pin.lng,
          online_available: pin.online_available,
          daily_hours_limit: pin.daily_hours_limit,
          on_location_available: pin.on_location_available,
          delivery_available: pin.delivery_available,
          image_urls: pin.image_urls,
          video_url: pin.video_url || '',
          evidence_link: pin.evidence_link || '',
          linked_listing_id: pin.linked_listing_id || '',
          contact_info: pin.contact_info || '',
          updatedAt: serverTimestamp(),
        };
        if (existing && !SEED_IDS.mapPins.has(existing.id)) {
          await updateDoc(doc(db, 'map_service_pins', id), docPayload);
        } else {
          await setDoc(doc(db, 'map_service_pins', id), {
            ...docPayload,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        setLocalMapPins(prevPins);
        handleFirestoreError(err, OperationType.WRITE, `map_service_pins/${id}`);
        return null;
      }
    }

    pushToast(
      'success',
      `Map work location ${pin.pin_code} saved (${pin.online_available ? 'Online Available' : 'Offline'}, ${pin.daily_hours_limit}h/day cap).`
    );
    return pin;
  };

  const toggleMapPinOnline: AliradaContextValue['toggleMapPinOnline'] = async (pinId, nextOnline) => {
    if (!requireVerifiedAuth()) return false;
    const pin = mapPins.find((p) => p.id === pinId);
    if (!pin) return false;
    const linkedEntity = pin.entity_id ? entities.find((e) => e.id === pin.entity_id) : undefined;
    const canToggle =
      isAdmin ||
      pin.owner_auth_uid === currentProfile.uid ||
      (pin.actor_mode === 'Entity' && linkedEntity && isControllerOfProjectOrEntity(currentProfile, undefined, linkedEntity));
    if (!canToggle) {
      pushToast('error', 'Only the pin owner, entity controller, or admin can change availability.');
      return false;
    }
    setLocalMapPins((prev) =>
      prev.map((p) => (p.id === pinId ? { ...p, online_available: nextOnline, updated_at: new Date().toISOString() } : p))
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.mapPins.has(pinId)) {
      try {
        await updateDoc(doc(db, 'map_service_pins', pinId), {
          online_available: nextOnline,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `map_service_pins/${pinId}`);
        return false;
      }
    }
    pushToast('success', `${pin.pin_code} is now ${nextOnline ? 'Online & Visible for Requests' : 'Offline'}.`);
    return true;
  };

  const deleteMapServicePin: AliradaContextValue['deleteMapServicePin'] = async (pinId) => {
    if (!requireVerifiedAuth()) return false;
    const pin = mapPins.find((p) => p.id === pinId);
    if (!pin) return false;
    const linkedEntity = pin.entity_id ? entities.find((e) => e.id === pin.entity_id) : undefined;
    const canDel =
      isAdmin ||
      pin.owner_auth_uid === currentProfile.uid ||
      (pin.actor_mode === 'Entity' && linkedEntity && isControllerOfProjectOrEntity(currentProfile, undefined, linkedEntity));
    if (!canDel) {
      pushToast('error', 'Only the pin owner or admin can remove this map pin.');
      return false;
    }
    setLocalMapPins((prev) => prev.filter((p) => p.id !== pinId));
    if (isLiveFirestore && firebaseUser && !SEED_IDS.mapPins.has(pinId)) {
      try {
        await deleteDoc(doc(db, 'map_service_pins', pinId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `map_service_pins/${pinId}`);
      }
    }
    pushToast('success', `Removed work location pin ${pin.pin_code}.`);
    return true;
  };

  const addToDemandList: AliradaContextValue['addToDemandList'] = async (payload) => {
    if (!requireVerifiedAuth()) return false;
    const existing = serviceDemands.find(
      (d) =>
        d.requester_uid.toUpperCase() === currentProfile.universal_id.toUpperCase() &&
        d.target_type === payload.target_type &&
        d.target_id === payload.target_id
    );
    if (existing) {
      pushToast('warning', `"${payload.target_title}" is already in your Demand List.`);
      return false;
    }
    if (
      payload.provider_uid &&
      payload.provider_uid.trim().toUpperCase() === currentProfile.universal_id.toUpperCase()
    ) {
      pushToast('error', 'You cannot add your own offering to your client Demand List.');
      return false;
    }
    const id = makeId('dem');
    const cleanProviderUid = payload.provider_uid ? payload.provider_uid.trim().toUpperCase() : undefined;
    const item: ServiceDemandItem = {
      id,
      demand_code: `DEM-${new Date().getFullYear()}-${String(serviceDemands.length + 101)}`,
      requester_uid: currentProfile.universal_id,
      requester_auth_uid: firebaseUser?.uid || currentProfile.uid,
      target_type: payload.target_type,
      target_id: payload.target_id,
      target_title: payload.target_title.trim().slice(0, 160),
      ...(cleanProviderUid ? { provider_uid: cleanProviderUid } : {}),
      category: (payload.category || LEVEL_1_SERVICE_CATEGORIES[0]).trim().slice(0, 100),
      notes: (payload.notes || '').trim().slice(0, 500),
      created_at: new Date().toISOString(),
    };
    const prevDemands = localServiceDemands;
    setLocalServiceDemands((prev) => [item, ...prev]);

    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'service_demands', id), {
          demand_code: item.demand_code,
          requester_uid: item.requester_uid,
          requester_auth_uid: firebaseUser.uid,
          target_type: item.target_type,
          target_id: item.target_id,
          target_title: item.target_title,
          ...(cleanProviderUid ? { provider_uid: cleanProviderUid } : {}),
          category: item.category,
          notes: item.notes || '',
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        setLocalServiceDemands(prevDemands);
        handleFirestoreError(err, OperationType.CREATE, `service_demands/${id}`);
        return false;
      }
    }
    pushToast('success', `Added "${item.target_title}" to your Demand List (${item.demand_code}).`);
    return true;
  };

  const removeFromDemandList: AliradaContextValue['removeFromDemandList'] = async (demandId) => {
    if (!requireVerifiedAuth()) return false;
    const target = serviceDemands.find((d) => d.id === demandId);
    if (!target) return false;
    if (target.requester_auth_uid !== currentProfile.uid && !isAdmin) {
      pushToast('error', 'Only the requester or admin can remove a demand item.');
      return false;
    }
    setLocalServiceDemands((prev) => prev.filter((d) => d.id !== demandId));
    if (isLiveFirestore && firebaseUser && !SEED_IDS.demands.has(demandId)) {
      try {
        await deleteDoc(doc(db, 'service_demands', demandId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `service_demands/${demandId}`);
      }
    }
    pushToast('success', 'Removed from your Demand List.');
    return true;
  };

  const saveLogisticsProvider: AliradaContextValue['saveLogisticsProvider'] = async (payload) => {
    if (!requireVerifiedAuth()) return null;
    const cleanName = payload.provider_name.trim().slice(0, 160);
    const cleanAreas = payload.coverage_areas.map((a) => a.trim()).filter(Boolean).slice(0, 50);
    const cleanCats = Array.from(new Set(payload.delivered_categories.map((c) => c.trim()).filter(Boolean))).slice(0, 22);
    const cleanVehicle = payload.vehicle_or_method.trim().slice(0, 160);
    if (!cleanName || cleanAreas.length === 0 || cleanCats.length === 0 || !cleanVehicle) {
      pushToast('error', 'Logistics profile requires a name, coverage area(s), delivered category(s), and transport method.');
      return null;
    }
    const feePoints = Math.max(0, Math.min(100000, Number(Number(payload.fee_points || 0).toFixed(2))));
    const linkedEntity = payload.entity_id ? entities.find((e) => e.id === payload.entity_id) : undefined;
    if (payload.provider_mode === 'Association' && payload.entity_id) {
      if (!linkedEntity) {
        pushToast('error', 'Selected logistics Cooperative Entity not found.');
        return null;
      }
      if (!isAdmin && !isControllerOfProjectOrEntity(currentProfile, undefined, linkedEntity)) {
        pushToast('error', `Only a controller of ${linkedEntity.name} can register it as a logistics association.`);
        return null;
      }
    }
    const existing = payload.id ? logisticsProviders.find((p) => p.id === payload.id) : undefined;
    if (existing && existing.provider_auth_uid !== currentProfile.uid && !isAdmin) {
      pushToast('error', 'Only the provider owner or admin can update this logistics profile.');
      return null;
    }
    const id = existing && !SEED_IDS.logistics.has(existing.id) ? existing.id : makeId('logp');
    const nowIso = new Date().toISOString();
    const record: LogisticsProvider = {
      id,
      provider_code: existing?.provider_code || `DLV-${new Date().getFullYear()}-${String(logisticsProviders.length + 101)}`,
      provider_uid: existing?.provider_uid || currentProfile.universal_id,
      provider_auth_uid: existing?.provider_auth_uid || firebaseUser?.uid || currentProfile.uid,
      provider_name: cleanName,
      provider_mode: payload.provider_mode,
      ...(linkedEntity ? { entity_id: linkedEntity.id, entity_name: linkedEntity.name } : {}),
      coverage_scope: payload.coverage_scope,
      coverage_areas: cleanAreas,
      country: (payload.country || '').trim().slice(0, 80),
      city: (payload.city || '').trim().slice(0, 80),
      district: (payload.district || '').trim().slice(0, 100),
      fee_points: feePoints,
      delivered_categories: cleanCats,
      vehicle_or_method: cleanVehicle,
      notes: (payload.notes || '').trim().slice(0, 500),
      active: Boolean(payload.active),
      created_at: existing?.created_at || nowIso,
      updated_at: nowIso,
    };

    const prevList = localLogisticsProviders;
    setLocalLogisticsProviders((prev) => [record, ...prev.filter((p) => p.id !== id)]);

    if (isLiveFirestore && firebaseUser) {
      try {
        const docPayload = {
          provider_code: record.provider_code,
          provider_uid: record.provider_uid,
          provider_auth_uid: existing ? existing.provider_auth_uid : firebaseUser.uid,
          provider_name: record.provider_name,
          provider_mode: record.provider_mode,
          ...(linkedEntity ? { entity_id: linkedEntity.id, entity_name: linkedEntity.name } : {}),
          coverage_scope: record.coverage_scope,
          coverage_areas: record.coverage_areas,
          country: record.country || '',
          city: record.city || '',
          district: record.district || '',
          fee_points: record.fee_points,
          delivered_categories: record.delivered_categories,
          vehicle_or_method: record.vehicle_or_method,
          notes: record.notes || '',
          active: record.active,
          updatedAt: serverTimestamp(),
        };
        if (existing && !SEED_IDS.logistics.has(existing.id)) {
          await updateDoc(doc(db, 'logistics_providers', id), docPayload);
        } else {
          await setDoc(doc(db, 'logistics_providers', id), {
            ...docPayload,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        setLocalLogisticsProviders(prevList);
        handleFirestoreError(err, OperationType.WRITE, `logistics_providers/${id}`);
        return null;
      }
    }

    pushToast('success', `Logistics service ${record.provider_code} (${record.coverage_scope} · ${record.fee_points} KRM) saved.`);
    return record;
  };

  const toggleLogisticsProviderActive: AliradaContextValue['toggleLogisticsProviderActive'] = async (
    providerId,
    nextActive
  ) => {
    if (!requireVerifiedAuth()) return false;
    const target = logisticsProviders.find((p) => p.id === providerId);
    if (!target) return false;
    if (target.provider_auth_uid !== currentProfile.uid && !isAdmin) {
      pushToast('error', 'Only the logistics provider or admin can change availability.');
      return false;
    }
    setLocalLogisticsProviders((prev) =>
      prev.map((p) => (p.id === providerId ? { ...p, active: nextActive, updated_at: new Date().toISOString() } : p))
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.logistics.has(providerId)) {
      try {
        await updateDoc(doc(db, 'logistics_providers', providerId), {
          active: nextActive,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `logistics_providers/${providerId}`);
        return false;
      }
    }
    pushToast('success', `${target.provider_name} marked ${nextActive ? 'Active' : 'Paused'}.`);
    return true;
  };

  const deleteLogisticsProvider: AliradaContextValue['deleteLogisticsProvider'] = async (providerId) => {
    if (!requireVerifiedAuth()) return false;
    const target = logisticsProviders.find((p) => p.id === providerId);
    if (!target) return false;
    if (target.provider_auth_uid !== currentProfile.uid && !isAdmin) {
      pushToast('error', 'Only the logistics provider or admin can remove this profile.');
      return false;
    }
    setLocalLogisticsProviders((prev) => prev.filter((p) => p.id !== providerId));
    if (isLiveFirestore && firebaseUser && !SEED_IDS.logistics.has(providerId)) {
      try {
        await deleteDoc(doc(db, 'logistics_providers', providerId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `logistics_providers/${providerId}`);
      }
    }
    pushToast('success', `Logistics profile ${target.provider_code} deleted.`);
    return true;
  };

  const assignOrderLogistics: AliradaContextValue['assignOrderLogistics'] = async (
    orderId,
    logisticsProviderId
  ) => {
    if (!requireVerifiedAuth()) return false;
    const order = orders.find((o) => o.id === orderId);
    const provider = logisticsProviders.find((p) => p.id === logisticsProviderId);
    if (!order || !provider) return false;
    if (order.buyer_auth_uid !== currentProfile.uid && !isAdmin) {
      pushToast('error', 'Only the buyer can select a delivery provider on this order.');
      return false;
    }
    if (isSameAccount(order.buyer_auth_uid, order.buyer_uid, provider.provider_auth_uid, provider.provider_uid)) {
      pushToast('error', 'Self-delivery prohibited: You cannot assign yourself as logistics provider on your own order.');
      return false;
    }
    if (order.order_status === 'Completed' || order.order_status === 'Rejected' || order.order_status === 'Cancelled') {
      pushToast('warning', `Order ${order.order_number} is already ${order.order_status}.`);
      return false;
    }

    const patch: Partial<Order> = {
      delivery_option: 'Delivery Service',
      logistics_provider_id: provider.id,
      logistics_provider_uid: provider.provider_uid,
      logistics_provider_auth_uid: provider.provider_auth_uid,
      logistics_provider_name: provider.provider_name,
      delivery_fee_points: provider.fee_points,
      delivery_payment_status: 'Pending On Delivery',
      delivery_coverage_scope: provider.coverage_scope,
    };

    setLocalOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o)));

    if (isLiveFirestore && firebaseUser && !SEED_IDS.orders.has(orderId)) {
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
        return false;
      }
    }
    pushToast('success', `Assigned ${provider.provider_name} (${provider.fee_points} KRM on delivery) to ${order.order_number}.`);
    return true;
  };

  const payLogisticsFeeOnDelivery: AliradaContextValue['payLogisticsFeeOnDelivery'] = async (orderId) => {
    if (!requireVerifiedAuth()) return false;
    const order = orders.find((o) => o.id === orderId);
    if (!order) return false;
    if (order.buyer_auth_uid !== currentProfile.uid && !isAdmin) {
      pushToast('error', 'Only the buyer can authorize the delivery fee payment on delivery.');
      return false;
    }
    if (!order.logistics_provider_id || !order.logistics_provider_uid) {
      pushToast('error', 'Select a logistics delivery provider first.');
      return false;
    }
    const fee = Number(order.delivery_fee_points || 0);
    if (currentMetrics.balance - fee < systemConfig.negative_points_floor) {
      pushToast('error', `Delivery fee (${fee} KRM) exceeds negative balance floor (${systemConfig.negative_points_floor} KRM).`);
      return false;
    }
    setLocalOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, delivery_payment_status: 'Paid On Delivery' } : o))
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.orders.has(orderId)) {
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          delivery_payment_status: 'Paid On Delivery',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
        return false;
      }
    }
    pushToast('success', `Delivery fee (${fee} KRM) submitted on delivery for ${order.order_number}. Awaiting logistics confirmation.`);
    return true;
  };

  const confirmLogisticsDeliveryCompletion: AliradaContextValue['confirmLogisticsDeliveryCompletion'] = async (
    orderId
  ) => {
    if (!requireVerifiedAuth()) return false;
    const order = orders.find((o) => o.id === orderId);
    if (!order) return false;
    const isAssignedLogistics =
      (order.logistics_provider_auth_uid && order.logistics_provider_auth_uid === currentProfile.uid) ||
      (order.logistics_provider_uid && order.logistics_provider_uid.toUpperCase() === currentProfile.universal_id.toUpperCase());
    if (!isAssignedLogistics && !isAdmin) {
      pushToast('error', 'Only the assigned logistics provider or admin can confirm delivery fee receipt and completion.');
      return false;
    }
    if (isSameAccount(order.buyer_auth_uid, order.buyer_uid, currentProfile.uid, currentProfile.universal_id)) {
      pushToast('error', 'Self-confirmation prohibited: The buyer cannot confirm logistics completion as the carrier.');
      return false;
    }
    if (order.delivery_payment_status !== 'Paid On Delivery' && !isAdmin) {
      pushToast('warning', 'Buyer must submit "Pay on Delivery" before logistics provider completes the delivery.');
      return false;
    }

    const nextOrders: Order[] = orders.map((o) =>
      o.id === orderId
        ? {
            ...o,
            delivery_payment_status: 'Confirmed Completed',
            delivery_status: 'Delivered',
            order_status: 'Completed',
            obligation_status: 'None',
          }
        : o
    );
    setLocalOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              delivery_payment_status: 'Confirmed Completed',
              delivery_status: 'Delivered',
              order_status: 'Completed',
              obligation_status: 'None',
            }
          : o
      )
    );

    if (isLiveFirestore && firebaseUser && !SEED_IDS.orders.has(orderId)) {
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          delivery_payment_status: 'Confirmed Completed',
          delivery_status: 'Delivered',
          order_status: 'Completed',
          obligation_status: 'None',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
        return false;
      }
    }

    await recalculateListingObligation(order.listing_id, nextOrders);
    pushToast(
      'success',
      `Logistics delivery confirmed & completed for ${order.order_number} (+${order.delivery_fee_points || 0} KRM settled to carrier).`
    );
    return true;
  };

  // Marketplace & Project Investment Links
  const createListing: AliradaContextValue['createListing'] = async (payload) => {
    if (!requireVerifiedAuth()) return false;
    const id = makeId('lst');
    const listingCode = `LST-${payload.listing_type.slice(0, 4).toUpperCase()}-${String(listings.length + 10)}`;
    const cleanTitle = payload.title.trim().slice(0, 160);
    const cleanCategory = (payload.category || LEVEL_1_SERVICE_CATEGORIES[0]).trim().slice(0, 100);
    const cleanDescription = payload.description.trim().slice(0, 2000);
    const cleanImages = (payload.image_urls || []).slice(0, 10);
    if (!cleanTitle || !cleanDescription) {
      pushToast('error', 'Listing title and description are required.');
      return false;
    }
    if (
      (payload.payment_model === 'Monthly Installment' ||
        payload.payment_model === 'Monthly Subscription') &&
      payload.price_points > myObligationBoundary.cycleCapKaram
    ) {
      pushToast(
        'error',
        `Installment/Subscription listing price (${payload.price_points} KRM) exceeds the ${myObligationBoundary.dailyMaxHours}h/day × H${myObligationBoundary.dailyMaxHardship} (${myObligationBoundary.cycleCapKaram} KRM/cycle) Obligation Boundary. Switch to One-Time payment.`
      );
      return false;
    }
    const cleanCountry = (payload.country ?? currentProfile.country ?? '').trim().slice(0, 80);
    const cleanCity = (payload.city ?? currentProfile.city ?? '').trim().slice(0, 80);

    const linkedProjectId = (payload.linked_project_id || '').trim();
    const linkedProject = linkedProjectId ? projects.find((p) => p.id === linkedProjectId) : undefined;
    const linkedParentEntity = linkedProject?.entity_id
      ? entities.find((e) => e.id === linkedProject.entity_id)
      : payload.linked_entity_id
        ? entities.find((e) => e.id === payload.linked_entity_id)
        : undefined;

    if (linkedProjectId) {
      if (!linkedProject) {
        pushToast('error', 'Selected linked Project could not be found.');
        return false;
      }
      if (!isAdmin && !isControllerOfProjectOrEntity(currentProfile, linkedProject, linkedParentEntity)) {
        pushToast(
          'error',
          'Only a Project Owner, Founder, Elected CEO, or Entity Controller can publish listings under that Project.'
        );
        return false;
      }
      if (isLiveFirestore && SEED_IDS.projects.has(linkedProject.id) && !isAdmin) {
        pushToast(
          'error',
          'Cannot link a live Marketplace listing to a demo seed project. Create your own Cooperative Entity & Project first.'
        );
        return false;
      }
    }

    const onLocationAvailable = payload.on_location_available ?? true;
    const deliveryAvailable = payload.delivery_available ?? false;
    const deliveryCategories = (payload.delivery_categories || [cleanCategory]).filter(Boolean).slice(0, 22);
    const serviceHoursLimit =
      payload.service_hours_limit !== undefined
        ? Math.min(12, Math.max(0, Number(payload.service_hours_limit)))
        : 12;

    const resolvedEntityType = linkedParentEntity?.entity_type || linkedProject?.entity_type || 'Individual';
    const record: Listing = {
      ...payload,
      id,
      listing_code: listingCode,
      owner_uid: currentProfile.universal_id,
      owner_auth_uid: firebaseUser?.uid || currentProfile.uid,
      title: cleanTitle,
      category: cleanCategory,
      description: cleanDescription,
      country: cleanCountry,
      city: cleanCity,
      image_urls: cleanImages,
      google_map_link: sanitizeExternalLink(payload.google_map_link),
      video_url: sanitizeExternalLink(payload.video_url),
      evidence_link: sanitizeExternalLink(payload.evidence_link),
      linked_project_id: linkedProject?.id || undefined,
      linked_entity_id: linkedParentEntity?.id || linkedProject?.entity_id || undefined,
      entity_type: resolvedEntityType,
      availability_status: 'Active',
      is_deactivated: false,
      on_location_available: onLocationAvailable,
      delivery_available: deliveryAvailable,
      delivery_categories: deliveryCategories,
      service_hours_limit: serviceHoursLimit,
      obligation_status: 'None',
      created_at: new Date().toISOString(),
    };
    setLocalListings((prev) => [record, ...prev]);

    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'listings', id), {
          listing_code: record.listing_code,
          owner_uid: record.owner_uid,
          owner_auth_uid: firebaseUser.uid,
          listing_type: record.listing_type,
          title: record.title,
          category: record.category,
          description: record.description,
          delivery_method: (record.delivery_method || '').slice(0, 100),
          country: cleanCountry,
          city: cleanCity,
          location: (record.location || '').slice(0, 160),
          google_map_link: record.google_map_link || '',
          contact_info: (record.contact_info || '').slice(0, 200),
          image_urls: record.image_urls,
          video_url: record.video_url || '',
          evidence_link: record.evidence_link || '',
          price_points: record.price_points,
          payment_model: record.payment_model,
          end_date: record.end_date || '',
          linked_project_id: record.linked_project_id || '',
          linked_entity_id: record.linked_entity_id || '',
          entity_type: resolvedEntityType,
          availability_status: 'Active',
          is_deactivated: false,
          on_location_available: onLocationAvailable,
          delivery_available: deliveryAvailable,
          delivery_categories: deliveryCategories,
          service_hours_limit: serviceHoursLimit,
          ...(typeof payload.lat === 'number' && typeof payload.lng === 'number'
            ? { lat: payload.lat, lng: payload.lng }
            : {}),
          obligation_status: 'None',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Create listing Firestore error:', err);
        setLocalListings((prev) => prev.filter((l) => l.id !== id));
        pushToast(
          'error',
          err instanceof Error ? `Could not publish listing: ${err.message}` : 'Could not publish listing.'
        );
        return false;
      }
    }
    pushToast('success', `Listing ${record.listing_code} published and Active for orders.`);
    return true;
  };

  const updateListing: AliradaContextValue['updateListing'] = async (id, patch) => {
    if (!requireVerifiedAuth()) return false;
    const existing = listings.find((l) => l.id === id);
    if (!existing) return false;
    if (existing.obligation_status === 'HasObligations' && !isAdmin) {
      pushToast('error', 'Cannot edit core terms after orders exist. You may deactivate new orders instead.');
      return false;
    }
    setLocalListings((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    if (isLiveFirestore && firebaseUser && !SEED_IDS.listings.has(id)) {
      try {
        const allowedPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
        const allowedKeys: (keyof Listing)[] = [
          'title',
          'category',
          'description',
          'delivery_method',
          'country',
          'city',
          'location',
          'google_map_link',
          'contact_info',
          'image_urls',
          'video_url',
          'evidence_link',
          'price_points',
          'payment_model',
          'end_date',
          'linked_project_id',
          'availability_status',
          'is_deactivated',
          'on_location_available',
          'delivery_available',
          'delivery_categories',
          'service_hours_limit',
          'lat',
          'lng',
          'obligation_status',
        ];
        allowedKeys.forEach((k) => {
          if (patch[k] !== undefined) allowedPatch[k] = patch[k];
        });
        await updateDoc(doc(db, 'listings', id), allowedPatch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `listings/${id}`);
      }
    }
    pushToast('success', 'Listing updated.');
    return true;
  };

  const deactivateListing: AliradaContextValue['deactivateListing'] = async (listingId, deactivated) => {
    if (!requireVerifiedAuth()) return false;
    const target = listings.find((l) => l.id === listingId);
    if (!target) return false;
    if (target.owner_uid !== currentProfile.universal_id && !isAdmin) {
      pushToast('error', 'Only the listing owner or administrator can deactivate or reactivate a listing.');
      return false;
    }
    const nextAvailability: 'Active' | 'Deactivated' = deactivated ? 'Deactivated' : 'Active';
    setLocalListings((prev) =>
      prev.map((l) =>
        l.id === listingId
          ? { ...l, is_deactivated: deactivated, availability_status: nextAvailability }
          : l
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.listings.has(listingId)) {
      try {
        await updateDoc(doc(db, 'listings', listingId), {
          is_deactivated: deactivated,
          availability_status: nextAvailability,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `listings/${listingId}`);
      }
    }
    pushToast(
      deactivated ? 'warning' : 'success',
      deactivated
        ? `${target.listing_code} deactivated for new buyers. Existing active orders & period commitments must still be fulfilled.`
        : `${target.listing_code} reactivated for new orders.`
    );
    return true;
  };

  const activateListingForOrders: AliradaContextValue['activateListingForOrders'] = async (listingId) => {
    return deactivateListing(listingId, false);
  };

  const deleteListing: AliradaContextValue['deleteListing'] = async (id) => {
    if (!requireVerifiedAuth()) return false;
    const existing = listings.find((l) => l.id === id);
    if (!existing) return false;
    if (existing.obligation_status === 'HasObligations' && !isAdmin) {
      pushToast('error', 'Cannot delete listing with active orders. Use Deactivate instead.');
      return false;
    }
    setLocalListings((prev) => prev.filter((l) => l.id !== id));
    if (isLiveFirestore && firebaseUser && !SEED_IDS.listings.has(id)) {
      try {
        await deleteDoc(doc(db, 'listings', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `listings/${id}`);
      }
    }
    pushToast('success', 'Listing deleted.');
    return true;
  };

  const placeOrder: AliradaContextValue['placeOrder'] = async ({
    listing,
    quantity,
    google_map_link,
    notes,
    c2p_ref_code,
    c2p_payment_link,
    trigger_type,
    trigger_payload,
    delivery_option,
    logistics_provider,
  }) => {
    if (!requireVerifiedAuth()) return null;
    if (
      isSameAccount(
        listing.owner_auth_uid,
        listing.owner_uid,
        currentProfile.uid,
        currentProfile.universal_id
      )
    ) {
      pushToast('error', 'Self-order prohibited: You cannot order your own listing.');
      return null;
    }
    if (
      logistics_provider &&
      isSameAccount(
        logistics_provider.provider_auth_uid,
        logistics_provider.provider_uid,
        currentProfile.uid,
        currentProfile.universal_id
      )
    ) {
      pushToast('error', 'Self-delivery prohibited: You cannot select yourself as the logistics carrier.');
      return null;
    }
    const linkedProject = listing.linked_project_id
      ? projects.find((p) => p.id === listing.linked_project_id)
      : undefined;
    const linkedEntity = listing.linked_entity_id
      ? entities.find((e) => e.id === listing.linked_entity_id)
      : linkedProject?.entity_id
        ? entities.find((e) => e.id === linkedProject.entity_id)
        : undefined;
    if (isControllerOfProjectOrEntity(currentProfile, linkedProject, linkedEntity)) {
      pushToast(
        'error',
        'Entity payout rule: A CEO, Owner, Founder, or controlling UID cannot order their own Entity/Project listing or trigger payouts to themselves.'
      );
      return null;
    }
    if (getEffectiveListingAvailability(listing) === 'Deactivated') {
      pushToast('error', `${listing.listing_code} is deactivated and no longer accepts new orders.`);
      return null;
    }
    const cleanQty = Math.max(1, Math.round(quantity || 1));
    const totalPoints = Number((listing.price_points * cleanQty).toFixed(2));
    const boundaryViolation = checkRecurringObligationBoundary(
      currentProfile.universal_id,
      listing.payment_model,
      totalPoints
    );
    if (boundaryViolation) {
      pushToast('error', boundaryViolation);
      return null;
    }
    const deliveryFee = logistics_provider ? Number(logistics_provider.fee_points || 0) : 0;
    const myBalance = currentMetrics.balance;
    if (myBalance - totalPoints - deliveryFee < systemConfig.negative_points_floor) {
      pushToast(
        'error',
        `Order exceeds negative balance floor (${systemConfig.negative_points_floor} KRM).`
      );
      return null;
    }
    const resolvedDeliveryOption: Order['delivery_option'] =
      delivery_option || (logistics_provider ? 'Delivery Service' : 'On Location');
    const id = makeId('ord');
    const orderReceiptNumber = generateReceiptNumber('RCP');
    const order: Order = {
      id,
      order_number: `ORD-${new Date().getFullYear()}-${String(orders.length + 510).padStart(4, '0')}`,
      receipt_number: orderReceiptNumber,
      order_date: todayIso(),
      buyer_uid: currentProfile.universal_id,
      buyer_auth_uid: firebaseUser?.uid || currentProfile.uid,
      seller_uid: listing.owner_uid,
      seller_auth_uid: listing.owner_auth_uid,
      listing_id: listing.id,
      listing_code: listing.listing_code,
      listing_type: listing.listing_type,
      quantity: cleanQty,
      total_points: totalPoints,
      payment_model: listing.payment_model,
      end_date: listing.end_date,
      google_map_link: sanitizeExternalLink(google_map_link),
      notes: notes?.trim() || '',
      order_status: 'Confirmed',
      delivery_status: 'Awaiting',
      c2p_ref_code: c2p_ref_code || '',
      c2p_payment_link: c2p_payment_link || '',
      trigger_type: trigger_type || '',
      trigger_payload: trigger_payload || '',
      delivery_option: resolvedDeliveryOption,
      ...(logistics_provider
        ? {
            logistics_provider_id: logistics_provider.id,
            logistics_provider_uid: logistics_provider.provider_uid,
            logistics_provider_auth_uid: logistics_provider.provider_auth_uid,
            logistics_provider_name: logistics_provider.provider_name,
            delivery_fee_points: deliveryFee,
            delivery_payment_status: 'Pending On Delivery' as const,
            delivery_coverage_scope: logistics_provider.coverage_scope,
          }
        : {
            delivery_fee_points: 0,
            delivery_payment_status: 'None' as const,
          }),
      obligation_status: 'HasObligations',
      created_at: new Date().toISOString(),
    };
    setLocalOrders((prev) => [order, ...prev]);
    setLocalListings((prev) =>
      prev.map((l) => (l.id === listing.id ? { ...l, obligation_status: 'HasObligations' } : l))
    );

    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', id), {
          order_number: order.order_number,
          receipt_number: orderReceiptNumber,
          order_date: order.order_date,
          buyer_uid: order.buyer_uid,
          buyer_auth_uid: firebaseUser.uid,
          seller_uid: order.seller_uid,
          seller_auth_uid: order.seller_auth_uid,
          listing_id: order.listing_id,
          listing_code: order.listing_code,
          listing_type: order.listing_type,
          quantity: order.quantity,
          total_points: order.total_points,
          payment_model: order.payment_model,
          end_date: order.end_date || '',
          google_map_link: order.google_map_link || '',
          notes: order.notes || '',
          order_status: order.order_status,
          delivery_status: order.delivery_status,
          c2p_ref_code: order.c2p_ref_code || '',
          c2p_payment_link: order.c2p_payment_link || '',
          trigger_type: order.trigger_type || '',
          trigger_payload: order.trigger_payload || '',
          delivery_option: resolvedDeliveryOption,
          ...(logistics_provider
            ? {
                logistics_provider_id: logistics_provider.id,
                logistics_provider_uid: logistics_provider.provider_uid,
                logistics_provider_auth_uid: logistics_provider.provider_auth_uid,
                logistics_provider_name: logistics_provider.provider_name,
                delivery_fee_points: deliveryFee,
                delivery_payment_status: 'Pending On Delivery',
                delivery_coverage_scope: logistics_provider.coverage_scope,
              }
            : {
                delivery_fee_points: 0,
                delivery_payment_status: 'None',
              }),
          obligation_status: 'HasObligations',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (!SEED_IDS.listings.has(listing.id)) {
          await updateDoc(doc(db, 'listings', listing.id), {
            obligation_status: 'HasObligations',
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.error('Place order Firestore error:', err);
        setLocalOrders((prev) => prev.filter((o) => o.id !== id));
        pushToast(
          'error',
          err instanceof Error ? `Order failed: ${err.message}` : 'Could not submit order.'
        );
        return null;
      }
    }
    pushToast(
      'success',
      `Order ${order.order_number} placed (${totalPoints} KRM${logistics_provider ? ` + ${deliveryFee} KRM logistics on delivery` : ''} · Receipt ${orderReceiptNumber}).`
    );
    return order;
  };

  const saveSeedRefOverride = (refId: string, patch: Partial<TransactionRef>) => {
    if (!SEED_IDS.refs.has(refId) || typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem('alirada_seed_ref_overrides');
      const map = raw ? (JSON.parse(raw) as Record<string, Partial<TransactionRef>>) : {};
      map[refId] = { ...(map[refId] || {}), ...patch };
      localStorage.setItem('alirada_seed_ref_overrides', JSON.stringify(map));
    } catch {
      // ignore storage errors
    }
  };

  const recalculateListingObligation = async (
    listingId: string,
    overrideOrders?: Order[]
  ): Promise<'None' | 'HasObligations'> => {
    const sourceOrders = overrideOrders || orders;
    const hasOpenOrders = sourceOrders.some(
      (o) =>
        o.listing_id === listingId &&
        o.order_status !== 'Completed' &&
        o.order_status !== 'Rejected' &&
        o.order_status !== 'Cancelled' &&
        o.delivery_status !== 'Delivered' &&
        o.delivery_status !== 'Rejected' &&
        o.delivery_status !== 'Cancelled'
    );
    const nextObligation: 'None' | 'HasObligations' = hasOpenOrders ? 'HasObligations' : 'None';
    setLocalListings((prev) =>
      prev.map((l) => (l.id === listingId ? { ...l, obligation_status: nextObligation } : l))
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.listings.has(listingId)) {
      const existsInListings = listings.some((l) => l.id === listingId);
      if (existsInListings) {
        try {
          await updateDoc(doc(db, 'listings', listingId), {
            obligation_status: nextObligation,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal if listing was deleted (orphaned order)
        }
      }
    }
    return nextObligation;
  };

  const recalculateProjectObligation = async (
    projectId: string,
    overrideInvestments?: Investment[]
  ): Promise<'None' | 'HasObligations'> => {
    const sourceInvestments = overrideInvestments || investments;
    const hasActiveInvs = sourceInvestments.some(
      (i) => (i.project_id === projectId || i.listing_id === projectId) && i.status === 'Active'
    );
    const nextObligation: 'None' | 'HasObligations' = hasActiveInvs ? 'HasObligations' : 'None';
    setLocalProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, obligation_status: nextObligation } : p))
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.projects.has(projectId)) {
      const existsInProjects = projects.some((p) => p.id === projectId);
      if (existsInProjects) {
        try {
          await updateDoc(doc(db, 'projects', projectId), {
            obligation_status: nextObligation,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal if project was deleted
        }
      }
    }
    return nextObligation;
  };

  const confirmOrderDelivery: AliradaContextValue['confirmOrderDelivery'] = async ({
    order,
    status,
    evidence,
    notes,
    rejection_reason,
  }) => {
    if (!requireVerifiedAuth()) return false;
    if (
      order.order_status === 'Completed' ||
      order.order_status === 'Rejected' ||
      order.order_status === 'Cancelled' ||
      order.delivery_status === 'Delivered' ||
      order.delivery_status === 'Rejected' ||
      order.delivery_status === 'Cancelled'
    ) {
      pushToast(
        'warning',
        `Order ${order.order_number} is already finalized (${order.order_status} · ${order.delivery_status}).`
      );
      return false;
    }
    if (
      !isSameAccount(
        order.buyer_auth_uid,
        order.buyer_uid,
        currentProfile.uid,
        currentProfile.universal_id
      )
    ) {
      pushToast('error', 'Confirmation is strictly restricted to the service/order receiver (buyer UID).');
      return false;
    }
    const delId = makeId('del');
    const receiptNumber = order.receipt_number || generateReceiptNumber('RCP');
    const nextObligation: 'None' | 'HasObligations' =
      status === 'Partially Delivered' ? 'HasObligations' : 'None';
    const delRecord: Delivery = {
      id: delId,
      delivery_number: `DEL-${new Date().getFullYear()}-${String(deliveries.length + 101).padStart(4, '0')}`,
      receipt_number: receiptNumber,
      order_id: order.id,
      receiver_uid: currentProfile.universal_id,
      receiver_auth_uid: firebaseUser?.uid || currentProfile.uid,
      seller_auth_uid: order.seller_auth_uid,
      delivery_evidence: sanitizeExternalLink(evidence),
      delivery_status: status,
      notes: notes?.trim() || '',
      rejection_reason: rejection_reason?.trim() || '',
      obligation_status: nextObligation,
      created_at: new Date().toISOString(),
    };
    setLocalDeliveries((prev) => [delRecord, ...prev]);

    const nextOrderStatus: Order['order_status'] =
      status === 'Delivered' ? 'Completed' : status === 'Rejected' ? 'Rejected' : 'Confirmed';

    const nextOrders = orders.map((o) =>
      o.id === order.id
        ? {
            ...o,
            order_status: nextOrderStatus,
            delivery_status: status,
            obligation_status: nextObligation,
            rejection_reason: rejection_reason || o.rejection_reason,
          }
        : o
    );
    setLocalOrders((prev) =>
      prev.map((o) =>
        o.id === order.id
          ? {
              ...o,
              order_status: nextOrderStatus,
              delivery_status: status,
              obligation_status: nextObligation,
              rejection_reason: rejection_reason || o.rejection_reason,
            }
          : o
      )
    );

    // Proportional shareholder dividend settlement on Delivered (only non-controlling investors & external buyer)
    const dividendUpdates: { id: string; nextDividends: number }[] = [];
    if (status === 'Delivered') {
      const linkedListing = listings.find((l) => l.id === order.listing_id);
      const linkedProjectId = linkedListing?.linked_project_id;
      const linkedProject = linkedProjectId
        ? projects.find((p) => p.id === linkedProjectId)
        : undefined;
      const linkedEntity = linkedListing?.linked_entity_id
        ? entities.find((e) => e.id === linkedListing.linked_entity_id)
        : linkedProject?.entity_id
          ? entities.find((e) => e.id === linkedProject.entity_id)
          : undefined;
      const isBuyerController = isControllerOfProjectOrEntity(
        { universal_id: order.buyer_uid, uid: order.buyer_auth_uid },
        linkedProject,
        linkedEntity
      );
      const targetInvs = isBuyerController
        ? []
        : investments.filter(
            (i) =>
              i.status === 'Active' &&
              ((linkedProjectId && (i.project_id === linkedProjectId || i.listing_id === linkedProjectId)) ||
                i.listing_id === order.listing_id) &&
              !isControllerOfProjectOrEntity(
                { universal_id: i.investor_uid, uid: i.investor_auth_uid },
                linkedProject,
                linkedEntity
              )
          );
      if (targetInvs.length > 0) {
        const dividendPool = Number((order.total_points * 0.15).toFixed(2));
        const totalSharePct = targetInvs.reduce((acc, i) => acc + i.share_percentage, 0) || 100;
        targetInvs.forEach((inv) => {
          const shareRatio = inv.share_percentage / Math.max(totalSharePct, 100);
          const payout = Number((dividendPool * shareRatio).toFixed(2));
          dividendUpdates.push({
            id: inv.id,
            nextDividends: Number((inv.dividends_earned + payout).toFixed(2)),
          });
        });
        setLocalInvestments((prev) =>
          prev.map((inv) => {
            const upd = dividendUpdates.find((u) => u.id === inv.id);
            return upd ? { ...inv, dividends_earned: upd.nextDividends } : inv;
          })
        );
      }
    }

    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'deliveries', delId), {
          delivery_number: delRecord.delivery_number,
          receipt_number: receiptNumber,
          order_id: delRecord.order_id,
          receiver_uid: delRecord.receiver_uid,
          receiver_auth_uid: firebaseUser.uid,
          seller_auth_uid: delRecord.seller_auth_uid,
          delivery_evidence: delRecord.delivery_evidence || '',
          delivery_status: delRecord.delivery_status,
          notes: delRecord.notes || '',
          rejection_reason: delRecord.rejection_reason || '',
          obligation_status: nextObligation,
          createdAt: serverTimestamp(),
        });
        if (!SEED_IDS.orders.has(order.id)) {
          await updateDoc(doc(db, 'orders', order.id), {
            order_status: nextOrderStatus,
            delivery_status: status,
            obligation_status: nextObligation,
            rejection_reason: rejection_reason || '',
            updatedAt: serverTimestamp(),
          });
        }
        for (const upd of dividendUpdates) {
          if (!SEED_IDS.investments.has(upd.id)) {
            await updateDoc(doc(db, 'investments', upd.id), {
              dividends_earned: upd.nextDividends,
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
      }
    }

    await recalculateListingObligation(order.listing_id, nextOrders);
    if (order.c2p_ref_code) {
      const stillOpenOnRef = nextOrders.some(
        (o) =>
          o.c2p_ref_code === order.c2p_ref_code &&
          o.order_status !== 'Completed' &&
          o.order_status !== 'Rejected' &&
          o.order_status !== 'Cancelled' &&
          o.delivery_status === 'Awaiting'
      );
      if (!stillOpenOnRef) {
        setLocalRefs((prev) =>
          prev.map((r) =>
            r.ref_code === order.c2p_ref_code ? { ...r, obligation_status: 'None' } : r
          )
        );
        saveSeedRefOverride(order.c2p_ref_code, { obligation_status: 'None' });
        if (isLiveFirestore && firebaseUser && !SEED_IDS.refs.has(order.c2p_ref_code) && isAdmin) {
          try {
            await updateDoc(doc(db, 'transaction_refs', order.c2p_ref_code), {
              obligation_status: 'None',
              updatedAt: serverTimestamp(),
            });
          } catch {
            // ignore non-fatal ref unlock failure
          }
        }
      }
    }

    pushToast(
      status === 'Rejected' ? 'warning' : 'success',
      status === 'Delivered'
        ? `Delivery confirmed for ${order.order_number} (Receipt ${receiptNumber}). Obligations unlocked & dividends distributed.`
        : `Order ${order.order_number} marked ${status}.`
    );
    return true;
  };

  const cancelPendingOrder: AliradaContextValue['cancelPendingOrder'] = async (orderId, reason) => {
    if (!requireVerifiedAuth()) return false;
    const ord = orders.find((o) => o.id === orderId);
    if (!ord) return false;
    const isParticipant =
      ord.buyer_uid.toUpperCase() === currentProfile.universal_id.toUpperCase() ||
      ord.seller_uid.toUpperCase() === currentProfile.universal_id.toUpperCase() ||
      isAdmin;
    if (!isParticipant) {
      pushToast('error', 'Only the buyer, seller, or an administrator can cancel an awaiting order.');
      return false;
    }
    if (
      ord.delivery_status !== 'Awaiting' ||
      ord.order_status === 'Completed' ||
      ord.order_status === 'Rejected' ||
      ord.order_status === 'Cancelled'
    ) {
      pushToast('warning', `Order ${ord.order_number} cannot be cancelled (${ord.order_status} · ${ord.delivery_status}).`);
      return false;
    }
    const cleanReason =
      reason?.trim() || `Cancelled cleanly by ${currentProfile.universal_id} before fulfillment`;
    const nextOrders: Order[] = orders.map((o) =>
      o.id === orderId
        ? {
            ...o,
            order_status: 'Cancelled',
            delivery_status: 'Cancelled',
            obligation_status: 'None',
            rejection_reason: cleanReason,
          }
        : o
    );
    setLocalOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              order_status: 'Cancelled',
              delivery_status: 'Cancelled',
              obligation_status: 'None',
              rejection_reason: cleanReason,
            }
          : o
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.orders.has(orderId)) {
      try {
        await updateDoc(doc(db, 'orders', orderId), {
          order_status: 'Cancelled',
          delivery_status: 'Cancelled',
          obligation_status: 'None',
          rejection_reason: cleanReason,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    }
    await recalculateListingObligation(ord.listing_id, nextOrders);
    if (ord.c2p_ref_code) {
      const stillOpenOnRef = nextOrders.some(
        (o) =>
          o.c2p_ref_code === ord.c2p_ref_code &&
          o.order_status !== 'Completed' &&
          o.order_status !== 'Rejected' &&
          o.order_status !== 'Cancelled' &&
          o.delivery_status === 'Awaiting'
      );
      if (!stillOpenOnRef) {
        setLocalRefs((prev) =>
          prev.map((r) =>
            r.ref_code === ord.c2p_ref_code ? { ...r, obligation_status: 'None' } : r
          )
        );
        saveSeedRefOverride(ord.c2p_ref_code, { obligation_status: 'None' });
      }
    }
    pushToast(
      'success',
      `Pending order ${ord.order_number} cancelled, ${ord.total_points} KRM released to buyer, and listing obligation unlocked.`
    );
    return true;
  };

  const settleOrCancelInvestment: AliradaContextValue['settleOrCancelInvestment'] = async (
    investmentId,
    nextStatus
  ) => {
    if (!requireVerifiedAuth()) return false;
    const inv = investments.find((i) => i.id === investmentId);
    if (!inv) return false;
    const project = projects.find((p) => p.id === (inv.project_id || inv.listing_id));
    const canAct =
      isAdmin ||
      (project &&
        (project.owner_uid.toUpperCase() === currentProfile.universal_id.toUpperCase() ||
          (project.elected_ceo_uid || '').toUpperCase() === currentProfile.universal_id.toUpperCase())) ||
      (nextStatus === 'Cancelled' && inv.investor_uid.toUpperCase() === currentProfile.universal_id.toUpperCase());
    if (!canAct) {
      pushToast('error', 'Only the project steward/CEO or administrator can return or close this investment.');
      return false;
    }
    const nextInvestments: Investment[] = investments.map((i) =>
      i.id === investmentId ? { ...i, status: nextStatus, obligation_status: 'None' } : i
    );
    setLocalInvestments((prev) =>
      prev.map((i) =>
        i.id === investmentId ? { ...i, status: nextStatus, obligation_status: 'None' } : i
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.investments.has(investmentId)) {
      try {
        await updateDoc(doc(db, 'investments', investmentId), {
          status: nextStatus,
          obligation_status: 'None',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `investments/${investmentId}`);
      }
    }
    await recalculateProjectObligation(inv.project_id || inv.listing_id, nextInvestments);
    pushToast(
      'success',
      `Investment ${inv.investment_code} (${inv.invested_points} KRM) marked ${nextStatus} and obligation unlocked.`
    );
    return true;
  };

  const adminResolveObligation: AliradaContextValue['adminResolveObligation'] = async (
    targetKind,
    id,
    resolution,
    note
  ) => {
    if (!requireVerifiedAuth() || !isAdmin) {
      pushToast('error', 'Administrator privilege required for forced obligation resolution.');
      return false;
    }
    const adminNote = note?.trim() || `Resolved by Admin (${currentProfile.universal_id})`;

    if (targetKind === 'order') {
      const ord = orders.find((o) => o.id === id);
      if (!ord) return false;
      if (resolution === 'CANCEL_AND_UNLOCK') {
        return cancelPendingOrder(id, adminNote);
      }
      const nextOrderStatus: Order['order_status'] =
        resolution === 'FULFILL' ? 'Completed' : ord.order_status;
      const nextDeliveryStatus: Order['delivery_status'] =
        resolution === 'FULFILL' ? 'Delivered' : ord.delivery_status;
      const nextOrders = orders.map((o) =>
        o.id === id
          ? {
              ...o,
              order_status: nextOrderStatus,
              delivery_status: nextDeliveryStatus,
              obligation_status: 'None' as const,
            }
          : o
      );
      setLocalOrders((prev) =>
        prev.map((o) =>
          o.id === id
            ? {
                ...o,
                order_status: nextOrderStatus,
                delivery_status: nextDeliveryStatus,
                obligation_status: 'None',
              }
            : o
        )
      );
      if (isLiveFirestore && firebaseUser && !SEED_IDS.orders.has(id)) {
        try {
          await updateDoc(doc(db, 'orders', id), {
            order_status: nextOrderStatus,
            delivery_status: nextDeliveryStatus,
            obligation_status: 'None',
            notes: ord.notes ? `${ord.notes} · [Admin]: ${adminNote}` : `[Admin]: ${adminNote}`,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${id}`);
        }
      }
      await recalculateListingObligation(ord.listing_id, nextOrders);
      pushToast('success', `Admin resolved ${ord.order_number} (${resolution}) and unlocked obligations.`);
      return true;
    }

    if (targetKind === 'service_log') {
      const log = serviceLogs.find((l) => l.id === id);
      if (!log) return false;
      const nextConf: ServiceLog['confirmation_status'] =
        resolution === 'CANCEL_AND_UNLOCK' ? 'Disputed' : 'Confirmed';
      const nowIso = new Date().toISOString();
      setLocalServiceLogs((prev) =>
        prev.map((l) =>
          l.id === id
            ? {
                ...l,
                confirmation_status: nextConf,
                confirmed_by_uid: currentProfile.universal_id,
                confirmed_at: nowIso,
                notes: l.notes ? `${l.notes} · [Admin]: ${adminNote}` : `[Admin]: ${adminNote}`,
              }
            : l
        )
      );
      if (isLiveFirestore && firebaseUser && !SEED_IDS.serviceLogs.has(id)) {
        try {
          await updateDoc(doc(db, 'service_logs', id), {
            confirmation_status: nextConf,
            confirmed_by_uid: currentProfile.universal_id,
            confirmed_at: nowIso,
            notes: log.notes ? `${log.notes} · [Admin]: ${adminNote}` : `[Admin]: ${adminNote}`,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `service_logs/${id}`);
        }
      }
      pushToast('success', `Admin marked service ${log.log_number} ${nextConf}.`);
      return true;
    }

    if (targetKind === 'transaction_ref') {
      const ref = transactionRefs.find((r) => r.id === id || r.ref_code === id);
      if (!ref) return false;
      const nextStatus: TransactionRef['status'] =
        resolution === 'FULFILL'
          ? 'Confirmed'
          : resolution === 'CANCEL_AND_UNLOCK'
            ? 'Cancelled'
            : ref.status;
      const isDeactivated = resolution === 'CANCEL_AND_UNLOCK' ? true : ref.is_deactivated;
      const nowIso = new Date().toISOString();
      const patch: Partial<TransactionRef> = {
        status: nextStatus,
        is_deactivated: isDeactivated,
        obligation_status: 'None',
        confirmed_at: resolution === 'FULFILL' ? nowIso : ref.confirmed_at,
      };
      setLocalRefs((prev) =>
        prev.map((r) => (r.id === ref.id ? { ...r, ...patch } : r))
      );
      saveSeedRefOverride(ref.id, patch);
      if (isLiveFirestore && firebaseUser && !SEED_IDS.refs.has(ref.id)) {
        try {
          await updateDoc(doc(db, 'transaction_refs', ref.id), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `transaction_refs/${ref.id}`);
        }
      }
      pushToast('success', `Admin updated ${ref.ref_code} (${resolution}) and unlocked obligation.`);
      return true;
    }

    if (targetKind === 'point_exchange') {
      const exc = pointExchanges.find((e) => e.id === id);
      if (!exc) return false;
      const isCancelledMode =
        exc.exchange_mode === 'BUY_FROM_POOL' ||
        (exc.exchange_mode === 'P2P_CASH_IN' && exc.status === 'Open');
      const nextStatus: PointExchange['status'] =
        resolution === 'FULFILL'
          ? 'Released'
          : resolution === 'CANCEL_AND_UNLOCK'
            ? isCancelledMode
              ? 'Cancelled'
              : 'Deactivated'
            : exc.status;
      const patch: Partial<PointExchange> = {
        status: nextStatus,
        is_deactivated: resolution === 'CANCEL_AND_UNLOCK' ? true : exc.is_deactivated,
        obligation_status: 'None',
      };
      setLocalExchanges((prev) =>
        prev.map((e) => (e.id === id ? { ...e, ...patch } : e))
      );
      if (isLiveFirestore && firebaseUser && !SEED_IDS.exchanges.has(id)) {
        try {
          await updateDoc(doc(db, 'point_exchanges', id), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `point_exchanges/${id}`);
        }
      }
      pushToast('success', `Admin resolved exchange ${exc.exchange_code} (${nextStatus}).`);
      return true;
    }

    if (targetKind === 'investment') {
      const inv = investments.find((i) => i.id === id);
      if (!inv) return false;
      if (resolution === 'UNLOCK_ONLY') {
        setLocalInvestments((prev) =>
          prev.map((i) => (i.id === id ? { ...i, obligation_status: 'None' } : i))
        );
        if (isLiveFirestore && firebaseUser && !SEED_IDS.investments.has(id)) {
          await updateDoc(doc(db, 'investments', id), {
            obligation_status: 'None',
            updatedAt: serverTimestamp(),
          });
        }
        await recalculateProjectObligation(inv.project_id || inv.listing_id);
        return true;
      }
      return settleOrCancelInvestment(id, resolution === 'FULFILL' ? 'Returned' : 'Cancelled');
    }

    if (targetKind === 'listing') {
      if (resolution === 'CANCEL_AND_UNLOCK') {
        const awaiting = orders.filter(
          (o) =>
            o.listing_id === id &&
            o.delivery_status === 'Awaiting' &&
            o.order_status !== 'Completed' &&
            o.order_status !== 'Rejected' &&
            o.order_status !== 'Cancelled'
        );
        for (const o of awaiting) {
          await cancelPendingOrder(o.id, adminNote);
        }
      }
      setLocalListings((prev) =>
        prev.map((l) => (l.id === id ? { ...l, obligation_status: 'None' } : l))
      );
      if (isLiveFirestore && firebaseUser && !SEED_IDS.listings.has(id)) {
        try {
          await updateDoc(doc(db, 'listings', id), {
            obligation_status: 'None',
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `listings/${id}`);
        }
      }
      pushToast('success', `Listing ${id} obligations resolved & unlocked.`);
      return true;
    }

    if (targetKind === 'project') {
      if (resolution === 'CANCEL_AND_UNLOCK' || resolution === 'FULFILL') {
        const activeInvs = investments.filter(
          (i) => (i.project_id === id || i.listing_id === id) && i.status === 'Active'
        );
        for (const inv of activeInvs) {
          await settleOrCancelInvestment(inv.id, resolution === 'FULFILL' ? 'Returned' : 'Cancelled');
        }
      }
      setLocalProjects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, obligation_status: 'None' } : p))
      );
      if (isLiveFirestore && firebaseUser && !SEED_IDS.projects.has(id)) {
        try {
          await updateDoc(doc(db, 'projects', id), {
            obligation_status: 'None',
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `projects/${id}`);
        }
      }
      pushToast('success', `Project ${id} obligations resolved & unlocked.`);
      return true;
    }

    return false;
  };

  // Project Investments & Shareholder Reports
  const investInProject: AliradaContextValue['investInProject'] = async (project, amountPoints) => {
    if (!requireVerifiedAuth()) return false;
    const parentEntity = project.entity_id
      ? entities.find((e) => e.id === project.entity_id)
      : undefined;
    if (isControllerOfProjectOrEntity(currentProfile, project, parentEntity)) {
      pushToast(
        'error',
        'Self-investment prohibited: A CEO, Owner, Founder, or controlling UID cannot pay into their own Project or Entity to receive rewards/dividends.'
      );
      return false;
    }
    if (!Number.isFinite(amountPoints) || amountPoints <= 0) {
      pushToast('error', 'Investment amount must be greater than zero.');
      return false;
    }
    if (project.investment_status === 'Deactivated' || project.investment_status === 'Closed') {
      pushToast('error', `Investment round for ${project.name} is ${project.investment_status}.`);
      return false;
    }
    const goal = project.investment_goal_points || 0;
    if (goal <= 0) {
      pushToast('error', 'This project does not have an open investment goal configured yet.');
      return false;
    }
    const myBalance = currentMetrics.balance;
    if (myBalance - amountPoints < systemConfig.negative_points_floor) {
      pushToast(
        'error',
        `Investment exceeds negative balance floor (${systemConfig.negative_points_floor} KRM).`
      );
      return false;
    }
    const sharePct = Number(Math.min(100, (amountPoints / goal) * 100).toFixed(2));
    const id = makeId('inv');
    const receiptNumber = generateReceiptNumber('RCP');
    const inv: Investment = {
      id,
      investment_code: `INV-${new Date().getFullYear()}-${String(investments.length + 10).padStart(3, '0')}`,
      receipt_number: receiptNumber,
      investor_uid: currentProfile.universal_id,
      investor_auth_uid: firebaseUser?.uid || currentProfile.uid,
      project_id: project.id,
      project_code: project.project_code,
      listing_id: project.id,
      listing_code: project.project_code,
      target_type: 'Project Investment',
      invested_points: amountPoints,
      share_percentage: sharePct,
      budget_doc_link: project.budget_doc_url,
      presentation_link: project.presentation_url,
      dividends_earned: 0,
      status: 'Active',
      obligation_status: 'HasObligations',
      created_at: new Date().toISOString(),
    };
    setLocalInvestments((prev) => [inv, ...prev]);
    setLocalProjects((prev) =>
      prev.map((p) => (p.id === project.id ? { ...p, obligation_status: 'HasObligations' } : p))
    );

    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'investments', id), {
          investment_code: inv.investment_code,
          receipt_number: receiptNumber,
          investor_uid: inv.investor_uid,
          investor_auth_uid: firebaseUser.uid,
          project_id: inv.project_id,
          project_code: inv.project_code,
          listing_id: inv.listing_id,
          listing_code: inv.listing_code,
          target_type: inv.target_type,
          invested_points: inv.invested_points,
          share_percentage: inv.share_percentage,
          budget_doc_link: inv.budget_doc_link || '',
          presentation_link: inv.presentation_link || '',
          dividends_earned: 0,
          status: 'Active',
          obligation_status: 'HasObligations',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (!SEED_IDS.projects.has(project.id)) {
          await updateDoc(doc(db, 'projects', project.id), {
            obligation_status: 'HasObligations',
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.error('Project investment Firestore error:', err);
        setLocalInvestments((prev) => prev.filter((item) => item.id !== id));
        pushToast(
          'error',
          err instanceof Error ? `Investment failed: ${err.message}` : 'Could not commit project investment.'
        );
        return false;
      }
    }
    pushToast('success', `Invested ${amountPoints} KRM (${sharePct}% share) in "${project.name}" · Receipt ${receiptNumber}.`);
    return true;
  };

  const updateProjectInvestmentConfig: AliradaContextValue['updateProjectInvestmentConfig'] = async (
    projectId,
    patch
  ) => {
    if (!requireVerifiedAuth()) return false;
    const prj = projects.find((p) => p.id === projectId);
    if (!prj) return false;
    const parentEntity = prj.entity_id ? entities.find((e) => e.id === prj.entity_id) : undefined;
    const isLeader = isControllerOfProjectOrEntity(currentProfile, prj, parentEntity) || isAdmin;
    if (!isLeader) {
      pushToast('error', 'Only the Project Owner, Elected CEO, Entity Controller, or Admin can update investment terms.');
      return false;
    }
    const cleanPatch = {
      ...(patch.investment_goal_points !== undefined
        ? { investment_goal_points: patch.investment_goal_points }
        : {}),
      ...(patch.budget_doc_url !== undefined
        ? { budget_doc_url: sanitizeExternalLink(patch.budget_doc_url) }
        : {}),
      ...(patch.presentation_url !== undefined
        ? { presentation_url: sanitizeExternalLink(patch.presentation_url) }
        : {}),
      ...(patch.investment_status !== undefined
        ? { investment_status: patch.investment_status }
        : {}),
    };
    setLocalProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, ...cleanPatch } : p)));
    if (isLiveFirestore && firebaseUser && !SEED_IDS.projects.has(projectId)) {
      try {
        await updateDoc(doc(db, 'projects', projectId), {
          ...cleanPatch,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `projects/${projectId}`);
      }
    }
    pushToast('success', `Investment settings updated for ${prj.name}.`);
    return true;
  };

  const submitProjectInvestmentReport: AliradaContextValue['submitProjectInvestmentReport'] = async ({
    project,
    title,
    summary_text,
    links,
    period_cost_points,
    period_income_points,
  }) => {
    if (!requireVerifiedAuth()) return false;
    const parentEntity = project.entity_id
      ? entities.find((e) => e.id === project.entity_id)
      : undefined;
    const isLeader = isControllerOfProjectOrEntity(currentProfile, project, parentEntity) || isAdmin;
    if (!isLeader) {
      pushToast('error', 'Only the Project Owner, Elected CEO, or Entity Controller can publish shareholder reports.');
      return false;
    }
    const cleanLinks = links
      .map((l) => ({
        label: l.label.trim().slice(0, 100) || 'Report Link',
        url: sanitizeExternalLink(l.url) || '',
      }))
      .filter((l) => l.url.length > 0);
    const existingReports = projectReports.filter((r) => r.project_id === project.id);
    const prevCost = existingReports.reduce((acc, r) => acc + r.period_cost_points, 0);
    const prevIncome = existingReports.reduce((acc, r) => acc + r.period_income_points, 0);
    const totalAccCost = Number((prevCost + period_cost_points).toFixed(2));
    const totalAccIncome = Number((prevIncome + period_income_points).toFixed(2));
    const id = makeId('prj_rep');
    const reportCode = `INV-RPT-${String(projectReports.length + 105)}`;
    const report: ProjectInvestmentReport = {
      id,
      report_code: reportCode,
      project_id: project.id,
      project_code: project.project_code,
      author_uid: currentProfile.universal_id,
      author_auth_uid: firebaseUser?.uid || currentProfile.uid,
      title: title.trim().slice(0, 160),
      summary_text: summary_text.trim().slice(0, 2000),
      links: cleanLinks,
      period_cost_points: Number(period_cost_points),
      period_income_points: Number(period_income_points),
      total_accumulated_cost: totalAccCost,
      total_accumulated_income: totalAccIncome,
      created_at: new Date().toISOString(),
    };
    setLocalProjectReports((prev) => [...prev, report]);

    // Notify every active shareholder of the project
    const activeShareholders = investments.filter(
      (i) => (i.project_id === project.id || i.listing_id === project.id) && i.status === 'Active'
    );
    const uniqueShareholders = new Map<string, string>();
    activeShareholders.forEach((inv) => {
      if (!uniqueShareholders.has(inv.investor_uid)) {
        uniqueShareholders.set(inv.investor_uid, inv.investor_auth_uid);
      }
    });

    const shareholderNotifications: PlatformNotification[] = [];
    uniqueShareholders.forEach((authUid, investorUid) => {
      shareholderNotifications.push({
        id: makeId('notif'),
        actor_uid: currentProfile.universal_id,
        target_uid: investorUid,
        target_auth_uid: authUid,
        title: `Shareholder Report · ${project.project_code}`,
        message: `${reportCode}: "${report.title}" · Cost +${report.period_cost_points} KRM (Total ${totalAccCost}) · Income +${report.period_income_points} KRM (Total ${totalAccIncome})`,
        is_admin_alert: false,
        read: false,
        created_at: new Date().toISOString(),
      });
    });
    if (shareholderNotifications.length > 0) {
      setLocalNotifications((prev) => [...shareholderNotifications, ...prev]);
    }

    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'project_investment_reports', id), {
          report_code: report.report_code,
          project_id: report.project_id,
          project_code: report.project_code,
          author_uid: report.author_uid,
          author_auth_uid: firebaseUser.uid,
          title: report.title,
          summary_text: report.summary_text,
          links: report.links,
          period_cost_points: report.period_cost_points,
          period_income_points: report.period_income_points,
          total_accumulated_cost: report.total_accumulated_cost,
          total_accumulated_income: report.total_accumulated_income,
          createdAt: serverTimestamp(),
        });
        for (const n of shareholderNotifications) {
          if (n.target_auth_uid) {
            await setDoc(doc(db, 'notifications', n.id), {
              actor_uid: n.actor_uid,
              target_uid: n.target_uid,
              target_auth_uid: n.target_auth_uid,
              title: n.title,
              message: n.message.slice(0, 500),
              is_admin_alert: false,
              read: false,
              createdAt: serverTimestamp(),
            }).catch(() => {});
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `project_investment_reports/${id}`);
      }
    }

    pushToast(
      'success',
      `Shareholder report ${reportCode} published & ${uniqueShareholders.size} shareholder(s) notified.`
    );
    return true;
  };

  // Projects & Employment
  const createProject: AliradaContextValue['createProject'] = async (payload) => {
    if (!requireVerifiedAuth()) return false;
    const parentEntity = entities.find((e) => e.id === payload.entity_id);
    if (!parentEntity) {
      pushToast(
        'error',
        'Projects require a registered Cooperative Entity (Family, Organization, or Governmental). Create an Entity in Governance first.'
      );
      return false;
    }
    if (!isAdmin && !isControllerOfProjectOrEntity(currentProfile, undefined, parentEntity)) {
      pushToast(
        'error',
        `You must be the CEO, Founder, or Delegate of ${parentEntity.name} (${parentEntity.entity_code}) to launch a Project under it.`
      );
      return false;
    }
    if (isLiveFirestore && SEED_IDS.entities.has(parentEntity.id) && !isAdmin) {
      pushToast(
        'error',
        'Cannot attach a live Project to a demo seed entity. Please register your own Cooperative Entity in Governance first.'
      );
      return false;
    }
    const id = makeId('prj');
    const goalPts = payload.investment_goal_points || 0;
    const districtVal = payload.district?.trim() || parentEntity.district || '';
    const cityVal = payload.city?.trim() || parentEntity.city || '';
    const countryVal = payload.country?.trim() || parentEntity.country || '';
    const composedLocation =
      payload.location?.trim() || [districtVal, cityVal, countryVal].filter(Boolean).join(', ');
    const ctrlUids = Array.from(
      new Set([
        ...(parentEntity.controlling_uids || []),
        parentEntity.founder_uid,
        parentEntity.ceo_uid,
        currentProfile.universal_id,
      ])
    ).filter(Boolean);
    const ctrlAuthUids = Array.from(
      new Set([
        ...(parentEntity.controlling_auth_uids || []),
        parentEntity.founder_auth_uid,
        parentEntity.ceo_auth_uid,
        firebaseUser?.uid || currentProfile.uid,
      ])
    ).filter(Boolean);

    const prj: Project = {
      id,
      project_code: `PRJ-${new Date().getFullYear()}-${String(projects.length + 12)}`,
      entity_id: parentEntity.id,
      entity_code: parentEntity.entity_code,
      owner_uid: currentProfile.universal_id,
      owner_auth_uid: firebaseUser?.uid || currentProfile.uid,
      founder_uid: parentEntity.founder_uid,
      founder_auth_uid: parentEntity.founder_auth_uid,
      elected_ceo_uid: parentEntity.ceo_uid,
      elected_ceo_auth_uid: parentEntity.ceo_auth_uid,
      controlling_uids: ctrlUids,
      controlling_auth_uids: ctrlAuthUids,
      name: payload.name.trim(),
      category: payload.category,
      project_type: payload.project_type?.trim() || '',
      description: payload.description.trim(),
      visibility: payload.visibility,
      district: districtVal,
      city: cityVal,
      country: countryVal,
      location: composedLocation,
      google_map_link: sanitizeExternalLink(payload.google_map_link),
      contact_info: payload.contact_info?.trim() || '',
      image_urls: ['/src/assets/images/listing_civic_academy_1795619024414.jpg'],
      evidence_link: parentEntity.evidence_link || '',
      entity_type: parentEntity.entity_type,
      investment_goal_points: goalPts > 0 ? goalPts : undefined,
      budget_doc_url: sanitizeExternalLink(payload.budget_doc_url),
      presentation_url: sanitizeExternalLink(payload.presentation_url),
      investment_status: goalPts > 0 ? 'Open' : undefined,
      delegates: [],
      members: Array.from(new Set([currentProfile.universal_id, parentEntity.ceo_uid])),
      join_requests: [],
      obligation_status: 'None',
      created_at: new Date().toISOString(),
    };
    setLocalProjects((prev) => [prj, ...prev]);

    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'projects', id), {
          project_code: prj.project_code,
          entity_id: parentEntity.id,
          entity_code: parentEntity.entity_code,
          owner_uid: prj.owner_uid,
          owner_auth_uid: firebaseUser.uid,
          founder_uid: prj.founder_uid || prj.owner_uid,
          founder_auth_uid: prj.founder_auth_uid || firebaseUser.uid,
          elected_ceo_uid: prj.elected_ceo_uid,
          elected_ceo_auth_uid: prj.elected_ceo_auth_uid || firebaseUser.uid,
          controlling_uids: ctrlUids,
          controlling_auth_uids: ctrlAuthUids,
          name: prj.name,
          category: prj.category,
          project_type: prj.project_type || '',
          description: prj.description,
          visibility: prj.visibility,
          district: prj.district || '',
          city: prj.city || '',
          country: prj.country || '',
          location: prj.location || '',
          google_map_link: prj.google_map_link || '',
          contact_info: prj.contact_info || '',
          image_urls: prj.image_urls,
          evidence_link: prj.evidence_link || '',
          entity_type: parentEntity.entity_type,
          investment_goal_points: goalPts > 0 ? goalPts : 0,
          budget_doc_url: prj.budget_doc_url || '',
          presentation_url: prj.presentation_url || '',
          investment_status: 'Open',
          delegates: [],
          members: prj.members,
          join_requests: [],
          obligation_status: 'None',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        setLocalProjects((prev) => prev.filter((p) => p.id !== id));
        handleFirestoreError(err, OperationType.CREATE, `projects/${id}`);
        return false;
      }
    }
    pushToast('success', `Project "${prj.name}" created under ${parentEntity.name} (${parentEntity.entity_type}).`);
    return true;
  };

  const updateProject: AliradaContextValue['updateProject'] = async (projectId, patch) => {
    if (!requireVerifiedAuth()) return false;
    const prj = projects.find((p) => p.id === projectId);
    if (!prj) return false;
    const parentEntity = prj.entity_id ? entities.find((e) => e.id === prj.entity_id) : undefined;
    if (!isAdmin && !isCeoOrOwnerOfProjectOrEntity(currentProfile, prj, parentEntity)) {
      pushToast(
        'error',
        'Only the Project Owner, Founder, Elected CEO, Parent Entity CEO/Owner, or Admin can edit this Project.'
      );
      return false;
    }

    const cleanPatch: Partial<Project> = {};

    if (patch.name !== undefined) {
      const cleanName = patch.name.trim().slice(0, 160);
      if (!cleanName) {
        pushToast('error', 'Project name is required.');
        return false;
      }
      cleanPatch.name = cleanName;
    }

    if (patch.category !== undefined) {
      const cleanCat = patch.category.trim().slice(0, 100);
      if (!cleanCat) {
        pushToast('error', 'Project category is required.');
        return false;
      }
      cleanPatch.category = cleanCat;
    }

    if (patch.project_type !== undefined) {
      cleanPatch.project_type = patch.project_type.trim().slice(0, 100);
    }

    if (patch.description !== undefined) {
      const cleanDesc = patch.description.trim().slice(0, 2000);
      if (!cleanDesc) {
        pushToast('error', 'Project description is required.');
        return false;
      }
      cleanPatch.description = cleanDesc;
    }

    if (patch.visibility !== undefined) {
      cleanPatch.visibility = patch.visibility;
    }

    if (patch.district !== undefined) {
      cleanPatch.district = patch.district.trim().slice(0, 100);
    }
    if (patch.city !== undefined) {
      cleanPatch.city = patch.city.trim().slice(0, 100);
    }
    if (patch.country !== undefined) {
      cleanPatch.country = patch.country.trim().slice(0, 100);
    }
    if (patch.location !== undefined) {
      const nextDistrict = cleanPatch.district ?? prj.district ?? '';
      const nextCity = cleanPatch.city ?? prj.city ?? '';
      const nextCountry = cleanPatch.country ?? prj.country ?? '';
      cleanPatch.location =
        patch.location.trim().slice(0, 160) ||
        [nextDistrict, nextCity, nextCountry].filter(Boolean).join(', ').slice(0, 160);
    } else if (
      patch.district !== undefined ||
      patch.city !== undefined ||
      patch.country !== undefined
    ) {
      const nextDistrict = cleanPatch.district ?? prj.district ?? '';
      const nextCity = cleanPatch.city ?? prj.city ?? '';
      const nextCountry = cleanPatch.country ?? prj.country ?? '';
      if (!prj.location || prj.location === [prj.district, prj.city, prj.country].filter(Boolean).join(', ')) {
        cleanPatch.location = [nextDistrict, nextCity, nextCountry].filter(Boolean).join(', ').slice(0, 160);
      }
    }

    if (patch.contact_info !== undefined) {
      cleanPatch.contact_info = patch.contact_info.trim().slice(0, 200);
    }

    const validateOptUrl = (raw: string | undefined, label: string): string | null => {
      if (raw === undefined) return null;
      const trimmed = raw.trim();
      if (!trimmed) return '';
      const sanitized = sanitizeExternalLink(trimmed);
      if (!sanitized || sanitized.length > 512) {
        pushToast('error', `${label} must be a valid http(s):// link (max 512 chars).`);
        return null;
      }
      return sanitized;
    };

    if (patch.google_map_link !== undefined) {
      const val = validateOptUrl(patch.google_map_link, 'Google Maps link');
      if (val === null) return false;
      cleanPatch.google_map_link = val;
    }
    if (patch.video_url !== undefined) {
      const val = validateOptUrl(patch.video_url, 'Video URL');
      if (val === null) return false;
      cleanPatch.video_url = val;
    }
    if (patch.evidence_link !== undefined) {
      const val = validateOptUrl(patch.evidence_link, 'Evidence link');
      if (val === null) return false;
      cleanPatch.evidence_link = val;
    }
    if (patch.budget_doc_url !== undefined) {
      const val = validateOptUrl(patch.budget_doc_url, 'Budget document URL');
      if (val === null) return false;
      cleanPatch.budget_doc_url = val;
    }
    if (patch.presentation_url !== undefined) {
      const val = validateOptUrl(patch.presentation_url, 'Presentation URL');
      if (val === null) return false;
      cleanPatch.presentation_url = val;
    }

    if (patch.investment_goal_points !== undefined) {
      cleanPatch.investment_goal_points = Math.max(0, Number(patch.investment_goal_points) || 0);
    }
    if (patch.investment_status !== undefined) {
      cleanPatch.investment_status = patch.investment_status;
    }

    if (patch.entity_id !== undefined && patch.entity_id !== prj.entity_id) {
      const targetEntity = entities.find((e) => e.id === patch.entity_id);
      if (!targetEntity) {
        pushToast('error', 'Selected Parent Cooperative Entity was not found.');
        return false;
      }
      if (!isAdmin && !isCeoOrOwnerOfProjectOrEntity(currentProfile, undefined, targetEntity)) {
        pushToast(
          'error',
          `You must be the CEO or Founder/Owner of ${targetEntity.name} (${targetEntity.entity_code}) to assign this Project to it.`
        );
        return false;
      }
      if (isLiveFirestore && SEED_IDS.entities.has(targetEntity.id) && !isAdmin) {
        pushToast('error', 'Cannot attach a live Project to a demo seed entity.');
        return false;
      }
      cleanPatch.entity_id = targetEntity.id;
      cleanPatch.entity_code = targetEntity.entity_code;
      cleanPatch.entity_type = targetEntity.entity_type;
      cleanPatch.founder_uid = targetEntity.founder_uid;
      cleanPatch.founder_auth_uid = targetEntity.founder_auth_uid;
      cleanPatch.elected_ceo_uid = targetEntity.ceo_uid;
      cleanPatch.elected_ceo_auth_uid = targetEntity.ceo_auth_uid;
      cleanPatch.controlling_uids = Array.from(
        new Set([
          ...(targetEntity.controlling_uids || []),
          targetEntity.founder_uid,
          targetEntity.ceo_uid,
          prj.owner_uid,
        ])
      ).filter(Boolean);
      cleanPatch.controlling_auth_uids = Array.from(
        new Set([
          ...(targetEntity.controlling_auth_uids || []),
          targetEntity.founder_auth_uid,
          targetEntity.ceo_auth_uid,
          prj.owner_auth_uid,
        ])
      ).filter(Boolean);
      if (patch.evidence_link === undefined && !prj.evidence_link && targetEntity.evidence_link) {
        cleanPatch.evidence_link = targetEntity.evidence_link;
      }
    }

    setLocalProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, ...cleanPatch } : p)));

    if (isLiveFirestore && firebaseUser && !SEED_IDS.projects.has(projectId)) {
      try {
        const firestorePatch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        (
          [
            'entity_id',
            'entity_code',
            'entity_type',
            'founder_uid',
            'founder_auth_uid',
            'elected_ceo_uid',
            'elected_ceo_auth_uid',
            'controlling_uids',
            'controlling_auth_uids',
            'name',
            'category',
            'project_type',
            'description',
            'visibility',
            'district',
            'city',
            'country',
            'location',
            'google_map_link',
            'contact_info',
            'video_url',
            'evidence_link',
            'investment_goal_points',
            'budget_doc_url',
            'presentation_url',
            'investment_status',
          ] as const
        ).forEach((k) => {
          if (cleanPatch[k] !== undefined) firestorePatch[k] = cleanPatch[k];
        });
        await updateDoc(doc(db, 'projects', projectId), firestorePatch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `projects/${projectId}`);
        return false;
      }
    }

    pushToast('success', `Project "${cleanPatch.name || prj.name}" updated.`);
    return true;
  };

  const joinOrRequestProject: AliradaContextValue['joinOrRequestProject'] = async (project) => {
    if (!requireVerifiedAuth()) return false;
    const myUid = currentProfile.universal_id;
    if (project.members.includes(myUid)) {
      pushToast('warning', 'You are already a member of this project.');
      return false;
    }
    const isPublic = project.visibility === 'Public';
    const nextMembers = isPublic ? [...project.members, myUid] : project.members;
    const nextRequests = isPublic
      ? project.join_requests
      : Array.from(new Set([...project.join_requests, myUid]));

    setLocalProjects((prev) =>
      prev.map((p) =>
        p.id === project.id ? { ...p, members: nextMembers, join_requests: nextRequests } : p
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.projects.has(project.id)) {
      try {
        await updateDoc(doc(db, 'projects', project.id), {
          members: nextMembers,
          join_requests: nextRequests,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `projects/${project.id}`);
      }
    }
    pushToast(
      'success',
      isPublic ? `Joined project "${project.name}".` : `Join request sent to "${project.name}".`
    );
    return true;
  };

  const approveProjectMember: AliradaContextValue['approveProjectMember'] = async (
    projectId,
    applicantUid
  ) => {
    if (!requireVerifiedAuth()) return;
    const prj = projects.find((p) => p.id === projectId);
    if (!prj) return;
    const nextMembers = Array.from(new Set([...prj.members, applicantUid]));
    const nextRequests = prj.join_requests.filter((u) => u !== applicantUid);
    setLocalProjects((prev) =>
      prev.map((p) =>
        p.id === projectId ? { ...p, members: nextMembers, join_requests: nextRequests } : p
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.projects.has(projectId)) {
      try {
        await updateDoc(doc(db, 'projects', projectId), {
          members: nextMembers,
          join_requests: nextRequests,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `projects/${projectId}`);
      }
    }
    pushToast('success', `${applicantUid} approved as project member.`);
  };

  const addHierarchyItem: AliradaContextValue['addHierarchyItem'] = async (payload) => {
    if (!requireVerifiedAuth()) return false;
    const id = makeId('tsk');
    const item: ProjectHierarchyItem = {
      id,
      task_code: `TSK-${String(hierarchyItems.length + 103)}`,
      project_id: payload.project_id,
      creator_auth_uid: firebaseUser?.uid || currentProfile.uid,
      function_name: payload.function_name.trim(),
      step_title: payload.step_title?.trim() || undefined,
      fix_title: payload.fix_title?.trim() || undefined,
      description: payload.description?.trim() || '',
      estimated_cost: payload.estimated_cost || 0,
      doc_url: sanitizeExternalLink(payload.doc_url),
      video_url: sanitizeExternalLink(payload.video_url),
      image_url: sanitizeExternalLink(payload.image_url),
      resource_links: [],
      votes: { [currentProfile.universal_id]: 'Agree' },
      approval_status: 'Pending',
      assigned_uids: [],
      execution_status: 'Open',
      execution_reports: [],
      obligation_status: 'None',
      created_at: new Date().toISOString(),
    };
    setLocalHierarchy((prev) => [...prev, item]);
    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'project_hierarchy_items', id), {
          task_code: item.task_code,
          project_id: item.project_id,
          creator_auth_uid: firebaseUser.uid,
          function_name: item.function_name,
          step_title: item.step_title || '',
          fix_title: item.fix_title || '',
          description: item.description || '',
          estimated_cost: item.estimated_cost || 0,
          doc_url: item.doc_url || '',
          video_url: item.video_url || '',
          image_url: item.image_url || '',
          resource_links: [],
          votes: item.votes,
          approval_status: 'Pending',
          assigned_uids: [],
          execution_status: 'Open',
          execution_reports: [],
          obligation_status: 'None',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `project_hierarchy_items/${id}`);
      }
    }
    pushToast('success', `Added ${item.fix_title || item.step_title || item.function_name}.`);
    return true;
  };

  const voteHierarchyItem: AliradaContextValue['voteHierarchyItem'] = async (itemId, vote) => {
    if (!requireVerifiedAuth()) return;
    const item = hierarchyItems.find((i) => i.id === itemId);
    if (!item) return;
    const nextVotes: Record<string, 'Agree' | 'Disagree'> = {
      ...item.votes,
      [currentProfile.universal_id]: vote,
    };
    const agrees = Object.values(nextVotes).filter((v) => v === 'Agree').length;
    const disagrees = Object.values(nextVotes).filter((v) => v === 'Disagree').length;
    const nextStatus: ProjectHierarchyItem['approval_status'] =
      agrees >= 2 && agrees > disagrees
        ? 'Approved'
        : disagrees > agrees && disagrees >= 2
          ? 'Rejected'
          : 'Pending';

    setLocalHierarchy((prev) =>
      prev.map((i) =>
        i.id === itemId
          ? { ...i, votes: nextVotes, approval_status: nextStatus, obligation_status: 'HasObligations' }
          : i
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.hierarchy.has(itemId)) {
      try {
        await updateDoc(doc(db, 'project_hierarchy_items', itemId), {
          votes: nextVotes,
          approval_status: nextStatus,
          obligation_status: 'HasObligations',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `project_hierarchy_items/${itemId}`);
      }
    }
    pushToast('success', `Recorded "${vote}" vote (${nextStatus}).`);
  };

  const assignHierarchyUids: AliradaContextValue['assignHierarchyUids'] = async (itemId, uids) => {
    if (!requireVerifiedAuth()) return;
    const targetItem = hierarchyItems.find((i) => i.id === itemId);
    const nextExecStatus =
      targetItem && uids.length > 0 && targetItem.execution_status === 'Open'
        ? 'In Progress'
        : targetItem?.execution_status || 'Open';
    setLocalHierarchy((prev) =>
      prev.map((i) =>
        i.id === itemId
          ? {
              ...i,
              assigned_uids: uids,
              execution_status: uids.length > 0 && i.execution_status === 'Open' ? 'In Progress' : i.execution_status,
              obligation_status: 'HasObligations',
            }
          : i
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.hierarchy.has(itemId)) {
      try {
        await updateDoc(doc(db, 'project_hierarchy_items', itemId), {
          assigned_uids: uids,
          execution_status: nextExecStatus,
          obligation_status: 'HasObligations',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `project_hierarchy_items/${itemId}`);
      }
    }
    pushToast('success', 'Task assignees updated.');
  };

  const submitExecutionReport: AliradaContextValue['submitExecutionReport'] = async (
    item,
    project,
    hoursSpent,
    hardshipRating,
    summary
  ) => {
    if (!requireVerifiedAuth()) return false;
    const contextStr = [
      project.name,
      item.function_name,
      item.step_title,
      item.fix_title,
    ]
      .filter(Boolean)
      .join(' > ');

    const parentEntity = project.entity_id
      ? entities.find((e) => e.id === project.entity_id)
      : undefined;
    const isController = isControllerOfProjectOrEntity(currentProfile, project, parentEntity);

    // Non-controlling contributor logs verified service against project owner (never self-minted).
    if (!isController) {
      if (
        isSameAccount(
          project.owner_auth_uid,
          project.owner_uid,
          currentProfile.uid,
          currentProfile.universal_id
        )
      ) {
        pushToast('error', 'Self-service logging on your own project is prohibited.');
        return false;
      }
      const ok = await logService({
        recipient_uid: project.owner_uid,
        service_type: item.fix_title || item.step_title || item.function_name,
        hours: hoursSpent,
        hardship: hardshipRating,
        logged_date: todayIso(),
        project_context: contextStr,
        notes: summary,
      });
      if (!ok) return false;
    }

    const reportEntry = {
      id: makeId('rep'),
      worker_uid: currentProfile.universal_id,
      hours_spent: hoursSpent,
      hardship_rating: hardshipRating,
      summary,
      logged_at: new Date().toISOString(),
    };

    const nextReports = [...item.execution_reports, reportEntry];
    setLocalHierarchy((prev) =>
      prev.map((i) =>
        i.id === item.id
          ? {
              ...i,
              hours_spent: (i.hours_spent || 0) + hoursSpent,
              hardship_rating: hardshipRating,
              execution_status: 'Executed',
              execution_reports: nextReports,
              obligation_status: 'HasObligations',
            }
          : i
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.hierarchy.has(item.id)) {
      try {
        await updateDoc(doc(db, 'project_hierarchy_items', item.id), {
          hours_spent: (item.hours_spent || 0) + hoursSpent,
          hardship_rating: hardshipRating,
          execution_status: 'Executed',
          execution_reports: nextReports,
          obligation_status: 'HasObligations',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `project_hierarchy_items/${item.id}`);
      }
    }
    if (isController) {
      pushToast(
        'success',
        'Execution report recorded on project task. Entity controllers do not self-mint service points (earn through external Marketplace sales or serving distinct UIDs).'
      );
    }
    return true;
  };

  const createJobPosting: AliradaContextValue['createJobPosting'] = async (payload) => {
    if (!requireVerifiedAuth()) return false;
    const id = makeId('job');
    const job: EmploymentPosting = {
      id,
      job_code: `JOB-${new Date().getFullYear()}-${String(employmentPostings.length + 10)}`,
      project_id: payload.project_id,
      poster_uid: currentProfile.universal_id,
      poster_auth_uid: firebaseUser?.uid || currentProfile.uid,
      position_title: payload.position_title.trim(),
      qualifications: payload.qualifications.trim(),
      tasks_summary: payload.tasks_summary.trim(),
      required_course_ids: payload.required_course_ids,
      location: payload.location.trim(),
      status: 'Open',
      applicants: [],
      invites: [],
      obligation_status: 'None',
      created_at: new Date().toISOString(),
    };
    setLocalEmployment((prev) => [job, ...prev]);
    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'employment_postings', id), {
          job_code: job.job_code,
          project_id: job.project_id,
          poster_uid: job.poster_uid,
          poster_auth_uid: firebaseUser.uid,
          position_title: job.position_title,
          qualifications: job.qualifications || '',
          tasks_summary: job.tasks_summary || '',
          required_course_ids: job.required_course_ids,
          location: job.location || '',
          status: 'Open',
          applicants: [],
          invites: [],
          obligation_status: 'None',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `employment_postings/${id}`);
      }
    }
    pushToast('success', `Employment posting "${job.position_title}" published.`);
    return true;
  };

  const applyToJob: AliradaContextValue['applyToJob'] = async (jobId, contactNumber, cvLink) => {
    if (!requireVerifiedAuth()) return false;
    const job = employmentPostings.find((j) => j.id === jobId);
    if (!job) return false;
    const cleanCv = sanitizeExternalLink(cvLink);
    if (!cleanCv) {
      pushToast('error', 'Please enter a valid CV link (https://...).');
      return false;
    }
    const nextApplicants = [
      ...job.applicants.filter((a) => a.uid !== currentProfile.universal_id),
      {
        uid: currentProfile.universal_id,
        full_name: currentProfile.full_name,
        contact_number: contactNumber.trim(),
        cv_link: cleanCv,
        applied_at: new Date().toISOString(),
        status: 'Applied' as const,
      },
    ];
    setLocalEmployment((prev) =>
      prev.map((j) =>
        j.id === jobId ? { ...j, applicants: nextApplicants, obligation_status: 'HasObligations' } : j
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.jobs.has(jobId)) {
      try {
        await updateDoc(doc(db, 'employment_postings', jobId), {
          applicants: nextApplicants,
          obligation_status: 'HasObligations',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `employment_postings/${jobId}`);
      }
    }
    pushToast('success', `Application submitted for ${job.position_title}.`);
    return true;
  };

  const inviteToJob: AliradaContextValue['inviteToJob'] = async (jobId, targetUid) => {
    if (!requireVerifiedAuth()) return;
    const job = employmentPostings.find((j) => j.id === jobId);
    if (!job) return;
    const normalizedUid = targetUid.trim().toUpperCase();
    const nextInvites = [
      ...job.invites.filter((i) => i.uid !== normalizedUid),
      { uid: normalizedUid, invited_at: new Date().toISOString(), status: 'Invited' as const },
    ];
    setLocalEmployment((prev) =>
      prev.map((j) => (j.id === jobId ? { ...j, invites: nextInvites } : j))
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.jobs.has(jobId)) {
      try {
        await updateDoc(doc(db, 'employment_postings', jobId), {
          invites: nextInvites,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `employment_postings/${jobId}`);
      }
    }
    pushToast('success', `Invited ${normalizedUid} to ${job.position_title}.`);
  };

  const updateJobApplicantStatus: AliradaContextValue['updateJobApplicantStatus'] = async (
    jobId,
    applicantUid,
    status
  ) => {
    if (!requireVerifiedAuth()) return false;
    const job = employmentPostings.find((j) => j.id === jobId);
    if (!job) return false;
    const nextApplicants = job.applicants.map((a) =>
      a.uid === applicantUid ? { ...a, status } : a
    );
    const nextJobStatus = status === 'Accepted' ? 'Filled' : job.status;
    setLocalEmployment((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              applicants: nextApplicants,
              status: nextJobStatus,
              obligation_status: 'HasObligations',
            }
          : j
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.jobs.has(jobId)) {
      try {
        await updateDoc(doc(db, 'employment_postings', jobId), {
          applicants: nextApplicants,
          status: nextJobStatus,
          obligation_status: 'HasObligations',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `employment_postings/${jobId}`);
      }
    }
    if (status === 'Accepted') {
      const prj = projects.find((p) => p.id === job.project_id);
      if (prj && !prj.members.includes(applicantUid)) {
        const nextMembers = Array.from(new Set([...prj.members, applicantUid]));
        setLocalProjects((prev) =>
          prev.map((p) => (p.id === prj.id ? { ...p, members: nextMembers } : p))
        );
        if (isLiveFirestore && firebaseUser && !SEED_IDS.projects.has(prj.id)) {
          try {
            await updateDoc(doc(db, 'projects', prj.id), {
              members: nextMembers,
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `projects/${prj.id}`);
          }
        }
      }
    }
    pushToast('success', `Applicant ${applicantUid} marked ${status}.`);
    return true;
  };

  // Payments, Batches & Point Exchange
  const issueTransactionRef: AliradaContextValue['issueTransactionRef'] = async (payload) => {
    if (!requireVerifiedAuth()) return null;
    const refCode = `${payload.ref_type}-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const normalizedLinkedCode = (payload.linked_listing_code || '').trim().toUpperCase();
    const linkedListing =
      payload.ref_type === 'C2P' && normalizedLinkedCode
        ? listings.find((l) => l.listing_code.trim().toUpperCase() === normalizedLinkedCode)
        : undefined;
    const lockedAmount = Number(
      (linkedListing && payload.ref_type === 'C2P'
        ? linkedListing.price_points
        : Number(payload.points_amount)
      ).toFixed(2)
    );
    if (!Number.isFinite(lockedAmount) || lockedAmount <= 0) {
      pushToast('error', 'Reference points amount must be greater than zero.');
      return null;
    }
    if (payload.ref_type === 'P2P') {
      const boundaryViolation = checkRecurringObligationBoundary(
        currentProfile.universal_id,
        payload.payment_model,
        lockedAmount
      );
      if (boundaryViolation) {
        pushToast('error', boundaryViolation);
        return null;
      }
      const myBalance = currentMetrics.balance;
      const pendingP2pIssued = transactionRefs
        .filter(
          (r) =>
            r.ref_type === 'P2P' &&
            r.status === 'Pending' &&
            isSameAccount(
              r.issuer_auth_uid,
              r.issuer_uid,
              currentProfile.uid,
              currentProfile.universal_id
            )
        )
        .reduce((acc, r) => acc + r.points_amount, 0);
      if (myBalance - pendingP2pIssued - lockedAmount < systemConfig.negative_points_floor) {
        pushToast(
          'error',
          `P2P issue exceeds negative points floor (${systemConfig.negative_points_floor} KRM) considering pending P2P transfers.`
        );
        return null;
      }
    }
    const initialStatus: TransactionRef['status'] = payload.ref_type === 'C2P' ? 'Open' : 'Pending';
    const issuerAuthUid = firebaseUser?.uid || currentProfile.uid;

    const cleanTargetUid =
      payload.ref_type === 'P2P' && payload.counterparty_uid
        ? payload.counterparty_uid.trim().toUpperCase()
        : '';
    const targetProfile = cleanTargetUid
      ? profiles.find((p) => p.universal_id.toUpperCase() === cleanTargetUid)
      : undefined;
    if (
      cleanTargetUid &&
      isSameAccount(
        targetProfile?.uid,
        cleanTargetUid,
        currentProfile.uid,
        currentProfile.universal_id
      )
    ) {
      pushToast('error', 'Self-transfer prohibited: Target UID cannot match your own UID.');
      return null;
    }
    const participantAuthUids = Array.from(
      new Set([issuerAuthUid, ...(targetProfile?.uid ? [targetProfile.uid] : [])])
    );

    const refReceiptNumber = generateReceiptNumber('RCP');
    const record: TransactionRef = {
      id: refCode,
      ref_code: refCode,
      receipt_number: refReceiptNumber,
      ref_type: payload.ref_type,
      issuer_uid: currentProfile.universal_id,
      issuer_auth_uid: issuerAuthUid,
      ...(cleanTargetUid ? { counterparty_uid: cleanTargetUid } : {}),
      ...(targetProfile?.uid ? { counterparty_auth_uid: targetProfile.uid } : {}),
      participant_auth_uids: participantAuthUids,
      linked_listing_code: payload.linked_listing_code || '',
      widget_name: payload.widget_name || (linkedListing ? linkedListing.title : ''),
      points_amount: lockedAmount,
      payment_model: linkedListing ? linkedListing.payment_model : payload.payment_model,
      end_date: linkedListing?.end_date || payload.end_date || '',
      description: payload.description || '',
      trigger_type: payload.trigger_type,
      trigger_payload: sanitizeExternalLink(payload.trigger_payload) || payload.trigger_payload || '',
      status: initialStatus,
      is_deactivated: false,
      payments_count: 0,
      c2p_settlements: [],
      obligation_status: 'None',
      created_at: new Date().toISOString(),
    };
    setLocalRefs((prev) => [record, ...prev]);

    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'transaction_refs', refCode), {
          ref_code: record.ref_code,
          receipt_number: refReceiptNumber,
          ref_type: record.ref_type,
          issuer_uid: record.issuer_uid,
          issuer_auth_uid: firebaseUser.uid,
          ...(cleanTargetUid ? { counterparty_uid: cleanTargetUid } : {}),
          ...(targetProfile?.uid ? { counterparty_auth_uid: targetProfile.uid } : {}),
          participant_auth_uids: participantAuthUids,
          linked_listing_code: record.linked_listing_code || '',
          widget_name: record.widget_name || '',
          points_amount: record.points_amount,
          payment_model: record.payment_model,
          end_date: record.end_date || '',
          description: record.description || '',
          trigger_type: record.trigger_type,
          trigger_payload: record.trigger_payload || '',
          status: initialStatus,
          is_deactivated: false,
          payments_count: 0,
          c2p_settlements: [],
          obligation_status: 'None',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (cleanTargetUid && targetProfile?.uid) {
          const notifId = makeId('ntf');
          await setDoc(doc(db, 'notifications', notifId), {
            actor_uid: currentProfile.universal_id,
            target_uid: cleanTargetUid,
            target_auth_uid: targetProfile.uid,
            title: `Pending P2P Transfer (${refCode})`,
            message: `${currentProfile.universal_id} issued a ${lockedAmount} KRM P2P transfer (${refCode} · Receipt ${refReceiptNumber}) for your receiver confirmation.`,
            is_admin_alert: false,
            read: false,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `transaction_refs/${refCode}`);
      }
    }
    pushToast(
      'success',
      payload.ref_type === 'C2P'
        ? `Open C2P Reference ${refCode} (${lockedAmount} KRM · Receipt ${refReceiptNumber}) issued.`
        : cleanTargetUid
          ? `P2P Reference ${refCode} (${lockedAmount} KRM · Receipt ${refReceiptNumber}) issued to ${cleanTargetUid} awaiting receiver confirmation.`
          : `P2P Reference ${refCode} (${refReceiptNumber}) issued.`
    );
    return record;
  };

  const redeemTransactionRef: AliradaContextValue['redeemTransactionRef'] = async (
    refCode,
    quantity = 1,
    orderDetails
  ) => {
    if (!requireVerifiedAuth()) {
      return { ok: false, message: 'Please sign in with a verified email account first.' };
    }
    const code = refCode.trim().toUpperCase();
    let ref = transactionRefs.find((r) => r.ref_code === code);
    if (!ref && isLiveFirestore) {
      try {
        const snap = await getDoc(doc(db, 'transaction_refs', code));
        if (snap.exists()) {
          ref = { ...(snap.data() as TransactionRef), id: snap.id };
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `transaction_refs/${code}`);
      }
    }
    if (!ref) {
      return { ok: false, message: 'Reference code not found.' };
    }
    if (ref.status === 'Deactivated' || ref.status === 'Cancelled' || ref.is_deactivated) {
      return { ok: false, message: `Reference ${code} is ${ref.status} and closed for new payments.` };
    }
    if (ref.ref_type === 'P2P' && ref.status !== 'Pending') {
      return { ok: false, message: `P2P Reference ${code} is already ${ref.status}.` };
    }
    if (ref.ref_type === 'C2P' && ref.status !== 'Open' && ref.status !== 'Pending') {
      return { ok: false, message: `C2P Reference ${code} is ${ref.status}.` };
    }
    if (
      isSameAccount(
        ref.issuer_auth_uid,
        ref.issuer_uid,
        currentProfile.uid,
        currentProfile.universal_id
      )
    ) {
      return {
        ok: false,
        message: 'Self-confirmation prohibited: Only the receiving party can confirm/settle this reference.',
      };
    }
    if (
      ref.ref_type === 'P2P' &&
      ref.counterparty_uid &&
      ref.counterparty_uid.trim().length > 0 &&
      !isSameAccount(
        ref.counterparty_auth_uid,
        ref.counterparty_uid,
        currentProfile.uid,
        currentProfile.universal_id
      )
    ) {
      return {
        ok: false,
        message: `Receiver-only confirmation: P2P ${code} is designated exclusively for ${ref.counterparty_uid}.`,
      };
    }

    const normalizedLinkedCode = (ref.linked_listing_code || '').trim().toUpperCase();
    const linkedOrderListing = normalizedLinkedCode
      ? listings.find((l) => l.listing_code.trim().toUpperCase() === normalizedLinkedCode)
      : undefined;

    if (linkedOrderListing) {
      if (
        isSameAccount(
          linkedOrderListing.owner_auth_uid,
          linkedOrderListing.owner_uid,
          currentProfile.uid,
          currentProfile.universal_id
        )
      ) {
        return {
          ok: false,
          message: 'Self-order prohibited: You cannot redeem a C2P checkout linked to your own listing.',
        };
      }
      const lPrj = linkedOrderListing.linked_project_id
        ? projects.find((p) => p.id === linkedOrderListing.linked_project_id)
        : undefined;
      const lEnt = linkedOrderListing.linked_entity_id
        ? entities.find((e) => e.id === linkedOrderListing.linked_entity_id)
        : lPrj?.entity_id
          ? entities.find((e) => e.id === lPrj.entity_id)
          : undefined;
      if (isControllerOfProjectOrEntity(currentProfile, lPrj, lEnt)) {
        return {
          ok: false,
          message: 'Entity payout rule: A CEO, Owner, Founder, or controlling UID cannot order their own Entity/Project listing.',
        };
      }
      if (getEffectiveListingAvailability(linkedOrderListing) === 'Deactivated') {
        return {
          ok: false,
          message: `Listing ${linkedOrderListing.listing_code} is deactivated and cannot accept new orders.`,
        };
      }
    }

    const cleanQty = Math.max(1, Math.round(quantity || 1));
    const unitPoints = linkedOrderListing ? linkedOrderListing.price_points : ref.points_amount;
    const settledPoints = Number((unitPoints * cleanQty).toFixed(2));
    if (ref.ref_type === 'C2P' && !linkedOrderListing) {
      const c2pBoundaryMsg = checkRecurringObligationBoundary(
        currentProfile.universal_id,
        ref.payment_model,
        settledPoints
      );
      if (c2pBoundaryMsg) {
        return { ok: false, message: c2pBoundaryMsg };
      }
    }
    const myBalance = currentMetrics.balance;

    if (ref.ref_type === 'C2P' && myBalance - settledPoints < systemConfig.negative_points_floor) {
      return {
        ok: false,
        message: `Payment exceeds negative balance floor (${systemConfig.negative_points_floor} KRM).`,
      };
    }
    if (ref.ref_type === 'P2P') {
      const issuerProf = profiles.find((p) =>
        isSameAccount(p.uid, p.universal_id, ref!.issuer_auth_uid, ref!.issuer_uid)
      );
      const issuerMetrics =
        (issuerProf?.uid ? authMetricsMap[issuerProf.uid] : undefined) ?? metricsMap[ref.issuer_uid];
      if (
        issuerMetrics &&
        issuerMetrics.balance - settledPoints < systemConfig.negative_points_floor
      ) {
        return {
          ok: false,
          message: `Issuer ${ref.issuer_uid} lacks Karam headroom below the ${systemConfig.negative_points_floor} KRM floor.`,
        };
      }
    }

    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://alirada.com';
    const payLink = `${origin}/?pay_ref=${encodeURIComponent(code)}`;

    const cleanExtOrderId = orderDetails?.external_order_id?.trim() || '';
    const cleanReturnUrl = sanitizeExternalLink(orderDetails?.return_url) || '';
    const composedNotes = [
      orderDetails?.notes?.trim(),
      cleanExtOrderId ? `External Ref: ${cleanExtOrderId}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    // Create linked Order whenever C2P is connected to a Marketplace Listing
    let createdOrder: Order | null = null;
    if (
      linkedOrderListing &&
      !isSameAccount(
        linkedOrderListing.owner_auth_uid,
        linkedOrderListing.owner_uid,
        currentProfile.uid,
        currentProfile.universal_id
      )
    ) {
      createdOrder = await placeOrder({
        listing: linkedOrderListing,
        quantity: cleanQty,
        google_map_link: orderDetails?.google_map_link,
        notes: composedNotes || `Settled via C2P reference ${code}`,
        c2p_ref_code: code,
        c2p_payment_link: payLink,
        trigger_type: ref.trigger_type,
        trigger_payload: ref.trigger_payload,
      });
      if (!createdOrder) {
        return {
          ok: false,
          message: 'Could not create linked Marketplace order for this C2P payment.',
        };
      }
    }

    const confirmedAt = new Date().toISOString();
    const payerAuthUid = firebaseUser?.uid || currentProfile.uid;
    const settlementReceipt =
      createdOrder?.receipt_number ||
      (ref.ref_type === 'P2P' ? ref.receipt_number : undefined) ||
      generateReceiptNumber('RCP');
    const nextParticipants = Array.from(
      new Set([...(ref.participant_auth_uids || [ref.issuer_auth_uid]), payerAuthUid])
    );

    const newSettlement: C2PSettlementRecord = {
      receipt_number: settlementReceipt,
      payer_uid: currentProfile.universal_id,
      payer_auth_uid: payerAuthUid,
      payer_email: currentProfile.email || '',
      points_amount: settledPoints,
      order_id: createdOrder?.id || '',
      order_number: createdOrder?.order_number || '',
      paid_at: confirmedAt,
    };

    const nextSettlements = [...(ref.c2p_settlements || []), newSettlement];
    const nextStatus: TransactionRef['status'] = ref.ref_type === 'C2P' ? 'Open' : 'Confirmed';
    const nextPaymentsCount = (ref.payments_count || 0) + 1;

    const nextObligation: 'None' | 'HasObligations' =
      ref.ref_type === 'C2P' && createdOrder ? 'HasObligations' : 'None';

    setLocalRefs((prev) =>
      prev.map((r) =>
        r.ref_code === code
          ? {
              ...r,
              counterparty_uid: currentProfile.universal_id,
              counterparty_auth_uid: payerAuthUid,
              participant_auth_uids: nextParticipants,
              linked_order_id: createdOrder?.id || r.linked_order_id,
              payer_email: currentProfile.email || '',
              status: nextStatus,
              payments_count: nextPaymentsCount,
              last_paid_by_uid: currentProfile.universal_id,
              c2p_settlements: nextSettlements,
              confirmed_at: confirmedAt,
              obligation_status: nextObligation,
            }
          : r
      )
    );
    saveSeedRefOverride(code, {
      counterparty_uid: currentProfile.universal_id,
      counterparty_auth_uid: payerAuthUid,
      participant_auth_uids: nextParticipants,
      linked_order_id: createdOrder?.id || ref.linked_order_id,
      payer_email: currentProfile.email || '',
      status: nextStatus,
      payments_count: nextPaymentsCount,
      last_paid_by_uid: currentProfile.universal_id,
      c2p_settlements: nextSettlements,
      confirmed_at: confirmedAt,
      obligation_status: nextObligation,
    });

    if (isLiveFirestore && firebaseUser && !SEED_IDS.refs.has(code)) {
      try {
        await updateDoc(doc(db, 'transaction_refs', code), {
          counterparty_uid: currentProfile.universal_id,
          counterparty_auth_uid: firebaseUser.uid,
          participant_auth_uids: nextParticipants,
          linked_order_id: createdOrder?.id || ref.linked_order_id || '',
          payer_email: currentProfile.email || firebaseUser.email || '',
          status: nextStatus,
          payments_count: nextPaymentsCount,
          last_paid_by_uid: currentProfile.universal_id,
          c2p_settlements: nextSettlements,
          confirmed_at: confirmedAt,
          obligation_status: nextObligation,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `transaction_refs/${code}`);
      }
    }

    // Execute post-payment website / embed API triggers safely
    const payerBalanceAfter =
      ref.ref_type === 'C2P'
        ? Number((myBalance - settledPoints).toFixed(2))
        : Number((myBalance + settledPoints).toFixed(2));
    const baseTriggerPayload = {
      ref_code: code,
      receipt_number: settlementReceipt,
      ref_type: ref.ref_type,
      points_amount: settledPoints,
      unit_points: unitPoints,
      quantity: cleanQty,
      payer_balance_after: payerBalanceAfter,
      issuer_uid: ref.issuer_uid,
      payer_uid: currentProfile.universal_id,
      listing_code: ref.linked_listing_code || '',
      order_id: createdOrder?.id || '',
      order_number: createdOrder?.order_number || '',
      external_order_id: cleanExtOrderId,
      return_url: cleanReturnUrl,
      trigger_type: ref.trigger_type,
      trigger_payload: ref.trigger_payload || '',
      paid_at: confirmedAt,
    };

    if (typeof window !== 'undefined') {
      const dispatchTargets: Window[] = [window];
      if (window.parent && window.parent !== window) dispatchTargets.push(window.parent);
      if (window.opener && window.opener !== window) dispatchTargets.push(window.opener);

      for (const target of dispatchTargets) {
        try {
          target.postMessage({ type: 'ALIRADA_C2P_PAID', ...baseTriggerPayload }, '*');
          target.postMessage(
            { type: 'ALIRADA_C2P_PAYMENT_CONFIRMED', ...baseTriggerPayload },
            '*'
          );
        } catch {
          // non-fatal postMessage error
        }
      }
      if (ref.trigger_type === 'Webhook/Notification' && ref.trigger_payload) {
        const cleanHook = sanitizeExternalLink(ref.trigger_payload);
        if (cleanHook) {
          fetch(cleanHook, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ type: 'ALIRADA_C2P_PAID', ...baseTriggerPayload }),
          }).catch(() => {});
        }
      }
    }

    pushToast(
      'success',
      createdOrder
        ? `Paid ${settledPoints} KRM via ${code} · Order ${createdOrder.order_number} · Receipt ${settlementReceipt}.`
        : `Reference ${code} settled (${settledPoints} KRM · Receipt ${settlementReceipt}).`
    );
    return {
      ok: true,
      ref: {
        ...ref,
        status: nextStatus,
        payments_count: nextPaymentsCount,
        c2p_settlements: nextSettlements,
      },
      order: createdOrder || undefined,
      settledPoints,
      receiptNumber: settlementReceipt,
      externalOrderId: cleanExtOrderId || undefined,
      triggerExecuted:
        ref.trigger_type !== 'None' || cleanReturnUrl
          ? {
              type: ref.trigger_type,
              payload: ref.trigger_payload,
              returnUrl: cleanReturnUrl || undefined,
            }
          : undefined,
      message: createdOrder
        ? `Confirmed ${settledPoints} KRM · Order ${createdOrder.order_number} · Receipt ${settlementReceipt}.`
        : `Confirmed ${settledPoints} KRM via ${code} · Receipt ${settlementReceipt}.`,
    };
  };

  const deactivateTransactionRef: AliradaContextValue['deactivateTransactionRef'] = async (
    id,
    nextStatus
  ) => {
    if (!requireVerifiedAuth()) return false;
    const existing = transactionRefs.find((r) => r.id === id);
    if (!existing) return false;
    if (existing.issuer_uid !== currentProfile.universal_id && !isAdmin) {
      pushToast('error', 'Only the reference issuer or administrator can deactivate or cancel it.');
      return false;
    }
    const isDeactivated = nextStatus === 'Deactivated' || nextStatus === 'Cancelled';
    const hasAwaitingOrders = orders.some(
      (o) =>
        (o.c2p_ref_code === existing.ref_code || o.id === existing.linked_order_id) &&
        o.order_status !== 'Completed' &&
        o.order_status !== 'Rejected' &&
        o.order_status !== 'Cancelled' &&
        o.delivery_status === 'Awaiting'
    );
    const nextObligation: 'None' | 'HasObligations' = hasAwaitingOrders ? 'HasObligations' : 'None';
    setLocalRefs((prev) =>
      prev.map((r) =>
        r.id === id
          ? { ...r, status: nextStatus, is_deactivated: isDeactivated, obligation_status: nextObligation }
          : r
      )
    );
    saveSeedRefOverride(id, {
      status: nextStatus,
      is_deactivated: isDeactivated,
      obligation_status: nextObligation,
    });
    if (isLiveFirestore && firebaseUser && !SEED_IDS.refs.has(id)) {
      try {
        await updateDoc(doc(db, 'transaction_refs', id), {
          status: nextStatus,
          is_deactivated: isDeactivated,
          obligation_status: nextObligation,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `transaction_refs/${id}`);
      }
    }
    pushToast(
      'warning',
      `${existing.ref_code} marked ${nextStatus}. Existing paid orders & active period commitments must still be fulfilled.`
    );
    return true;
  };

  const deleteTransactionRef: AliradaContextValue['deleteTransactionRef'] = async (id) => {
    if (!requireVerifiedAuth()) return false;
    const existing = transactionRefs.find((r) => r.id === id);
    if (!existing) return false;
    if (existing.obligation_status === 'HasObligations' && !isAdmin) {
      pushToast('error', 'References with prior payments cannot be deleted. Cancel or deactivate instead.');
      return false;
    }
    setLocalRefs((prev) => prev.filter((r) => r.id !== id));
    if (isLiveFirestore && firebaseUser && !SEED_IDS.refs.has(id)) {
      try {
        await deleteDoc(doc(db, 'transaction_refs', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `transaction_refs/${id}`);
      }
    }
    pushToast('success', 'Reference removed.');
    return true;
  };

  const saveBatchPayment: AliradaContextValue['saveBatchPayment'] = async (payload) => {
    if (!requireVerifiedAuth()) return null;
    const fundingSource: 'PERSONAL' | 'PLATFORM_FEES' =
      payload.funding_source === 'PLATFORM_FEES' ? 'PLATFORM_FEES' : 'PERSONAL';
    if (fundingSource === 'PLATFORM_FEES' && !isAdmin) {
      pushToast('error', 'Only administrators can configure Platform Fee Pool batches.');
      return null;
    }

    const distMode: 'points' | 'percentage' =
      payload.distribution_mode === 'percentage' ? 'percentage' : 'points';
    const poolPoints = Number((Number(payload.pool_points) || 0).toFixed(2));

    if (distMode === 'percentage') {
      if (poolPoints <= 0) {
        pushToast('error', 'Enter a positive total pool amount (KRM) to divide by percentage.');
        return null;
      }
      const totalPct = payload.recipients.reduce((s, r) => s + (Number(r.percentage) || 0), 0);
      if (totalPct <= 0 || totalPct > 100.001) {
        pushToast('error', `Recipient percentages must be > 0% and <= 100% (currently ${totalPct.toFixed(1)}%).`);
        return null;
      }
    }

    const normalizedRecipients: BatchRecipient[] = payload.recipients
      .map((r) => {
        const cleanUid = r.uid.trim().toUpperCase();
        const pct = distMode === 'percentage' ? Number((Number(r.percentage) || 0).toFixed(2)) : undefined;
        const pts =
          distMode === 'percentage'
            ? Number(((poolPoints * (pct || 0)) / 100).toFixed(2))
            : Number((Number(r.points) || 0).toFixed(2));
        return {
          uid: cleanUid,
          points: pts,
          ...(pct !== undefined ? { percentage: pct } : {}),
          ...(r.note?.trim() ? { note: r.note.trim() } : {}),
        };
      })
      .filter((r) => Boolean(r.uid) && r.points > 0);

    if (normalizedRecipients.length === 0) {
      pushToast('error', 'Add at least one recipient UID with a positive allocation.');
      return null;
    }
    if (
      fundingSource === 'PERSONAL' &&
      normalizedRecipients.some((r) => {
        const recProf = profiles.find((p) => p.universal_id.toUpperCase() === r.uid);
        return isSameAccount(recProf?.uid, r.uid, currentProfile.uid, currentProfile.universal_id);
      })
    ) {
      pushToast('error', 'Personal batch payments cannot include your own account as a recipient.');
      return null;
    }

    const id = payload.id || makeId('bat');
    const existing = batchPayments.find((b) => b.id === id);
    if (existing && existing.obligation_status === 'HasObligations' && !isAdmin) {
      pushToast('error', 'Already-sent batches cannot be edited directly. Save as a new batch instead.');
      return null;
    }

    const recipientUids = Array.from(new Set(normalizedRecipients.map((r) => r.uid)));
    const recipientAuthUids = Array.from(
      new Set(
        recipientUids
          .map((u) => profiles.find((p) => p.universal_id.toUpperCase() === u)?.uid)
          .filter((x): x is string => Boolean(x))
      )
    );

    const batch: BatchPayment = {
      id,
      batch_code:
        existing?.batch_code || `BAT-${new Date().getFullYear()}-${String(batchPayments.length + 12)}`,
      receipt_number: existing?.receipt_number || generateReceiptNumber('RCP'),
      creator_uid: currentProfile.universal_id,
      creator_auth_uid: firebaseUser?.uid || currentProfile.uid,
      batch_name: payload.batch_name.trim(),
      recipients: normalizedRecipients,
      recipient_uids: recipientUids,
      recipient_auth_uids: recipientAuthUids,
      distribution_mode: distMode,
      pool_points:
        distMode === 'percentage'
          ? poolPoints
          : Number(normalizedRecipients.reduce((s, r) => s + r.points, 0).toFixed(2)),
      funding_source: fundingSource,
      scheduled_time: payload.scheduled_time || '',
      recurrence: payload.recurrence,
      notes: payload.notes || '',
      send_count: existing?.send_count || 0,
      status: payload.scheduled_time ? 'Scheduled' : 'Draft',
      obligation_status: existing?.obligation_status || 'None',
      created_at: existing?.created_at || new Date().toISOString(),
    };
    setLocalBatches((prev) => [batch, ...prev.filter((b) => b.id !== id)]);
    if (isLiveFirestore && firebaseUser && !SEED_IDS.batches.has(id)) {
      try {
        const batchRef = doc(db, 'batch_payments', id);
        const snap = await getDoc(batchRef);
        if (snap.exists()) {
          await updateDoc(batchRef, {
            batch_name: batch.batch_name,
            recipients: batch.recipients,
            recipient_uids: recipientUids,
            recipient_auth_uids: recipientAuthUids,
            distribution_mode: distMode,
            pool_points: batch.pool_points || 0,
            funding_source: fundingSource,
            scheduled_time: batch.scheduled_time || '',
            recurrence: batch.recurrence,
            notes: batch.notes || '',
            status: batch.status,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(batchRef, {
            batch_code: batch.batch_code,
            receipt_number: batch.receipt_number,
            creator_uid: batch.creator_uid,
            creator_auth_uid: firebaseUser.uid,
            batch_name: batch.batch_name,
            recipients: batch.recipients,
            recipient_uids: recipientUids,
            recipient_auth_uids: recipientAuthUids,
            distribution_mode: distMode,
            pool_points: batch.pool_points || 0,
            funding_source: fundingSource,
            scheduled_time: batch.scheduled_time || '',
            recurrence: batch.recurrence,
            notes: batch.notes || '',
            send_count: batch.send_count,
            status: batch.status,
            obligation_status: batch.obligation_status,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `batch_payments/${id}`);
      }
    }
    pushToast('success', `Batch "${batch.batch_name}" saved for reuse.`);
    return batch;
  };

  const sendBatchPayment: AliradaContextValue['sendBatchPayment'] = async (
    batchId,
    overrideBatch
  ) => {
    if (!requireVerifiedAuth()) return false;
    const batch = overrideBatch || batchPayments.find((b) => b.id === batchId);
    if (!batch) return false;
    const isFeePool = batch.funding_source === 'PLATFORM_FEES';
    if (isFeePool && !isAdmin) {
      pushToast('error', 'Only administrators can disburse from Platform Fee Pool.');
      return false;
    }

    const totalBatchPts = Number(
      batch.recipients.reduce((acc, r) => acc + (Number(r.points) || 0), 0).toFixed(2)
    );
    if (totalBatchPts <= 0) {
      pushToast('error', 'Batch total points must be greater than zero.');
      return false;
    }

    if (isFeePool) {
      if (totalBatchPts > systemConfig.total_micro_fees_collected + 0.001) {
        pushToast(
          'error',
          `Platform Fee Pool has ${systemConfig.total_micro_fees_collected.toFixed(2)} KRM collected (cannot transfer ${totalBatchPts.toFixed(2)} KRM).`
        );
        return false;
      }
    } else {
      const myBal = currentMetrics.balance;
      if (myBal - totalBatchPts < systemConfig.negative_points_floor) {
        pushToast('error', 'Batch exceeds negative points floor.');
        return false;
      }
    }

    const nowIso = new Date().toISOString();
    const nextCount = (batch.send_count || 0) + 1;
    setLocalBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? {
              ...b,
              send_count: nextCount,
              last_sent_at: nowIso,
              status: 'Sent',
              obligation_status: 'HasObligations',
            }
          : b
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.batches.has(batchId)) {
      try {
        await updateDoc(doc(db, 'batch_payments', batchId), {
          send_count: nextCount,
          last_sent_at: nowIso,
          status: 'Sent',
          obligation_status: 'HasObligations',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `batch_payments/${batchId}`);
      }
    }

    if (isFeePool) {
      const nextFeeBalance = Math.max(
        0,
        Number((systemConfig.total_micro_fees_collected - totalBatchPts).toFixed(2))
      );
      await updateSystemConfig({ total_micro_fees_collected: nextFeeBalance });
    }

    // Notify recipients cleanly
    for (const rec of batch.recipients) {
      const targetProf = profiles.find(
        (p) => p.universal_id.toUpperCase() === rec.uid.trim().toUpperCase()
      );
      if (targetProf && targetProf.uid) {
        const nid = makeId('notif');
        const notifRec: PlatformNotification = {
          id: nid,
          actor_uid: isFeePool ? 'PLATFORM-FEES' : currentProfile.universal_id,
          target_uid: targetProf.universal_id,
          target_auth_uid: targetProf.uid,
          title: isFeePool
            ? `Platform Fee Pool Transfer (+${rec.points} KRM)`
            : `Batch Transfer Received (+${rec.points} KRM)`,
          message: `${batch.batch_name} (${batch.batch_code}): ${rec.points} KRM credited${rec.note ? ` · ${rec.note}` : ''}.`,
          is_admin_alert: false,
          read: false,
          created_at: nowIso,
        };
        setLocalNotifications((prev) => [notifRec, ...prev]);
        if (isLiveFirestore && firebaseUser && !SEED_IDS.profiles.has(targetProf.id)) {
          try {
            await setDoc(doc(db, 'notifications', nid), {
              actor_uid: notifRec.actor_uid,
              target_uid: notifRec.target_uid,
              target_auth_uid: notifRec.target_auth_uid,
              title: notifRec.title,
              message: notifRec.message,
              is_admin_alert: false,
              read: false,
              createdAt: serverTimestamp(),
            });
          } catch {
            // ignore optional notification error
          }
        }
      }
    }

    pushToast(
      'success',
      isFeePool
        ? `Transferred ${totalBatchPts} KRM from Platform Fee Pool to ${batch.recipients.length} account(s).`
        : `Batch "${batch.batch_name}" disbursed (${totalBatchPts} KRM to ${batch.recipients.length} recipients).`
    );
    return true;
  };

  const deleteBatchPayment: AliradaContextValue['deleteBatchPayment'] = async (batchId) => {
    if (!requireVerifiedAuth()) return false;
    const batch = batchPayments.find((b) => b.id === batchId);
    if (!batch) return false;
    if (batch.obligation_status === 'HasObligations' && !isAdmin) {
      pushToast('error', 'Cannot delete a batch that has already been sent.');
      return false;
    }
    setLocalBatches((prev) => prev.filter((b) => b.id !== batchId));
    if (isLiveFirestore && firebaseUser && !SEED_IDS.batches.has(batchId)) {
      try {
        await deleteDoc(doc(db, 'batch_payments', batchId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `batch_payments/${batchId}`);
      }
    }
    pushToast('success', 'Batch payment deleted.');
    return true;
  };

  const requestP2pCashIn: AliradaContextValue['requestP2pCashIn'] = async (
    karamAmount,
    currency,
    notes
  ) => {
    if (!requireVerifiedAuth()) return false;
    const cleanKrm = Number((Number(karamAmount) || 0).toFixed(2));
    if (!Number.isFinite(cleanKrm) || cleanKrm <= 0) {
      pushToast('error', 'Enter a positive Karam (KRM) amount to cash in from other users.');
      return false;
    }
    const peg = poolMetrics.karamUsdPeg;
    const usdAmount = Number((cleanKrm * peg).toFixed(2));
    const cleanCurrency = (currency || 'USD').trim().toUpperCase();
    const rates = getAlignedCurrencyRates(systemConfig);
    const fxRate = rates[cleanCurrency] ?? 1;
    const cashAmount = Number((usdAmount * fxRate).toFixed(2));

    const id = makeId('exc');
    const receiptNumber = generateReceiptNumber('RCP');
    const exc: PointExchange = {
      id,
      exchange_code: `EXC-IN-${new Date().getFullYear()}-${String(pointExchanges.length + 10).padStart(3, '0')}`,
      receipt_number: receiptNumber,
      exchange_mode: 'P2P_CASH_IN',
      buyer_uid: currentProfile.universal_id,
      buyer_auth_uid: firebaseUser?.uid || currentProfile.uid,
      seller_uid: 'OPEN',
      seller_auth_uid: 'OPEN',
      points_requested: cleanKrm,
      cash_amount: cashAmount,
      usd_amount: usdAmount,
      fx_rate_per_usd: fxRate,
      pool_rate_usd: peg,
      currency: cleanCurrency,
      status: 'Open',
      is_deactivated: false,
      notes:
        notes?.trim() ||
        `P2P Cash-In request: buying ${cleanKrm} KRM for $${usdAmount} USD (${cashAmount} ${cleanCurrency} @ $${peg.toFixed(2)}/KRM)`,
      obligation_status: 'HasObligations',
      created_at: new Date().toISOString(),
    };
    setLocalExchanges((prev) => [exc, ...prev]);
    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'point_exchanges', id), {
          exchange_code: exc.exchange_code,
          receipt_number: receiptNumber,
          exchange_mode: 'P2P_CASH_IN',
          buyer_uid: exc.buyer_uid,
          buyer_auth_uid: firebaseUser.uid,
          seller_uid: 'OPEN',
          seller_auth_uid: 'OPEN',
          points_requested: cleanKrm,
          cash_amount: cashAmount,
          usd_amount: usdAmount,
          fx_rate_per_usd: fxRate,
          pool_rate_usd: peg,
          currency: cleanCurrency,
          status: 'Open',
          is_deactivated: false,
          notes: exc.notes || '',
          obligation_status: 'HasObligations',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `point_exchanges/${id}`);
      }
    }
    pushToast(
      'success',
      `Cash-In request posted: buying ${cleanKrm} KRM for $${usdAmount} USD (${cashAmount} ${cleanCurrency} @ $${peg.toFixed(2)}/KRM · Receipt ${receiptNumber}).`
    );
    return true;
  };

  const requestP2pCashOut: AliradaContextValue['requestP2pCashOut'] = async (
    karamAmount,
    currency,
    notes
  ) => {
    if (!requireVerifiedAuth()) return false;
    const cleanKrm = Number((Number(karamAmount) || 0).toFixed(2));
    if (!Number.isFinite(cleanKrm) || cleanKrm <= 0) {
      pushToast('error', 'Enter a positive Karam (KRM) amount to cash out.');
      return false;
    }
    const myPositiveBal = Math.max(0, currentMetrics.balance);
    if (cleanKrm > myPositiveBal) {
      pushToast(
        'error',
        `Cash-Out requires positive active Karam (available positive balance: ${myPositiveBal.toFixed(2)} KRM).`
      );
      return false;
    }
    const peg = poolMetrics.karamUsdPeg;
    const usdAmount = Number((cleanKrm * peg).toFixed(2));
    const cleanCurrency = (currency || 'USD').trim().toUpperCase();
    const rates = getAlignedCurrencyRates(systemConfig);
    const fxRate = rates[cleanCurrency] ?? 1;
    const cashAmount = Number((usdAmount * fxRate).toFixed(2));

    const id = makeId('exc');
    const receiptNumber = generateReceiptNumber('RCP');
    const exc: PointExchange = {
      id,
      exchange_code: `EXC-OUT-${new Date().getFullYear()}-${String(pointExchanges.length + 10).padStart(3, '0')}`,
      receipt_number: receiptNumber,
      exchange_mode: 'P2P_CASH_OUT',
      buyer_uid: '',
      buyer_auth_uid: '',
      seller_uid: currentProfile.universal_id,
      seller_auth_uid: firebaseUser?.uid || currentProfile.uid,
      points_requested: cleanKrm,
      cash_amount: cashAmount,
      usd_amount: usdAmount,
      fx_rate_per_usd: fxRate,
      pool_rate_usd: peg,
      currency: cleanCurrency,
      status: 'Escrow Locked',
      is_deactivated: false,
      notes:
        notes?.trim() ||
        `P2P Cash-Out offer: ${cleanKrm} KRM for $${usdAmount} USD (${cashAmount} ${cleanCurrency} @ $${peg.toFixed(2)}/KRM)`,
      obligation_status: 'HasObligations',
      created_at: new Date().toISOString(),
    };
    setLocalExchanges((prev) => [exc, ...prev]);
    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'point_exchanges', id), {
          exchange_code: exc.exchange_code,
          receipt_number: receiptNumber,
          exchange_mode: 'P2P_CASH_OUT',
          buyer_uid: '',
          buyer_auth_uid: '',
          seller_uid: exc.seller_uid,
          seller_auth_uid: firebaseUser.uid,
          points_requested: cleanKrm,
          cash_amount: cashAmount,
          usd_amount: usdAmount,
          fx_rate_per_usd: fxRate,
          pool_rate_usd: peg,
          currency: cleanCurrency,
          status: 'Escrow Locked',
          is_deactivated: false,
          notes: exc.notes || '',
          obligation_status: 'HasObligations',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `point_exchanges/${id}`);
      }
    }
    pushToast(
      'success',
      `Cash-Out offer locked: ${cleanKrm} KRM in escrow for $${usdAmount} USD (${cashAmount} ${cleanCurrency} @ $${peg.toFixed(2)}/KRM · Receipt ${receiptNumber}).`
    );
    return true;
  };

  const fulfillP2pCashIn: AliradaContextValue['fulfillP2pCashIn'] = async (exchangeId) => {
    if (!requireVerifiedAuth()) return false;
    const exc = pointExchanges.find((e) => e.id === exchangeId);
    if (!exc || exc.exchange_mode !== 'P2P_CASH_IN' || exc.status !== 'Open') {
      pushToast('error', 'This Cash-In request is no longer open.');
      return false;
    }
    if (
      isSameAccount(
        exc.buyer_auth_uid,
        exc.buyer_uid,
        currentProfile.uid,
        currentProfile.universal_id
      )
    ) {
      pushToast('error', 'You cannot fulfill your own Cash-In request.');
      return false;
    }
    const myPositiveBal = Math.max(0, currentMetrics.balance);
    if (exc.points_requested > myPositiveBal) {
      pushToast(
        'error',
        `You need ${exc.points_requested} KRM positive balance to fulfill this Cash-In (available: ${myPositiveBal.toFixed(2)} KRM).`
      );
      return false;
    }

    setLocalExchanges((prev) =>
      prev.map((e) =>
        e.id === exchangeId
          ? {
              ...e,
              seller_uid: currentProfile.universal_id,
              seller_auth_uid: firebaseUser?.uid || currentProfile.uid,
              status: 'Escrow Locked',
              obligation_status: 'HasObligations',
            }
          : e
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.exchanges.has(exchangeId)) {
      try {
        await updateDoc(doc(db, 'point_exchanges', exchangeId), {
          seller_uid: currentProfile.universal_id,
          seller_auth_uid: firebaseUser.uid,
          status: 'Escrow Locked',
          obligation_status: 'HasObligations',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `point_exchanges/${exchangeId}`);
      }
    }
    const buyerProf = profiles.find((p) => p.universal_id === exc.buyer_uid);
    if (buyerProf && isLiveFirestore && firebaseUser) {
      try {
        const nid = makeId('notif');
        await setDoc(doc(db, 'notifications', nid), {
          actor_uid: currentProfile.universal_id,
          target_uid: buyerProf.universal_id,
          target_auth_uid: buyerProf.uid,
          title: `KRM Seller Locked Escrow (${exc.exchange_code})`,
          message: `${currentProfile.universal_id} locked ${exc.points_requested} KRM in escrow for your Cash-In request. Pay ${exc.cash_amount} ${exc.currency} ($${exc.usd_amount ?? exc.points_requested * 10} USD) and submit payment proof.`,
          is_admin_alert: false,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // non-fatal
      }
    }
    pushToast(
      'success',
      `Locked ${exc.points_requested} KRM in escrow for ${exc.buyer_uid}. Awaiting their $${exc.usd_amount ?? exc.points_requested * 10} USD (${exc.cash_amount} ${exc.currency}) proof.`
    );
    return true;
  };

  const createPointExchange: AliradaContextValue['createPointExchange'] = async (
    pointsRequested,
    _cashAmount,
    currency,
    notes
  ) => {
    return requestP2pCashOut(pointsRequested, currency, notes);
  };

  const submitExchangeProof: AliradaContextValue['submitExchangeProof'] = async (
    exchangeId,
    paymentProof
  ) => {
    if (!requireVerifiedAuth()) return false;
    const exc = pointExchanges.find((e) => e.id === exchangeId);
    if (!exc) return false;
    if (exc.status !== 'Escrow Locked') {
      pushToast('warning', `Exchange ${exc.exchange_code} cannot accept proof while status is ${exc.status}.`);
      return false;
    }
    if (
      isSameAccount(
        exc.seller_auth_uid,
        exc.seller_uid,
        currentProfile.uid,
        currentProfile.universal_id
      )
    ) {
      pushToast('error', 'You cannot settle your own KRM cash-out listing.');
      return false;
    }
    if (
      exc.exchange_mode === 'P2P_CASH_IN' &&
      exc.buyer_uid &&
      !isSameAccount(
        exc.buyer_auth_uid,
        exc.buyer_uid,
        currentProfile.uid,
        currentProfile.universal_id
      )
    ) {
      pushToast('error', 'Only the Cash-In requester can submit payment proof for this claimed request.');
      return false;
    }
    const cleanProof = sanitizeExternalLink(paymentProof) || paymentProof.trim();
    if (!cleanProof) {
      pushToast('error', 'Cash payment proof or transfer reference is required.');
      return false;
    }
    const isCashInBuyer = exc.exchange_mode === 'P2P_CASH_IN';
    setLocalExchanges((prev) =>
      prev.map((e) =>
        e.id === exchangeId
          ? {
              ...e,
              ...(isCashInBuyer
                ? {}
                : {
                    buyer_uid: currentProfile.universal_id,
                    buyer_auth_uid: firebaseUser?.uid || currentProfile.uid,
                  }),
              payment_proof: cleanProof,
              status: 'Proof Submitted',
              obligation_status: 'HasObligations',
            }
          : e
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.exchanges.has(exchangeId)) {
      try {
        await updateDoc(doc(db, 'point_exchanges', exchangeId), {
          ...(isCashInBuyer
            ? {}
            : {
                buyer_uid: currentProfile.universal_id,
                buyer_auth_uid: firebaseUser.uid,
              }),
          payment_proof: cleanProof,
          status: 'Proof Submitted',
          obligation_status: 'HasObligations',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `point_exchanges/${exchangeId}`);
      }
    }
    const sellerProf = profiles.find((p) => p.universal_id === exc.seller_uid);
    if (sellerProf && isLiveFirestore && firebaseUser) {
      try {
        const nid = makeId('notif');
        await setDoc(doc(db, 'notifications', nid), {
          actor_uid: currentProfile.universal_id,
          target_uid: sellerProf.universal_id,
          target_auth_uid: sellerProf.uid,
          title: `Cash Payment Proof Submitted (${exc.exchange_code})`,
          message: `${currentProfile.universal_id} submitted payment proof (${cleanProof}) for ${exc.points_requested} KRM ($${exc.usd_amount ?? exc.points_requested * 10} USD). Confirm receipt to release escrow.`,
          is_admin_alert: false,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // non-fatal
      }
    }
    pushToast('success', 'Cash payment proof submitted. Awaiting seller cash confirmation.');
    return true;
  };

  const releasePointExchange: AliradaContextValue['releasePointExchange'] = async (exchangeId) => {
    if (!requireVerifiedAuth()) return false;
    const exc = pointExchanges.find((e) => e.id === exchangeId);
    if (!exc) return false;
    const isSeller = isSameAccount(
      exc.seller_auth_uid,
      exc.seller_uid,
      currentProfile.uid,
      currentProfile.universal_id
    );
    if (!isSeller && !isAdmin) {
      pushToast('error', 'Only the KRM seller (cash receiver) or Admin can confirm cash receipt and release escrow.');
      return false;
    }
    if (exc.status !== 'Proof Submitted') {
      pushToast('warning', `Exchange ${exc.exchange_code} cannot be released while status is ${exc.status}.`);
      return false;
    }
    setLocalExchanges((prev) =>
      prev.map((e) =>
        e.id === exchangeId ? { ...e, status: 'Released', obligation_status: 'None' } : e
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.exchanges.has(exchangeId)) {
      try {
        await updateDoc(doc(db, 'point_exchanges', exchangeId), {
          status: 'Released',
          obligation_status: 'None',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `point_exchanges/${exchangeId}`);
      }
    }
    const buyerProf = profiles.find((p) => p.universal_id === exc.buyer_uid);
    if (buyerProf && isLiveFirestore && firebaseUser) {
      try {
        const nid = makeId('notif');
        await setDoc(doc(db, 'notifications', nid), {
          actor_uid: currentProfile.universal_id,
          target_uid: buyerProf.universal_id,
          target_auth_uid: buyerProf.uid,
          title: `Karam Released (+${exc.points_requested} KRM · ${exc.exchange_code})`,
          message: `${exc.seller_uid} confirmed your cash payment and released +${exc.points_requested} KRM ($${exc.usd_amount ?? exc.points_requested * 10} USD).`,
          is_admin_alert: false,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // non-fatal
      }
    }
    pushToast(
      'success',
      `Cash confirmed & +${exc.points_requested} KRM released to ${exc.buyer_uid} (Receipt ${resolveReceiptNumber(exc.receipt_number, exc.exchange_code)}).`
    );
    return true;
  };

  const deactivatePointExchange: AliradaContextValue['deactivatePointExchange'] = async (exchangeId) => {
    if (!requireVerifiedAuth()) return false;
    const exc = pointExchanges.find((e) => e.id === exchangeId);
    if (!exc) return false;
    const isBuyerCancellingOpenCashIn =
      exc.exchange_mode === 'P2P_CASH_IN' &&
      exc.status === 'Open' &&
      (exc.buyer_uid?.toUpperCase() === currentProfile.universal_id.toUpperCase() || isAdmin);
    if (exc.status !== 'Escrow Locked' && exc.status !== 'Proof Submitted' && !isBuyerCancellingOpenCashIn && !isAdmin) {
      pushToast('error', 'Only pending Open or Escrowed P2P exchanges can be cancelled.');
      return false;
    }
    if (
      exc.seller_uid !== currentProfile.universal_id &&
      exc.buyer_uid !== currentProfile.universal_id &&
      !isAdmin
    ) {
      pushToast('error', 'Only the exchange participant or administrator can cancel this exchange.');
      return false;
    }
    const nextStatus: PointExchange['status'] =
      exc.exchange_mode === 'P2P_CASH_IN' && exc.status === 'Open' ? 'Cancelled' : 'Deactivated';
    setLocalExchanges((prev) =>
      prev.map((e) =>
        e.id === exchangeId
          ? { ...e, status: nextStatus, is_deactivated: true, obligation_status: 'None' }
          : e
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.exchanges.has(exchangeId)) {
      try {
        await updateDoc(doc(db, 'point_exchanges', exchangeId), {
          status: nextStatus,
          is_deactivated: true,
          obligation_status: 'None',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `point_exchanges/${exchangeId}`);
      }
    }
    pushToast('success', `Exchange ${exc.exchange_code} ${nextStatus.toLowerCase()} and obligation unlocked.`);
    return true;
  };

  const cancelPointExchange: AliradaContextValue['cancelPointExchange'] = async (exchangeId) => {
    return deactivatePointExchange(exchangeId);
  };

  // Embeddable General Quick-Pay Widgets (domain-locked + multi-service)
  const savePaymentWidget: AliradaContextValue['savePaymentWidget'] = async (payload) => {
    if (!requireVerifiedAuth()) return null;
    const cleanTitle = payload.title.trim();
    if (!cleanTitle) {
      pushToast('error', 'Widget title is required.');
      return null;
    }
    const cleanServices = Array.from(new Set(payload.enabled_services));
    if (cleanServices.length === 0) {
      pushToast('error', 'Select at least one payment service to lock into this widget.');
      return null;
    }
    const cleanUrls = Array.from(
      new Set(
        payload.allowed_platform_urls
          .map((u) => normalizePlatformUrlInput(u))
          .filter(Boolean)
      )
    );

    const cleanServiceMap: Partial<Record<PaymentWidgetServiceType, string[]>> = {};
    if (payload.service_platform_map) {
      cleanServices.forEach((svc) => {
        const list = (payload.service_platform_map?.[svc] || [])
          .map((u) => normalizePlatformUrlInput(u))
          .filter((u) => Boolean(u) && cleanUrls.includes(u));
        if (list.length > 0) cleanServiceMap[svc] = Array.from(new Set(list));
      });
    }

    const existing = payload.id ? paymentWidgets.find((w) => w.id === payload.id) : undefined;
    if (existing && existing.owner_uid !== currentProfile.universal_id && !isAdmin) {
      pushToast('error', 'Only the widget owner or admin can update this widget.');
      return null;
    }

    const cleanTriggerType: TriggerType = payload.trigger_type || 'None';
    const rawTriggerPayload = payload.trigger_payload?.trim() || '';
    const cleanTriggerPayload =
      cleanTriggerType === 'Redirect URL' || cleanTriggerType === 'Webhook/Notification'
        ? sanitizeExternalLink(rawTriggerPayload) || ''
        : rawTriggerPayload.slice(0, 512);
    if (
      (cleanTriggerType === 'Redirect URL' || cleanTriggerType === 'Webhook/Notification') &&
      rawTriggerPayload &&
      !cleanTriggerPayload
    ) {
      pushToast('error', 'External trigger URL must start with http:// or https://.');
      return null;
    }

    const cleanRequiredFields: WidgetRequiredField[] = (payload.required_client_fields || [])
      .map((f, idx): WidgetRequiredField | null => {
        const cleanLabel = (f.label || '').trim().slice(0, 80);
        if (!cleanLabel) return null;
        const rawKey = (f.key || cleanLabel)
          .toLowerCase()
          .replace(/[^a-z0-9_]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 40);
        const cleanType: WidgetRequiredField['field_type'] =
          f.field_type === 'email' || f.field_type === 'url' || f.field_type === 'number'
            ? f.field_type
            : 'text';
        return {
          key: rawKey || `field_${idx + 1}`,
          label: cleanLabel,
          placeholder: (f.placeholder || '').trim().slice(0, 120),
          field_type: cleanType,
          required: f.required !== false,
        };
      })
      .filter((f): f is WidgetRequiredField => Boolean(f))
      .slice(0, 15);

    const widgetCode =
      existing?.widget_code ||
      `GPW-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const record: PaymentWidgetConfig = {
      id: existing?.id || widgetCode,
      widget_code: widgetCode,
      owner_uid: existing?.owner_uid || currentProfile.universal_id,
      owner_auth_uid: existing?.owner_auth_uid || firebaseUser?.uid || currentProfile.uid,
      title: cleanTitle.slice(0, 140),
      description: payload.description?.trim().slice(0, 500) || '',
      enabled_services: cleanServices,
      allowed_platform_urls: cleanUrls,
      service_platform_map: cleanServiceMap,
      target_lock_mode: payload.target_lock_mode,
      trigger_type: cleanTriggerType,
      trigger_payload: cleanTriggerPayload,
      required_client_fields: cleanRequiredFields,
      status: existing?.status || 'Active',
      usage_count: existing?.usage_count ?? 0,
      last_used_at: existing?.last_used_at,
      created_at: existing?.created_at || new Date().toISOString(),
    };

    setLocalWidgets((prev) =>
      existing ? prev.map((w) => (w.id === existing.id ? record : w)) : [record, ...prev]
    );

    if (isLiveFirestore && firebaseUser) {
      try {
        if (existing) {
          await updateDoc(doc(db, 'payment_widgets', existing.id), {
            title: record.title,
            description: record.description || '',
            enabled_services: record.enabled_services,
            allowed_platform_urls: record.allowed_platform_urls,
            service_platform_map: cleanServiceMap,
            target_lock_mode: record.target_lock_mode,
            trigger_type: cleanTriggerType,
            trigger_payload: cleanTriggerPayload,
            required_client_fields: cleanRequiredFields,
            status: record.status,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'payment_widgets', widgetCode), {
            widget_code: record.widget_code,
            owner_uid: record.owner_uid,
            owner_auth_uid: firebaseUser.uid,
            title: record.title,
            description: record.description || '',
            enabled_services: record.enabled_services,
            allowed_platform_urls: record.allowed_platform_urls,
            service_platform_map: cleanServiceMap,
            target_lock_mode: record.target_lock_mode,
            trigger_type: cleanTriggerType,
            trigger_payload: cleanTriggerPayload,
            required_client_fields: cleanRequiredFields,
            status: 'Active',
            usage_count: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          existing ? OperationType.UPDATE : OperationType.CREATE,
          `payment_widgets/${widgetCode}`
        );
      }
    }

    pushToast(
      'success',
      existing
        ? `Updated Quick-Pay Widget ${widgetCode}.`
        : cleanUrls.length > 0
          ? `Configured & locked Quick-Pay Widget ${widgetCode} to ${cleanUrls.length} platform link(s).`
          : `Configured Quick-Pay Widget ${widgetCode} (multi-platform enabled).`
    );
    return record;
  };

  const deactivatePaymentWidget: AliradaContextValue['deactivatePaymentWidget'] = async (
    widgetId,
    deactivated
  ) => {
    if (!requireVerifiedAuth()) return false;
    const existing = paymentWidgets.find((w) => w.id === widgetId);
    if (!existing) return false;
    if (existing.owner_uid !== currentProfile.universal_id && !isAdmin) {
      pushToast('error', 'Only the widget owner or admin can change widget status.');
      return false;
    }
    const nextStatus: PaymentWidgetConfig['status'] = deactivated ? 'Deactivated' : 'Active';
    setLocalWidgets((prev) =>
      prev.map((w) => (w.id === widgetId ? { ...w, status: nextStatus } : w))
    );
    if (isLiveFirestore) {
      try {
        await updateDoc(doc(db, 'payment_widgets', widgetId), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `payment_widgets/${widgetId}`);
      }
    }
    pushToast('success', `Widget ${existing.widget_code} marked ${nextStatus}.`);
    return true;
  };

  const deletePaymentWidget: AliradaContextValue['deletePaymentWidget'] = async (widgetId) => {
    if (!requireVerifiedAuth()) return false;
    const existing = paymentWidgets.find((w) => w.id === widgetId);
    if (!existing) return false;
    if (existing.owner_uid !== currentProfile.universal_id && !isAdmin) {
      pushToast('error', 'Only the widget owner or admin can delete this widget.');
      return false;
    }
    setLocalWidgets((prev) => prev.filter((w) => w.id !== widgetId));
    if (isLiveFirestore) {
      try {
        await deleteDoc(doc(db, 'payment_widgets', widgetId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `payment_widgets/${widgetId}`);
      }
    }
    pushToast('success', `Deleted widget ${existing.widget_code}.`);
    return true;
  };

  const recordWidgetUsage: AliradaContextValue['recordWidgetUsage'] = async (widgetId) => {
    const existing = paymentWidgets.find((w) => w.id === widgetId);
    if (!existing || existing.status !== 'Active') return;
    const nextCount = (existing.usage_count || 0) + 1;
    const nowIso = new Date().toISOString();
    setLocalWidgets((prev) =>
      prev.map((w) =>
        w.id === widgetId ? { ...w, usage_count: nextCount, last_used_at: nowIso } : w
      )
    );
    if (isLiveFirestore && firebaseUser) {
      try {
        await updateDoc(doc(db, 'payment_widgets', widgetId), {
          usage_count: nextCount,
          last_used_at: nowIso,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // non-blocking telemetry increment
      }
    }
  };

  const notifyWidgetTriggerExecution: AliradaContextValue['notifyWidgetTriggerExecution'] = async (
    payload
  ) => {
    const cleanTargetUid = payload.target_uid.trim().toUpperCase().slice(0, 32);
    if (!cleanTargetUid || !/^UID-[0-9]+$/i.test(cleanTargetUid)) return;
    const targetProf = profiles.find(
      (p) => p.universal_id.toUpperCase() === cleanTargetUid
    );
    const clientEntries = Object.entries(payload.client_info || {})
      .filter(([, val]) => Boolean(val && val.trim()))
      .map(([k, val]) => `${k}: ${val.trim()}`)
      .join(' | ');
    const notifId = makeId('notif');
    const title = `Widget ${payload.widget_code} Trigger · ${payload.service} (${payload.points} KRM)`.slice(
      0,
      160
    );
    const triggerDetail =
      payload.trigger_type && payload.trigger_type !== 'None'
        ? ` Trigger: ${payload.trigger_type}${payload.trigger_payload ? ` (${payload.trigger_payload})` : ''}.`
        : '';
    const message =
      `Client ${currentProfile.universal_id} paid ${cleanTargetUid}.${triggerDetail}${
        clientEntries ? ` Client Info: ${clientEntries}` : ''
      }`.slice(0, 500);

    const notifRecord: PlatformNotification = {
      id: notifId,
      actor_uid: currentProfile.universal_id.slice(0, 32),
      target_uid: cleanTargetUid,
      target_auth_uid: (targetProf?.uid || '').slice(0, 128),
      title,
      message,
      is_admin_alert: false,
      read: false,
      created_at: new Date().toISOString(),
    };
    setLocalNotifications((prev) => [notifRecord, ...prev]);

    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'notifications', notifId), {
          actor_uid: notifRecord.actor_uid,
          target_uid: notifRecord.target_uid,
          target_auth_uid: notifRecord.target_auth_uid,
          title: notifRecord.title,
          message: notifRecord.message,
          is_admin_alert: false,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Widget trigger notification write warning:', err);
      }
    }
  };

  const saveWidgetTargetConfig: AliradaContextValue['saveWidgetTargetConfig'] = async (
    payload
  ) => {
    if (!requireVerifiedAuth()) return null;
    const cleanWidgetCode = (payload.widget_code || '*').trim().toUpperCase().slice(0, 40) || '*';
    const cleanPlatformUrl = payload.platform_url?.trim()
      ? normalizePlatformUrlInput(payload.platform_url)
      : '';
    if (payload.platform_url?.trim() && !cleanPlatformUrl) {
      pushToast('error', 'Enter a valid http:// or https:// platform link or leave blank.');
      return null;
    }

    const cleanServices = Array.from(new Set(payload.enabled_services));
    if (cleanServices.length === 0) {
      pushToast('error', 'Select at least one payment service for your business.');
      return null;
    }

    const cleanTriggerType: TriggerType = payload.trigger_type || 'None';
    const rawTriggerPayload = payload.trigger_payload?.trim() || '';
    const cleanTriggerPayload =
      cleanTriggerType === 'Redirect URL' || cleanTriggerType === 'Webhook/Notification'
        ? sanitizeExternalLink(rawTriggerPayload) || ''
        : rawTriggerPayload.slice(0, 512);
    if (
      (cleanTriggerType === 'Redirect URL' || cleanTriggerType === 'Webhook/Notification') &&
      rawTriggerPayload &&
      !cleanTriggerPayload
    ) {
      pushToast('error', 'External trigger URL must start with http:// or https://.');
      return null;
    }

    const cleanRequiredFields: WidgetRequiredField[] = (payload.required_client_fields || [])
      .map((f, idx): WidgetRequiredField | null => {
        const cleanLabel = (f.label || '').trim().slice(0, 80);
        if (!cleanLabel) return null;
        const rawKey = (f.key || cleanLabel)
          .toLowerCase()
          .replace(/[^a-z0-9_]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 40);
        const cleanType: WidgetRequiredField['field_type'] =
          f.field_type === 'email' || f.field_type === 'url' || f.field_type === 'number'
            ? f.field_type
            : 'text';
        return {
          key: rawKey || `field_${idx + 1}`,
          label: cleanLabel,
          placeholder: (f.placeholder || '').trim().slice(0, 120),
          field_type: cleanType,
          required: f.required !== false,
        };
      })
      .filter((f): f is WidgetRequiredField => Boolean(f))
      .slice(0, 15);

    const existing = payload.id
      ? widgetTargetConfigs.find((c) => c.id === payload.id)
      : widgetTargetConfigs.find(
          (c) =>
            c.target_uid === currentProfile.universal_id &&
            c.widget_code.trim().toUpperCase() === cleanWidgetCode &&
            (c.platform_url || '') === cleanPlatformUrl
        );
    if (existing && existing.target_uid !== currentProfile.universal_id && !isAdmin) {
      pushToast('error', 'Only the Target UID owner or admin can update this business setup.');
      return null;
    }

    const configCode =
      existing?.config_code ||
      `WTC-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowIso = new Date().toISOString();
    const record: WidgetTargetBusinessConfig = {
      id: existing?.id || configCode,
      config_code: configCode,
      target_uid: existing?.target_uid || currentProfile.universal_id,
      target_auth_uid: existing?.target_auth_uid || firebaseUser?.uid || currentProfile.uid,
      widget_code: cleanWidgetCode,
      platform_url: cleanPlatformUrl,
      business_title: (payload.business_title || '').trim().slice(0, 140),
      description: (payload.description || '').trim().slice(0, 500),
      enabled_services: cleanServices,
      trigger_type: cleanTriggerType,
      trigger_payload: cleanTriggerPayload,
      required_client_fields: cleanRequiredFields,
      status: existing?.status || 'Active',
      created_at: existing?.created_at || nowIso,
      updated_at: nowIso,
    };

    setLocalTargetConfigs((prev) =>
      existing ? prev.map((c) => (c.id === existing.id ? record : c)) : [record, ...prev]
    );

    if (isLiveFirestore && firebaseUser) {
      try {
        if (existing) {
          await updateDoc(doc(db, 'widget_target_configs', existing.id), {
            widget_code: record.widget_code,
            platform_url: record.platform_url || '',
            business_title: record.business_title || '',
            description: record.description || '',
            enabled_services: record.enabled_services,
            trigger_type: cleanTriggerType,
            trigger_payload: cleanTriggerPayload,
            required_client_fields: cleanRequiredFields,
            status: record.status,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'widget_target_configs', configCode), {
            config_code: record.config_code,
            target_uid: record.target_uid,
            target_auth_uid: firebaseUser.uid,
            widget_code: record.widget_code,
            platform_url: record.platform_url || '',
            business_title: record.business_title || '',
            description: record.description || '',
            enabled_services: record.enabled_services,
            trigger_type: cleanTriggerType,
            trigger_payload: cleanTriggerPayload,
            required_client_fields: cleanRequiredFields,
            status: 'Active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          existing ? OperationType.UPDATE : OperationType.CREATE,
          `widget_target_configs/${configCode}`
        );
      }
    }

    pushToast(
      'success',
      existing
        ? `Updated your Target UID business setup (${configCode}).`
        : `Saved your Target UID business setup (${configCode}) for ${
            cleanWidgetCode === '*' ? 'all public platform widgets' : cleanWidgetCode
          }.`
    );
    return record;
  };

  const deactivateWidgetTargetConfig: AliradaContextValue['deactivateWidgetTargetConfig'] = async (
    configId,
    deactivated
  ) => {
    if (!requireVerifiedAuth()) return false;
    const existing = widgetTargetConfigs.find((c) => c.id === configId);
    if (!existing) return false;
    if (existing.target_uid !== currentProfile.universal_id && !isAdmin) {
      pushToast('error', 'Only the Target UID owner or admin can change this configuration.');
      return false;
    }
    const nextStatus: WidgetTargetBusinessConfig['status'] = deactivated ? 'Deactivated' : 'Active';
    setLocalTargetConfigs((prev) =>
      prev.map((c) => (c.id === configId ? { ...c, status: nextStatus } : c))
    );
    if (isLiveFirestore) {
      try {
        await updateDoc(doc(db, 'widget_target_configs', configId), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `widget_target_configs/${configId}`);
      }
    }
    pushToast('success', `Business setup ${existing.config_code} marked ${nextStatus}.`);
    return true;
  };

  const deleteWidgetTargetConfig: AliradaContextValue['deleteWidgetTargetConfig'] = async (
    configId
  ) => {
    if (!requireVerifiedAuth()) return false;
    const existing = widgetTargetConfigs.find((c) => c.id === configId);
    if (!existing) return false;
    if (existing.target_uid !== currentProfile.universal_id && !isAdmin) {
      pushToast('error', 'Only the Target UID owner or admin can delete this configuration.');
      return false;
    }
    setLocalTargetConfigs((prev) => prev.filter((c) => c.id !== configId));
    if (isLiveFirestore) {
      try {
        await deleteDoc(doc(db, 'widget_target_configs', configId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `widget_target_configs/${configId}`);
      }
    }
    pushToast('success', `Deleted business setup ${existing.config_code}.`);
    return true;
  };

  // Cooperative Entities, Governance, Reports & Admin
  const createEntity: AliradaContextValue['createEntity'] = async (payload) => {
    if (!requireVerifiedAuth()) return null;
    const cleanName = payload.name.trim().slice(0, 160);
    const cleanMission = payload.mission_summary.trim().slice(0, 2000);
    const cleanCountry = payload.country.trim().slice(0, 80);
    const cleanCity = payload.city.trim().slice(0, 80);
    const cleanEvidence = sanitizeExternalLink(payload.evidence_link);
    if (!cleanName || !cleanMission) {
      pushToast('error', 'Entity name and mission/recognition summary are required.');
      return null;
    }
    if (!cleanCountry || !cleanCity) {
      pushToast('error', 'Entity country and city are required.');
      return null;
    }
    if (!cleanEvidence) {
      pushToast(
        'error',
        'A valid https:// recognition evidence link (registry charter, official portal, or family/organization record) is required.'
      );
      return null;
    }

    const id = makeId('ent');
    const entityCode = `ENT-${new Date().getFullYear()}-${String(entities.length + 101).padStart(3, '0')}`;
    const creatorAuth = firebaseUser?.uid || currentProfile.uid;
    const creatorUid = currentProfile.universal_id;
    const nowIso = new Date().toISOString();
    const absentDays = Math.min(3650, Math.max(30, Math.round(Number(payload.absent_period_days) || 180)));

    const cleanSuccessorUid = (payload.successor_uid || '').trim().toUpperCase();
    const cleanSuccessorEmail = (payload.successor_email || '').trim().toLowerCase();
    const matchedSuccessor =
      (cleanSuccessorUid
        ? profiles.find((p) => p.universal_id.toUpperCase() === cleanSuccessorUid)
        : undefined) ||
      (cleanSuccessorEmail
        ? profiles.find((p) => (p.email || '').toLowerCase() === cleanSuccessorEmail)
        : undefined);

    const record: CooperativeEntity = {
      id,
      entity_code: entityCode,
      entity_type: payload.entity_type,
      name: cleanName,
      registration_number: (payload.registration_number || '').trim().slice(0, 80),
      mission_summary: cleanMission,
      country: cleanCountry,
      city: cleanCity,
      district: (payload.district || '').trim().slice(0, 100),
      location:
        (payload.location || '').trim().slice(0, 160) ||
        [payload.district, cleanCity, cleanCountry].filter(Boolean).join(', ').slice(0, 160),
      google_map_link: sanitizeExternalLink(payload.google_map_link) || '',
      contact_info: (payload.contact_info || '').trim().slice(0, 200),
      evidence_link: cleanEvidence,
      additional_evidence_links: [],
      creator_uid: creatorUid,
      creator_auth_uid: creatorAuth,
      founder_uid: creatorUid,
      founder_auth_uid: creatorAuth,
      ceo_uid: creatorUid,
      ceo_auth_uid: creatorAuth,
      controlling_uids: [creatorUid],
      controlling_auth_uids: [creatorAuth],
      members: [creatorUid],
      delegates: [],
      ceo_votes: [],
      absent_period_days: absentDays,
      last_ceo_active_at: nowIso,
      successor_uid: matchedSuccessor?.universal_id || cleanSuccessorUid,
      successor_auth_uid: matchedSuccessor?.uid || '',
      successor_email: cleanSuccessorEmail || matchedSuccessor?.email || '',
      verification_status: 'Pending Verification',
      obligation_status: 'None',
      created_at: nowIso,
      updated_at: nowIso,
    };

    setLocalEntities((prev) => [record, ...prev]);

    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'entities', id), {
          entity_code: record.entity_code,
          entity_type: record.entity_type,
          name: record.name,
          registration_number: record.registration_number || '',
          mission_summary: record.mission_summary,
          country: record.country,
          city: record.city,
          district: record.district || '',
          location: record.location || '',
          google_map_link: record.google_map_link || '',
          contact_info: record.contact_info || '',
          evidence_link: record.evidence_link,
          additional_evidence_links: [],
          creator_uid: record.creator_uid,
          creator_auth_uid: firebaseUser.uid,
          founder_uid: record.founder_uid,
          founder_auth_uid: firebaseUser.uid,
          ceo_uid: record.ceo_uid,
          ceo_auth_uid: firebaseUser.uid,
          controlling_uids: record.controlling_uids,
          controlling_auth_uids: [firebaseUser.uid],
          members: record.members,
          delegates: [],
          ceo_votes: [],
          absent_period_days: absentDays,
          last_ceo_active_at: nowIso,
          successor_uid: record.successor_uid || '',
          successor_auth_uid: record.successor_auth_uid || '',
          successor_email: record.successor_email || '',
          verification_status: 'Pending Verification',
          obligation_status: 'None',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        setLocalEntities((prev) => prev.filter((e) => e.id !== id));
        handleFirestoreError(err, OperationType.CREATE, `entities/${id}`);
        return null;
      }
    }

    await emitAdminAlert(
      `New ${record.entity_type} Entity Awaiting Verification`,
      `${creatorUid} registered ${record.name} (${record.entity_code}) with evidence ${cleanEvidence}. Schedule Video Call inspection if needed.`
    );
    pushToast(
      'success',
      `${record.entity_type} Entity "${record.name}" (${record.entity_code}) registered. Submitted for Admin review / optional Video Call verification.`
    );
    return record;
  };

  const updateEntity: AliradaContextValue['updateEntity'] = async (entityId, patch) => {
    if (!requireVerifiedAuth()) return false;
    const existing = entities.find((e) => e.id === entityId);
    if (!existing) return false;
    if (!isAdmin && !isCeoOrOwnerOfProjectOrEntity(currentProfile, undefined, existing)) {
      pushToast('error', 'Only the Entity CEO, Founder/Owner, or Admin can edit this Entity.');
      return false;
    }

    if (patch.name !== undefined && !patch.name.trim()) {
      pushToast('error', 'Official Entity Name is required.');
      return false;
    }
    if (patch.mission_summary !== undefined && !patch.mission_summary.trim()) {
      pushToast('error', 'Mission & recognition summary is required.');
      return false;
    }
    if (patch.country !== undefined && !patch.country.trim()) {
      pushToast('error', 'Entity country is required.');
      return false;
    }
    if (patch.city !== undefined && !patch.city.trim()) {
      pushToast('error', 'Entity city is required.');
      return false;
    }

    let cleanEvidence: string | undefined;
    if (patch.evidence_link !== undefined) {
      const sanitized = sanitizeExternalLink(patch.evidence_link);
      if (!sanitized || !/^https?:\/\//i.test(sanitized)) {
        pushToast(
          'error',
          'A valid https:// recognition evidence link is required.'
        );
        return false;
      }
      cleanEvidence = sanitized;
    }

    let cleanMapLink: string | undefined;
    if (patch.google_map_link !== undefined) {
      const trimmedMap = patch.google_map_link.trim();
      if (trimmedMap) {
        const sanitizedMap = sanitizeExternalLink(trimmedMap);
        if (!sanitizedMap) {
          pushToast('error', 'Google Maps link must be a valid http(s):// URL.');
          return false;
        }
        cleanMapLink = sanitizedMap;
      } else {
        cleanMapLink = '';
      }
    }

    const successorPatch: {
      successor_uid?: string;
      successor_auth_uid?: string;
      successor_email?: string;
    } = {};
    if (patch.successor_uid !== undefined || patch.successor_email !== undefined) {
      const rawSucUid = (patch.successor_uid ?? existing.successor_uid ?? '').trim().toUpperCase();
      const rawSucEmail = (patch.successor_email ?? existing.successor_email ?? '').trim().toLowerCase();
      if (!rawSucUid && !rawSucEmail) {
        successorPatch.successor_uid = '';
        successorPatch.successor_auth_uid = '';
        successorPatch.successor_email = '';
      } else {
        const matchedSuccessor =
          (rawSucUid
            ? profiles.find((p) => p.universal_id.toUpperCase() === rawSucUid)
            : undefined) ||
          (rawSucEmail
            ? profiles.find((p) => (p.email || '').toLowerCase() === rawSucEmail)
            : undefined);
        successorPatch.successor_uid = matchedSuccessor?.universal_id || rawSucUid;
        successorPatch.successor_auth_uid = matchedSuccessor?.uid || '';
        successorPatch.successor_email = rawSucEmail || matchedSuccessor?.email || '';
      }
    }

    const nextCountry = (patch.country !== undefined ? patch.country.trim() : existing.country).slice(0, 80);
    const nextCity = (patch.city !== undefined ? patch.city.trim() : existing.city).slice(0, 80);
    const nextDistrict = (patch.district !== undefined ? patch.district.trim() : existing.district || '').slice(0, 100);
    const computedLocation =
      patch.location !== undefined
        ? patch.location.trim().slice(0, 160)
        : [nextDistrict, nextCity, nextCountry].filter(Boolean).join(', ').slice(0, 160);

    const nowIso = new Date().toISOString();
    const cleanPatch: Partial<CooperativeEntity> = {
      ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 160) } : {}),
      ...(patch.entity_type !== undefined ? { entity_type: patch.entity_type } : {}),
      ...(patch.registration_number !== undefined
        ? { registration_number: patch.registration_number.trim().slice(0, 80) }
        : {}),
      ...(patch.mission_summary !== undefined
        ? { mission_summary: patch.mission_summary.trim().slice(0, 2000) }
        : {}),
      ...(patch.country !== undefined ? { country: nextCountry } : {}),
      ...(patch.city !== undefined ? { city: nextCity } : {}),
      ...(patch.district !== undefined ? { district: nextDistrict } : {}),
      ...(patch.location !== undefined ||
      patch.country !== undefined ||
      patch.city !== undefined ||
      patch.district !== undefined
        ? { location: computedLocation }
        : {}),
      ...(cleanMapLink !== undefined ? { google_map_link: cleanMapLink } : {}),
      ...(patch.contact_info !== undefined
        ? { contact_info: patch.contact_info.trim().slice(0, 200) }
        : {}),
      ...(cleanEvidence !== undefined ? { evidence_link: cleanEvidence } : {}),
      ...(patch.absent_period_days !== undefined
        ? {
            absent_period_days: Math.min(
              3650,
              Math.max(30, Math.round(Number(patch.absent_period_days) || 180))
            ),
          }
        : {}),
      ...successorPatch,
      last_ceo_active_at: nowIso,
      updated_at: nowIso,
    };

    setLocalEntities((prev) =>
      prev.map((e) => (e.id === entityId ? { ...e, ...cleanPatch } : e))
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.entities.has(entityId)) {
      try {
        const firestorePatch: Record<string, unknown> = {
          last_ceo_active_at: nowIso,
          updatedAt: serverTimestamp(),
        };
        (
          [
            'name',
            'entity_type',
            'registration_number',
            'mission_summary',
            'country',
            'city',
            'district',
            'location',
            'google_map_link',
            'contact_info',
            'evidence_link',
            'absent_period_days',
            'successor_uid',
            'successor_auth_uid',
            'successor_email',
          ] as const
        ).forEach((k) => {
          if (cleanPatch[k] !== undefined) firestorePatch[k] = cleanPatch[k];
        });
        await updateDoc(doc(db, 'entities', entityId), firestorePatch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `entities/${entityId}`);
        return false;
      }
    }
    pushToast('success', `${cleanPatch.name || existing.name} updated.`);
    return true;
  };

  const addEntityDelegate: AliradaContextValue['addEntityDelegate'] = async (
    entityId,
    delegateUid,
    delegateEmail,
    role
  ) => {
    if (!requireVerifiedAuth()) return false;
    const existing = entities.find((e) => e.id === entityId);
    if (!existing) return false;
    if (!isAdmin && !isControllerOfProjectOrEntity(currentProfile, undefined, existing)) {
      pushToast('error', 'Only Entity Founders, CEOs, or Admins can add delegates/controllers.');
      return false;
    }
    const cleanUidInput = delegateUid.trim().toUpperCase();
    const cleanEmailInput = delegateEmail.trim().toLowerCase();
    const matched =
      (cleanUidInput
        ? profiles.find((p) => p.universal_id.toUpperCase() === cleanUidInput)
        : undefined) ||
      (cleanEmailInput
        ? profiles.find((p) => (p.email || '').toLowerCase() === cleanEmailInput)
        : undefined);
    const resolvedUid = matched?.universal_id || cleanUidInput;
    const resolvedAuth = matched?.uid || '';
    const resolvedEmail = cleanEmailInput || matched?.email || '';
    if (!resolvedUid) {
      pushToast('error', 'Enter a valid member UID or email to assign as delegate.');
      return false;
    }

    const newDelegate = {
      uid: resolvedUid,
      ...(resolvedAuth ? { auth_uid: resolvedAuth } : {}),
      email: resolvedEmail,
      role: role.trim().slice(0, 80) || 'Delegate',
      added_at: new Date().toISOString(),
    };
    const nextDelegates = [
      ...existing.delegates.filter((d) => d.uid.toUpperCase() !== resolvedUid.toUpperCase()),
      newDelegate,
    ];
    const nextMembers = Array.from(new Set([...existing.members, resolvedUid]));
    const nextCtrlUids = Array.from(new Set([...existing.controlling_uids, resolvedUid]));
    const nextCtrlAuthUids = Array.from(
      new Set([...existing.controlling_auth_uids, ...(resolvedAuth ? [resolvedAuth] : [])])
    );

    setLocalEntities((prev) =>
      prev.map((e) =>
        e.id === entityId
          ? {
              ...e,
              delegates: nextDelegates,
              members: nextMembers,
              controlling_uids: nextCtrlUids,
              controlling_auth_uids: nextCtrlAuthUids,
            }
          : e
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.entities.has(entityId)) {
      try {
        await updateDoc(doc(db, 'entities', entityId), {
          delegates: nextDelegates,
          members: nextMembers,
          controlling_uids: nextCtrlUids,
          controlling_auth_uids: nextCtrlAuthUids,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `entities/${entityId}`);
        return false;
      }
    }
    pushToast('success', `${resolvedUid} added as ${newDelegate.role} on ${existing.name}.`);
    return true;
  };

  const removeEntityDelegate: AliradaContextValue['removeEntityDelegate'] = async (
    entityId,
    delegateUid
  ) => {
    if (!requireVerifiedAuth()) return false;
    const existing = entities.find((e) => e.id === entityId);
    if (!existing) return false;
    if (!isAdmin && !isControllerOfProjectOrEntity(currentProfile, undefined, existing)) {
      pushToast('error', 'Only Entity Founders, CEOs, or Admins can remove delegates.');
      return false;
    }
    const targetUpper = delegateUid.trim().toUpperCase();
    if (
      targetUpper === existing.founder_uid.toUpperCase() ||
      targetUpper === existing.ceo_uid.toUpperCase()
    ) {
      pushToast('error', 'Cannot remove the active CEO or Founder directly. Elect/transfer CEO first.');
      return false;
    }
    const removed = existing.delegates.find((d) => d.uid.toUpperCase() === targetUpper);
    const nextDelegates = existing.delegates.filter((d) => d.uid.toUpperCase() !== targetUpper);
    const nextCtrlUids = existing.controlling_uids.filter((u) => u.toUpperCase() !== targetUpper);
    const nextCtrlAuthUids = removed?.auth_uid
      ? existing.controlling_auth_uids.filter((a) => a !== removed.auth_uid)
      : existing.controlling_auth_uids;

    setLocalEntities((prev) =>
      prev.map((e) =>
        e.id === entityId
          ? {
              ...e,
              delegates: nextDelegates,
              controlling_uids: nextCtrlUids,
              controlling_auth_uids: nextCtrlAuthUids,
            }
          : e
      )
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.entities.has(entityId)) {
      try {
        await updateDoc(doc(db, 'entities', entityId), {
          delegates: nextDelegates,
          controlling_uids: nextCtrlUids,
          controlling_auth_uids: nextCtrlAuthUids,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `entities/${entityId}`);
        return false;
      }
    }
    pushToast('success', `Delegate ${targetUpper} removed from ${existing.name}.`);
    return true;
  };

  const voteEntityCeo: AliradaContextValue['voteEntityCeo'] = async (entityId, candidateUid) => {
    if (!requireVerifiedAuth()) return false;
    const existing = entities.find((e) => e.id === entityId);
    if (!existing) return false;
    const cleanCand = candidateUid.trim().toUpperCase();
    const candProf = profiles.find((p) => p.universal_id.toUpperCase() === cleanCand);
    if (!candProf) {
      pushToast('error', `Candidate UID ${cleanCand} was not found.`);
      return false;
    }

    const myUid = currentProfile.universal_id;
    const nextVotes = [
      ...existing.ceo_votes.filter((v) => !v.toUpperCase().startsWith(`${myUid.toUpperCase()}:`)),
      `${myUid}:${cleanCand}`,
    ];

    const tally: Record<string, number> = {};
    nextVotes.forEach((v) => {
      const [, cand] = v.split(':');
      if (cand) {
        const up = cand.trim().toUpperCase();
        tally[up] = (tally[up] || 0) + 1;
      }
    });
    const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
    const topCand = sorted[0];
    const secondCand = sorted[1];
    const isStrictWinner =
      topCand &&
      (!secondCand || topCand[1] > secondCand[1]) &&
      topCand[1] >= (existing.members.length <= 2 ? 1 : 2);

    const canUpdateCeoFields =
      isAdmin ||
      isControllerOfProjectOrEntity(currentProfile, undefined, existing) ||
      existing.members.some((m) => m.toUpperCase() === myUid.toUpperCase()) ||
      existing.successor_auth_uid === (firebaseUser?.uid || currentProfile.uid);

    const shouldPromoteCeo = Boolean(
      isStrictWinner && canUpdateCeoFields && topCand[0] !== existing.ceo_uid.toUpperCase()
    );
    const nextCeoProf = shouldPromoteCeo
      ? profiles.find((p) => p.universal_id.toUpperCase() === topCand[0])
      : undefined;
    const nowIso = new Date().toISOString();

    const nextCeoUid = shouldPromoteCeo && nextCeoProf ? nextCeoProf.universal_id : existing.ceo_uid;
    const nextCeoAuthUid = shouldPromoteCeo && nextCeoProf ? nextCeoProf.uid : existing.ceo_auth_uid;
    const nextCtrlUids = shouldPromoteCeo
      ? Array.from(new Set([...existing.controlling_uids, nextCeoUid]))
      : existing.controlling_uids;
    const nextCtrlAuthUids = shouldPromoteCeo
      ? Array.from(new Set([...existing.controlling_auth_uids, ...(nextCeoAuthUid ? [nextCeoAuthUid] : [])]))
      : existing.controlling_auth_uids;

    setLocalEntities((prev) =>
      prev.map((e) =>
        e.id === entityId
          ? {
              ...e,
              ceo_votes: nextVotes,
              ceo_uid: nextCeoUid,
              ceo_auth_uid: nextCeoAuthUid,
              controlling_uids: nextCtrlUids,
              controlling_auth_uids: nextCtrlAuthUids,
              ...(shouldPromoteCeo ? { last_ceo_active_at: nowIso } : {}),
              updated_at: nowIso,
            }
          : e
      )
    );

    if (isLiveFirestore && firebaseUser && !SEED_IDS.entities.has(entityId)) {
      try {
        if (shouldPromoteCeo) {
          await updateDoc(doc(db, 'entities', entityId), {
            ceo_votes: nextVotes,
            ceo_uid: nextCeoUid,
            ceo_auth_uid: nextCeoAuthUid,
            controlling_uids: nextCtrlUids,
            controlling_auth_uids: nextCtrlAuthUids,
            last_ceo_active_at: nowIso,
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'entities', entityId), {
            ceo_votes: nextVotes,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `entities/${entityId}`);
        return false;
      }
    }

    pushToast(
      'success',
      shouldPromoteCeo
        ? `Changeable CEO election transferred leadership of ${existing.name} to ${nextCeoUid}.`
        : `CEO vote updated to ${cleanCand} on ${existing.name} (${nextVotes.length} active ballot(s)).`
    );
    return true;
  };

  const triggerEntityAbsentSuccession: AliradaContextValue['triggerEntityAbsentSuccession'] = async (
    entityId
  ) => {
    if (!requireVerifiedAuth()) return false;
    const existing = entities.find((e) => e.id === entityId);
    if (!existing) return false;
    const lastActiveMs = new Date(existing.last_ceo_active_at || existing.created_at).getTime();
    const daysElapsed = Math.floor((Date.now() - lastActiveMs) / (1000 * 60 * 60 * 24));
    if (!isAdmin && daysElapsed < existing.absent_period_days) {
      pushToast(
        'warning',
        `Absent period not yet reached (${daysElapsed}/${existing.absent_period_days} days since last CEO activity). Use Changeable CEO Vote or wait ${existing.absent_period_days - daysElapsed} more day(s).`
      );
      return false;
    }

    const canTrigger =
      isAdmin ||
      isControllerOfProjectOrEntity(currentProfile, undefined, existing) ||
      existing.successor_auth_uid === (firebaseUser?.uid || currentProfile.uid) ||
      existing.members.some((m) => m.toUpperCase() === currentProfile.universal_id.toUpperCase());
    if (!canTrigger) {
      pushToast('error', 'Only Entity members, delegates, designated successor, or Admin can execute absent-period succession.');
      return false;
    }

    const tally: Record<string, number> = {};
    existing.ceo_votes.forEach((v) => {
      const [, cand] = v.split(':');
      if (cand && cand.trim().toUpperCase() !== existing.ceo_uid.toUpperCase()) {
        const up = cand.trim().toUpperCase();
        tally[up] = (tally[up] || 0) + 1;
      }
    });
    const topVotedUid = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0];
    const candidateUid =
      (existing.successor_uid &&
      existing.successor_uid.toUpperCase() !== existing.ceo_uid.toUpperCase()
        ? existing.successor_uid
        : '') ||
      topVotedUid ||
      existing.delegates.find((d) => d.uid.toUpperCase() !== existing.ceo_uid.toUpperCase())?.uid ||
      existing.members.find((m) => m.toUpperCase() !== existing.ceo_uid.toUpperCase()) ||
      '';

    const nextCeoProf = candidateUid
      ? profiles.find((p) => p.universal_id.toUpperCase() === candidateUid.toUpperCase())
      : undefined;
    if (!nextCeoProf) {
      pushToast(
        'error',
        'No distinct designated successor, elected candidate, or delegate UID is configured to inherit CEO leadership.'
      );
      return false;
    }

    const nowIso = new Date().toISOString();
    const nextCtrlUids = Array.from(new Set([...existing.controlling_uids, nextCeoProf.universal_id]));
    const nextCtrlAuthUids = Array.from(
      new Set([...existing.controlling_auth_uids, ...(nextCeoProf.uid ? [nextCeoProf.uid] : [])])
    );

    setLocalEntities((prev) =>
      prev.map((e) =>
        e.id === entityId
          ? {
              ...e,
              ceo_uid: nextCeoProf.universal_id,
              ceo_auth_uid: nextCeoProf.uid,
              controlling_uids: nextCtrlUids,
              controlling_auth_uids: nextCtrlAuthUids,
              last_ceo_active_at: nowIso,
              updated_at: nowIso,
            }
          : e
      )
    );

    if (isLiveFirestore && firebaseUser && !SEED_IDS.entities.has(entityId)) {
      try {
        await updateDoc(doc(db, 'entities', entityId), {
          ceo_uid: nextCeoProf.universal_id,
          ceo_auth_uid: nextCeoProf.uid,
          controlling_uids: nextCtrlUids,
          controlling_auth_uids: nextCtrlAuthUids,
          last_ceo_active_at: nowIso,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `entities/${entityId}`);
        return false;
      }
    }
    pushToast(
      'success',
      `Absent-period succession completed: ${nextCeoProf.universal_id} is now CEO of ${existing.name}.`
    );
    return true;
  };

  const sendEntityVideoCallInvite: AliradaContextValue['sendEntityVideoCallInvite'] = async (
    entityId,
    roomUrl,
    note
  ) => {
    if (!requireVerifiedAuth() || !isAdmin) return false;
    const target = entities.find((e) => e.id === entityId);
    if (!target) return false;
    const cleanRoom = sanitizeExternalLink(roomUrl);
    if (!cleanRoom) {
      pushToast('error', 'Please provide a valid https:// video call room link.');
      return false;
    }
    const cleanNote = (note || '').trim().slice(0, 300);

    setLocalEntities((prev) =>
      prev.map((e) =>
        e.id === entityId
          ? { ...e, video_call_room_url: cleanRoom, ...(cleanNote ? { verification_note: cleanNote } : {}) }
          : e
      )
    );

    const notifId = makeId('notif');
    const notifRecord: PlatformNotification = {
      id: notifId,
      actor_uid: currentProfile.universal_id,
      target_uid: target.ceo_uid,
      target_auth_uid: target.ceo_auth_uid,
      title: `Entity Video Call Verification · ${target.entity_code}`,
      message: `Admin (${currentProfile.universal_id}) invited CEO/Founder of ${target.name} to a video call verification: ${cleanRoom}${cleanNote ? ` · ${cleanNote}` : ''}`,
      is_admin_alert: false,
      read: false,
      created_at: new Date().toISOString(),
    };
    setLocalNotifications((prev) => [notifRecord, ...prev]);

    if (isLiveFirestore && firebaseUser && isAdmin) {
      try {
        if (!SEED_IDS.entities.has(entityId)) {
          await updateDoc(doc(db, 'entities', entityId), {
            video_call_room_url: cleanRoom,
            ...(cleanNote ? { verification_note: cleanNote } : {}),
            updatedAt: serverTimestamp(),
          });
        }
        if (target.ceo_auth_uid) {
          await setDoc(doc(db, 'notifications', notifId), {
            actor_uid: notifRecord.actor_uid,
            target_uid: notifRecord.target_uid,
            target_auth_uid: notifRecord.target_auth_uid,
            title: notifRecord.title,
            message: notifRecord.message,
            is_admin_alert: false,
            read: false,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `entities/${entityId}`);
      }
    }
    pushToast('success', `Entity video call verification invite sent to ${target.ceo_uid} (${target.name}).`);
    return true;
  };

  const recordEntityVideoVerification: AliradaContextValue['recordEntityVideoVerification'] = async (
    entityId,
    status,
    roomUrl,
    note
  ) => {
    if (!requireVerifiedAuth() || !isAdmin) return false;
    const target = entities.find((e) => e.id === entityId);
    if (!target) return false;
    const nowIso = new Date().toISOString();
    const cleanRoom = roomUrl ? sanitizeExternalLink(roomUrl) || '' : target.video_call_room_url || '';
    const cleanNote = (note || `Admin entity verification: ${status}`).trim().slice(0, 500);

    setLocalEntities((prev) =>
      prev.map((e) =>
        e.id === entityId
          ? {
              ...e,
              verification_status: status,
              video_verified_at: nowIso,
              video_verified_by_uid: currentProfile.universal_id,
              video_call_room_url: cleanRoom,
              verification_note: cleanNote,
              updated_at: nowIso,
            }
          : e
      )
    );

    const notifId = makeId('notif');
    const notifRecord: PlatformNotification = {
      id: notifId,
      actor_uid: currentProfile.universal_id,
      target_uid: target.ceo_uid,
      target_auth_uid: target.ceo_auth_uid,
      title: `Entity Verification Status: ${status}`,
      message: `${target.name} (${target.entity_code}) marked ${status} by Admin ${currentProfile.universal_id}. ${cleanNote}`,
      is_admin_alert: false,
      read: false,
      created_at: nowIso,
    };
    setLocalNotifications((prev) => [notifRecord, ...prev]);

    if (isLiveFirestore && firebaseUser && isAdmin) {
      try {
        if (!SEED_IDS.entities.has(entityId)) {
          await updateDoc(doc(db, 'entities', entityId), {
            verification_status: status,
            video_verified_at: nowIso,
            video_verified_by_uid: currentProfile.universal_id,
            video_call_room_url: cleanRoom,
            verification_note: cleanNote,
            updatedAt: serverTimestamp(),
          });
        }
        if (target.ceo_auth_uid) {
          await setDoc(doc(db, 'notifications', notifId), {
            actor_uid: notifRecord.actor_uid,
            target_uid: notifRecord.target_uid,
            target_auth_uid: notifRecord.target_auth_uid,
            title: notifRecord.title,
            message: notifRecord.message,
            is_admin_alert: false,
            read: false,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `entities/${entityId}`);
      }
    }
    pushToast('success', `${target.name} verification status updated to ${status}.`);
    return true;
  };

  const saveGovernanceDelegate: AliradaContextValue['saveGovernanceDelegate'] = async (payload) => {
    if (!requireVerifiedAuth()) return false;
    const id = makeId('gov');
    const rec: GovernanceDelegate = {
      id,
      scope: payload.scope,
      principal_uid: currentProfile.universal_id,
      principal_auth_uid: firebaseUser?.uid || currentProfile.uid,
      entity_name: payload.entity_name.trim(),
      delegate_email: payload.delegate_email.trim(),
      delegate_uid: payload.delegate_uid?.trim() || '',
      delegated_tasks: payload.delegated_tasks,
      ceo_votes: [],
      successor_email: payload.successor_email?.trim() || '',
      absent_period_days: payload.absent_period_days,
      updated_at: new Date().toISOString(),
    };
    setLocalGov((prev) => [rec, ...prev]);
    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'governance_delegates', id), {
          scope: rec.scope,
          principal_uid: rec.principal_uid,
          principal_auth_uid: firebaseUser.uid,
          entity_name: rec.entity_name,
          delegate_email: rec.delegate_email,
          delegate_uid: rec.delegate_uid || '',
          delegated_tasks: rec.delegated_tasks,
          ceo_votes: rec.ceo_votes,
          successor_email: rec.successor_email || '',
          absent_period_days: rec.absent_period_days,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `governance_delegates/${id}`);
      }
    }
    pushToast(
      'success',
      payload.scope === 'PLATFORM' && !isRootAdmin
        ? 'Platform charter saved. Note: Super Admin Console delegation must be granted by amrelyon@gmail.com in the Admin Console.'
        : `${payload.scope} delegation record saved.`
    );
    return true;
  };

  const voteForCeo: AliradaContextValue['voteForCeo'] = async (governanceId, candidateUid) => {
    if (!requireVerifiedAuth()) return;
    const gov = governanceDelegates.find((g) => g.id === governanceId);
    if (!gov) return;
    const myUid = currentProfile.universal_id;
    const filtered = gov.ceo_votes.filter((v) => !v.startsWith(`${myUid}:`));
    const nextVotes = [...filtered, `${myUid}:${candidateUid}`];
    setLocalGov((prev) =>
      prev.map((g) => (g.id === governanceId ? { ...g, ceo_votes: nextVotes } : g))
    );
    if (isLiveFirestore && firebaseUser && !SEED_IDS.gov.has(governanceId)) {
      try {
        await updateDoc(doc(db, 'governance_delegates', governanceId), {
          ceo_votes: nextVotes,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `governance_delegates/${governanceId}`);
      }
    }
    pushToast('success', `CEO vote updated to ${candidateUid}.`);
  };

  const submitUserReport: AliradaContextValue['submitUserReport'] = async (
    targetType,
    targetId,
    reason,
    options
  ) => {
    if (!requireVerifiedAuth()) return false;
    const id = makeId('rpt');
    const report: UserReport = {
      id,
      report_code: `RPT-${new Date().getFullYear()}-${String(userReports.length + 10)}`,
      reporter_uid: currentProfile.universal_id,
      reporter_auth_uid: firebaseUser?.uid || currentProfile.uid,
      reporter_email: currentProfile.email || firebaseUser?.email || 'member@alirada.org',
      reported_uid: options?.reportedUid || '',
      target_type: targetType,
      target_id: targetId,
      target_snapshot: options?.snapshot?.slice(0, 1500) || '',
      reason: reason.trim(),
      admin_comment: '',
      admin_action_taken: '',
      status: 'Open',
      created_at: new Date().toISOString(),
    };
    setLocalReports((prev) => [report, ...prev]);
    if (isLiveFirestore && firebaseUser) {
      try {
        await setDoc(doc(db, 'user_reports', id), {
          report_code: report.report_code,
          reporter_uid: report.reporter_uid || '',
          reporter_auth_uid: firebaseUser.uid,
          reporter_email: report.reporter_email,
          reported_uid: report.reported_uid || '',
          target_type: report.target_type,
          target_id: report.target_id,
          target_snapshot: report.target_snapshot || '',
          reason: report.reason,
          admin_comment: '',
          admin_action_taken: '',
          status: 'Open',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `user_reports/${id}`);
      }
    }
    await emitAdminAlert(
      'New User Report',
      `${report.reporter_uid || 'Member'} reported ${report.target_type} (${report.target_id}${report.reported_uid ? ` · UID ${report.reported_uid}` : ''}): ${report.reason}`
    );
    pushToast('success', `Report ${report.report_code} submitted with examined data for admin review.`);
    return true;
  };

  const resolveUserReport: AliradaContextValue['resolveUserReport'] = async (
    reportId,
    status,
    adminComment,
    actionTaken
  ) => {
    if (!requireVerifiedAuth() || !isAdmin) return;
    setLocalReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status,
              ...(adminComment !== undefined ? { admin_comment: adminComment } : {}),
              ...(actionTaken !== undefined ? { admin_action_taken: actionTaken } : {}),
            }
          : r
      )
    );
    if (isLiveFirestore && firebaseUser && isAdmin) {
      try {
        await updateDoc(doc(db, 'user_reports', reportId), {
          status,
          ...(adminComment !== undefined ? { admin_comment: adminComment.slice(0, 1000) } : {}),
          ...(actionTaken !== undefined ? { admin_action_taken: actionTaken.slice(0, 160) } : {}),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `user_reports/${reportId}`);
      }
    }
    pushToast('success', `Report updated (${status}).`);
  };

  const updateSystemConfig: AliradaContextValue['updateSystemConfig'] = async (patch) => {
    if (!requireVerifiedAuth() || !isAdmin) return;
    const prevPeg = Math.max(0.01, Number(systemConfig.karam_usd_peg ?? INITIAL_KARAM_USD_REFERENCE));
    const incomingPeg =
      patch.karam_usd_peg !== undefined
        ? Math.max(0.01, Number(Number(patch.karam_usd_peg).toFixed(4)) || INITIAL_KARAM_USD_REFERENCE)
        : prevPeg;
    const pegChanged = patch.karam_usd_peg !== undefined && Math.abs(incomingPeg - prevPeg) > 0.00001;
    const nowIso = new Date().toISOString();
    const actorUid = currentProfile.universal_id || 'UID-1';
    const cleanedReason =
      (patch.karam_peg_adjustment_reason ?? systemConfig.karam_peg_adjustment_reason ?? '')
        .trim()
        .slice(0, 240) || 'Global economic & purchasing power preservation adjustment';
    const prevHistory = Array.isArray(systemConfig.karam_peg_history)
      ? systemConfig.karam_peg_history
      : [];
    const nextHistory = pegChanged
      ? [
          {
            previous_peg_usd: prevPeg,
            new_peg_usd: incomingPeg,
            reason: cleanedReason,
            adjusted_by_uid: actorUid,
            adjusted_at: nowIso,
          },
          ...prevHistory,
        ].slice(0, 25)
      : (patch.karam_peg_history ?? prevHistory).slice(0, 25);

    const next: SystemConfigState = {
      ...systemConfig,
      ...patch,
      karam_usd_peg: incomingPeg,
      karam_peg_initial_usd: systemConfig.karam_peg_initial_usd ?? 10,
      karam_peg_history: nextHistory,
      ...(pegChanged
        ? {
            karam_peg_updated_at: nowIso,
            karam_peg_updated_by_uid: actorUid,
            karam_peg_adjustment_reason: cleanedReason,
          }
        : {}),
    };
    setSystemConfig(next);
    if (isLiveFirestore && firebaseUser && isAdmin) {
      try {
        await setDoc(
          doc(db, 'system_config', 'platform'),
          {
            key: 'platform',
            value: next,
            category: 'governance',
            description: 'Global Alirada platform settings',
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'system_config/platform');
      }
    }
    pushToast(
      'success',
      pegChanged
        ? `Karam USD reference updated ($${prevPeg.toFixed(4)} → $${incomingPeg.toFixed(4)} USD / KRM).`
        : 'System configuration updated.'
    );
  };

  const applyAdminDiscipline: AliradaContextValue['applyAdminDiscipline'] = async (
    targetProfileId,
    action,
    penaltyPoints = 0,
    reason = ''
  ) => {
    if (!requireVerifiedAuth() || !isAdmin) return;
    const target = profiles.find((p) => p.id === targetProfileId);
    if (!target) return;
    const nextStatus: AliradaProfile['user_status'] =
      action === 'FREEZE'
        ? 'Frozen'
        : action === 'LEGAL_BLOCK'
          ? 'Blocked'
          : action === 'RESTORE'
            ? 'Active'
            : target.user_status;
    const nextPenalty =
      action === 'PENALTY' ? target.penalty_score + penaltyPoints : action === 'RESTORE' ? 0 : target.penalty_score;

    setLocalProfiles((prev) =>
      prev.map((p) =>
        p.id === targetProfileId
          ? { ...p, user_status: nextStatus, penalty_score: nextPenalty, block_reason: reason }
          : p
      )
    );
    if (isLiveFirestore && firebaseUser && isAdmin && !SEED_IDS.profiles.has(targetProfileId)) {
      try {
        await updateDoc(doc(db, 'profiles', target.uid), {
          user_status: nextStatus,
          penalty_score: nextPenalty,
          updatedAt: serverTimestamp(),
        });
        await setDoc(
          doc(db, 'profiles_private', target.uid),
          {
            block_reason: reason || '',
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `profiles/${targetProfileId}`);
      }
    }
    pushToast('success', `Discipline "${action}" applied to ${target.universal_id}.`);
  };

  const sendVideoCallInvite: AliradaContextValue['sendVideoCallInvite'] = async (
    targetProfileId,
    roomUrl,
    note
  ) => {
    if (!requireVerifiedAuth() || !isAdmin) return false;
    const target = profiles.find((p) => p.id === targetProfileId);
    if (!target) return false;
    const cleanRoom = sanitizeExternalLink(roomUrl);
    if (!cleanRoom) {
      pushToast('error', 'Please provide a valid https:// video call link (e.g. Jitsi / Google Meet / Zoom).');
      return false;
    }

    setLocalProfiles((prev) =>
      prev.map((p) => (p.id === targetProfileId ? { ...p, video_call_room_url: cleanRoom } : p))
    );

    const notifId = makeId('notif');
    const cleanNote = (note || '').trim();
    const notifRecord: PlatformNotification = {
      id: notifId,
      actor_uid: currentProfile.universal_id,
      target_uid: target.universal_id,
      target_auth_uid: target.uid,
      title: 'Admin Video Call Identity Verification',
      message: `Join live video verification with Admin (${currentProfile.universal_id}): ${cleanRoom}${cleanNote ? ` · Note: ${cleanNote}` : ''}`,
      is_admin_alert: false,
      read: false,
      created_at: new Date().toISOString(),
    };
    setLocalNotifications((prev) => [notifRecord, ...prev]);

    if (isLiveFirestore && firebaseUser && isAdmin) {
      try {
        if (!SEED_IDS.profiles.has(targetProfileId)) {
          await updateDoc(doc(db, 'profiles', target.uid), {
            video_call_room_url: cleanRoom,
            updatedAt: serverTimestamp(),
          });
        }
        await setDoc(doc(db, 'notifications', notifId), {
          actor_uid: notifRecord.actor_uid,
          target_uid: notifRecord.target_uid,
          target_auth_uid: notifRecord.target_auth_uid,
          title: notifRecord.title,
          message: notifRecord.message,
          is_admin_alert: false,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `profiles/${target.uid}`);
      }
    }

    pushToast('success', `Video call verification invite dispatched to ${target.universal_id}.`);
    return true;
  };

  const recordVideoVerification: AliradaContextValue['recordVideoVerification'] = async (
    targetProfileId,
    status,
    roomUrl,
    note
  ) => {
    if (!requireVerifiedAuth() || !isAdmin) return false;
    const target = profiles.find((p) => p.id === targetProfileId);
    if (!target) return false;
    const nowIso = new Date().toISOString();
    const cleanRoom = roomUrl ? sanitizeExternalLink(roomUrl) || '' : target.video_call_room_url || '';
    const cleanNote = (note || `Admin video call inspection: ${status}`).trim().slice(0, 300);

    setLocalProfiles((prev) =>
      prev.map((p) =>
        p.id === targetProfileId
          ? {
              ...p,
              image_verified_status: status,
              video_verified_at: nowIso,
              video_verified_by_uid: currentProfile.universal_id,
              video_call_room_url: cleanRoom,
            }
          : p
      )
    );
    setLocalPictureLogs((prev) =>
      prev.map((pic) =>
        pic.user_uid === target.universal_id
          ? {
              ...pic,
              verification_status: status,
              verified_by_uid: currentProfile.universal_id,
              video_call_ref: cleanRoom,
              note: cleanNote,
              updated_at: nowIso,
            }
          : pic
      )
    );

    const notifId = makeId('notif');
    const notifRecord: PlatformNotification = {
      id: notifId,
      actor_uid: currentProfile.universal_id,
      target_uid: target.universal_id,
      target_auth_uid: target.uid,
      title: `Identity Picture Status: ${status}`,
      message: `Video call inspection by ${currentProfile.universal_id} marked your profile portrait as ${status}.${cleanNote ? ` Note: ${cleanNote}` : ''}`,
      is_admin_alert: false,
      read: false,
      created_at: nowIso,
    };
    setLocalNotifications((prev) => [notifRecord, ...prev]);

    if (isLiveFirestore && firebaseUser && isAdmin) {
      try {
        if (!SEED_IDS.profiles.has(targetProfileId)) {
          await updateDoc(doc(db, 'profiles', target.uid), {
            image_verified_status: status,
            video_verified_at: nowIso,
            video_verified_by_uid: currentProfile.universal_id,
            video_call_room_url: cleanRoom,
            updatedAt: serverTimestamp(),
          });
        }
        const liveTargetPics = livePictureLogs.filter(
          (pic) => pic.user_uid === target.universal_id
        );
        for (const pic of liveTargetPics.slice(0, 5)) {
          await updateDoc(doc(db, 'profile_pictures', pic.id), {
            verification_status: status,
            verified_by_uid: currentProfile.universal_id,
            video_call_ref: cleanRoom,
            note: cleanNote,
            updatedAt: serverTimestamp(),
          });
        }
        await setDoc(doc(db, 'notifications', notifId), {
          actor_uid: notifRecord.actor_uid,
          target_uid: notifRecord.target_uid,
          target_auth_uid: notifRecord.target_auth_uid,
          title: notifRecord.title,
          message: notifRecord.message,
          is_admin_alert: false,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `profiles/${target.uid}`);
      }
    }

    pushToast('success', `${target.universal_id} portrait & video verification set to ${status}.`);
    return true;
  };

  const runDailyMicroFeeCycle = async () => {
    if (!requireVerifiedAuth() || !isAdmin) return;
    const fee = systemConfig.daily_micro_fee;
    const eligible = profiles.filter(
      (p) =>
        p.universal_id !== 'UID-1' &&
        p.user_status === 'Active' &&
        ((authMetricsMap[p.uid]?.balance ?? metricsMap[p.universal_id]?.balance ?? p.carried_balance) > 0)
    );
    const collected = Number((eligible.length * fee).toFixed(2));
    setLocalProfiles((prev) =>
      prev.map((p) =>
        eligible.some((e) => e.id === p.id)
          ? { ...p, carried_balance: Number((p.carried_balance - fee).toFixed(2)) }
          : p
      )
    );
    if (isLiveFirestore && firebaseUser && isAdmin) {
      for (const p of eligible) {
        if (!SEED_IDS.profiles.has(p.id)) {
          try {
            await updateDoc(doc(db, 'profiles', p.uid), {
              carried_balance: Number((p.carried_balance - fee).toFixed(2)),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `profiles/${p.uid}`);
          }
        }
      }
    }
    await updateSystemConfig({
      total_micro_fees_collected: Number((systemConfig.total_micro_fees_collected + collected).toFixed(2)),
    });
    pushToast(
      'success',
      `Micro-fee cycle executed: ${collected} KRM collected across ${eligible.length} active positive balances.`
    );
  };

  const approveCharityGrant: AliradaContextValue['approveCharityGrant'] = async (
    targetProfileId,
    grantType,
    amountPoints
  ) => {
    if (!requireVerifiedAuth() || !isAdmin) return;
    const target = profiles.find((p) => p.id === targetProfileId);
    if (!target) return;
    const nextCarried = Number((target.carried_balance + amountPoints).toFixed(2));
    const grantConfig = {
      enabled: true,
      grant_type: grantType,
      amount_points: amountPoints,
      last_disbursed_at: new Date().toISOString(),
    };
    setLocalProfiles((prev) =>
      prev.map((p) =>
        p.id === targetProfileId
          ? {
              ...p,
              evidence_approved: true,
              carried_balance: nextCarried,
              charity_grant_config: grantConfig,
            }
          : p
      )
    );
    if (isLiveFirestore && firebaseUser && isAdmin && !SEED_IDS.profiles.has(targetProfileId)) {
      try {
        const profRef = doc(db, 'profiles', target.uid);
        const profSnap = await getDoc(profRef);
        if (profSnap.exists()) {
          await updateDoc(profRef, {
            carried_balance: nextCarried,
            updatedAt: serverTimestamp(),
          });
          await setDoc(
            doc(db, 'profiles_private', target.uid),
            {
              evidence_approved: true,
              charity_grant_config: grantConfig,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `profiles/${targetProfileId}`);
      }
    }
    pushToast('success', `${grantType} charity grant (+${amountPoints} KRM) approved & disbursed.`);
  };

  const archiveCurrentCycle = async (nextCycleName: string) => {
    if (!requireVerifiedAuth() || !isAdmin) return;
    const nowIso = new Date().toISOString();
    const rolledProfiles = profiles.map((p) => ({
      uid: p.uid,
      id: p.id,
      nextCarried:
        authMetricsMap[p.uid]?.balance ?? metricsMap[p.universal_id]?.balance ?? p.carried_balance,
    }));
    setLocalProfiles((prev) =>
      prev.map((p) => ({
        ...p,
        carried_balance:
          authMetricsMap[p.uid]?.balance ?? metricsMap[p.universal_id]?.balance ?? p.carried_balance,
      }))
    );
    if (isLiveFirestore && firebaseUser && isAdmin) {
      for (const item of rolledProfiles) {
        if (!SEED_IDS.profiles.has(item.id)) {
          try {
            await updateDoc(doc(db, 'profiles', item.uid), {
              carried_balance: item.nextCarried,
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `profiles/${item.uid}`);
          }
        }
      }
    }
    await updateSystemConfig({
      current_cycle_name: nextCycleName.trim() || 'Cycle 2027-Q1',
      last_cycle_archived_at: nowIso,
    });
    pushToast('success', `Cycle archived. Rolled forward to "${nextCycleName}".`);
  };

  const grantAdminDelegation: AliradaContextValue['grantAdminDelegation'] = async (
    delegateEmail,
    delegateUid,
    tasks
  ) => {
    if (!requireVerifiedAuth() || !isRootAdmin || !firebaseUser) {
      pushToast('error', `Only root administrator (${ROOT_ADMIN_EMAIL}) can delegate admin tasks.`);
      return false;
    }
    const cleanEmail = delegateEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      pushToast('error', 'Please enter a valid delegate email address.');
      return false;
    }
    if (cleanEmail === ROOT_ADMIN_EMAIL) {
      pushToast('warning', 'Root administrator already holds full permissions.');
      return false;
    }
    const cleanTasks = tasks.map((t) => t.trim()).filter(Boolean);
    if (cleanTasks.length === 0) {
      pushToast('error', 'Select at least one admin task to delegate.');
      return false;
    }
    const matchedProfile = profiles.find(
      (p) => (p.email || '').toLowerCase() === cleanEmail || (delegateUid && p.universal_id === delegateUid.trim().toUpperCase())
    );
    const cleanUid = (delegateUid.trim() || matchedProfile?.universal_id || '').toUpperCase();
    const existing = adminDelegates.find((d) => d.delegate_email.toLowerCase() === cleanEmail);
    const id = existing?.id || makeId('adm_del');

    try {
      await setDoc(
        doc(db, 'admin_delegates', id),
        {
          delegate_email: cleanEmail,
          delegate_uid: cleanUid,
          tasks: cleanTasks,
          delegated_by: ROOT_ADMIN_EMAIL,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      if (matchedProfile && !SEED_IDS.profiles.has(matchedProfile.id)) {
        await setDoc(
          doc(db, 'admins', matchedProfile.uid),
          {
            uid: matchedProfile.uid,
            email: cleanEmail,
            invite_id: id,
            granted_by: ROOT_ADMIN_EMAIL,
            createdAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      pushToast('success', `Delegated ${cleanTasks.length} admin task(s) to ${cleanEmail}.`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admin_delegates/${id}`);
      return false;
    }
  };

  const repairDuplicateProfileUid: AliradaContextValue['repairDuplicateProfileUid'] = async (
    targetAuthUid,
    nextUniversalId
  ) => {
    if (!requireVerifiedAuth() || !isAdmin) return null;
    const target = profiles.find((p) => p.uid === targetAuthUid || p.id === targetAuthUid);
    if (!target || SEED_IDS.profiles.has(target.id)) return null;

    const targetEmail = (privateProfileMap[target.uid]?.email || target.email || '').toLowerCase();
    const isTargetRootAdmin = Boolean(
      targetEmail === ROOT_ADMIN_EMAIL ||
        (isRootAdmin && firebaseUser && target.uid === firebaseUser.uid)
    );
    const requestedUid = (nextUniversalId || '').trim().toUpperCase();
    const uid1InUseByOtherLive = profiles.some(
      (p) =>
        p.uid !== target.uid &&
        !SEED_IDS.profiles.has(p.id) &&
        p.universal_id.trim().toUpperCase() === 'UID-1'
    );

    const usedNums = new Set<number>([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    let maxNum = 9;
    profiles.forEach((p) => {
      if (p.uid !== target.uid && !SEED_IDS.profiles.has(p.id)) {
        const n = parseUniversalIdNumber(p.universal_id);
        if (n !== null) {
          usedNums.add(n);
          if (n > maxNum) maxNum = n;
        }
      }
    });

    let resolvedNextUid = requestedUid;
    const allowRestoreRootUid1 =
      requestedUid === 'UID-1' && isTargetRootAdmin && !uid1InUseByOtherLive;

    if (
      !allowRestoreRootUid1 &&
      (!/^UID-[0-9]+$/.test(resolvedNextUid) ||
        usedNums.has(Number(resolvedNextUid.replace('UID-', ''))))
    ) {
      let candidate = Math.max(10, maxNum + 1);
      while (usedNums.has(candidate)) {
        candidate += 1;
      }
      resolvedNextUid = `UID-${candidate}`;
    }

    const oldUid = target.universal_id;
    setLocalProfiles((prev) =>
      prev.map((p) => (p.uid === target.uid ? { ...p, universal_id: resolvedNextUid } : p))
    );
    setLocalPictureLogs((prev) =>
      prev.map((pic) => (pic.auth_uid === target.uid ? { ...pic, user_uid: resolvedNextUid } : pic))
    );

    if (isLiveFirestore && firebaseUser && isAdmin) {
      try {
        await updateDoc(doc(db, 'profiles', target.uid), {
          universal_id: resolvedNextUid,
          updatedAt: serverTimestamp(),
        });
        await setDoc(
          doc(db, 'profile_contacts', target.uid),
          {
            uid: target.uid,
            universal_id: resolvedNextUid,
            contact_visibility: target.contact_visibility || 'hidden',
            contact_info: target.contact_visibility === 'hidden' ? '' : target.contact_info || '',
            authorized_viewer_auth_uids: [],
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        const targetPics = livePictureLogs.filter((pic) => pic.auth_uid === target.uid);
        for (const pic of targetPics) {
          await updateDoc(doc(db, 'profile_pictures', pic.id), {
            user_uid: resolvedNextUid,
            updatedAt: serverTimestamp(),
          });
        }
        if (oldUid && oldUid.toUpperCase() !== 'PENDING') {
          const oldUpper = oldUid.trim().toUpperCase();
          for (const srv of liveServiceLogs) {
            if (srv.provider_auth_uid === target.uid && srv.provider_uid.toUpperCase() === oldUpper) {
              try {
                await updateDoc(doc(db, 'service_logs', srv.id), {
                  provider_uid: resolvedNextUid,
                });
              } catch {
                // continue best-effort migration
              }
            }
          }
          for (const req of liveDeductionLogs) {
            if (req.requester_auth_uid === target.uid && req.requester_uid.toUpperCase() === oldUpper) {
              try {
                await updateDoc(doc(db, 'requested_servant_logs', req.id), {
                  requester_uid: resolvedNextUid,
                });
              } catch {
                // continue best-effort migration
              }
            }
          }
          for (const ord of liveOrders) {
            const matchBuyer = ord.buyer_auth_uid === target.uid && ord.buyer_uid.toUpperCase() === oldUpper;
            const matchSeller = ord.seller_auth_uid === target.uid && ord.seller_uid.toUpperCase() === oldUpper;
            if (matchBuyer || matchSeller) {
              try {
                await updateDoc(doc(db, 'orders', ord.id), {
                  buyer_uid: matchBuyer ? resolvedNextUid : ord.buyer_uid,
                  seller_uid: matchSeller ? resolvedNextUid : ord.seller_uid,
                  updatedAt: serverTimestamp(),
                });
              } catch {
                // continue best-effort migration
              }
            }
          }
          for (const refDoc of liveRefs) {
            const matchIssuer =
              refDoc.issuer_auth_uid === target.uid && refDoc.issuer_uid.toUpperCase() === oldUpper;
            const matchCp =
              refDoc.counterparty_auth_uid === target.uid &&
              (refDoc.counterparty_uid || '').toUpperCase() === oldUpper;
            if (matchIssuer || matchCp) {
              try {
                await updateDoc(doc(db, 'transaction_refs', refDoc.id), {
                  issuer_uid: matchIssuer ? resolvedNextUid : refDoc.issuer_uid,
                  counterparty_uid: matchCp ? resolvedNextUid : refDoc.counterparty_uid || '',
                  updatedAt: serverTimestamp(),
                });
              } catch {
                // continue best-effort migration
              }
            }
          }
          for (const exc of liveExchanges) {
            const matchSeller =
              exc.seller_auth_uid === target.uid && exc.seller_uid.toUpperCase() === oldUpper;
            const matchBuyer =
              exc.buyer_auth_uid === target.uid && (exc.buyer_uid || '').toUpperCase() === oldUpper;
            if (matchSeller || matchBuyer) {
              try {
                await updateDoc(doc(db, 'point_exchanges', exc.id), {
                  seller_uid: matchSeller ? resolvedNextUid : exc.seller_uid,
                  buyer_uid: matchBuyer ? resolvedNextUid : exc.buyer_uid || '',
                  updatedAt: serverTimestamp(),
                });
              } catch {
                // continue best-effort migration
              }
            }
          }
          for (const lst of liveListings) {
            if (lst.owner_auth_uid === target.uid && lst.owner_uid.toUpperCase() === oldUpper) {
              try {
                await updateDoc(doc(db, 'listings', lst.id), {
                  owner_uid: resolvedNextUid,
                  updatedAt: serverTimestamp(),
                });
              } catch {
                // continue best-effort migration
              }
            }
          }
          for (const v of liveVotes) {
            if (v.recognizer_auth_uid === target.uid && v.recognizer_uid.toUpperCase() === oldUpper) {
              try {
                await updateDoc(doc(db, 'recognition_votes', v.id), {
                  recognizer_uid: resolvedNextUid,
                  updatedAt: serverTimestamp(),
                });
              } catch {
                // continue best-effort migration
              }
            }
          }
        }
        const notifId = makeId('notif');
        await setDoc(doc(db, 'notifications', notifId), {
          actor_uid: currentProfile.universal_id,
          target_uid: resolvedNextUid,
          target_auth_uid: target.uid,
          title: 'Universal ID Updated',
          message: `Administrator updated Universal ID from ${oldUid} to ${resolvedNextUid}.`,
          is_admin_alert: false,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `profiles/${target.uid}`);
        return null;
      }
    }

    pushToast('success', `Reassigned ${target.full_name} from ${oldUid} to ${resolvedNextUid}.`);
    return resolvedNextUid;
  };

  const revokeAdminDelegation: AliradaContextValue['revokeAdminDelegation'] = async (delegateId) => {
    if (!requireVerifiedAuth() || !isRootAdmin || !firebaseUser) {
      pushToast('error', `Only root administrator (${ROOT_ADMIN_EMAIL}) can revoke delegations.`);
      return false;
    }
    const targetDelegate = adminDelegates.find((d) => d.id === delegateId);
    try {
      await deleteDoc(doc(db, 'admin_delegates', delegateId));
      if (targetDelegate) {
        const matchedProfile = profiles.find(
          (p) => (p.email || '').toLowerCase() === targetDelegate.delegate_email.toLowerCase()
        );
        if (matchedProfile && !SEED_IDS.profiles.has(matchedProfile.id)) {
          try {
            await deleteDoc(doc(db, 'admins', matchedProfile.uid));
          } catch {
            // non-fatal if doc didn't exist yet
          }
        }
      }
      pushToast('success', 'Admin task delegation revoked.');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admin_delegates/${delegateId}`);
      return false;
    }
  };

  const deleteMockData: AliradaContextValue['deleteMockData'] = async () => {
    if (!requireVerifiedAuth() || !isAdmin) return false;
    setLocalProfiles((prev) => prev.filter((x) => !SEED_IDS.profiles.has(x.id)));
    setLocalEntities((prev) => prev.filter((x) => !SEED_IDS.entities.has(x.id)));
    setLocalServiceLogs((prev) => prev.filter((x) => !SEED_IDS.serviceLogs.has(x.id)));
    setLocalDeductionLogs((prev) => prev.filter((x) => !SEED_IDS.deductions.has(x.id)));
    setLocalVotes((prev) => prev.filter((x) => !SEED_IDS.votes.has(x.id)));
    setLocalListings((prev) => prev.filter((x) => !SEED_IDS.listings.has(x.id)));
    setLocalProjects((prev) => prev.filter((x) => !SEED_IDS.projects.has(x.id)));
    setLocalHierarchy((prev) => prev.filter((x) => !SEED_IDS.hierarchy.has(x.id)));
    setLocalEmployment((prev) => prev.filter((x) => !SEED_IDS.jobs.has(x.id)));
    setLocalOrders((prev) => prev.filter((x) => !SEED_IDS.orders.has(x.id)));
    setLocalInvestments((prev) => prev.filter((x) => !SEED_IDS.investments.has(x.id)));
    setLocalProjectReports((prev) => prev.filter((x) => !SEED_IDS.projectReports.has(x.id)));
    setLocalExchanges((prev) => prev.filter((x) => !SEED_IDS.exchanges.has(x.id)));
    setLocalRefs((prev) => prev.filter((x) => !SEED_IDS.refs.has(x.id)));
    setLocalBatches((prev) => prev.filter((x) => !SEED_IDS.batches.has(x.id)));
    setLocalGov((prev) => prev.filter((x) => !SEED_IDS.gov.has(x.id)));
    setLocalMapPins((prev) => prev.filter((x) => !SEED_IDS.mapPins.has(x.id)));
    setLocalServiceDemands((prev) => prev.filter((x) => !SEED_IDS.demands.has(x.id)));
    setLocalLogisticsProviders((prev) => prev.filter((x) => !SEED_IDS.logistics.has(x.id)));
    setLocalNotifications((prev) => prev.filter((x) => !SEED_IDS.notifs.has(x.id)));

    try {
      localStorage.setItem('alirada_mock_cleared', 'true');
      localStorage.removeItem('alirada_activated_seed_listings');
      localStorage.removeItem('alirada_seed_ref_overrides');
    } catch {
      // ignore storage errors
    }

    const nextMicroTotal =
      !mockDataCleared && systemConfig.total_micro_fees_collected === DEFAULT_SYSTEM_CONFIG.total_micro_fees_collected
        ? 0
        : systemConfig.total_micro_fees_collected;

    await updateSystemConfig({
      mock_data_cleared: true,
      total_micro_fees_collected: nextMicroTotal,
    });
    pushToast('success', 'All demo/mock seed records permanently cleared from the platform.');
    return true;
  };

  const markNotificationRead = async (id: string) => {
    setLocalNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (isLiveFirestore && firebaseUser && !SEED_IDS.notifs.has(id)) {
      try {
        await updateDoc(doc(db, 'notifications', id), { read: true });
      } catch {
        // ignore if notification does not exist in Firestore
      }
    }
  };

  return (
    <AliradaContext.Provider
      value={{
        firebaseUser,
        authReady,
        isFirebaseConfigured,
        isLiveFirestore,
        isRootAdmin,
        isAdmin,
        adminDelegates,
        myDelegatedTasks,
        mockDataCleared,
        mockRecordCount,
        currentProfile,
        profiles,
        uidCollisions,
        pictureLogs,
        authMetricsMap,
        metricsMap,
        currentMetrics,
        poolMetrics,
        myObligationBoundary,
        getUidObligationBoundary,
        serviceLogs,
        deductionLogs,
        recognitionVotes,
        mapPins,
        serviceDemands,
        logisticsProviders,
        entities,
        listings,
        projects,
        hierarchyItems,
        employmentPostings,
        orders,
        deliveries,
        investments,
        projectReports,
        pointExchanges,
        transactionRefs,
        batchPayments,
        paymentWidgets,
        widgetTargetConfigs,
        governanceDelegates,
        userReports,
        notifications,
        directMessages,
        systemConfig,
        activeSection,
        setActiveSection,
        ledgerPreset,
        setLedgerPreset,
        openUnifiedLedger,
        theme,
        setTheme,
        toggleTheme,
        inspectedUid,
        setInspectedUid,
        authModalOpen,
        setAuthModalOpen,
        reportModalTarget,
        setReportModalTarget,
        activeCheckoutRefCode,
        setActiveCheckoutRefCode,
        activeGeneralWidgetCode,
        setActiveGeneralWidgetCode,
        toasts,
        pushToast,
        dismissToast,
        pendingPayRef,
        clearPendingPayRef,
        isEmbedMode,
        exitEmbedMode,
        signInWithGoogle,
        signInEmail,
        registerEmail,
        recoverViaSecurityQuestion,
        signOutUser,
        updateOwnProfile,
        addCameraProfilePicture,
        saveLegacyProtocol,
        logService,
        confirmServiceLogReceipt,
        canViewContact,
        canMessageUser,
        sendDirectMessage,
        markDirectMessageRead,
        logRequestedServant,
        castRecognitionVote,
        replyToRecognition,
        saveMapServicePin,
        toggleMapPinOnline,
        deleteMapServicePin,
        addToDemandList,
        removeFromDemandList,
        saveLogisticsProvider,
        toggleLogisticsProviderActive,
        deleteLogisticsProvider,
        assignOrderLogistics,
        payLogisticsFeeOnDelivery,
        confirmLogisticsDeliveryCompletion,
        createListing,
        updateListing,
        deactivateListing,
        deleteListing,
        activateListingForOrders,
        placeOrder,
        confirmOrderDelivery,
        cancelPendingOrder,
        settleOrCancelInvestment,
        adminResolveObligation,
        investInProject,
        updateProjectInvestmentConfig,
        submitProjectInvestmentReport,
        createProject,
        updateProject,
        joinOrRequestProject,
        approveProjectMember,
        addHierarchyItem,
        voteHierarchyItem,
        assignHierarchyUids,
        submitExecutionReport,
        createJobPosting,
        applyToJob,
        inviteToJob,
        updateJobApplicantStatus,
        issueTransactionRef,
        redeemTransactionRef,
        deactivateTransactionRef,
        deleteTransactionRef,
        saveBatchPayment,
        sendBatchPayment,
        deleteBatchPayment,
        createPointExchange,
        requestP2pCashIn,
        requestP2pCashOut,
        fulfillP2pCashIn,
        submitExchangeProof,
        releasePointExchange,
        deactivatePointExchange,
        cancelPointExchange,
        savePaymentWidget,
        deactivatePaymentWidget,
        deletePaymentWidget,
        recordWidgetUsage,
        notifyWidgetTriggerExecution,
        saveWidgetTargetConfig,
        deactivateWidgetTargetConfig,
        deleteWidgetTargetConfig,
        createEntity,
        updateEntity,
        addEntityDelegate,
        removeEntityDelegate,
        voteEntityCeo,
        triggerEntityAbsentSuccession,
        sendEntityVideoCallInvite,
        recordEntityVideoVerification,
        saveGovernanceDelegate,
        voteForCeo,
        submitUserReport,
        resolveUserReport,
        updateSystemConfig,
        applyAdminDiscipline,
        sendVideoCallInvite,
        recordVideoVerification,
        runDailyMicroFeeCycle,
        approveCharityGrant,
        archiveCurrentCycle,
        grantAdminDelegation,
        revokeAdminDelegation,
        repairDuplicateProfileUid,
        deleteMockData,
        markNotificationRead,
      }}
    >
      {children}
    </AliradaContext.Provider>
  );
};

export function useAlirada(): AliradaContextValue {
  const ctx = useContext(AliradaContext);
  if (!ctx) {
    throw new Error('useAlirada must be used within AliradaProvider');
  }
  return ctx;
}
