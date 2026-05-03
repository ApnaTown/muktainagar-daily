## Goal

1. Remove the **Share** button from the Shop Detail header.
2. Add a **Bookmark** (save) button in its place — left of the profile avatar.
3. Implement a full **Saved Shops** system so users can bookmark shops and view them from the profile drawer → "Saved Shops".

The bottom action-bar "Share" button stays (only the header share is removed, as requested). Existing UI design, colors, and patterns are preserved.

---

## Database changes

New table `public.shop_bookmarks`:

```sql
CREATE TABLE public.shop_bookmarks (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  shop_id    uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, shop_id)
);

CREATE INDEX idx_shop_bookmarks_user_created
  ON public.shop_bookmarks (user_id, created_at DESC);

ALTER TABLE public.shop_bookmarks ENABLE ROW LEVEL SECURITY;
```

RLS policies (own-rows-only; admins can read for support):

- `SELECT` — `user_id = auth.uid() OR has_role(auth.uid(),'admin')`
- `INSERT` — `user_id = auth.uid()`
- `DELETE` — `user_id = auth.uid()`
- No `UPDATE` policy (rows are immutable; toggling = insert/delete).

Master schema (`supabase/master_schema.sql`) gets the new table appended with a change-log entry.

---

## Frontend changes

### 1. `src/pages/ShopDetail.tsx`
- Remove the header `<button>` calling `handleShare` and its `Share2` icon.
- Insert a new `<BookmarkButton shopId={shop.id} />` in the same slot (left of `<UserMenuDrawer />`).
- Keep the bottom action-bar Share button untouched.
- Keep `handleShare` (still used by bottom bar).

### 2. New `src/components/BookmarkButton.tsx`
- Props: `{ shopId: string; variant?: 'header' | 'inline' }`.
- Reads current bookmark state via React Query (`['bookmark', shopId, user?.id]`).
- If user not signed in → tapping shows a toast "Sign in to save shops" and routes to `/auth?redirect=<current path>`.
- If signed in → toggles row in `shop_bookmarks` (insert / delete by composite key), invalidates `['bookmark', …]` and `['saved-shops', user.id]`. Filled `Bookmark` icon when saved, outline when not. Haptic feedback via existing `haptic('press')`.

### 3. New `src/pages/SavedShops.tsx`
- Route `/saved-shops` (auth-required; if no user, redirect to `/auth?redirect=/saved-shops`).
- Query: join `shop_bookmarks` → `shops` (active only) with embedded `shop_categories(categories(...))`, ordered by `created_at desc`.
- Renders header (back arrow + title) plus a list of existing `<ShopCard />` components for full UI consistency.
- Empty state: friendly message + CTA back to `/shops`.

### 4. `src/components/UserMenuDrawer.tsx`
- "Saved Shops" row: drop the `soon` flag and wire `onClick` to navigate to `/saved-shops`. Only shown to signed-in users (existing guest CTA already handles others).

### 5. `src/App.tsx`
- Register the new `/saved-shops` route lazily, matching the current routing pattern.

### 6. (Optional, low-risk) `src/components/ShopCard.tsx`
- Add a small bookmark toggle in the top-right of cards on `/saved-shops` only. *Skipped by default* to keep this change minimal — can be added later.

---

## Files touched

- **Migration:** `supabase/migrations/<ts>_shop_bookmarks.sql` (new)
- **Schema doc:** `supabase/master_schema.sql` (append + changelog)
- **New:** `src/components/BookmarkButton.tsx`, `src/pages/SavedShops.tsx`
- **Edited:** `src/pages/ShopDetail.tsx`, `src/components/UserMenuDrawer.tsx`, `src/App.tsx`
- **Memory:** add `mem://features/bookmarks` and reference it in `mem://index.md`
- **Docs:** `DOCUMENT.md` + `V2_DOC_CHANGES.md` updated with the new feature

---

## Constraints honored

- No redesign of existing UI — only swap header icon and add one new page.
- Bookmark data is private per user (RLS enforced).
- Auth-gated with friendly fallback (no anonymous bookmarks).
- Reuses existing `ShopCard`, `useAuth`, React Query patterns, and toast system.
