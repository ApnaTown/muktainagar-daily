/**
 * Banner ad system — phase 1 (client-side only).
 * Phase 2 will move this contract to a Supabase `banners` table.
 */
export type BannerPlacement =
  | 'popup'
  | 'homepage_inline'
  | 'shops_inline'
  | 'category_inline';

export interface Banner {
  id: string;
  title: string;
  image_url: string;        // http(s) URL or data: URL (phase-1 preview)
  target_url: string;       // validated http/https/wa.me/maps.google
  placement: BannerPlacement;
  is_active: boolean;
  popup_delay_seconds: number;   // 0-30
  close_enable_seconds: number;  // 0-30
  start_date?: string;       // ISO date (YYYY-MM-DD)
  end_date?: string;
  view_count: number;        // local-only demo counter
  click_count: number;       // local-only demo counter
  created_at: string;
  updated_at: string;
}

export const PLACEMENT_LABELS: Record<BannerPlacement, string> = {
  popup: 'Popup (Home, fullscreen)',
  homepage_inline: 'Homepage inline',
  shops_inline: 'Shops page inline',
  category_inline: 'Category page inline',
};

const ALLOWED_PROTOCOLS = ['http:', 'https:'];
const ALLOWED_HOST_HINTS = ['wa.me', 'maps.google', 'google.com/maps'];

/**
 * Lightweight URL validator.
 * Allowed:  http(s)://, wa.me/..., maps.google.com/...
 * Rejected: javascript:, data:, file:, vbscript:, blob:
 */
export function isValidTargetUrl(raw: string): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  // Quick reject of unsafe schemes
  if (/^\s*(javascript|data|file|vbscript|blob):/i.test(trimmed)) return false;
  try {
    const u = new URL(trimmed);
    if (!ALLOWED_PROTOCOLS.includes(u.protocol)) return false;
    // Anything reachable over http/https is fine (covers wa.me / maps.google too)
    void ALLOWED_HOST_HINTS;
    return true;
  } catch {
    return false;
  }
}

export function isBannerLive(b: Banner, now = new Date()): boolean {
  if (!b.is_active) return false;
  if (b.start_date) {
    const s = new Date(b.start_date + 'T00:00:00');
    if (now < s) return false;
  }
  if (b.end_date) {
    const e = new Date(b.end_date + 'T23:59:59');
    if (now > e) return false;
  }
  return true;
}