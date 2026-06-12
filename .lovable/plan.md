# Plan — Banner cleanup + mobile polish + MyShop preview parity

Three small, independent UI/client-side improvements. No DB or schema changes.

sql patch scrip[t if db changes

---

## 1. Reliable banner image storage cleanup

**Context**: Phase 1 banner images are stored as `data:` URLs inside the banner row in `localStorage`. There is no Supabase storage object yet. But shop images already use `extractStoragePath()` + `supabase.storage.from('shop-images').remove([path])` (see `MyShop.tsx`, `ShopModal.tsx`, `RequestsTab.tsx`). We will wire the **same cleanup contract** into the banner store now so that:

- Phase 1 (data URLs) → just drops the row/old data URL from localStorage (no-op on storage).
- Phase 2 (real bucket) → swapping the implementation will already delete the previous object on edit and on delete, with no caller changes.

**Files modified**

- `src/lib/banners/store.ts`
  - Add internal helper `cleanupBannerImage(url)` that:
    - returns early if `url` starts with `data:` or is empty,
    - otherwise calls `extractStoragePath(url)` (imported from `@/components/admin/adminHelpers`); if it resolves to a path, calls `supabase.storage.from('shop-images').remove([path])` — fire-and-forget, errors swallowed (matches existing shop behavior). Phase 2 will switch the bucket name to `banner-images` in one place.
  - `updateBanner(id, patch)`: if `patch.image_url` is provided AND differs from the current row's `image_url`, call `cleanupBannerImage(previous)` after the localStorage write succeeds.
  - `removeBanner(id)`: read the row first; after the localStorage write, call `cleanupBannerImage(row.image_url)`. Continue to clear `md_banner_seen_<id>` and the session view marker.
- `src/components/admin/BannerModal.tsx`
  - Already calls `updateBanner`/`createBanner`; no change needed because cleanup is centralized in the store.
- `src/components/admin/AdvertisementsTab.tsx`
  - Already calls `removeBanner`; no change needed.

**Why this satisfies the rule**: cleanup is centralized in one place, reuses the same `extractStoragePath` helper as shops, and is safe today (data URLs are skipped) while being ready for the Phase 2 bucket flip.

---

## 2. Mobile-friendly popup + inline banner sizing

**Files modified**

- `src/components/banners/BannerPopup.tsx`
  - Container: keep `max-w-sm` but on very small screens cap the modal height to `max-h-[90dvh]` and make the inner column a flex layout (`flex flex-col`) so the image area shrinks instead of pushing the footer CTA off-screen.
  - Image aspect: switch from fixed `3/4` to responsive — `aspect-[4/5]` on `sm+` and `aspect-[3/4]` below, with `max-h-[62dvh] object-cover` so the image never eats the whole viewport on short phones.
  - Close countdown chip: move from absolute `top-3 right-3` overlapping the image to a small pill sitting just inside the top-right with a translucent rounded background, smaller footprint on mobile (`h-8 min-w-[40px] text-[11px]`), and once unlocked it becomes a clean 40×40 circular X. Keep `aria-label` rules.
  - Footer CTA: sticky to the bottom of the card (`mt-auto`) so the Visit button is always reachable; use `safe-area-inset-bottom` padding (`pb-[max(0.75rem,env(safe-area-inset-bottom))]`).
  - Tap outside: keep, but ignore when `!canClose` so users don't get a confusing no-op.
- `src/components/banners/InlineBanner.tsx`
  - Replace fixed `aspect-[3/1]` with responsive: `aspect-[16/9]` on mobile, `sm:aspect-[3/1]` from sm upward. This keeps the inline banner readable on narrow phones (current 3:1 is too thin at 360–390px widths and text inside the image gets crushed).
  - Reduce the "Ad" pill size on mobile (`text-[9px] px-1 py-px`), upgrade to `text-[10px]` from `sm+`.
- `src/components/banners/BannerSlot.tsx` — unchanged.

No store/logic changes; pure presentation.

---

## 3. Improve MyShop "Detail page" preview

**Goal**: the Detail tab inside `ShopPreviewSheet` should look closer to the real `ShopDetail.tsx` page so shopkeepers see what customers see — without duplicating business logic.

**File modified**: `src/components/myshop/ShopPreviewSheet.tsx` only.

Improvements (all presentational, no new data fetches):

1. **Hero polish** — add the same dark gradient overlay used on real shop hero (`bg-gradient-to-t from-black/55 via-black/0 to-black/0`) and a bottom-left title overlay matching `ShopDetail`. Move `StatusChip` to bottom-right of the hero to match production placement.
2. **Categories row** — render badges for `shop.shop_categories` (already on the saved shop), matching the chip style from `ShopDetail` (`Tag` icon + muted pill). Skip if none.
3. **Action row parity** — keep Call / WhatsApp / Maps but match real button order, gap, height (`h-11`), rounded `rounded-xl`, and icons (`Phone`, `MessageCircle`, `Navigation`) used on `ShopDetail`. Buttons stay non-interactive in preview but render exactly the same.
4. **Hours block** — if both opening_time and closing_time are set, show the same "Open now / Closed" computed chip (reuse `isShopOpen` from `@/lib/shopUtils`) above the time range, just like `ShopDetail`. Pure read of `form` values — no API calls.
5. **Description** — wrap in the same card surface (`rounded-xl bg-muted/40 p-3`) used on the live detail page so spacing matches.
6. **Address block** — show `MapPin` + area · sub_area on line 1 and the address on line 2 inside a single grouped block to mirror the live page layout.
7. **Scroll container** — bump `max-h-[70vh]` to `max-h-[75dvh]` and add `pb-6` so the last button isn't cropped on short screens.
8. **Footer hint** — keep the "Preview only — buttons disabled" line, but style it as a sticky bar at the bottom of the scroll area for clarity.

Out of scope for this preview update (would require fetching live data):

- Bookmark button, share, claim modal, lightbox, engagement logging, related shops.

---

## Technical details

- `cleanupBannerImage` lives in `store.ts` and is the **only** place we touch Supabase storage for banners, mirroring the pattern used for shops.
- `removeBanner` must read the row **before** writing the filtered list, otherwise `image_url` is lost before cleanup runs.
- All viewport-sensitive sizes use Tailwind responsive prefixes and `dvh` units (not `vh`) so the mobile address bar doesn't clip the popup CTA.
- No changes to `useBanners`, `BannerSlot`, or the admin tab beyond what's listed.

## Out of scope (Phase 2)

- Real upload to a `banner-images` storage bucket.
- DB persistence, RLS, cross-device sync.
- Bucket creation + cleanup trigger SQL (will ship in the Phase 2 migration).