## Two fixes

### 1. Owners / Pending Claims not showing in Admin → Inbox

**Root cause (verified):** The DB has 1 row in `shop_owners`, but the admin Inbox → Owners tab shows "No shopkeepers assigned yet." The `InboxTab.tsx` queries use PostgREST embedded joins:

```
.select('id, shop_id, user_id, ..., shops(name, area), profiles(full_name, phone)')
```

But `shop_owners.user_id` and `shop_claims.user_id`/`shop_id` have **no foreign-key constraints** to `profiles`/`shops`. Without FKs, PostgREST cannot resolve the embed — it either returns the row with `profiles: null` / `shops: null`, or (more likely here) returns an error that React Query swallows into an empty list.

The older `OwnersTab.tsx` works because it does **separate fetches** then merges client-side. `InboxTab` was rewritten to use embeds and broke.

**Fix:** Add the missing foreign keys via migration so the embeds work everywhere (and also fix any future joins). Specifically:

- `shop_owners.user_id` → `profiles.id` (ON DELETE CASCADE)
- `shop_owners.shop_id` → `shops.id` (ON DELETE CASCADE)
- `shop_claims.user_id` → `profiles.id` (ON DELETE CASCADE)
- `shop_claims.shop_id` → `shops.id` (ON DELETE CASCADE)

This is safe — `profiles` is auto-created for every auth user via the existing `handle_new_user` trigger, and every `shop_owners.shop_id` already references a real shop.

**Belt-and-braces frontend fallback:** Update `InboxTab.tsx` `PendingClaims` and `OwnersGrouped` queries to do the same separate-fetch-then-merge pattern as `OwnersTab.tsx`, so even if a future record is missing a profile (e.g. legacy data), rows still render with a fallback name.

### 2. Rate limiting on shop claim submissions

Per project rule, the backend has no rate-limiting primitives, so we'll do a **lightweight DB-level check** inside the `shop_claims` INSERT path, since the user explicitly asked for it.

**Approach:** Add a `BEFORE INSERT` trigger `shop_claims_rate_limit` on `public.shop_claims` that enforces:

- **Per (user, shop):** at most **1 pending** claim at a time, and at most **3 claims total** in the last 24h. If a pending claim exists, raise `'You already have a pending claim for this shop.'`. If 3+ claims in 24h, raise `'Too many claim attempts for this shop. Try again tomorrow.'`.
- **Per user (global):** at most **3 claim submissions** in the last 1 hour, to prevent fan-out spam across many shops. Raise `'Rate limit: please wait before submitting more claims.'`.

Admins are exempt (`has_role(auth.uid(), 'admin')` short-circuits the trigger), so admin tooling is unaffected.

**Frontend:** `ClaimShopModal.tsx` already toasts `error.message` on insert failure, so the user will see the friendly rate-limit message automatically. No frontend changes required for rate limiting beyond what's there.

---

## Files to change

- **New migration** (`supabase/migrations/<timestamp>_owners_fk_and_claim_ratelimit.sql`):
  - Add 4 FKs listed above (with `IF NOT EXISTS`-style guards via `DO` blocks since Postgres lacks `ADD CONSTRAINT IF NOT EXISTS`).
  - Create `shop_claims_rate_limit_check()` trigger function + `BEFORE INSERT` trigger.
- `**src/components/admin/InboxTab.tsx**`: rewrite the `PendingClaims` and `OwnersGrouped` queries to fetch base rows first, then fetch related `profiles` and `shops` via `.in('id', ids)` and merge, mirroring the working `OwnersTab.tsx` pattern. Keep all UI as-is.
- `**docs/AUTH_WIREUP.md**`: append a short section documenting the rate-limit rules.
- `**mem/features/roles-and-ownership.md**`: append one line about claim rate limits + that FKs now exist.
- **SQL patch script** delivered in the response per project rule.

## What is intentionally NOT changed

- `OwnersTab.tsx` (legacy) — already works, left alone.
- RLS policies — unchanged; rate limiting is enforced at the trigger layer.
- `ClaimShopModal.tsx` — error toast already surfaces backend messages.
- No edge function — keeping it in-DB is simpler, atomic, and avoids new infra.