# Fix: Marathi language not applied to shops + auto-translate + bulk backfill

## Problem
With Marathi selected, shop cards and shop detail still render English even after admin entered Marathi values. Network log confirms `category_translations` is fetched (and Auto Parts shows in Marathi) but `shop_translations` traffic is absent/ineffective — so the overlay never wins over the English source row.

## Phase 1 — Audit & root-cause (no changes, ~5 min)
1. Open preview as admin with `locale='mr'`, inspect Network for a `GET /shop_translations?locale=eq.mr` request. Two possible failure modes to confirm:
   - **A:** Request never fires → `useShopTranslations` enablement / hook order bug.
   - **B:** Request returns `[]` → admin Marathi save path (`ShopModal` upsert) wrote to wrong columns / wrong `locale` value / silently failed RLS.
2. Inspect `ShopModal.tsx` lines ~115 and ~313–320 upsert payload to verify shape: `{ shop_id, locale:'mr', name, description, address, area, sub_area, keywords }` with `onConflict: 'shop_id,locale'`.
3. Read one row directly: SELECT from `shop_translations` for a shop the user knows they translated.

## Phase 2 — Fix the overlay path
Apply only the fixes the audit confirms. Most likely fixes:
- Ensure `useShopTranslations` query key/enablement re-runs when locale flips from `en` → `mr` (verify `enabled: locale !== 'en'` plus correct dependency on locale in `queryKey`).
- If `ShopModal` upsert is missing `onConflict` or sends empty strings instead of `null`, fix payload so subsequent reads return the row.
- After admin save, call `useInvalidateTranslations()` so the cached shop_translations map refreshes (currently the modal may not invalidate).
- Confirm RLS read policy allows the rows for anon/authenticated (policy already gates on `shops.is_active = true`; if the shop is inactive its translation is hidden — acceptable, but document it).

## Phase 3 — Auto-translate English → Marathi on save
In `src/components/admin/ShopModal.tsx` (and `SpeedShopModal.tsx`):
- On submit, for each translatable field (`name`, `description`, `address`, `area`, `sub_area`, `keywords`):
  - If the English value exists AND the Marathi mirror field is empty → call `translateApi` (already in `src/lib/translateApi.ts`) to fill Marathi.
- Then upsert into `shop_translations` as today.
- Admin-entered Marathi always wins; auto-translate only fills blanks.
- Show a small toast: "Marathi translation auto-filled".

## Phase 4 — Bulk backfill action
Add a new admin button in `src/pages/AdminDashboard.tsx` header (next to Master Export) labelled **"Backfill Marathi translations"**.

Behaviour:
1. Modal lists count of shops missing a `shop_translations` row for `locale='mr'`.
2. On confirm, iterate in batches (e.g. 10 at a time) over those shops:
   - Translate `name`, `description`, `address`, `area`, `sub_area`, `keywords` via `translateApi`.
   - Upsert into `shop_translations`.
3. Progress bar + cancel button + final summary toast.
4. Also offer a separate "Backfill missing category Marathi names" step (only 1/14 categories has Marathi today — Auto Parts).
5. Safe to re-run; existing rows are skipped (only NULL/empty fields get auto-filled).

## Phase 5 — Verify
- Switch language to Marathi in header → ShopCard shows Marathi `name`, `area`, category chip.
- Open shop detail of a translated shop → name/description/address in Marathi.
- Edit a shop, leave Marathi tab empty, save → auto-translate fills it, card updates without reload.
- Run bulk backfill → all shops display Marathi after one click.

## Files to touch (estimate)
- `src/hooks/useTranslationsCache.ts` (overlay/invalidate fixes if needed)
- `src/components/admin/ShopModal.tsx` (auto-translate on save + invalidate)
- `src/components/admin/SpeedShopModal.tsx` (same auto-translate)
- `src/components/admin/MarathiBackfillModal.tsx` (new)
- `src/pages/AdminDashboard.tsx` (new button + modal wiring)
- `src/i18n/en.json`, `src/i18n/mr.json` (button + status strings)

## Out of scope
- No DB schema changes (`shop_translations` table already exists with correct RLS).
- No public UX redesign — only the data path is being fixed.
- No changes to `.env`.

## SQL patch
None required for this change.
