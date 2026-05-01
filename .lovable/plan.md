# Auth Wireup + Shopkeeper Role + give sql patch script for current changes of  cloud— Plan

Current state (scanned):

- 1 auth user exists: `harshking5305@gmail.com` (will be promoted to admin).
- No `user_roles` table, no `app_role` enum, no `has_role()` function.
- No ownership column on `shops`.
- `useAuth` currently uses `FALLBACK_ALLOW_ANY_USER_AS_ADMIN = true` (insecure for production).
- All public-write tables (`shops`, `categories`, `shop_categories`) currently allow any `authenticated` user to mutate — this becomes unsafe the moment shopkeepers can sign in. Must be tightened.

Goal: real role-based access with `admin`, `shopkeeper`, `user`; shopkeepers can claim shops (self-claim with admin approval) or be directly assigned by admin; many shops per shopkeeper; dedicated `/my-shop` dashboard.

---

## Phase 1 — Database (one migration)

1. **Enum + roles table**
  - `app_role` enum: `admin | shopkeeper | user`.
  - `public.user_roles (id, user_id → auth.users, role, created_at, unique(user_id, role))` with RLS.
2. `**has_role(_user_id, _role)**` — `SECURITY DEFINER`, `STABLE`, `search_path=public`. Used by every policy to avoid RLS recursion.
3. `**profiles` table** (lightweight)
  - `id (= auth.uid)`, `full_name`, `phone`, `created_at`.
  - Auto-created by trigger on `auth.users` insert (also auto-grants `'user'` role).
4. **Ownership: `shop_owners` join table** (many shops per user)
  - `(shop_id, user_id, assigned_at, assigned_by)`, unique `(shop_id, user_id)`.
  - RLS: shopkeepers read their own rows; admins manage all.
5. `**shop_claims` table** (self-claim queue)
  - `id, shop_id, user_id, contact_phone, note, status (pending|approved|rejected), admin_notes, created_at, reviewed_at, reviewed_by`.
  - RLS: user inserts/reads own claims; admins read/update all.
  - On approve → insert into `shop_owners` + grant `shopkeeper` role + mark claim approved (done in app code, transactional).
6. **Tighten existing RLS** (the unsafe part today)
  - `shops`, `categories`, `shop_categories`, `shop_requests`:
    - INSERT/UPDATE/DELETE → `has_role(auth.uid(), 'admin')` only.
  - `shops` UPDATE → also allow if `EXISTS (select 1 from shop_owners where shop_id = shops.id and user_id = auth.uid())`, but **restrict allowed columns at app layer** (whitelist: name, description, address, area, sub_area, opening_time, closing_time, phone, whatsapp, image_url, is_open). `is_verified`, `is_active`, `slug`, `category_id` stay admin-only via a `BEFORE UPDATE` trigger that blocks non-admin changes to those columns.
  - `shop_engagement` SELECT → admin OR owner of that `shop_id` (so shopkeepers see only their analytics).
7. **Promote first admin**
  - Insert `('admin')` for `harshking5305@gmail.com` via the migration's tail (idempotent `ON CONFLICT DO NOTHING`).

A clean SQL patch script will be saved alongside the migration (per project rule) and given to user in text form in chat.

---

## Phase 2 — Frontend auth hardening

- `src/hooks/useAuth.tsx`
  - Flip `FALLBACK_ALLOW_ANY_USER_AS_ADMIN = false`.
  - Extend `AppRole` to `'admin' | 'shopkeeper' | 'user'`.
  - Add `isShopkeeper`, and resolve role by querying `user_roles` directly (single row → highest role wins: admin > shopkeeper > user) rather than only checking `has_role('admin')`.
  - Keep the deferred `setTimeout` pattern to avoid auth-listener deadlocks.
- `src/pages/Auth.tsx` — already exists; no structural change. Add a small "I'm a shop owner" hint linking to `/shops` so they can find and claim their shop after signup.
- `ProtectedRoute` — extend to accept `requireRole?: 'admin' | 'shopkeeper'`.

---

## Phase 3 — Claim flow (public)

- On `ShopDetail.tsx`, add a **"Claim this shop"** button (visible only to logged-in users who are not already an owner of it and have no pending claim).
  - Opens a modal: pre-fills phone from profile, optional note.
  - Inserts into `shop_claims` (status `pending`). Toast: "Claim submitted, admin will review."
- If not logged in → button routes to `/auth?next=/shop/<slug>&claim=1` and auto-opens the modal after sign-in.

---

## Phase 4 — Admin panel additions

New tab in `AdminDashboard.tsx`: **Owners** (icon: `UserCog`).

Sub-sections:

1. **Pending Claims** queue
  - List of `shop_claims` with shop name, claimant email/phone, note, submitted date.
  - Actions: Approve / Reject (with admin notes). Approve creates `shop_owners` row + grants `shopkeeper` role atomically (via a small RPC `approve_shop_claim(claim_id)` `SECURITY DEFINER`).
2. **Direct Assign**
  - Pick a shop (searchable) + pick a user (searchable by email) → assign. Same RPC `assign_shop_owner(shop_id, user_id)`.
3. **Current Owners** table
  - All `shop_owners` rows with revoke action (also strips `shopkeeper` role if user has zero remaining shops).

Also: surface a pending-claims badge on the Owners tab (like the existing Requests badge).

---

## Phase 5 — `/my-shop` dashboard (shopkeeper)

New route `/my-shop`, gated by `requireRole='shopkeeper'` (admins also allowed).

Layout:

- **Shop switcher** (if multiple owned shops) — dropdown at top.
- **Quick toggle**: Open / Closed (writes `is_open`).
- **Edit basic info** form: reuses the existing `ShopModal` field set but stripped of admin-only fields (no `is_verified`, no `is_active`, no category linking, no slug). Saves through the same `shops` UPDATE — DB trigger enforces the column whitelist.
- **Engagement card**: 30-day calls, WhatsApp clicks, total — pulled from `shop_engagement` filtered by shop_id (RLS already enforces visibility).
- **Empty state**: "You don't own any shops yet — find your shop and click Claim."

Header (`UserMenuDrawer`): show "My Shop" entry when `isShopkeeper || isAdmin`.

Future-ready (built but hidden behind a feature flag, per your "for later" note):

- Stub routes `/my-shop/offers` and `/my-shop/catalog` with "Coming soon" cards. No tables yet — added only when you greenlight.

---

## Phase 6 — Docs & memory

- Update `docs/AUTH_WIREUP.md` to reflect the new enum (`admin | shopkeeper | user`), `shop_owners`, `shop_claims`, and remove the "flip the fallback" step (we flip it in this change).
- Update `DOCUMENT.md` and `V2_DOC_CHANGES.md` (architectural change rule).
- Update `master_schema.sql`.
- Add memory: `mem://features/roles-and-ownership` and update the index Core line about "no public auth" to reflect that auth now exists for shopkeepers/admins (still no public reviews/payments).

---

## Technical details (for implementer)

```text
auth.users
   │
   ├── profiles (1:1, autocreated)
   ├── user_roles (1:N) ──── role ∈ {admin, shopkeeper, user}
   ├── shop_owners (N:N with shops)
   └── shop_claims (N:1 to shops, queued)

RLS shape:
  shops.UPDATE  → has_role(uid,'admin')
                  OR EXISTS(shop_owners where shop_id=shops.id and user_id=uid)
  shops.INSERT/DELETE → admin only
  shop_engagement.SELECT → admin OR owner-of-shop
  user_roles.ALL → admin only (users can SELECT own)
```

Trigger `shops_owner_column_guard` (BEFORE UPDATE): if `auth.uid()` is not admin, raise if any of `is_verified, is_active, slug, category_id, id` changed.

RPCs (`SECURITY DEFINER`, admin-checked at top):

- `approve_shop_claim(claim_id uuid)`
- `reject_shop_claim(claim_id uuid, notes text)`
- `assign_shop_owner(shop_id uuid, user_id uuid)`
- `revoke_shop_owner(shop_id uuid, user_id uuid)` — auto-strips `shopkeeper` role when user owns 0 shops.

---

## Out of scope (intentionally deferred)

- Offers and catalog tables/UI (stubbed pages only, per your note).
- Public user accounts / reviews / payments — still excluded per project scope.
- Email notifications on claim approve/reject (can add later via edge function).

---

## Deliverables

1. One migration creating enum, tables, function, triggers, RPCs, tightened RLS, and admin-promotion insert.
2. SQL patch script saved next to it.
3. Frontend: updated `useAuth`, new `ProtectedRoute` role gating, claim button + modal, Owners admin tab, `/my-shop` dashboard with shop switcher + edit + engagement.
4. Docs: `AUTH_WIREUP.md`, `DOCUMENT.md`, `V2_DOC_CHANGES.md`, `master_schema.sql`, memory entry, sql patch script of current changes in text form in chat.

Approve to proceed.