# Marathi UI Wireup — Audit & Plan

## Audit (what exists today)

**Already in place:**
- `I18nProvider` with `en` + `mr` JSON dictionaries (~139 keys each) covering common, nav, home hero, shop card, language switcher.
- `LanguageSwitcher` UI working; persists to `localStorage` + `profiles.locale`.
- DB tables `shop_translations`, `category_translations`, `amenity_translations` with RLS — already deployed (`docs/patches/2026-06-01_i18n.sql`).
- Admin `CategoryModal` has an EN/MR tab and writes `category_translations`.
- Hooks `useShopTranslations`, `useCategoryTranslations`, `useLocalizedShop`, `useLocalizeCategoryName` exist.

**Gaps causing the reported bugs:**

1. **Categories don't switch to Marathi.** The hooks exist but are **only used inside `ShopCard`**. Home page category grid, category filter chips, Shops page filter chips, and ShopDetail's category pills all render `category.name` directly from the DB row → always English.
2. **Shop fields (name/area/address/desc) don't switch.** `useLocalizedShop` is wired in `ShopCard` only; `ShopDetail` page renders raw English.
3. **Admin `ShopModal` has no MR tab** — shopkeepers/admins can't add Marathi translations for shops yet.
4. **Built-in UI text is hardcoded English in almost every page.** Only `ShopCard`, `UserMenuDrawer`, `LanguageSwitcher`, `CategoryModal` consume `useT`. Home, Shops, ShopDetail, SavedShops, Auth, MyShop, NotFound, ResetPassword headers/buttons/labels stay English even in MR mode.
5. Dictionaries `en.json` / `mr.json` cover ~139 keys — missing strings for: Shops page filter panel, ShopDetail (hours/amenities/share/claim/report), SavedShops empty states, Auth form, MyShop dashboard, NotFound, toasts.

## Plan

### A. Fix the bug (DB-driven Marathi for categories + shops) — no schema changes

Wire existing translation hooks into every place categories/shops render:

- **`src/pages/Home.tsx`** — use `useLocalizeCategoryName(id, fallback)` in:
  - `categoryOptions` derivation (so chip text + filter pill text localize)
  - the category grid section (`cat.name` → localized)
  - the category filter dropdown
- **`src/pages/Shops.tsx`** — same treatment for `categoryOptions`, chips, filter dropdown.
- **`src/pages/ShopDetail.tsx`** — wrap loaded shop with `useLocalizedShop`; localize category pills via `useLocalizeCategoryName`; localize amenity labels via `amenity_translations`.
- **`src/components/admin/ShopModal.tsx`** — add EN/MR tab like `CategoryModal`, persist to `shop_translations` (name/description/address/area/sub_area/keywords). Invalidate translation cache on save.

### B. Translate built-in UI (header, buttons, labels, toasts)

- Expand `src/i18n/en.json` + `src/i18n/mr.json` with ~120–150 additional keys for: shops-page filters/sort/pagination, shop detail sections (hours, amenities, location, share, claim, report), saved/auth/my-shop/not-found, common toasts.
- Replace hardcoded English strings in: `Home.tsx`, `Shops.tsx`, `ShopDetail.tsx`, `SavedShops.tsx`, `Auth.tsx`, `MyShop.tsx`, `NotFound.tsx`, `ResetPassword.tsx`, the page header/nav component, and shared empty-states.
- Keep brand name "Muktainagar Daily" and proper nouns unchanged in MR where appropriate (already done in `app.name`).

### C. Database

**No new tables required** — `shop_translations`, `category_translations`, `amenity_translations` already exist with correct RLS.

Will ship one small **SQL patch file** at `docs/patches/2026-06-02_i18n_amenity_seed.sql` that:
- Backfills any missing amenity labels (mall, lift, washroom, etc.) into `amenity_translations` so the picker localizes fully.
- Adds a `shop_translations_locale_check` confirming only `mr` rows exist (defensive; non-destructive).

No `supabase--migration` call needed unless you want the seed applied to the live DB — say the word and I'll run it.

### Out of scope (won't touch)
- Admin internals (analytics, CSV import, data quality tabs) — admin-only screens stay English to keep ops simple, per existing pattern.
- Public reviews / payments / business logic.
- Design system / colors / layouts.
- `.env`, `client.ts`, `types.ts`.

### Deliverable order
1. Expand `en.json` + `mr.json` (new keys).
2. Wire `useLocalizeCategoryName` / `useLocalizedShop` into Home, Shops, ShopDetail.
3. Add MR tab to admin `ShopModal`.
4. Replace hardcoded strings with `t('…')` across public pages + header.
5. Write `docs/patches/2026-06-02_i18n_amenity_seed.sql`.
6. Smoke-test by toggling EN ↔ MR on Home, Shops, a shop detail page.

Approve and I'll execute in that order.
