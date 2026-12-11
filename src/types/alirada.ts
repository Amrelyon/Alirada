export type CooperativeEntityType = 'Family' | 'Organization' | 'Governmental';

export type EntityType = 'Individual' | CooperativeEntityType;

export type EntityVerificationStatus = 'Pending Verification' | 'Verified' | 'Flagged';

export type UserStatus = 'Active' | 'Warning' | 'Frozen' | 'Blocked';
export type ImageVerifiedStatus = 'Pending' | 'Verified' | 'Flagged';
export type ObligationStatus = 'None' | 'HasObligations';
export type PaymentModel = 'One-Time' | 'Monthly Installment' | 'Monthly Subscription';
export type VisibilityScope = 'hidden' | 'public' | 'recognizers';

export interface LegacyBeneficiary {
  uid: string;
  email: string;
  percentage: number;
}

export interface CharityGrantConfig {
  enabled: boolean;
  grant_type: 'One-Time' | 'Monthly';
  amount_points: number;
  last_disbursed_at?: string;
}

export interface AliradaProfile {
  id: string; // auth uid
  uid: string; // auth uid
  universal_id: string; // UID-1, UID-2, etc.
  full_name: string;
  entity_type: EntityType;
  country: string;
  city: string;
  profile_image_url: string;
  image_verified_status: ImageVerifiedStatus;
  user_status: UserStatus;
  penalty_score: number;
  carried_balance: number;
  absent_period_days: number;
  last_active_at?: string;
  video_verified_at?: string;
  video_verified_by_uid?: string;
  video_call_room_url?: string;
  contact_visibility?: VisibilityScope;
  messaging_visibility?: VisibilityScope;
  created_at: string;
  // Private fields (hydrated only for owner or admin from profiles_private)
  email?: string;
  contact_info?: string;
  registration_evidence?: string;
  evidence_approved?: boolean;
  security_question?: string;
  security_answer_hash?: string;
  block_reason?: string;
  freeze_until?: string;
  successor_email?: string;
  legacy_beneficiaries?: LegacyBeneficiary[];
  charity_requested?: boolean;
  charity_evidence_link?: string;
  charity_reason?: string;
  charity_requested_at?: string;
  charity_grant_config?: CharityGrantConfig;
}

export interface EntityDelegate {
  uid: string;
  auth_uid?: string;
  email: string;
  role: string;
}

export interface CooperativeEntity {
  id: string;
  entity_code: string;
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
  additional_evidence_links?: string[];
  creator_uid: string;
  creator_auth_uid: string;
  founder_uid: string;
  founder_auth_uid: string;
  ceo_uid: string;
  ceo_auth_uid: string;
  controlling_uids: string[];
  controlling_auth_uids: string[];
  members: string[];
  delegates: EntityDelegate[];
  ceo_votes: string[]; // "VOTER_UID:CANDIDATE_UID"
  absent_period_days: number;
  last_ceo_active_at: string;
  successor_uid?: string;
  successor_auth_uid?: string;
  successor_email?: string;
  verification_status: EntityVerificationStatus;
  video_call_room_url?: string;
  video_verified_at?: string;
  video_verified_by_uid?: string;
  verification_note?: string;
  obligation_status: ObligationStatus;
  created_at: string;
  updated_at?: string;
}

export interface ProfileContactRecord {
  id: string;
  uid: string;
  universal_id: string;
  contact_visibility: VisibilityScope;
  contact_info: string;
  authorized_viewer_auth_uids?: string[];
  updated_at?: string;
}

export interface DirectMessage {
  id: string;
  message_code: string;
  sender_uid: string;
  sender_auth_uid: string;
  recipient_uid: string;
  recipient_auth_uid: string;
  subject: string;
  body: string;
  read: boolean;
  created_at: string;
}

export type DeliveryCoverageScope = 'District' | 'City' | 'Country' | 'Global';

export interface KaramScaleItem {
  score: number;
  label: string;
  description: string;
}

export interface LivingBasketSampleItem {
  label: string;
  karamPrice: number;
}

export interface LivingBasketCategoryRow {
  category: string;
  pct: number;
  karamPerMonth: number;
  sarPerMonth: number;
  usdPerMonth: number;
  dailyKaram: number;
  dailySar: number;
  dailyUsd: number;
  typicalTimeCovered: string;
  paymentType: string;
  samplePrices: string;
  sampleItems?: LivingBasketSampleItem[];
}

export interface RecognitionTrustSummary {
  targetUid: string;
  voteCount: number;
  majorityAppreciation: number;
  majorityAvailability: number;
  meanAppreciation: number;
  meanAvailability: number;
  trustedHourlyKaram: number;
  consensusSharePct: number;
  categoryBreakdown: Record<
    string,
    {
      voteCount: number;
      majorityAppreciation: number;
      majorityAvailability: number;
      trustedHourlyKaram: number;
    }
  >;
}

export interface MapServicePin {
  id: string;
  pin_code: string;
  owner_uid: string;
  owner_auth_uid: string;
  actor_mode: 'Individual' | 'Entity';
  entity_id?: string;
  entity_code?: string;
  entity_name?: string;
  entity_type?: EntityType;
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
  image_urls: string[];
  video_url?: string;
  evidence_link?: string;
  linked_listing_id?: string;
  contact_info?: string;
  created_at: string;
  updated_at?: string;
}

export interface ServiceDemandItem {
  id: string;
  demand_code: string;
  requester_uid: string;
  requester_auth_uid: string;
  target_type: 'MapPin' | 'Listing' | 'Service';
  target_id: string;
  target_title: string;
  provider_uid?: string;
  category: string;
  notes?: string;
  created_at: string;
}

export interface LogisticsProvider {
  id: string;
  provider_code: string;
  provider_uid: string;
  provider_auth_uid: string;
  provider_name: string;
  provider_mode: 'Individual' | 'Association';
  entity_id?: string;
  entity_name?: string;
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
  created_at: string;
  updated_at?: string;
}

export interface ServiceLog {
  id: string;
  log_number: string;
  receipt_number?: string;
  logged_date: string;
  provider_uid: string;
  provider_auth_uid: string;
  recipient_uid: string;
  service_type: string;
  hours: number;
  hardship: number;
  appreciation_score?: number;
  availability_score?: number;
  final_score: number;
  online_available?: boolean;
  actor_mode?: 'Individual' | 'Entity';
  entity_id?: string;
  entity_name?: string;
  map_pin_id?: string;
  service_categories?: string[];
  evidence_link?: string;
  google_map_link?: string;
  notes?: string;
  project_context?: string;
  entity_type?: EntityType;
  created_by_delegate_id?: string;
  daily_exceed_flag: boolean;
  confirmation_status?: 'Pending Confirmation' | 'Confirmed' | 'Disputed';
  confirmed_by_uid?: string;
  confirmed_at?: string;
  created_at: string;
}

export interface RequestedServantLog {
  id: string;
  request_number: string;
  receipt_number?: string;
  logged_date: string;
  requested_servant_uid: string;
  requester_uid: string;
  requester_auth_uid: string;
  related_service_log_id?: string;
  deducted_score: number;
  evidence_link?: string;
  notes?: string;
  entity_type?: EntityType;
  created_by_delegate_id?: string;
  status: 'Recorded' | 'Disputed' | 'Resolved';
  created_at: string;
}

export interface RecognitionVote {
  id: string;
  target_uid: string;
  recognizer_uid: string;
  recognizer_auth_uid: string;
  direction: 'UPWARD' | 'COMPENSATE';
  appreciation_score?: number;
  availability_score?: number;
  service_category?: string;
  map_pin_id?: string;
  comment: string;
  reply?: string;
  replied_at?: string;
  created_at: string;
  updated_at?: string;
}

export interface ProfilePictureLog {
  id: string;
  user_uid: string;
  auth_uid: string;
  image_data: string;
  capture_source: 'LIVE_CAMERA' | 'INITIAL_DEFAULT';
  verification_status: ImageVerifiedStatus;
  verified_by_uid?: string;
  video_call_ref?: string;
  note?: string;
  created_at: string;
  updated_at?: string;
}

export interface Listing {
  id: string;
  listing_code: string;
  owner_uid: string;
  owner_auth_uid: string;
  listing_type: 'Product' | 'Service' | 'Course';
  title: string;
  category: string;
  description: string;
  delivery_method?: string;
  country?: string;
  city?: string;
  location?: string;
  google_map_link?: string;
  contact_info?: string;
  image_urls: string[];
  video_url?: string;
  evidence_link?: string;
  price_points: number;
  payment_model: PaymentModel;
  end_date?: string;
  linked_project_id?: string;
  linked_entity_id?: string;
  investment_goal_points?: number;
  budget_doc_url?: string;
  presentation_url?: string;
  entity_type?: EntityType;
  availability_status?: 'Funding' | 'Active' | 'Deactivated';
  is_deactivated?: boolean;
  on_location_available?: boolean;
  delivery_available?: boolean;
  delivery_categories?: string[];
  service_hours_limit?: number;
  lat?: number;
  lng?: number;
  obligation_status: ObligationStatus;
  created_at: string;
}

export interface ProjectTypeStandard {
  id: string;
  category: string;
  project_type: string;
  min_per_district: number;
  employees_per_project: number;
}

export interface Project {
  id: string;
  project_code: string;
  entity_id?: string;
  entity_code?: string;
  owner_uid: string;
  owner_auth_uid: string;
  founder_uid?: string;
  founder_auth_uid?: string;
  elected_ceo_uid?: string;
  elected_ceo_auth_uid?: string;
  controlling_uids?: string[];
  controlling_auth_uids?: string[];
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
  image_urls: string[];
  video_url?: string;
  evidence_link?: string;
  entity_type?: CooperativeEntityType | EntityType;
  investment_goal_points?: number;
  budget_doc_url?: string;
  presentation_url?: string;
  investment_status?: 'Open' | 'Deactivated' | 'Closed';
  delegates: { uid: string; auth_uid?: string; email: string; role: string }[];
  members: string[];
  join_requests: string[];
  obligation_status: ObligationStatus;
  created_at: string;
}

export interface ProjectInvestmentReportLink {
  label: string;
  url: string;
}

export interface ProjectInvestmentReport {
  id: string;
  report_code: string;
  project_id: string;
  project_code: string;
  author_uid: string;
  author_auth_uid: string;
  title: string;
  summary_text: string;
  links: ProjectInvestmentReportLink[];
  period_cost_points: number;
  period_income_points: number;
  total_accumulated_cost: number;
  total_accumulated_income: number;
  created_at: string;
}

export interface ExecutionReport {
  id: string;
  worker_uid: string;
  hours_spent: number;
  hardship_rating: number;
  summary: string;
  logged_at: string;
}

export interface ProjectHierarchyItem {
  id: string;
  task_code: string;
  project_id: string;
  creator_auth_uid: string;
  function_name: string;
  step_title?: string;
  fix_title?: string;
  description?: string;
  video_url?: string;
  image_url?: string;
  doc_url?: string;
  resource_links: string[];
  estimated_cost?: number;
  votes: Record<string, 'Agree' | 'Disagree'>;
  approval_status: 'Pending' | 'Approved' | 'Rejected';
  assigned_uids: string[];
  hours_spent?: number;
  hardship_rating?: number;
  execution_status: 'Open' | 'In Progress' | 'Executed';
  execution_reports: ExecutionReport[];
  obligation_status: ObligationStatus;
  created_at: string;
}

export interface JobApplicant {
  uid: string;
  full_name: string;
  contact_number: string;
  cv_link: string;
  applied_at: string;
  status: 'Applied' | 'Shortlisted' | 'Accepted' | 'Declined';
}

export interface JobInvite {
  uid: string;
  invited_at: string;
  status: 'Invited' | 'Accepted' | 'Declined';
}

export interface EmploymentPosting {
  id: string;
  job_code: string;
  project_id: string;
  poster_uid: string;
  poster_auth_uid: string;
  position_title: string;
  qualifications?: string;
  tasks_summary?: string;
  required_course_ids: string[];
  location?: string;
  status: 'Open' | 'Filled' | 'Closed';
  applicants: JobApplicant[];
  invites: JobInvite[];
  obligation_status: ObligationStatus;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  receipt_number?: string;
  order_date: string;
  buyer_uid: string;
  buyer_auth_uid: string;
  seller_uid: string;
  seller_auth_uid: string;
  listing_id: string;
  listing_code: string;
  listing_type: 'Product' | 'Service' | 'Course';
  quantity: number;
  total_points: number;
  payment_model: PaymentModel;
  end_date?: string;
  google_map_link?: string;
  notes?: string;
  order_status: 'Pending' | 'Confirmed' | 'Completed' | 'Rejected' | 'Cancelled';
  delivery_status: 'Awaiting' | 'Delivered' | 'Partially Delivered' | 'Rejected' | 'Cancelled';
  rejection_reason?: string;
  c2p_ref_code?: string;
  c2p_payment_link?: string;
  trigger_type?: string;
  trigger_payload?: string;
  delivery_option?: 'On Location' | 'Delivery Service';
  logistics_provider_id?: string;
  logistics_provider_uid?: string;
  logistics_provider_auth_uid?: string;
  logistics_provider_name?: string;
  delivery_fee_points?: number;
  delivery_payment_status?: 'None' | 'Pending On Delivery' | 'Paid On Delivery' | 'Confirmed Completed';
  delivery_coverage_scope?: DeliveryCoverageScope;
  obligation_status: ObligationStatus;
  created_at: string;
}

export interface Delivery {
  id: string;
  delivery_number: string;
  receipt_number?: string;
  order_id: string;
  receiver_uid: string;
  receiver_auth_uid: string;
  seller_auth_uid: string;
  delivery_evidence?: string;
  delivery_status: 'Delivered' | 'Partially Delivered' | 'Rejected';
  notes?: string;
  rejection_reason?: string;
  created_by_delegate_id?: string;
  obligation_status: ObligationStatus;
  created_at: string;
}

export interface Investment {
  id: string;
  investment_code: string;
  receipt_number?: string;
  investor_uid: string;
  investor_auth_uid: string;
  project_id?: string;
  project_code?: string;
  listing_id: string;
  listing_code: string;
  target_type: string;
  invested_points: number;
  share_percentage: number;
  budget_doc_link?: string;
  presentation_link?: string;
  dividends_earned: number;
  status: 'Active' | 'Returned' | 'Cancelled';
  obligation_status: ObligationStatus;
  created_at: string;
}

export type PointExchangeMode =
  | 'P2P_CASH_IN'
  | 'P2P_CASH_OUT'
  | 'P2P_SWAP'
  | 'BUY_FROM_POOL'
  | 'SELL_TO_POOL';

export interface PointExchange {
  id: string;
  exchange_code: string;
  receipt_number?: string;
  exchange_mode?: PointExchangeMode;
  buyer_uid?: string;
  buyer_auth_uid?: string;
  seller_uid: string;
  seller_auth_uid: string;
  points_requested: number;
  cash_amount: number;
  usd_amount?: number;
  fx_rate_per_usd?: number;
  pool_rate_usd?: number;
  currency: string;
  status: 'Open' | 'Escrow Locked' | 'Proof Submitted' | 'Released' | 'Deactivated' | 'Cancelled';
  is_deactivated?: boolean;
  payment_proof?: string;
  notes?: string;
  obligation_status: ObligationStatus;
  created_at: string;
}

export type TriggerType =
  | 'None'
  | 'Redirect URL'
  | 'Webhook/Notification'
  | 'Access Grant'
  | 'Order Creation'
  | 'Manual Verification Request';

export interface C2PSettlementRecord {
  receipt_number?: string;
  payer_uid: string;
  payer_auth_uid: string;
  payer_email?: string;
  points_amount: number;
  order_id?: string;
  order_number?: string;
  paid_at: string;
}

export interface TransactionRef {
  id: string;
  ref_code: string;
  receipt_number?: string;
  ref_type: 'P2P' | 'C2P';
  issuer_uid: string;
  issuer_auth_uid: string;
  counterparty_uid?: string;
  counterparty_auth_uid?: string;
  participant_auth_uids?: string[];
  linked_listing_code?: string;
  linked_order_id?: string;
  widget_name?: string;
  points_amount: number;
  payment_model: PaymentModel;
  end_date?: string;
  description?: string;
  trigger_type: TriggerType;
  trigger_payload?: string;
  status: 'Open' | 'Pending' | 'Confirmed' | 'Deactivated' | 'Cancelled';
  is_deactivated?: boolean;
  payments_count?: number;
  last_paid_by_uid?: string;
  c2p_settlements?: C2PSettlementRecord[];
  payer_email?: string;
  confirmed_at?: string;
  obligation_status: ObligationStatus;
  created_at: string;
}

export interface BatchRecipient {
  uid: string;
  points: number;
  percentage?: number;
  note?: string;
}

export interface BatchPayment {
  id: string;
  batch_code: string;
  receipt_number?: string;
  creator_uid: string;
  creator_auth_uid: string;
  batch_name: string;
  recipients: BatchRecipient[];
  recipient_uids?: string[];
  recipient_auth_uids?: string[];
  distribution_mode?: 'points' | 'percentage';
  pool_points?: number;
  funding_source?: 'PERSONAL' | 'PLATFORM_FEES';
  scheduled_time?: string;
  recurrence: 'Once' | 'Weekly' | 'Monthly';
  notes?: string;
  last_sent_at?: string;
  send_count: number;
  status: 'Draft' | 'Scheduled' | 'Sent';
  obligation_status: ObligationStatus;
  created_at: string;
}

export type PaymentWidgetServiceType =
  | 'service_log'
  | 'requested_servant'
  | 'marketplace_order'
  | 'project_investment'
  | 'p2p_transfer'
  | 'c2p_payment'
  | 'batch_payment'
  | 'point_exchange';

export interface WidgetRequiredField {
  key: string;
  label: string;
  placeholder?: string;
  field_type?: 'text' | 'email' | 'url' | 'number';
  required?: boolean;
}

export interface PaymentWidgetConfig {
  id: string;
  widget_code: string;
  owner_uid: string;
  owner_auth_uid: string;
  title: string;
  description?: string;
  enabled_services: PaymentWidgetServiceType[];
  allowed_platform_urls: string[];
  service_platform_map?: Partial<Record<PaymentWidgetServiceType, string[]>>;
  target_lock_mode: 'flexible' | 'locked_to_owner';
  trigger_type?: TriggerType;
  trigger_payload?: string;
  required_client_fields?: WidgetRequiredField[];
  status: 'Active' | 'Deactivated';
  usage_count: number;
  last_used_at?: string;
  created_at: string;
}

export interface WidgetTargetBusinessConfig {
  id: string;
  config_code: string;
  target_uid: string;
  target_auth_uid: string;
  widget_code: string; // GPW-XXXX-YYYY or '*' for any public widget
  platform_url?: string;
  business_title?: string;
  description?: string;
  enabled_services: PaymentWidgetServiceType[];
  trigger_type?: TriggerType;
  trigger_payload?: string;
  required_client_fields?: WidgetRequiredField[];
  status: 'Active' | 'Deactivated';
  created_at: string;
  updated_at?: string;
}

export interface GovernanceDelegate {
  id: string;
  scope: 'INSTITUTIONAL' | 'PLATFORM';
  principal_uid: string;
  principal_auth_uid: string;
  entity_name: string;
  delegate_email: string;
  delegate_uid?: string;
  delegated_tasks: string[];
  ceo_votes: string[]; // array of voter_uid -> voted_delegate_uid formatted as "voter_uid:candidate_uid"
  successor_email?: string;
  absent_period_days: number;
  updated_at: string;
}

export interface UserReport {
  id: string;
  report_code: string;
  reporter_uid?: string;
  reporter_auth_uid: string;
  reporter_email: string;
  reported_uid?: string;
  target_type: 'User' | 'Profile Image' | 'Service Log' | 'Listing' | 'Order' | 'Recognition Fraud';
  target_id: string;
  target_snapshot?: string;
  reason: string;
  admin_comment?: string;
  admin_action_taken?: string;
  status: 'Open' | 'Reviewed' | 'Actioned' | 'Dismissed';
  created_at: string;
}

export interface PlatformNotification {
  id: string;
  actor_uid: string;
  target_uid: string;
  target_auth_uid: string;
  title: string;
  message: string;
  is_admin_alert: boolean;
  read: boolean;
  created_at: string;
}

export interface AdminDelegate {
  id: string;
  delegate_email: string;
  delegate_uid?: string;
  tasks: string[];
  delegated_by: string;
  active: boolean;
  created_at: string;
}

export interface KaramPegHistoryEntry {
  previous_peg_usd: number;
  new_peg_usd: number;
  reason: string;
  adjusted_by_uid: string;
  adjusted_at: string;
}

export interface SystemConfigState {
  negative_points_floor: number;
  daily_warn_hours: number;
  daily_max_hours: number;
  daily_micro_fee: number;
  total_micro_fees_collected: number;
  karam_usd_peg: number;
  karam_peg_initial_usd?: number;
  karam_peg_updated_at?: string;
  karam_peg_updated_by_uid?: string;
  karam_peg_adjustment_reason?: string;
  karam_peg_history?: KaramPegHistoryEntry[];
  currency_rates_per_usd: Record<string, number>;
  obligation_daily_max_hours: number;
  obligation_daily_max_hardship: number;
  reserve_pool_seed_usd: number;
  intro_video_url: string;
  custom_categories: string[];
  custom_services: string[];
  current_cycle_name: string;
  last_cycle_archived_at?: string;
  mock_data_cleared?: boolean;
  project_standards?: ProjectTypeStandard[];
}

export interface PoolLiquidityMetrics {
  karamUsdPeg: number;
  buyRateUsd: number;
  poolInflowUsd: number;
  poolOutflowUsd: number;
  seedReserveUsd: number;
  reservePoolUsd: number;
  pendingCashOutCommittedUsd: number;
  availablePoolUsd: number;
  totalActivePositiveKaram: number;
  rawBackingUsdPerKaram: number;
  cashOutRateUsd: number;
  pegRatioPct: number;
  openCashOutKaram: number;
  openCashOutUsd: number;
  openCashInKaram: number;
  openCashInUsd: number;
  completedP2pKaram: number;
  completedP2pUsd: number;
  currencyRates: Record<string, number>;
}

export interface ObligationBoundaryStatus {
  dailyMaxHours: number;
  dailyMaxHardship: number;
  dailyCapKaram: number;
  cycleDays: number;
  cycleCapKaram: number;
  activeRecurringKaram: number;
  remainingRecurringKaram: number;
  utilizationPct: number;
  activeRecurringCount: number;
}

export interface LedgerMetrics {
  universal_id: string;
  services_given: number;
  hours_served: number;
  score_earned: number;
  credits_in: number;
  total_earned: number;
  services_received: number;
  deductions: number;
  penalty_score: number;
  total_deductions: number;
  carried_balance: number;
  raw_balance: number;
  balance: number;
  average_hardship: number;
  service_tier: string;
  upward_votes: number;
  compensate_votes: number;
  today_hours: number;
  earning_breakdown: {
    services: number;
    orders_sold: number;
    delivery_fees_in?: number;
    dividends: number;
    c2p_p2p_in: number;
    batch_in: number;
    exchange_in: number;
  };
  deduction_breakdown: {
    requested_servants: number;
    orders_spent: number;
    delivery_fees_out?: number;
    investments_out: number;
    c2p_p2p_out: number;
    batch_out: number;
    exchange_escrow_out: number;
    penalty: number;
  };
}
