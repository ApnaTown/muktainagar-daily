/**
 * Banner store — phase 2: Supabase-backed.
 *
 * Public API kept close to phase 1, but list/CRUD/track functions now return
 * Promises and read/write the `public.banners` table. React components read
 * via `useBanners` hooks (React Query) instead of a sync external store.
 *
 * Per-device state that should NOT sync across users (popup-seen TTL +
 * once-per-session view dedupe) still lives in localStorage / sessionStorage.
 */
import { supabase } from '@/integrations/supabase/client';
import { Banner, BannerPlacement } from './types';
import { slugifyShopName } from '@/lib/storageNaming';

const BUCKET = 'shop-images'; // reuse existing public bucket; banner files prefixed
const BANNER_PREFIX = 'banner-';

const SEEN_PREFIX = 'md_banner_seen_';
const SESSION_VIEW_PREFIX = 'md_banner_view_session_';
const SEEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type Row = {
  id: string;
  title: string;
  image_url: string;
  target_url: string;
  placement: string;
  is_active: boolean;
  popup_delay_seconds: number;
  close_enable_seconds: number;
  start_date: string | null;
  end_date: string | null;
  view_count: number;
  click_count: number;
  created_at: string;
  updated_at: string;
};

function rowToBanner(r: Row): Banner {
  return {
    id: r.id,
    title: r.title,
    image_url: r.image_url,
    target_url: r.target_url,
    placement: r.placement as BannerPlacement,
    is_active: r.is_active,
    popup_delay_seconds: r.popup_delay_seconds,
    close_enable_seconds: r.close_enable_seconds,
    start_date: r.start_date ?? undefined,
    end_date: r.end_date ?? undefined,
    view_count: r.view_count,
    click_count: r.click_count,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

/* ---------------- Reads ---------------- */

/** All banners (admin view). RLS exposes everything to admins only. */
export async function listBanners(): Promise<Banner[]> {
  const { data, error } = await supabase
    .from('banners')
    .select('*')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Row[]).map(rowToBanner);
}

/** Active, in-window banners for a placement. Public-safe — RLS filters too. */
export async function listBannersByPlacement(p: BannerPlacement): Promise<Banner[]> {
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('banners')
    .select('*')
    .eq('placement', p)
    .eq('is_active', true)
    .or(`start_date.is.null,start_date.lte.${today}`)
    .or(`end_date.is.null,end_date.gte.${today}`)
    .order('updated_at', { ascending: false })
    .limit(5);
  if (error) throw error;
  return ((data ?? []) as Row[]).map(rowToBanner);
}

/* ---------------- Image upload ---------------- */

/** Upload a banner image blob to the shared bucket. Returns the public URL. */
export async function uploadBannerImage(blob: Blob, title: string): Promise<string> {
  const slug = slugifyShopName(title) || 'banner';
  const path = `${BANNER_PREFIX}${slug}-${Date.now()}.webp`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { contentType: 'image/webp', upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

/** Best-effort delete of a banner image previously uploaded by this app. */
export async function deleteBannerImage(publicUrl: string): Promise<void> {
  if (!publicUrl) return;
  const marker = `/object/public/${BUCKET}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return;
  const path = decodeURIComponent(publicUrl.slice(idx + marker.length).split('?')[0]);
  if (!path.startsWith(BANNER_PREFIX)) return; // safety: only touch banner files
  try { await supabase.storage.from(BUCKET).remove([path]); } catch { /* ignore */ }
}

/* ---------------- Mutations ---------------- */

export type BannerInput = Omit<
  Banner,
  'id' | 'view_count' | 'click_count' | 'created_at' | 'updated_at'
>;

export async function createBanner(input: BannerInput): Promise<Banner> {
  const { data, error } = await supabase
    .from('banners')
    .insert({
      title: input.title,
      image_url: input.image_url,
      target_url: input.target_url,
      placement: input.placement,
      is_active: input.is_active,
      popup_delay_seconds: input.popup_delay_seconds,
      close_enable_seconds: input.close_enable_seconds,
      start_date: input.start_date ?? null,
      end_date: input.end_date ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return rowToBanner(data as Row);
}

export async function updateBanner(id: string, patch: Partial<BannerInput>): Promise<Banner> {
  const payload: Record<string, unknown> = { ...patch };
  if ('start_date' in patch) payload.start_date = patch.start_date ?? null;
  if ('end_date' in patch)   payload.end_date   = patch.end_date ?? null;
  const { data, error } = await supabase
    .from('banners')
    .update(payload)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return rowToBanner(data as Row);
}

export async function removeBanner(id: string, imageUrl?: string): Promise<void> {
  if (imageUrl) await deleteBannerImage(imageUrl);
  const { error } = await supabase.from('banners').delete().eq('id', id);
  if (error) throw error;
  try {
    window.localStorage.removeItem(SEEN_PREFIX + id);
    sessionStorage.removeItem(SESSION_VIEW_PREFIX + id);
  } catch { /* ignore */ }
}

export async function toggleActive(id: string, next: boolean): Promise<void> {
  const { error } = await supabase.from('banners').update({ is_active: next }).eq('id', id);
  if (error) throw error;
}

/* ---------------- Tracking ---------------- */

/** Increment view_count once per browser session per banner. */
export function trackView(id: string): void {
  try {
    const key = SESSION_VIEW_PREFIX + id;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch { /* ignore */ }
  void supabase.rpc('increment_banner_view', { _id: id });
}

export function trackClick(id: string): void {
  void supabase.rpc('increment_banner_click', { _id: id });
}

/* ---------------- Popup seen / TTL (per-device) ---------------- */

export function wasPopupSeenRecently(id: string): boolean {
  try {
    const raw = window.localStorage.getItem(SEEN_PREFIX + id);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < SEEN_TTL_MS;
  } catch { return false; }
}

export function markPopupSeen(id: string): void {
  try { window.localStorage.setItem(SEEN_PREFIX + id, String(Date.now())); } catch { /* ignore */ }
}
