# Audit findings — "Add New Shop" from profile menu

## What I found

The user-menu drawer (avatar in the header) does **not** actually contain a "New Shop" / "List your shop" menu row anywhere. I confirmed this both by reading `src/components/UserMenuDrawer.tsx` and by opening the drawer in the live preview — only Saved Shops, My Area, Notifications, Settings, Help, (My Shop / Admin if eligible), Sign in/out are shown.

Meanwhile in `src/pages/Home.tsx`:
- `RequestListingModal` is imported.
- `showRequestModal` state exists.
- The modal is rendered (`{showRequestModal && <RequestListingModal …/>}`).
- **No code anywhere calls `setShowRequestModal(true)`** (verified with `rg`).

So the recent listing/profile reshuffle removed the trigger. Clicking nothing happens because the entry point itself is gone — the user is reading "error after clicking New Shop", which is really "the menu item that should be there is missing / dead". The modal component itself loads fine.

`MyShop`, `RequestListingModal`, and the recent My-Shop bug-fixes (open/close authority, `TimePickerField`, Claimed badge) are otherwise intact and not the source of this issue.

## Fix plan

### 1. `src/components/UserMenuDrawer.tsx`
- Add a new `MenuRow` titled **"List a New Shop"** with description "Add your business to the directory" and a `PlusCircle` icon, placed in the first menu group (right under Saved Shops, before "My Area").
- onClick:
  - close the drawer
  - if `user` exists → `navigate('/?list-shop=1')`
  - else → `navigate('/auth?next=/?list-shop=1')` so guests sign in then land back with the modal open
- Keep the existing "My Shop" row (for owners) — that's a different flow (manage already-owned shop).

### 2. `src/pages/Home.tsx`
- Read `useSearchParams()` (already on react-router-dom).
- On mount / when `list-shop=1` is present, set `showRequestModal(true)` and strip the param from the URL (replace state) so a refresh doesn't reopen it.
- Update `onClose` of `RequestListingModal` to also clear that param if still present.

This keeps the drawer self-contained (no prop drilling, no new context) and works whether the user is currently on Home, Shops, ShopDetail, or anywhere else.

### 3. Sanity pass on the modal entry
- No DB change.
- No change to `RequestListingModal` itself — it already works (admin RequestsTab consumes its rows).
- Public anonymous submission stays allowed (current behavior).

## Out of scope
- No redesign of the drawer.
- No changes to the request schema, moderation flow, or admin RequestsTab.
- No changes to MyShop or shopUtils (already fixed in previous turns).

## QA after change
1. Logged-out user → open profile drawer → tap **List a New Shop** → lands on `/auth?next=/?list-shop=1`. After sign-in, redirects to Home and the request modal is open.
2. Logged-in user → tap **List a New Shop** from any page → Home loads with modal open.
3. Submit a request → success screen → close → URL no longer has `?list-shop=1`.
4. Refresh Home directly → modal does **not** auto-open.
5. Existing "My Shop" row still works for owners and is unchanged.
