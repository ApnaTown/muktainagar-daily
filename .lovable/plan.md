## Banner Advertisement System — Phase 2 (Database wireup)

Phase 1 stored banners in `localStorage`, which (a) didn't sync across users and (b) caused React error #185 because `useSyncExternalStore` returned a fresh array each render. Phase 2 moves the system to Lovable Cloud and switches the hooks to React Query.

### What changed
- **DB**: new `public.banners` table (title, image_url, target_url, placement, is_active, popup_delay_seconds, close_enable_seconds, start_date, end_date, view_count, click_count, timestamps). RLS: public reads only live banners (`is_active` AND date window); admins read/write all. `set_updated_at` trigger maintained.
- **RPCs**: `increment_banner_view(_id)` and `increment_banner_click(_id)` — SECURITY DEFINER, callable by anon so public engagement can be recorded without exposing UPDATE on the table.
- **Storage**: reuse existing public `shop-images` bucket with a `banner-` filename prefix — no new bucket / RLS needed. `deleteBannerImage` only removes files matching that prefix as a safety net.
- **Client store** (`src/lib/banners/store.ts`): rewritten to be async + Supabase-backed. Per-device popup-seen TTL (7 days) and once-per-session view dedupe still live in `localStorage` / `sessionStorage` (intentional — these are user-device concerns).
- **Hooks** (`src/hooks/useBanners.ts`): now React Query (`useQuery`), so the array reference is stable between renders. This eliminates the production error #185.
- **Admin tab** (`AdvertisementsTab.tsx`): removed the "phase 1 local-only" notice; toggle/delete go through async mutations and invalidate the `['banners']` query key.
- **BannerModal**: uploads the cropped WebP blob to storage on save, then writes the resulting public URL into the row. On image replacement during edit, the previous storage file is deleted.

### Files
- `supabase/migrations/<ts>_banner_phase2.sql` (applied)
- `docs/patches/2026-06-08_banners_phase2.sql` (patch script for ops)
- `src/lib/banners/store.ts` (rewritten — async + Supabase)
- `src/hooks/useBanners.ts` (rewritten — React Query)
- `src/components/admin/AdvertisementsTab.tsx` (async mutations, query invalidation)
- `src/components/admin/BannerModal.tsx` (real upload + cleanup)

### Out of scope (kept for future phases)
- Multi-banner rotation per placement
- Server-side scheduling calendar UI
- Analytics charts beyond the per-row counters
- Approval workflow (today, only admins can create — no draft state)
- Storage trigger to garbage-collect orphan banner files (current client-side delete in `removeBanner` is best-effort)

### Notes
- The earlier private `banner-images` bucket created during this work is unused and harmless; the live system writes into `shop-images` with a `banner-` prefix.
- Existing phase-1 demo banners stored in browser `localStorage` are simply ignored by the new code; they can be cleared by the user or left alone (no migration needed).
