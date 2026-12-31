# Database (Cloudflare D1)

KimKim uses a single D1 database (`kimkim-db`) with SQLite migrations in `migrations/`.

## Apply migrations

```bash
npm run db:migrate:local    # local .wrangler state
npm run db:migrate:remote   # production
```

## Schema overview

### Core

| Table | Purpose |
|-------|---------|
| `users` | Telegram users; `language_code` is app locale (`en` / `uz` / `ru`) |
| `sessions` | JWT session records |
| `events` | Events with location, cover, payment mode, invite code, visibility, linked Telegram group |
| `event_members` | Membership; `owner` or `member` |
| `comments` | Threaded discussion (`parent_id`) |
| `expenses` | Who paid, amount in cents, currency |
| `expense_splits` | Per-user split amounts |
| `user_payment_methods` | `0025` — one Zelle / Venmo / Cash App / Apple Cash handle per user (normalized: E.164 phone, lowercased email, handle without `@`/`$`). Returned only for payees of USD settlements in events the viewer shares |
| `expense_settlement_payments` | `0026` — recorded “Mark paid” / owner “Settle up” transfers (debtor → creditor, amount, currency, `settle_up_id` for bulk). Folded into balances like expenses; undo deletes the row |

### Invites & payments

| Table | Migration | Purpose |
|-------|-----------|---------|
| `invite_code` on `events` | `0002` | Rotatable invite links |
| `payment_mode`, ticket fields | `0004` | Free / split / pay_yourself / paid |
| `event_payments` | `0005` | Stripe checkout records |

### Telegram

| Table | Migration | Purpose |
|-------|-----------|---------|
| `event_reminder_logs` | `0003` | Per-user reminder dedup (24h / 1h) |
| `telegram_chat_id` on `users` | `0003` | DM notification target |
| `bot_sessions` | `0006` | Multi-step bot flows |
| `login_challenges` | `0019` | One-time web sign-in via `t.me/bot?start=login_…` |
| `telegram_message_thread_id` / `telegram_topic_name` on `events` | `0020` | Forum topic destination for group posts |
| `event_group_reminder_logs` | `0007` | Group reminder dedup |
| `event_rsvps` | `0008` | RSVP status (`going` / `declined`) |
| `event_notification_preferences` | `0011` | Per-user Telegram notification mode |
| `visibility` on `events` | `0012` | `private` (default) or `public` for SEO |
| `community_share` on `events` | `0027` | Private events can opt in to ModeratorAkaBot community announces without appearing on `/discover` |

### Business catalog

| Table | Migration | Purpose |
|-------|-----------|---------|
| `platform_admins` | `0013` | Platform admins (`admin` / `superadmin`) |
| `business_listing_entitlements` | `0013` | Free + paid listing slots per user |
| `business_listings` | `0013` | Business submissions (`pending` / `approved` / `rejected`) |
| `business_slot_payments` | `0013` | Stripe purchases for extra listing slots |
| `business_listing_vouches` | `0014` | One vouch per user per approved listing |
| `event_referrals` | `0017` | First invite referrer recorded when a user joins an event |
| `event_album_photos` | `0023` | Shared event album. Members upload; bytes live in R2 under `albums/` |

Data migration `0015` renames stored category `wedding_venue` → `event_venue` on existing listings.
Migration `0016` adds per-event `expense_currency` for shared expenses and balances.
Migration `0021` adds `expenses.split_mode` (`equal` or `custom`) so equal splits keep following extra guests.
Migration `0022` adds optional `events.max_guest_count` for a headcount cap, including extra guests.
Migration `0023` adds `event_album_photos` for the shared album (free cap: 20 photos per event).
Migration `0024` adds `events.timezone` and `users.timezone`, and rewrites existing `starts_at` / `ends_at` values to canonical UTC.
Migration `0027` adds `events.community_share` so a private event can be announced in a community topic without becoming public.

Full catalog flow: [CATALOG.md](./CATALOG.md).

## Event times

`starts_at` and `ends_at` are always canonical UTC: `YYYY-MM-DDTHH:MM:SSZ`, produced by `toUtcTimestamp` in `src/lib/events/timezone.ts`. `events.timezone` holds the IANA zone the organizer scheduled in, and every read formats through it.

Two rules keep this from regressing:

- **Never store what a form or the bot hands you.** `<input type="datetime-local">` posts a bare wall clock with no offset; run it through `normalizeEventTimestamp` with the submitted zone first.
- **Never compare `starts_at` to `datetime('now', …)` directly.** SQLite returns space-separated timestamps, and `'T'` sorts above `' '`, so the comparison matches the wrong rows. Wrap both sides: `datetime(starts_at) > datetime('now', ?)`.

The worker's own clock is UTC, so any `toLocaleString` without an explicit `timeZone` renders UTC in production regardless of where the event is.

## Notable columns on `events`

- `timezone` — IANA zone the event was scheduled in; all display and reminder formatting goes through it
- `telegram_chat_id` — linked Telegram group for announcements
- `telegram_message_thread_id` — forum topic thread when linked inside a topic (null = General / whole group)
- `telegram_topic_name` — current topic title when the topic-root message or a rename belongs to that thread. A reply’s creation name is ignored, because Telegram often attaches a different topic’s original name (for example “General Chat”).
- `payment_mode` — `free` | `split` | `pay_yourself` | `paid`
- `expense_currency` — `UZS` | `USD` for shared expense logging and settlements
- `ticket_price_cents`, `ticket_currency` — for Stripe paid events
- `invite_code` — public join slug
- `visibility` — `private` (link-only, `noindex`) or `public` (sitemap + Google indexing on `/events/[id]`)

## Referral tracking

Invite links include `?ref=<userId>` for the member sharing the link. Telegram bot deep links include the same referrer in the `/start` payload. When a user joins, `event_referrals` stores the first attribution for `(event_id, referred_user_id)` with source `web`, `telegram`, or `stripe`.

## Event visibility & SEO

| Visibility | Event page `/events/[id]` | Join link `/join/[code]` | Sitemap / Discover |
|------------|---------------------------|--------------------------|--------------------|
| `private` (default) | `noindex`, shareable by URL | always `noindex` | excluded |
| `public` | indexable, Event JSON-LD | always `noindex` | listed on `/discover` + sitemap |

Public events in the sitemap are limited to those starting within the last 90 days.

## Queries

- Events, members, expenses: `src/lib/db/queries.ts`
- Business catalog + vouches: `src/lib/db/catalog-queries.ts`

Do not run raw SQL from route handlers except migrations.
