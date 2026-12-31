import assert from "node:assert/strict";
import test from "node:test";

const INVITE_CODE_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;
const DEFAULT_DIGEST_HOURS = 168;
const MAX_DIGEST_HOURS = 336;
const DEFAULT_DIGEST_LIMIT = 20;
const MAX_DIGEST_LIMIT = 50;

function isPublicEvent(visibility) {
  return visibility === "public";
}

function isCommunityShareableEvent(event) {
  if (isPublicEvent(event.visibility)) return true;
  return event.community_share === true || event.community_share === 1;
}

function normalizeInviteCode(raw) {
  const code = raw?.trim() ?? "";
  return INVITE_CODE_PATTERN.test(code) ? code : null;
}

function parseDigestWindow(searchParams, now = new Date()) {
  const hoursRaw = searchParams.get("hours");
  const fromRaw = searchParams.get("from");
  const toRaw = searchParams.get("to");
  const limitRaw = searchParams.get("limit");

  let from = now;
  let to;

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

test("public events are community shareable", () => {
  assert.equal(isCommunityShareableEvent({ visibility: "public", community_share: 0 }), true);
});

test("private events need an explicit community_share flag", () => {
  assert.equal(isCommunityShareableEvent({ visibility: "private", community_share: 0 }), false);
  assert.equal(isCommunityShareableEvent({ visibility: "private", community_share: 1 }), true);
  assert.equal(isCommunityShareableEvent({ visibility: "private", community_share: true }), true);
});

test("invite codes reject junk", () => {
  assert.equal(normalizeInviteCode("abcd1234"), "abcd1234");
  assert.equal(normalizeInviteCode("  xyz_9  "), "xyz_9");
  assert.equal(normalizeInviteCode("no"), null);
  assert.equal(normalizeInviteCode("bad code"), null);
});

test("digest window defaults to 7 days", () => {
  const now = new Date("2026-12-31T16:00:00Z");
  const parsed = parseDigestWindow(new URLSearchParams(), now);
  assert.equal(parsed.fromIso, "2026-12-31T16:00:00Z");
  assert.equal(parsed.toIso, "2027-01-07T16:00:00Z");
  assert.equal(parsed.limit, 20);
});

test("digest window rejects inverted or oversized ranges", () => {
  const now = new Date("2026-12-31T16:00:00Z");
  assert.equal(
    parseDigestWindow(
      new URLSearchParams({ from: "2026-12-31T16:00:00Z", to: "2026-12-31T15:00:00Z" }),
      now,
    ).error,
    "Digest window must end after it starts",
  );
  assert.equal(
    parseDigestWindow(
      new URLSearchParams({ from: "2026-12-31T16:00:00Z", to: "2027-01-20T16:00:00Z" }),
      now,
    ).error,
    "Digest window is too long",
  );
});
