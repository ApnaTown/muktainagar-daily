# Bilingual Language System — English ↔ Marathi (मराठी)

A production-grade i18n system for Muktainagar Daily. Static UI strings ship as pre-built JSON dictionaries (zero translation API cost). Dynamic content (shop name, description, area, category name, amenities) is translated once on write and stored in normalized translation tables, served via a query-cached client + sessionStorage layer.

---

## 1. Architecture overview

```text
 ┌────────────────────┐    ┌────────────────────────┐    ┌───────────────────┐
 │  Static UI strings │    │ Dynamic DB content     │    │ User preference   │
 │  /src/i18n/*.json  │    │ *_translations tables  │    │ localStorage +    │
 │  (en, mr)          │    │ (en row + mr row)      │    │ profiles.locale   │
 └─────────┬──────────┘    └──────────┬─────────────┘    └─────────┬─────────┘
           │                          │                            │
           ▼                          ▼                            ▼
     i18n provider          useLocalized(shop)              LanguageSwitcher
     (React context)        helper hook                     (header pill)
           │                          │
           └──────────┬───────────────┘
                      ▼
           React Query cache + sessionStorage
           (1-hour stale, instant repeat reads)
```

No runtime call to Google/DeepL. All Marathi text is either:
- bundled in the app (`mr.json`), or
- stored in Postgres translation rows authored by admins (with an **optional** one-shot Lovable AI Gateway "suggest translation" button in admin forms — never auto-called from public pages).

---

## 2. Static UI strings (pre-translated, bundled)

Folder: `src/i18n/`
- `src/i18n/en.json`
- `src/i18n/mr.json`
- `src/i18n/index.tsx` — provider, `useT()` hook, `<Trans id="..."/>` helper
- `src/i18n/keys.ts` — typed key union (so missing keys fail at compile time)

Key namespacing: `nav.home`, `home.search.placeholder`, `shop.detail.call`, `admin.shops.empty`, `request.modal.title`, etc. Roughly ~250 keys to start (scanned from current pages: Home, Shops, ShopDetail, RequestListingModal, UserMenuDrawer, MyShop, Admin tabs, toasts).

Lookup with interpolation + fallback:
```ts
const { t, locale } = useT();
t('shop.distance', { km: 1.2 });        // "1.2 km away" / "१.२ किमी अंतरावर"
t('missing.key');                        // falls back to en, then to the key itself
```

Numbers: format via `new Intl.NumberFormat(locale === 'mr' ? 'mr-IN' : 'en-IN')`.
Dates: `Intl.DateTimeFormat(locale === 'mr' ? 'mr-IN' : 'en-IN')`.
Plurals: `Intl.PluralRules` — small wrapper `tPlural(key, count)`.

**Why bundled JSON, not i18next:** keeps bundle small (~15 KB gzipped per locale), no runtime fetch, instant first paint, zero API cost. Lazy-load `mr.json` only when the user actually switches to Marathi.

---

## 3. Database schema (dynamic content)

Add translation tables next to existing tables. EN stays in the base row (source of truth + fallback); MR lives in `*_translations`. This avoids breaking any existing query.

```text
shops                    shop_translations
  id  (en source)  ◄────  shop_id + locale ('mr')
                          name, description, address, area, sub_area, keywords

categories               category_translations
  id  (en source)  ◄────  category_id + locale ('mr')
                          name

amenities (seed list)    amenity_translations
  key  (en source) ◄────  amenity_key + locale ('mr')
                          label
```

User language preference is stored on `profiles.locale` (when signed in) and mirrored in `localStorage('md.locale')` for guests + first paint.

Full SQL patch in Section 8.

---

## 4. Caching strategy

Three layers, cheapest first:

1. **Bundle cache** — `en.json` ships with the app; `mr.json` is a dynamic `import()` cached by the browser/SW forever (hashed filename).
2. **sessionStorage cache** — `md.tx.<locale>.<table>.<id>` stores a translated row for the tab session. Read is synchronous and avoids a Supabase round-trip on back-navigation.
3. **React Query cache** — `useShopTranslations(locale)` fetches all `shop_translations` for the active locale in one query, `staleTime: 60 * 60_000` (1 hour), `gcTime: 24h`. Listing pages then resolve translations in memory. Single-shop detail page falls back to a targeted `select` if the list cache is cold.

Server-side: no Redis required — Supabase already caches PostgREST responses, and the translation tables are small (one row per shop). Add indexes on `(shop_id, locale)` and `(category_id, locale)` so lookups are O(1).

Invalidation: admin edits call `queryClient.invalidateQueries(['translations'])` and clear matching sessionStorage keys.

---

## 5. State management & persistence

- **Guest:** `localStorage('md.locale')` — read synchronously in `i18n/index.tsx` before first React render to prevent a flash.
- **Signed-in:** on login, upsert `profiles.locale`; on change, write to DB + localStorage in parallel. On a new device, DB value wins and overwrites localStorage.
- **URL:** optional `?lang=mr` query param for shareable links — when present, sets and persists.
- **`<html lang="...">`** is updated on every change for SEO + screen readers.
- A tiny pre-hydration script in `index.html` reads `localStorage('md.locale')` and sets `document.documentElement.lang` before React mounts → no flicker.

---

## 6. UI changes

- **LanguageSwitcher** (`src/components/LanguageSwitcher.tsx`) — compact pill "EN | मराठी" with a sliding indicator (framer-motion `layoutId`). Placed in the header (next to `UserMenuDrawer`) and inside the drawer's settings row.
- **Layout safety for Marathi:**
  - Marathi glyphs are ~10–15% taller and wider. Replace fixed `h-*` on chips/buttons with `min-h-*`. Audit truncation: convert single-line `truncate` to `line-clamp-2` on shop name, category chip, area label.
  - Load `Noto Sans Devanagari` via `<link rel="preconnect">` + `font-display: swap`. Add a `.lang-mr` body class that switches the body font stack.
  - Add `text-balance` to headings and `break-words` to address blocks.
- **Forms:** Admin Shop/Category modals get an "मराठी (Marathi)" tab next to the existing fields, with optional "Suggest translation" button (calls Lovable AI Gateway once, admin reviews & saves — never on public pages).
- **Request listing modal:** captures only English from the public; admin adds MR during approval.

---

## 7. Files to add / change (no code written in plan mode)

Add
- `src/i18n/index.tsx`, `src/i18n/en.json`, `src/i18n/mr.json`, `src/i18n/keys.ts`, `src/i18n/format.ts`
- `src/components/LanguageSwitcher.tsx`
- `src/hooks/useLocalizedShop.ts`, `src/hooks/useLocalizedCategory.ts`
- `src/hooks/useTranslationsCache.ts` (React Query + sessionStorage)
- `docs/patches/2026-06-01_i18n.sql`

Change
- `index.html` — pre-hydration locale script, Devanagari font preconnect
- `src/main.tsx` — wrap with `<I18nProvider>`
- `src/pages/Home.tsx`, `Shops.tsx`, `ShopDetail.tsx`, `MyShop.tsx`, `SavedShops.tsx`, `Auth.tsx`, `NotFound.tsx` — replace hardcoded strings with `t(...)`, render localized shop fields via `useLocalizedShop`
- `src/components/UserMenuDrawer.tsx`, `RequestListingModal.tsx`, `ClaimShopModal.tsx`, `ShopCard.tsx`, `NavLink.tsx`, `BookmarkButton.tsx` — `t(...)`
- `src/components/admin/*` — `t(...)` + MR translation tabs in `ShopModal`, `CategoryModal`, `SpeedShopModal`
- `src/components/seo/PageSeo.tsx` — emit `og:locale` + `<html lang>` per page
- `tailwind.config.ts` — extend `fontFamily.devanagari`
- `src/index.css` — `.lang-mr` body class, `min-h` overrides for chips
- `useAuth.tsx` — load/save `profiles.locale`

---

## 8. SQL patch — `docs/patches/2026-06-01_i18n.sql`

```sql
-- ============================================================================
-- 2026-06-01  i18n: English + Marathi support
-- ============================================================================

-- 1. User locale preference -------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'en'
    CHECK (locale IN ('en','mr'));

-- 2. Shop translations ------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shop_translations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id     uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  locale      text NOT NULL CHECK (locale IN ('mr')),  -- en lives on shops
  name        text,
  description text,
  address     text,
  area        text,
  sub_area    text,
  keywords    text,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shop_id, locale)
);
CREATE INDEX IF NOT EXISTS shop_translations_locale_idx
  ON public.shop_translations (locale);

GRANT SELECT ON public.shop_translations TO anon, authenticated;
GRANT ALL    ON public.shop_translations TO service_role;
ALTER TABLE public.shop_translations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public read shop translations"
  ON public.shop_translations FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.shops s
                 WHERE s.id = shop_id AND s.is_active = true));
CREATE POLICY "admins manage shop translations"
  ON public.shop_translations FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin'))
  WITH CHECK (public.has_role(auth.uid(),'admin'));

-- 3. Category translations --------------------------------------------------
CREATE TABLE IF NOT EXISTS public.category_translations (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id  uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  locale       text NOT NULL CHECK (locale IN ('mr')),
  name         text NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (category_id, locale)
);
GRANT SELECT ON public.category_translations TO anon, authenticated;
GRANT ALL    ON public.category_translations TO service_role;
ALTER TABLE public.category_translations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read category translations"
  ON public.category_translations FOR SELECT USING (true);
CREATE POLICY "admins manage category translations"
  ON public.category_translations FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin'))
  WITH CHECK (public.has_role(auth.uid(),'admin'));

-- 4. Amenity translations (small static-ish list) ---------------------------
CREATE TABLE IF NOT EXISTS public.amenity_translations (
  amenity_key text NOT NULL,
  locale      text NOT NULL CHECK (locale IN ('en','mr')),
  label       text NOT NULL,
  PRIMARY KEY (amenity_key, locale)
);
GRANT SELECT ON public.amenity_translations TO anon, authenticated;
GRANT ALL    ON public.amenity_translations TO service_role;
ALTER TABLE public.amenity_translations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read amenity translations"
  ON public.amenity_translations FOR SELECT USING (true);
CREATE POLICY "admins manage amenity translations"
  ON public.amenity_translations FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin'))
  WITH CHECK (public.has_role(auth.uid(),'admin'));

-- 5. Seed common amenities (extend as needed) -------------------------------
INSERT INTO public.amenity_translations (amenity_key, locale, label) VALUES
  ('parking','en','Parking'),     ('parking','mr','पार्किंग'),
  ('ac','en','AC'),               ('ac','mr','एसी'),
  ('wifi','en','Wi-Fi'),          ('wifi','mr','वाय-फाय'),
  ('card','en','Card Payment'),   ('card','mr','कार्ड पेमेंट'),
  ('upi','en','UPI'),             ('upi','mr','यूपीआय'),
  ('home_delivery','en','Home Delivery'), ('home_delivery','mr','होम डिलिव्हरी')
ON CONFLICT (amenity_key, locale) DO NOTHING;

-- 6. Auto-update updated_at -------------------------------------------------
CREATE TRIGGER trg_shop_translations_updated_at
  BEFORE UPDATE ON public.shop_translations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_category_translations_updated_at
  BEFORE UPDATE ON public.category_translations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
```

After applying, append the same DDL to `supabase/master_schema.sql` so the reference stays in sync (per project rules).

---

## 9. Rollout sequence

1. Apply SQL patch.
2. Add `src/i18n/` scaffolding + `LanguageSwitcher`; wire provider in `main.tsx`.
3. Migrate Home/Header/Footer + UserMenuDrawer strings → `en.json` / `mr.json`.
4. Add `useLocalizedShop` / `useLocalizedCategory` and apply to `ShopCard`, `Shops`, `ShopDetail`.
5. Add MR tabs to admin `ShopModal` and `CategoryModal` (+ optional one-shot AI suggestion button, admin-gated).
6. Migrate remaining pages + toasts (Auth, MyShop, SavedShops, Request modal, admin tabs).
7. Devanagari font + layout audit pass (chip min-heights, line-clamp).
8. SEO: per-page `<html lang>` + `og:locale` + sitemap `hreflang`.
9. QA matrix: guest EN, guest MR, signed-in MR persists across devices, admin edits invalidate cache, offline cache survives reload, no layout shift on switch.

---

## 10. Out of scope (intentionally skipped)

- Auto-translating user-submitted listing requests (admin reviews/authors MR during approval).
- Reviews/ratings localization (feature not in product).
- Third-language support — schema is locale-keyed so adding `hi` later is a one-line CHECK change.
- Server-side Redis — Supabase + React Query covers this scale; revisit only if read volume grows 100×.
