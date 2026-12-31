import { getEnv } from "@/lib/cloudflare";
import {
  getEventById,
  getEventByInviteCode,
  getUserByTelegramId,
  listEventMembers,
  listGoingHeadcountByEventIds,
  listUpcomingPublicEventsForDigest,
} from "@/lib/db/queries";
import { createEventRecord } from "@/lib/events/create";
import { goingHeadcount } from "@/lib/events/headcount";
import {
  formatEventDateTimeWithZone,
  isValidTimeZone,
  normalizeEventTimestamp,
} from "@/lib/events/timezone";
import {
  isCommunityShareableEvent,
  type EventVisibility,
} from "@/lib/events/visibility";
import { timingSafeEqualString } from "@/lib/security/timing-safe";
import { buildAppUrl } from "@/lib/telegram/bot";
import { guestCapLine } from "@/lib/telegram/guest-cap";
import type { Event } from "@/types";

export const BRIDGE_SECRET_HEADER = "x-kimkim-bridge-secret";
export const DEFAULT_DIGEST_HOURS = 168;
export const MAX_DIGEST_HOURS = 336;
export const DEFAULT_DIGEST_LIMIT = 20;
export const MAX_DIGEST_LIMIT = 50;
/** Master Telegram id — Moderator-created events are owned by this KimKim user. */
export const MODERATOR_BRIDGE_OWNER_TELEGRAM_ID = "69758196";
/** @ozdallas is a Dallas community; poll times default to this zone. */
export const DEFAULT_MODERATOR_EVENT_TIMEZONE = "America/Chicago";

const INVITE_CODE_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;

export type ModeratorEventSummary = {
  id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  timezone: string;
  starts_at_label: string;
  location_name: string | null;
  visibility: Event["visibility"];
  community_share: boolean;
  invite_code: string;
  invite_url: string;
  telegram_join_url: string;
  going_count: number;
  max_guest_count: number | null;
  spots_line: string | null;
};

export function normalizeInviteCode(raw: string | null | undefined): string | null {
  const code = raw?.trim() ?? "";
  return INVITE_CODE_PATTERN.test(code) ? code : null;
}

export function parseDigestWindow(searchParams: URLSearchParams, now = new Date()): {
  fromIso: string;
  toIso: string;
  limit: number;
} | { error: string } {
  const hoursRaw = searchParams.get("hours");
  const fromRaw = searchParams.get("from");
  const toRaw = searchParams.get("to");
  const limitRaw = searchParams.get("limit");

  let from = now;
  let to: Date;

  if (fromRaw || toRaw) {
    if (fromRaw) {
      const parsed = new Date(fromRaw);
      if (Number.isNaN(parsed.getTime())) return { error: "Invalid from" };
      from = parsed;
    }
    if (toRaw) {
      const parsed = new Date(toRaw);
      if (Number.isNaN(parsed.getTime())) return { error: "Invalid to" };
      to = parsed;
    } else {
      to = new Date(from.getTime() + DEFAULT_DIGEST_HOURS * 60 * 60 * 1000);
    }
  } else {
    const hours = hoursRaw == null || hoursRaw === "" ? DEFAULT_DIGEST_HOURS : Number(hoursRaw);
    if (!Number.isFinite(hours) || hours <= 0) return { error: "Invalid hours" };
    to = new Date(from.getTime() + Math.min(hours, MAX_DIGEST_HOURS) * 60 * 60 * 1000);
  }

  if (to.getTime() <= from.getTime()) return { error: "Digest window must end after it starts" };
  const spanHours = (to.getTime() - from.getTime()) / (60 * 60 * 1000);
  if (spanHours > MAX_DIGEST_HOURS) return { error: "Digest window is too long" };

  const limit =
    limitRaw == null || limitRaw === ""
      ? DEFAULT_DIGEST_LIMIT
      : Number(limitRaw);
  if (!Number.isFinite(limit) || limit < 1) return { error: "Invalid limit" };

  return {
    fromIso: from.toISOString().replace(/\.\d{3}Z$/, "Z"),
    toIso: to.toISOString().replace(/\.\d{3}Z$/, "Z"),
    limit: Math.min(MAX_DIGEST_LIMIT, Math.floor(limit)),
  };
}

export async function authorizeModeratorBridge(
  request: Request,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const env = await getEnv();
  const secret = env.KIMKIM_MODERATOR_BRIDGE_SECRET?.trim();
  if (!secret) {
    return { ok: false, status: 503, error: "Bridge not configured" };
  }

  const auth = request.headers.get("authorization");
  const bearer = auth?.startsWith("Bearer ") ? auth.slice("Bearer ".length) : "";
  const headerSecret = request.headers.get(BRIDGE_SECRET_HEADER) ?? "";
  const presented = bearer || headerSecret;
  if (!presented || !timingSafeEqualString(presented, secret)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  return { ok: true };
}

function telegramJoinUrl(inviteCode: string): string {
  const username = (
    process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "kimkimuzbot"
  ).replace(/^@/, "");
  return `https://t.me/${username}?start=join_${inviteCode}`;
}

function snippet(description: string | null): string | null {
  const text = description?.trim() ?? "";
  if (!text) return null;
  return text.length > 280 ? `${text.slice(0, 277).trimEnd()}…` : text;
}

export function toModeratorEventSummary(
  event: Event,
  goingCount: number,
): ModeratorEventSummary | null {
  const inviteCode = event.invite_code?.trim();
  if (!inviteCode) return null;

  return {
    id: event.id,
    title: event.title,
    description: snippet(event.description),
    starts_at: event.starts_at,
    ends_at: event.ends_at,
    timezone: event.timezone,
    starts_at_label: formatEventDateTimeWithZone(
      event.starts_at,
      "en",
      event.timezone,
      { dateStyle: "full", timeStyle: "short" },
    ),
    location_name: event.location_name,
    visibility: event.visibility,
    community_share: Boolean(event.community_share),
    invite_code: inviteCode,
    invite_url: buildAppUrl(`/uz/join/${inviteCode}`),
    telegram_join_url: telegramJoinUrl(inviteCode),
    going_count: goingCount,
    max_guest_count: event.max_guest_count,
    spots_line: guestCapLine("en", goingCount, event.max_guest_count),
  };
}

export async function getShareableEventSummaryByCode(
  code: string,
): Promise<ModeratorEventSummary | null> {
  const event = await getEventByInviteCode(code);
  if (!event || !isCommunityShareableEvent(event)) return null;
  const members = await listEventMembers(event.id);
  return toModeratorEventSummary(event, goingHeadcount(members));
}

export async function listPublicDigestSummaries(
  fromIso: string,
  toIso: string,
  limit: number,
): Promise<ModeratorEventSummary[]> {
  const events = await listUpcomingPublicEventsForDigest(fromIso, toIso, limit);
  const counts = await listGoingHeadcountByEventIds(events.map((event) => event.id));
  return events
    .map((event) => toModeratorEventSummary(event, counts.get(event.id) ?? 0))
    .filter((row): row is ModeratorEventSummary => row != null);
}

export type ModeratorCreateEventInput = {
  title: string;
  startsAt: string;
  endsAt: string | null;
  timezone: string;
  description: string | null;
  locationName: string | null;
  visibility: EventVisibility;
  communityShare: boolean;
};

function asTrimmedString(value: unknown): string | null {
  return typeof value === "string" ? value.trim() : null;
}

function combineDateAndTime(date: string | null, time: string | null): string | null {
  if (!date || !time) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (!/^\d{2}:\d{2}(?::\d{2})?$/.test(time)) return null;
  return `${date}T${time.length === 5 ? `${time}:00` : time}`;
}

export function parseModeratorCreateBody(
  body: unknown,
): ModeratorCreateEventInput | { error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "JSON object required" };
  }
  const raw = body as Record<string, unknown>;
  const title = asTrimmedString(raw.title) ?? "";
  if (title.length < 2 || title.length > 120) {
    return { error: "title must be 2–120 characters" };
  }

  const timezoneRaw = asTrimmedString(raw.timezone);
  if (timezoneRaw && !isValidTimeZone(timezoneRaw)) {
    return { error: "Invalid timezone" };
  }
  const timezone = timezoneRaw || DEFAULT_MODERATOR_EVENT_TIMEZONE;

  const startsRaw =
    asTrimmedString(raw.starts_at) ||
    combineDateAndTime(asTrimmedString(raw.date), asTrimmedString(raw.time));
  if (!startsRaw) {
    return { error: "starts_at or date+time is required" };
  }
  const startsAt = normalizeEventTimestamp(startsRaw, timezone);
  if (!startsAt) return { error: "Invalid starts_at" };

  const endsRaw = asTrimmedString(raw.ends_at);
  let endsAt: string | null = null;
  if (endsRaw) {
    endsAt = normalizeEventTimestamp(endsRaw, timezone);
    if (!endsAt) return { error: "Invalid ends_at" };
    if (endsAt <= startsAt) return { error: "ends_at must be after starts_at" };
  }

  const description = asTrimmedString(raw.description);
  if (description && description.length > 5000) {
    return { error: "description is too long" };
  }
  const locationName = asTrimmedString(raw.location_name);
  if (locationName && locationName.length > 200) {
    return { error: "location_name is too long" };
  }

  const visibilityRaw = asTrimmedString(raw.visibility);
  if (visibilityRaw && visibilityRaw !== "public" && visibilityRaw !== "private") {
    return { error: "visibility must be public or private" };
  }
  const visibility: EventVisibility = visibilityRaw === "private" ? "private" : "public";
  const communityShare =
    raw.community_share === false || raw.community_share === 0 || raw.community_share === "false"
      ? false
      : true;

  return {
    title,
    startsAt,
    endsAt,
    timezone,
    description: description || null,
    locationName: locationName || null,
    visibility,
    communityShare: visibility === "public" ? true : communityShare,
  };
}

export async function createModeratorOwnedEvent(
  input: ModeratorCreateEventInput,
): Promise<ModeratorEventSummary | { error: string; status: number }> {
  const owner = await getUserByTelegramId(MODERATOR_BRIDGE_OWNER_TELEGRAM_ID);
  if (!owner) {
    return { error: "Master KimKim user not found", status: 409 };
  }

  const { eventId, inviteCode } = await createEventRecord({
    creatorId: owner.id,
    title: input.title,
    description: input.description,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    timezone: input.timezone,
    locationName: input.locationName,
    visibility: input.visibility,
    communityShare: input.communityShare,
  });

  const event = await getEventById(eventId);
  if (!event) {
    return { error: "Event created but could not be loaded", status: 500 };
  }
  const summary = toModeratorEventSummary(event, 1);
  if (!summary) {
    return {
      error: `Event created without invite code ${inviteCode}`,
      status: 500,
    };
  }
  return summary;
}
