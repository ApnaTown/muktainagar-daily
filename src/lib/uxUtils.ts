/**
 * Tiny UX helpers — haptic feedback + image transforms.
 *
 * Non-technical summary:
 *  - haptic(): a barely-noticeable phone buzz when users tap important buttons
 *    (Call, WhatsApp, filter chips). No-op on desktop and on browsers that
 *    don't support vibration.
 *  - imageThumb(): asks Supabase Storage to deliver a tiny, blurred preview
 *    of a shop image so the card has something to show while the full
 *    picture downloads.
 */

const VIBRATION_OK =
  typeof navigator !== 'undefined' &&
  typeof navigator.vibrate === 'function';

/**
 * Fire a short haptic pulse. Safe to call anywhere — it silently no-ops if
 * the device doesn't support vibration or the user has disabled it.
 *
 * Variants:
 *  - 'tap'    →  6ms  (filter chip toggle, small actions)
 *  - 'press'  → 10ms  (Call/WhatsApp/Maps tap)
 *  - 'success'→ [10,40,10] (after a confirm action — e.g. submit succeeded)
 */
export function haptic(kind: 'tap' | 'press' | 'success' = 'tap'): void {
  if (!VIBRATION_OK) return;
  try {
    if (kind === 'tap') navigator.vibrate(6);
    else if (kind === 'press') navigator.vibrate(10);
    else navigator.vibrate([10, 40, 10]);
  } catch {
    /* never block the user action */
  }
}

/**
 * Build a Supabase image-transform URL for a small low-quality placeholder.
 * Returns the original URL untouched if the input doesn't look like a
 * Supabase public image URL (so external/CDN images keep working).
 *
 * Why: a 32px-wide JPEG (~1 KB) loads near-instantly and gives us something
 * to blur up while the full image streams in.
 */
export function imageThumb(url: string | null | undefined, width = 32): string | null {
  if (!url) return null;
  // Only Supabase Storage URLs support the /render/image endpoint
  if (!url.includes('/storage/v1/object/public/')) return url;
  const transformed = url.replace(
    '/storage/v1/object/public/',
    '/storage/v1/render/image/public/'
  );
  const sep = transformed.includes('?') ? '&' : '?';
  return `${transformed}${sep}width=${width}&quality=30&resize=cover`;
}
