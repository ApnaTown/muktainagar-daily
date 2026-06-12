## Goal

Make the `/my-shop` page feel premium for shopkeepers: cleaner header, a hero summary, a built-in preview (ShopCard + ShopDetail look), and a proper image change flow that deletes the old storage file once the new one is successfully saved.

## Changes

### 1. Visual polish (`src/pages/MyShop.tsx`)

- Replace flat primary header with a **gradient hero** containing: shop image thumbnail, shop name, verified + claimed chips, area, and a live OPEN/CLOSED pill.
- Group the editor into clearer cards with section icons (Basics, Image, Contact, Location, Hours).
- Keep the existing sticky save bar + sync badges (they're solid).
- Light micro-interactions: hover/active states, subtle border-on-focus, consistent spacing.
- Add a **Preview** button in the hero (and an "👁 Preview" tab) that opens a sheet with two tabs: "Card view" and "Detail view".

### 2. Preview modal (new `src/components/myshop/ShopPreviewSheet.tsx`)

- Uses the existing `ShopCard` component to render the **Card view** exactly as it appears on `/shops`.
- For **Detail view**, renders a faithful condensed read-only mirror of `ShopDetail` (hero image, name, status, area, address, hours, call/whatsapp/maps buttons, description) — built from the in-memory form state so the shopkeeper sees unsaved edits live.
- "These are previews — save to publish" helper text + a Save shortcut.

### 3. Image edit + auto-delete (new section inside ShopEditor)

- New **Shop photo** section in the editor with:
  - Current image thumbnail (or empty state).
  - "Change photo" → reuses existing `ImageCropPicker` (already used by admin).
  - "Remove photo" → confirmation, then null.
- On save:
  - If a new cropped blob exists, compress via `compressImage`, upload via `uploadShopImage(blob, shop.name)` (slug-based naming from `storageNaming.ts`).
  - After the DB row update succeeds with the new `image_url`, **delete the previous storage object** using `extractStoragePath` + `supabase.storage.from('shop-images').remove([oldPath])` (same pattern admin uses in `ShopModal`/`adminHelpers`).
  - On any failure: rollback (don't delete old file, keep DB pointing to old URL).
- Live preview thumbnail updates from the local blob URL before save.

### 4. Small UX wins

- Inline character hints under name/description.
- Phone/WhatsApp: light validation hint (10-digit Indian numbers).
- "Copy shop link" button next to Preview for quick sharing.
- Keep all existing realtime + optimistic logic untouched.

5. Image cropping logic itself (reuses existing component).

## Files

- edit `src/pages/MyShop.tsx` — hero, image section, preview wiring, polish.
- new `src/components/myshop/ShopPreviewSheet.tsx` — Card + Detail preview tabs.
- no DB changes, no schema patch needed.

## Out of scope

- Editing categories, verification, visibility (admin-only — unchanged).
  &nbsp;
- No changes to public ShopCard / ShopDetail behavior.