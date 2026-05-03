# My-Shop page — bug fixes & authoritative Open/Close toggle

## Problems found

### 1. Open/Close toggle is silently overridden by opening/closing hours (main bug)
`getShopStatus()` in `src/lib/shopUtils.ts` ignores the manual `is_open` flag whenever both `opening_time` and `closing_time` are set — it computes status purely from the clock. So when an owner taps "Mark Closed" during business hours (e.g. power cut, lunch break), every public surface (Home cards, Shops list, Shop Detail, StatusChip) still shows the shop as **Open**. Same in reverse: tapping "Mark Open" outside hours has no public effect.

The owner's toggle currently only changes a DB column that nothing reads.

### 2. Opening/Closing time inputs accept free-text like "9:00 AM"
`MyShop.tsx` shows `<input placeholder="9:00 AM">` and writes the raw string into a `time` column. The DB expects `HH:MM` (24h). This either errors on save or stores junk that breaks `getShopStatus`. Admin's `ShopModal` uses the proper `TimePickerField` — My-Shop should too.

### 3. `image_url` is in form state but never editable and never saved
Dead field. Either wire it to `ImageCropPicker` (consistent with admin) or remove it.

### 4. Toggle has no optimistic update / rollback
If the network call fails, UI stays correct only because we update after success — but there's no loading shimmer on the toggle's label and no `aria-pressed`.

### 5. Minor: Verified badge shown but Claimed status (always true on this page) is not.

---

## Fix plan

### A. Make manual `is_open` authoritative (fixes bug #1)
Update `getShopStatus()` in `src/lib/shopUtils.ts`:

- If `is_open === false` → return **Closed** regardless of hours. Label: `Closed by owner` (or `Closed · opens <time>` if hours exist and we're inside the window, to hint it's a manual close).
- If `is_open === true` and hours exist:
  - Inside window → unchanged (`Open · until …` / `Closes in …`).
  - Outside window → return **Open** with label `Open now` (manual override). No "Closes in" countdown since it's off-schedule.
- If no hours → unchanged.

This keeps the schedule useful as a default but lets the owner override either direction instantly. All consumers (Home, Shops, ShopDetail, StatusChip, RequestsTab) pick this up automatically.

### B. Fix time inputs in My-Shop (bug #2)
Replace the two free-text inputs with the existing `TimePickerField` component (already used by admin `ShopModal`). Stores normalized `HH:MM`.

### C. Wire image upload (bug #3)
Add `ImageCropPicker` for `image_url`, mirroring admin's flow (upload to storage, save URL, delete old file on replace). If out of scope for this pass, **remove** the dead `image_url` from form state to avoid confusion.

### D. Polish toggle (bug #4)
- Add `aria-pressed={form.is_open}`.
- Show spinner inside the toggle while `togglingOpen`.
- On error, toast the message (already done) and don't flip local state (already correct).
- Tighten copy: `OPEN — accepting customers` / `CLOSED — not accepting right now`.

### E. Add Claimed badge next to Verified (bug #5)
Reuse `ClaimedBadge` from `src/components/shared/ClaimedBadge.tsx` next to the existing Verified pill.

---

## Files to change
- `src/lib/shopUtils.ts` — authoritative `is_open` logic in `getShopStatus`.
- `src/pages/MyShop.tsx` — swap to `TimePickerField`, polish toggle, add Claimed badge, decide on image picker.

## Out of scope
- No DB schema change. No RLS change. No changes to admin pages.
- Public consumers of `getShopStatus` need no edits — they already read its result.

## QA after change
1. With hours 9:00–21:00, at 14:00, toggle Closed → Home/Shops/Detail all show Closed.
2. Toggle Open at 23:00 → all surfaces show Open.
3. Edit opening/closing via picker → saves as `HH:MM`, status auto-computes when `is_open=true`.
4. Reload page → state persists.
