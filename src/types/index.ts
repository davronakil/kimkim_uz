export type User = {
  id: string;
  telegram_id: string;
  telegram_chat_id: string | null;
  username: string | null;
  first_name: string;
  last_name: string | null;
  photo_url: string | null;
  language_code: string;
  timezone: string | null;
  payout_method: string | null;
  payout_details: string | null;
  payout_updated_at: string | null;
  created_at: string;
  updated_at: string;
};

export type EventMember = User & {
  role: "owner" | "member";
  joined_at: string;
  rsvp_status: EventRsvpStatus | null;
  additional_guest_count: number;
  rsvp_updated_at: string | null;
  referral_source: EventReferralSource | null;
  referrer_user_id: string | null;
  referrer_username: string | null;
  referrer_first_name: string | null;
  referrer_last_name: string | null;
};

/** What one event member may see about another — no Telegram IDs or payout details. */
export type PublicEventMember = Pick<
  EventMember,
  | "id"
  | "username"
  | "first_name"
  | "last_name"
  | "photo_url"
  | "role"
  | "joined_at"
  | "rsvp_status"
  | "additional_guest_count"
  | "rsvp_updated_at"
  | "referral_source"
  | "referrer_user_id"
  | "referrer_username"
  | "referrer_first_name"
  | "referrer_last_name"
>;

export type EventRsvpStatus = "going" | "maybe" | "declined";
export type EventNotificationMode = "instant" | "digest" | "muted";

export type EventPaymentMode = "free" | "split" | "pay_yourself" | "paid";
export type EventVisibility = "private" | "public";

export type BusinessListingStatus = "pending" | "approved" | "rejected";

export type BusinessListing = {
  id: string;
  representative_user_id: string;
  name: string;
  description: string | null;
  category: string;
  phone: string | null;
  telegram_username: string | null;
  website_url: string | null;
  location_name: string | null;
  location_address: string | null;
  location_lat: number | null;
  location_lng: number | null;
  cover_image_key: string | null;
  status: BusinessListingStatus;
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type BusinessListingWithVouches = BusinessListing & {
  vouch_count: number;
};

export type BusinessListingWithRepresentativeFields = BusinessListingWithVouches &
  Pick<User, "first_name" | "last_name" | "username">;

export type BusinessListingEntitlement = {
  user_id: string;
  included_slots: number;
  paid_slots: number;
  updated_at: string;
};

export type PlatformAdmin = {
  user_id: string;
  role: "admin" | "superadmin";
  granted_by: string | null;
  created_at: string;
};

export type Event = {
  id: string;
  creator_id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  timezone: string;
  location_name: string | null;
  location_address: string | null;
  location_lat: number | null;
  location_lng: number | null;
  cover_image_key: string | null;
  payment_mode: EventPaymentMode;
  expenses_enabled: boolean;
  expense_currency: string;
  ticket_price_cents: number | null;
  ticket_currency: string;
  invite_code: string | null;
  visibility: EventVisibility;
  /** Private events can opt in to ModeratorAkaBot community announces. */
  community_share: boolean;
  max_guest_count: number | null;
  telegram_chat_id: string | null;
  telegram_message_thread_id: number | null;
  telegram_topic_name: string | null;
  created_at: string;
  updated_at: string;
};

export type EventWithCreator = Event & {
  creator_first_name: string;
  creator_last_name: string | null;
  creator_username: string | null;
};

export type Comment = {
  id: string;
  event_id: string;
  parent_id: string | null;
  user_id: string;
  body: string;
  created_at: string;
  updated_at: string;
  user?: Pick<User, "id" | "first_name" | "last_name" | "username" | "photo_url">;
  replies?: Comment[];
};

export type Expense = {
  id: string;
  event_id: string;
  payer_id: string;
  amount_cents: number;
  currency: string;
  description: string;
  split_mode?: "equal" | "custom" | null;
  created_at: string;
  payer?: Pick<User, "id" | "first_name" | "last_name" | "username">;
  splits?: ExpenseSplit[];
};

export type ExpenseSplit = {
  expense_id: string;
  user_id: string;
  amount_cents: number;
  user?: Pick<User, "id" | "first_name" | "last_name" | "username">;
};

export type Settlement = {
  from_user_id: string;
  to_user_id: string;
  amount_cents: number;
  currency: string;
};

/** A recorded "Mark paid" or owner settle-up transfer; offsets expense balances. */
export type SettlementPayment = {
  id: string;
  event_id: string;
  from_user_id: string;
  to_user_id: string;
  amount_cents: number;
  currency: string;
  recorded_by_user_id: string | null;
  settle_up_id: string | null;
  created_at: string;
};

export type EventReferralSource = "web" | "telegram" | "stripe";

export type EventReferral = {
  id: string;
  event_id: string;
  invite_code: string;
  referred_user_id: string;
  referrer_user_id: string | null;
  source: EventReferralSource;
  created_at: string;
};

export type EventPaymentStatus = "pending" | "completed" | "failed";
export type EventPaymentSource = "stripe" | "manual";

export type EventPayment = {
  id: string;
  event_id: string;
  user_id: string;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  amount_cents: number;
  currency: string;
  status: EventPaymentStatus;
  source: EventPaymentSource;
  marked_by_user_id: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
};

export type AlbumPhotoSource = "web" | "telegram";

export type AlbumPhoto = {
  id: string;
  event_id: string;
  user_id: string;
  width: number | null;
  height: number | null;
  byte_size: number;
  mime_type: string;
  source: AlbumPhotoSource;
  created_at: string;
  first_name: string;
  last_name: string | null;
  username: string | null;
};

export type AlbumPhotoRecord = AlbumPhoto & {
  storage_key: string;
  thumb_key: string | null;
};

export type EventPaymentSummary = {
  user_id: string;
  amount_cents: number;
  currency: string;
  status: EventPaymentStatus;
  source: EventPaymentSource;
  note: string | null;
  updated_at: string;
};

export type CloudflareEnv = Cloudflare.Env & {
  SESSION_SECRET: string;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_BOT_USERNAME: string;
  NEXT_PUBLIC_TELEGRAM_BOT_USERNAME?: string;
  /** Shared secret set via Telegram setWebhook secret_token; required for webhook POST. */
  TELEGRAM_WEBHOOK_SECRET?: string;
  /** Optional comma-separated Telegram user IDs that always map to superadmin. */
  SUPERADMIN_TELEGRAM_IDS?: string;
  CRON_SECRET?: string;
  /** Shared with ModeratorAkaBot; never commit. */
  KIMKIM_MODERATOR_BRIDGE_SECRET?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  BUSINESS_EXTRA_SLOT_PRICE_CENTS?: string;
  BUSINESS_EXTRA_SLOT_CURRENCY?: string;
  NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?: string;
  NEXT_PUBLIC_APP_URL?: string;
};
