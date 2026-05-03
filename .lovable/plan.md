## Goal
Audit the admin area (`AdminDashboard` and all `src/components/admin/*` tabs/modals), fix issues found, and significantly upgrade the mobile/responsive UX. Strictly frontend; no DB, RPC, RLS, or types changes.

## Audit findings (issues + glitches)

### Bugs / inconsistencies
1. **Dead file** — `src/components/admin/OwnersTab.tsx` still exists but is no longer referenced (Inbox owns owners now). Remove to prevent confusion.
2. **Stats label vs. badge mismatch** — `StatCard "Pending"` shows only `stats.pending` (listing requests), but Inbox tab badge sums `pending + claims`. Numbers visibly disagree.
3. **Verified toggle hidden on mobile** — `ShopsTab` puts the Verified column behind `hidden lg:table-cell`, so admins on phones cannot verify/unverify a shop at all (a core action).
4. **Header row overflow on small screens** — `ShopsTab` header has Search + Filter + Import + Export + Speed Add + Add Shop. They wrap into 3 lines on ≤640px; the search input has a fixed `w-44` that crowds the row. Same crowding pattern in `CategoriesTab` and `AnalyticsTab`.
5. **Tables not mobile-friendly** — `ShopsTab` / `CategoriesTab` / `AnalyticsTab` use `<table>` with `overflow-x-auto`. On 360–414px screens this forces horizontal scroll and tiny tap targets for the action icons.
6. **Action icons can clip** — long shop names push the right-side icon group; on narrow widths the Trash icon can be hidden behind the scroll edge.
7. **Toggle without confirmation** — clicking the Active pill instantly toggles visibility (mutation fires on first tap). One stray tap on mobile hides a shop publicly. Same for Verified.
8. **Inbox subtab pills wrap awkwardly** at 360px — "Listing Requests" + badge clips. Order also doesn't auto-promote the branch with the highest pending count after first render.
9. **Stats grid drops "Claims"** — there's no stat for pending claims, even though the Inbox badge surfaces them.
10. **Top bar email cramped** — `max-w-[160px]` truncates aggressively on tablets; sign-out button label disappears below `sm`. No quick way to see *which admin* is signed in on mobile.
11. **Empty-state inconsistency** — DataQuality and Inbox use different empty-state styles than Shops/Categories.
12. **Phone numbers not tappable** in the admin Shops list — admins on mobile would benefit from `tel:` on the small phone line under the shop name.
13. **No sticky table header** — long lists lose context after scrolling a few rows.
14. **Skeleton mismatch** — generic `h-16` shimmer doesn't match the actual row layout, causing layout shift when data lands.

### UX gaps (mobile)
- No card view of shops on phones (current table is the only render).
- No floating Add button — primary action sits behind a horizontally scrolling toolbar.
- No quick-filter chips (Active / Hidden / Verified / Unclaimed / Missing image).
- No bulk-select for activate/verify/delete.
- Stats are decorative, not actionable (can't tap "Pending" to jump to that branch).

## Plan

### A. Cleanup & bug fixes (frontend only)
1. Delete `src/components/admin/OwnersTab.tsx` (orphan).
2. `AdminDashboard.tsx`
   - Replace single "Pending" stat with two stat tiles ("Requests" and "Claims"), both **clickable** to jump straight into the matching Inbox branch (set tab + sessionStorage `admin-inbox-branch`).
   - Make every StatCard tappable where it makes sense (Total → Shops tab, Categories → Categories tab, etc.).
   - Promote a small "signed in as" chip with first letter avatar; show full email in a popover on tap.
3. Fix the Inbox tab badge / stat-card disagreement.
4. Add a confirm step (small inline "Tap again to confirm" pattern, 2s window) before toggling `is_active` / `is_verified` in `ShopsTab` to prevent accidental hides on touch.

### B. Responsive layout overhaul
1. Build a tiny shared `<AdminToolbar>` wrapper that:
   - Renders a single-row search + filter strip on mobile (full-width search, filter as icon-button opening a sheet).
   - Collapses Import/Export/Speed Add/Add into an overflow `…` menu on `<sm`, while keeping the **primary action** (Add Shop) as a visible FAB-style pill at the bottom-right of the page on mobile.
2. Replace tables with a **dual renderer**:
   - `≥md`: existing table (with sticky header, `position: sticky; top: 0`).
   - `<md`: card list — each shop/category renders as a compact card with image thumb, name, area, status pills, verified pill, and an actions row at the bottom (Edit / Verify / Hide / Delete) with proper 44px tap targets. Verified action becomes accessible on mobile.
3. Make admin top bar collapse on `<sm` to: logo + tab title + a single overflow menu (Home, Email, Sign out) using existing `dropdown-menu`.

### C. Mobile UX enhancements
1. **Quick-filter chips** above the Shops list: All · Active · Hidden · Verified · Unverified · Unclaimed · No image. Persist in URL hash for shareable admin links.
2. **Floating Action Button** on `<md` for the most common per-tab action (Add Shop / Add Category / Direct Assign / Refresh Analytics).
3. **Bulk select** in card mode: long-press / checkbox to multi-select, then bulk Activate / Hide / Verify / Delete via a bottom action bar.
4. **Skeleton parity**: shimmer cards mirror the real card layout; tables use row-shaped shimmer (avatar + 2 lines + pill).
5. **Tappable phones** in admin rows (`tel:` link, prevents row click bubbling).
6. **Inbox polish**:
   - Sub-tabs become an icon+label pill row that horizontally snaps; the active branch fades a subtle accent underline.
   - Empty states get a friendly illustration + CTA ("No claims to review – tap to refresh").
   - Pending Claims & Listing Requests cards: swap to single-column card with bigger, easier-to-hit Approve/Reject buttons; Approve/Reject confirm step is already there for reject — add an inline 2-tap approve to prevent slips.
7. **Visual signal pills** on shop cards: 🛡 verified, 🟢 active, 🔒 claimed, 📷 has image, 📍 has coords. Quick scannability.
8. **Pull-to-refresh hint** on the Shops/Inbox lists by re-using react-query refetch on a small "Updated 2 min ago · Refresh" header strip.
9. **Dark-on-light tab bar with active accent** — consistent semantic tokens, no hard-coded colors.
10. **Motion**: subtle `data-[state]` transitions on stat tiles and chips using existing tailwind classes (no new deps).

### D. Consistency & polish
- All admin buttons use the same primary/secondary/destructive variants drawn from semantic tokens (`bg-primary`, `bg-card`, `bg-destructive/10`, etc.) — no inline hex.
- Single shared `<EmptyState icon label hint cta>` component used by every tab.
- Focus rings and 44px min tap target on every interactive element.
- Add `aria-label` to every icon-only button (Edit, Delete, Verify, Reassign, Revoke, Approve, Reject).

## Technical details

Files to create
```
src/components/admin/_shared/AdminToolbar.tsx
src/components/admin/_shared/EmptyState.tsx
src/components/admin/_shared/StatusPills.tsx
src/components/admin/_shared/ShopCard.tsx          (mobile card)
src/components/admin/_shared/CategoryCard.tsx      (mobile card)
src/components/admin/_shared/QuickFilters.tsx
src/components/admin/_shared/BulkActionBar.tsx
src/components/admin/_shared/AdminFab.tsx
```

Files to modify
```
src/pages/AdminDashboard.tsx          (stat tiles, sub-tab jump, mobile top bar)
src/components/admin/ShopsTab.tsx     (cards on mobile, chips, fab, sticky header)
src/components/admin/CategoriesTab.tsx
src/components/admin/AnalyticsTab.tsx (toolbar split, sticky header)
src/components/admin/InboxTab.tsx     (sub-tab polish, empty states, bigger CTAs)
src/components/admin/DataQualityTab.tsx (empty-state component reuse)
```

Files to delete
```
src/components/admin/OwnersTab.tsx
```

No changes to: any `*.sql`, `supabase/`, edge functions, Supabase client, types, auth, or `.env`. All data fetching paths and RPCs are preserved exactly as today.

## Out of scope (intentionally)
- Any DB migration, RPC, RLS, or types change.
- Public site (Home / Shops / ShopDetail) — touched only if a shared admin component happens to be reused there (it won't here).
- Adding new dependencies.

## Verification
- Manually walk all 5 admin tabs at 360, 414, 768, 1024, 1280 widths.
- Verify Inbox stat numbers === Inbox tab badge.
- Verify Verified toggle works on mobile (now in card actions).
- Verify Add Shop is reachable in one tap on mobile (FAB).
- Confirm no console errors and no network/RPC behavior change.
