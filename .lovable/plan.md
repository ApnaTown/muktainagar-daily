## Goal

1. Combine the **Requests** and **Owners** admin tabs into a single top-level tab called **Inbox** with sub-tab "branches" (Listing Requests, Pending Claims, Owners, Direct Assign).
2. Improve the owners view so admins can see **shops grouped by owner**, and **reassign** a shop from one user to another in one action (not just revoke + re-add).
3. Auto-fix two project-rule violations found in `OwnersTab.tsx` (`window.prompt`, `window.confirm`) by replacing them with proper dialogs.

No database schema changes — uses existing `shop_owners`, `shop_claims`, `shop_requests`, `assign_shop_owner`, `revoke_shop_owner` RPCs.

---

## Changes

### 1. New combined tab: `InboxTab`

New file `src/components/admin/InboxTab.tsx` — wraps the existing Requests + Owners content as four sub-branches with a horizontally-scrolling sub-tab bar (same look as the current OwnersTab sub-tabs):

```text
Inbox
 ├─ Listing Requests   (badge: pending shop_requests)
 ├─ Pending Claims     (badge: pending shop_claims)
 ├─ Owners             (grouped + reassign)
 └─ Direct Assign
```

- Each sub-tab badge shows its own pending count.
- Default sub-tab is whichever has pending items, otherwise "Owners".
- Sub-tab state persists in `sessionStorage` so a refresh keeps the user where they were.

### 2. AdminDashboard wiring

- Remove the separate **Requests** and **Owners** top-level tabs.
- Add one **Inbox** top-level tab with combined badge `pendingRequests + pendingClaims`.
- Tab order becomes: Shops · Categories · Analytics · Inbox · Data Quality.
- Reuse existing `RequestsTab` and the existing `PendingClaims` / `DirectAssign` blocks (extracted from `OwnersTab.tsx` into the new `InboxTab.tsx`).

### 3. Owners view — grouped by user + reassign

Replace the flat (shop, owner) list with a **per-owner card** that lists all shops that user owns:

```text
┌─────────────────────────────────────────────┐
│ 👤 Ramesh Patel  · +91 9876543210           │
│    3 shops                                   │
│ ─────────────────────────────────────────── │
│  • Patel Kirana       Main Road  [Reassign][Revoke] │
│  • Patel Mobile Shop  Bus Stand  [Reassign][Revoke] │
│  • Patel Cloth Centre Old Bazaar [Reassign][Revoke] │
└─────────────────────────────────────────────┘
```

- **Reassign** opens a dialog with the existing user-search input. Picking a new user runs `revoke_shop_owner(shop, oldUser)` then `assign_shop_owner(shop, newUser)` in sequence; toast on success/failure; query invalidation refreshes the list.
- **Revoke** opens an `AlertDialog` confirmation (no `window.confirm`).
- Search bar at the top filters owners by name/phone/shop name (in-memory).
- Empty state: same `Empty` component as today.

### 4. Bug fixes

- `PendingClaims.reject()` — replace `window.prompt` with a small `Dialog` that has a `Textarea` for admin notes + Reject button.
- `CurrentOwners.revoke()` — replace `window.confirm` with `AlertDialog`.

### 5. Files

```text
src/components/admin/
  InboxTab.tsx          NEW — combined tab with 4 sub-branches
  OwnersTab.tsx         DELETE (logic moved into InboxTab.tsx)
  RequestsTab.tsx       UNCHANGED (rendered inside InboxTab)
src/pages/AdminDashboard.tsx
                        — drop 'requests' + 'owners' tabs, add 'inbox'
                        — keep stats query (still surfaces pending + claims)
```

No changes to: database schema, RPCs, RLS, useAuth, MyShop, ClaimShopModal, master_schema.sql.

---

## Technical notes

- **Reassign atomicity** — done client-side as revoke→assign. Both RPCs are idempotent (`ON CONFLICT DO NOTHING` / safe DELETE), and `revoke_shop_owner` strips `shopkeeper` role only when the user has zero remaining shops, which is exactly what we want.
- **Grouped query** — fetch `shop_owners` with `shops(name, area)` and `profiles(full_name, phone)` in one call (already done today), then group by `user_id` in memory. Owner counts are small (one per shopkeeper), so no pagination needed.
- **Sub-tab badges** — reuse the existing `admin-stats` query (already pulls both `pending` requests and `claims`) plus a new lightweight `shop_owners count` for the Owners badge.
- **Dialogs** — use `@/components/ui/dialog` (for reject notes + reassign picker) and `@/components/ui/alert-dialog` (for revoke confirm). Both already exist.

---

## Out of scope

- Backend role/ownership model, RLS, claim flow, MyShop dashboard.
- Bulk reassign of all of a user's shops at once (can add later if needed).
- Email notifications on reassign.

Approve to proceed.
