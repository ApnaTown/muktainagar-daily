# Replace claimed banner with inline "Claimed" chip everywhere

## Goal
Match the look of the existing Verified chip. Show a small "Claimed" chip next to the shop name (with a hover tooltip "Claimed by owner"), on the Shop Detail page and on every shop card across the app — Home (compact cards + future sections) and the View All Shops page.

## Changes

### 1. `src/pages/ShopDetail.tsx`
- Remove the full-width `"This shop has been claimed"` block (lines ~433-438).
- Next to the existing **Verified** badge in the name row (lines ~258-290), render a sibling **Claimed** chip when `isClaimed && !isOwner` (and also for owners — see UX note below).
- Reuse the same markup pattern as the Verified chip:
  - icon: `ShieldCheck` (or `BadgeCheck` for visual differentiation — use `BadgeCheck` to avoid duplicate-looking icons)
  - color: `--success` token (kept consistent with current claimed color)
  - same `group` + tooltip mechanism, tooltip text: **"Claimed by owner"**
- Keep the existing "Is this your shop? Claim it" CTA hidden when claimed (already handled).
- Keep the owner "Manage" button as-is.

### 2. New shared component `src/components/shared/ClaimedBadge.tsx`
Tiny presentational chip, two size variants (`sm` for cards, `md` for detail page), with a CSS-only hover tooltip identical to the Verified one. No data fetching inside.

```tsx
<ClaimedBadge size="sm" />   // cards
<ClaimedBadge size="md" />   // shop detail
```

### 3. Shop card — `src/components/ShopCard.tsx`
- Accept new optional prop `is_claimed?: boolean` on the `Shop` interface.
- Render `<ClaimedBadge size="sm" />` immediately after the existing Verified badge block (lines ~88-96), using the same wrapping rules so it never orphans on narrow widths.

### 4. Compact card — `src/pages/Home.tsx` (`CompactShopCard`)
- Same: render `<ClaimedBadge size="sm" />` near the name when `shop.is_claimed`.

### 5. Data plumbing — make `is_claimed` available to cards
The `shops` table has no `is_claimed` column. Two safe options. Recommended:

**Use a SQL view** `public.shops_with_claim` that selects all `shops` columns plus `EXISTS (...)` as `is_claimed`. Then:
- `Home.tsx` and `Shops.tsx` switch their `from('shops')` reads to `from('shops_with_claim')`.
- RLS: view inherits from `shops` (public read). The `EXISTS` runs under the view owner via `security_invoker = false` (default) so anon can read the boolean without seeing `shop_owners` rows.
- No write paths change — admin/owner mutations still target the base `shops` table.

Detail page keeps using the existing `shop_is_claimed` RPC (unchanged).

### 6. SQL patch (added to `docs/AUTH_WIREUP.md`)

```sql
CREATE OR REPLACE VIEW public.shops_with_claim
WITH (security_invoker = false) AS
SELECT
  s.*,
  EXISTS (SELECT 1 FROM public.shop_owners o WHERE o.shop_id = s.id) AS is_claimed
FROM public.shops s;

GRANT SELECT ON public.shops_with_claim TO anon, authenticated;
```

Until applied, `is_claimed` will be `undefined` on cards and the chip simply will not render — zero regression.

## Out of scope
- No changes to claim flow, RPCs, RLS on base tables, or admin UIs.
- No changes to Verified styling.
- No new icons added to brand system beyond swapping in `BadgeCheck` from lucide-react (already available).

## Files touched
- edit `src/pages/ShopDetail.tsx`
- edit `src/components/ShopCard.tsx`
- edit `src/pages/Home.tsx` (CompactShopCard)
- edit `src/pages/Shops.tsx` (switch source to view)
- create `src/components/shared/ClaimedBadge.tsx`
- append SQL patch to `docs/AUTH_WIREUP.md`
