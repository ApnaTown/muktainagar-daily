# Embedded map picker in listing form

Replace the current "paste Google Maps link + GPS button" location section in `RequestListingModal.tsx` with a small embedded interactive map. The user taps anywhere on the map to drop a pin; we read the pin's lat/lng and store it on the form. Drag-to-adjust and Zoom in out is also supported.

## Behavior

1. The Location section shows a ~220px tall map embedded inside the form card.
2. Initial map center priority:
  - If the form already has saved coords → center there with the pin shown.
  - Else, silently request browser geolocation **once on open** → center there (zoom ~16).
  - Else, fall back to Muktainagar center (`21.0758, 75.9817`, zoom ~14).
3. Tapping the map drops/moves a single pin. Dragging the pin updates its position. Coords are written to `form.latitude` / `form.longitude` immediately.
4. Below the map: a small chip showing `📍 lat, lng` (truncated to 6 decimals), a "Use my GPS location" button (re-centers + drops pin on current position), and a "Clear" button.
5. Validation message stays the same ("Pick a location on the map").

## Removed

- The "Paste Google Maps link" input, "Extract" button, `mapsLinkInput`/`mapsLinkError`/`parsedPreview` state, `handleExtractFromLink`, and the link-parser preview UI.
- The standalone GPS button stays but moves under the map as a secondary action.

## Technical details

- **Map library**: `react-leaflet` + `leaflet` (free, no API key, no connector setup required). This matches the "no DB / no .env changes without approval" core rule.
  - Add deps: `leaflet`, `react-leaflet`, `@types/leaflet`.
  - Import Leaflet CSS once (in the modal file or `main.tsx`).
  - Tiles: OpenStreetMap default tile server (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`) with proper attribution overlay.
  - Fix the default marker icon path issue by setting `L.Icon.Default.mergeOptions` with the CDN URLs (standard Leaflet+bundler workaround).
- **New small component**: `src/components/shared/LocationMapPicker.tsx`
  - Props: `value: { lat: number; lng: number } | null`, `onChange(coords)`, `initialCenter?`.
  - Uses `MapContainer`, `TileLayer`, `Marker` (draggable), and a `useMapEvents({ click })` child to capture taps.
  - Calls `navigator.geolocation.getCurrentPosition` on mount if `value` is null (best-effort; silent failure → fallback center).
- **RequestListingModal changes**: swap the `!hasCoords` block (lines ~464–508) with the new `<LocationMapPicker>` plus the small coord chip + GPS/Clear buttons. The `hasCoords` chip block can be merged into the new layout.
- No backend / schema changes. `form.latitude` / `form.longitude` continue to be strings parsed at submit.

## Out of scope (unless you say otherwise)

- Admin `ShopModal.tsx` still uses the link-paste flow. Tell me if you want the same map picker there.
- No reverse geocoding (we don't auto-fill area/address from the pin).
- Not using the Google Maps connector — Leaflet is lighter and needs no connector setup. If you'd prefer Google Maps (nicer satellite view, place names), say so and I'll enable the connector and use the Maps JS API instead.