## Banner Advertisement System — Phase 1 (Client-Side Only)

Scope is strictly UI/UX. No database, no storage, no real tracking. All data lives in a typed mock module + localStorage. Phase 2 will wire to Cloud.

### Audit summary (what already exists, kept as-is)
- Admin shell with tab system in `src/pages/AdminDashboard.tsx` — add a new tab, no refactor.
- Image upload + crop flow (`ImageCropPicker`, `compressImage`) — banner modal reuses for visual parity (preview only, no actual upload in phase 1).
- Modal/Dialog primitives, Button, Switch, Select, Input — reuse.
- Homepage (`src/pages/Home.tsx`), Shops list (`src/pages/Shops.tsx`), Shop detail / category context — get one inline slot each.
- i18n (en/mr) — banner UI labels added to both locale files.

### Data model (client-only, typed)
File: `src/lib/banners/types.ts` + `src/lib/banners/store.ts`

```ts
type Placement = 'popup' | 'homepage_inline' | 'shops_inline' | 'category_inline';
interface Banner {
  id: string;
  title: string;
  image_url: string;        // can be data: URL in phase 1 preview
  target_url: string;
  placement: Placement;
  is_active: boolean;
  popup_delay_seconds: number;   // delay before showing popup
  close_enable_seconds: number;  // countdown before X enables
  start_date?: string;           // ISO date
  end_date?: string;
  view_count: number;            // local-only, demo
  click_count: number;           // local-only, demo
  created_at: string;
  updated_at: string;
}
```

Persistence: a single `localStorage` key `md_banners_v1` holding `Banner[]`. Seeded once with 3 demo banners (1 popup + 3 inline) on first load. CRUD reads/writes that array. A tiny pub/sub (`useSyncExternalStore`) lets components react to changes.

Frequency key: `md_banner_seen_<id>` stores ISO timestamp; popup re-shows after 7 days.
Tracking keys: increments mutate `view_count` / `click_count` in the store (purely demonstrative; will be discarded when phase 2 cloud lands).

### Files to create
- `src/lib/banners/types.ts` — types + placement enum + URL validator (allow http/https/wa.me/maps.google only; reject `javascript:`/`data:`/`file:`).
- `src/lib/banners/store.ts` — load/save, seed, CRUD, subscribe, view/click increment, seen-tracking with 7-day TTL.
- `src/hooks/useBanners.ts` — `useBanners(placement)` returns active banners for placement within date range.
- `src/components/banners/BannerPopup.tsx` — fullscreen modal: image, Visit CTA, countdown X (disabled until `close_enable_seconds`), respects `popup_delay_seconds`, marks seen on close.
- `src/components/banners/InlineBanner.tsx` — compact responsive banner (rounded-2xl, shadow-sm, aspect-[3/1] mobile-first), click → open target.
- `src/components/banners/BannerSlot.tsx` — picks first active banner for placement; renders nothing if none.
- `src/components/admin/AdvertisementsTab.tsx` — table + actions (Edit, toggle active, Delete) using existing `Table`, `Switch`, `ConfirmTapButton`.
- `src/components/admin/BannerModal.tsx` — add/edit form: Title, Image (reuses `ImageCropPicker` — stored as data URL for phase 1), Target URL (validated), Placement select, Active switch, Start/End dates, Popup delay + Close-enable selects (visible only when placement = popup).

### Files to modify
- `src/pages/AdminDashboard.tsx` — add `'ads'` tab with Megaphone icon; render `AdvertisementsTab`.
- `src/pages/Home.tsx` — mount `<BannerPopup />` once at top; insert `<BannerSlot placement="homepage_inline" />` below hero, above categories.
- `src/pages/Shops.tsx` — `<BannerSlot placement="shops_inline" />` between filters and list.
- Shop category context: since there is no dedicated CategoryPage, render `<BannerSlot placement="category_inline" />` inside `Shops.tsx` only when a category filter is active (keeps spec intent without adding routes).
- `src/i18n/en.json` + `src/i18n/mr.json` — banner labels (visit, close, admin form labels, table headers).

### Public flow
1. App loads Home → `BannerPopup` checks store for active popup whose date window is current AND `md_banner_seen_<id>` is older than 7 days (or missing).
2. After `popup_delay_seconds`, popup fades in, increments `view_count` once.
3. X button shows countdown; becomes clickable at 0; click writes seen timestamp + closes.
4. Visit CTA / image click increments `click_count`, opens `target_url` in new tab with `rel="noopener noreferrer"`.
5. Inline slots render the first matching active banner (no rotation in phase 1); view increment on mount via IntersectionObserver (once per session per banner).

### Admin flow
1. Admin → Advertisements tab → table (Preview thumb, Title, Placement chip, Active switch, Views, Clicks, Date range, Edit, Delete).
2. "Add Banner" opens `BannerModal`. Same modal for Edit.
3. Save persists to localStorage; public slots update reactively via subscription.
4. Delete uses `ConfirmTapButton` for safety (matches existing destructive pattern).

### Banner placement strategy
- One active popup at a time (table sorted by `updated_at` desc; admin warned if a second popup is activated).
- One inline banner per placement at a time (same first-active rule).
- Compact heights to avoid layout shift: inline aspect-[3/1] on mobile, aspect-[4/1] desktop.

### Storage cleanup strategy (phase 1)
Phase 1 images are data URLs in localStorage — deleting the banner row removes them. Documented as TODO in `store.ts` so phase 2 swaps to Supabase Storage with the same cleanup contract used by shops.

### Tracking strategy (phase 1)
- Local counters only, clearly labeled "(local)" in admin table tooltip.
- Identical call sites (`trackView`, `trackClick`) so phase 2 only needs to swap implementation to a Supabase RPC.

### Safety
- URL validator: allow `http://`, `https://`, `wa.me`, `maps.google` hosts; reject `javascript:`, `data:`, `file:` schemes; surface inline form error.
- All popup interactions keyboard-accessible (Esc respects countdown gating).
- Reduced-motion friendly (no flashing).

### Out of scope (phase 2)
DB table, real image upload to `shop-images` (or new `banner-images`) bucket, RLS, cloud-side tracking, multi-banner rotation, analytics charts, scheduling calendar, approval workflow.

### Deliverable note on SQL
Per project rule, a SQL patch is provided when DB changes happen. Phase 1 has none, so no SQL is delivered now. Phase 2 plan will include the `banners` table + GRANTs + RLS + storage bucket + cleanup trigger in one migration.
