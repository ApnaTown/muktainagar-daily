## Goal
Make the "List a New Shop" entry point reliably (re)open the RequestListingModal, and keep the URL clean so `?list-shop=1` never gets stuck.

## Changes

### 1. `src/components/UserMenuDrawer.tsx`
The drawer currently calls `navigate('/?list-shop=1')`. If the user is already on `/` with that param still in the URL (edge case), React Router treats it as a no-op and the Home effect doesn't re-fire.

Fix: dispatch a custom event after navigation so Home can re-open the modal even when the URL doesn't change.

- On click of "List a New Shop" (logged-in branch):
  - `navigate('/?list-shop=1')`
  - then `window.dispatchEvent(new CustomEvent('open-list-shop-modal'))`
- Guest branch unchanged (auth → `/?list-shop=1`).

### 2. `src/pages/Home.tsx`
Two adjustments to the existing `useEffect`/modal block:

a) **Listen for the custom event** so a click from the drawer always re-opens the modal, regardless of URL state:
```ts
useEffect(() => {
  const handler = () => setShowRequestModal(true);
  window.addEventListener('open-list-shop-modal', handler);
  return () => window.removeEventListener('open-list-shop-modal', handler);
}, []);
```

b) **Clear `list-shop` on modal close** as well (in addition to the existing on-mount strip), so closing the modal always cleans the URL:
```tsx
<RequestListingModal
  onClose={() => {
    setShowRequestModal(false);
    if (searchParams.get('list-shop')) {
      const next = new URLSearchParams(searchParams);
      next.delete('list-shop');
      setSearchParams(next, { replace: true });
    }
  }}
/>
```

The existing effect that opens the modal on `?list-shop=1` and immediately strips the param stays — that handles the post-signin / cross-page navigation case.

## Result
- Tap "List a New Shop" from anywhere → modal opens every time (event + URL param both work).
- URL is cleaned immediately when the modal opens.
- Closing the modal also strips any leftover `list-shop` param.
- Refreshing Home never auto-reopens the modal.

## Out of scope
No DB, no schema, no changes to `RequestListingModal` itself, no changes to "My Shop" row.
