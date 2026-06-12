/**
 * Banner store — phase 1: localStorage only.
 * Pub/sub via window event so React components can re-render on writes.
 * Phase 2 will swap this implementation for Supabase reads/writes without
 * changing the public API (load/list/create/update/remove/subscribe).
 */
import { Banner, BannerPlacement, isBannerLive } from './types';
import { extractStoragePath } from '@/components/admin/adminHelpers';
import { supabase } from '@/integrations/supabase/client';

const KEY = 'md_banners_v1';
const SEED_KEY = 'md_banners_seeded_v1';
const SEEN_PREFIX = 'md_banner_seen_';
const SESSION_VIEW_PREFIX = 'md_banner_view_session_';
const SEEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const EVENT = 'md-banners-change';

function nowIso() { return new Date().toISOString(); }
function uid() {
  return 'b_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function safeRead(): Banner[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

function safeWrite(list: Banner[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(EVENT));
  } catch { /* quota or disabled — silently ignore */ }
}

/**
 * Reusable cleanup for a banner's previous image.
 * - data: URLs and empty strings are no-ops (phase 1).
 * - http(s) URLs pointing at the shop-images bucket are deleted via
 *   the same `extractStoragePath` helper shops use, so the contract is
 *   already in place for phase 2 (we'll just swap the bucket name).
 * Fire-and-forget; failures are swallowed to match existing shop behavior.
 */
function cleanupBannerImage(url: string | undefined | null) {
  if (!url) return;
  if (url.startsWith('data:') || url.startsWith('blob:')) return;
  const path = extractStoragePath(url);
  if (!path) return;
  // Phase 2: change bucket name to 'banner-images'.
  void supabase.storage.from('shop-images').remove([path]).catch(() => {});
}

const DEMO_BANNERS: Banner[] = [
  {
    id: 'seed-popup',
    title: 'Festival sale — example popup',
    image_url: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&w=900&q=70',
    target_url: 'https://wa.me/919999999999',
    placement: 'popup',
    is_active: true,
    popup_delay_seconds: 2,
    close_enable_seconds: 5,
    view_count: 0,
    click_count: 0,
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: 'seed-home-inline',
    title: 'Homepage inline example',
    image_url: 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?auto=format&fit=crop&w=1200&q=70',
    target_url: 'https://maps.google.com',
    placement: 'homepage_inline',
    is_active: true,
    popup_delay_seconds: 0,
    close_enable_seconds: 0,
    view_count: 0,
    click_count: 0,
    created_at: nowIso(),
    updated_at: nowIso(),
  },
  {
    id: 'seed-shops-inline',
    title: 'Shops list inline example',
    image_url: 'https://images.unsplash.com/photo-1604719312566-8912e9227c6a?auto=format&fit=crop&w=1200&q=70',
    target_url: 'https://example.com',
    placement: 'shops_inline',
    is_active: true,
    popup_delay_seconds: 0,
    close_enable_seconds: 0,
    view_count: 0,
    click_count: 0,
    created_at: nowIso(),
    updated_at: nowIso(),
  },
];

function maybeSeed() {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage.getItem(SEED_KEY)) return;
    if (safeRead().length === 0) safeWrite(DEMO_BANNERS);
    window.localStorage.setItem(SEED_KEY, '1');
  } catch { /* ignore */ }
}

maybeSeed();

/* ---------------- Snapshot cache ---------------- */
// useSyncExternalStore requires getSnapshot() to return a stable reference
// when the underlying data hasn't changed. Reading + filtering localStorage
// on every call returns a fresh array each time, which makes React think the
// store changed on every render and triggers "Maximum update depth exceeded"
// (minified error #185). We memoize the full list and per-placement views,
// invalidating only when the store actually changes.
let snapshotAll: Banner[] | null = null;
const snapshotByPlacement = new Map<BannerPlacement, Banner[]>();

function invalidateSnapshots() {
  snapshotAll = null;
  snapshotByPlacement.clear();
}

if (typeof window !== 'undefined') {
  window.addEventListener(EVENT, invalidateSnapshots);
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === KEY) invalidateSnapshots();
  });
}

export function listBanners(): Banner[] {
  if (snapshotAll === null) snapshotAll = safeRead();
  return snapshotAll;
}

export function listBannersByPlacement(p: BannerPlacement): Banner[] {
  const cached = snapshotByPlacement.get(p);
  if (cached) return cached;
  const next = listBanners().filter((b) => b.placement === p && isBannerLive(b));
  snapshotByPlacement.set(p, next);
  return next;
}

export function getBanner(id: string): Banner | undefined {
  return safeRead().find((b) => b.id === id);
}

export function createBanner(input: Omit<Banner, 'id' | 'view_count' | 'click_count' | 'created_at' | 'updated_at'>): Banner {
  const b: Banner = {
    ...input,
    id: uid(),
    view_count: 0,
    click_count: 0,
    created_at: nowIso(),
    updated_at: nowIso(),
  };
  const list = safeRead();
  list.unshift(b);
  safeWrite(list);
  return b;
}

export function updateBanner(id: string, patch: Partial<Banner>): Banner | undefined {
  const list = safeRead();
  const i = list.findIndex((b) => b.id === id);
  if (i === -1) return undefined;
  const prevImage = list[i].image_url;
  list[i] = { ...list[i], ...patch, id: list[i].id, updated_at: nowIso() };
  safeWrite(list);
  if (typeof patch.image_url === 'string' && patch.image_url !== prevImage) {
    cleanupBannerImage(prevImage);
  }
  return list[i];
}

export function removeBanner(id: string): void {
  const all = safeRead();
  const row = all.find((b) => b.id === id);
  const next = all.filter((b) => b.id !== id);
  safeWrite(next);
  if (row) cleanupBannerImage(row.image_url);
  try {
    window.localStorage.removeItem(SEEN_PREFIX + id);
    sessionStorage.removeItem(SESSION_VIEW_PREFIX + id);
  } catch { /* ignore */ }
}

export function toggleActive(id: string): void {
  const b = getBanner(id);
  if (b) updateBanner(id, { is_active: !b.is_active });
}

/* ---------------- Tracking (local-only demo) ---------------- */

export function trackView(id: string): void {
  // One view per browser session per banner so a render loop can't inflate counts.
  try {
    const key = SESSION_VIEW_PREFIX + id;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch { /* ignore */ }
  const list = safeRead();
  const i = list.findIndex((b) => b.id === id);
  if (i === -1) return;
  list[i] = { ...list[i], view_count: (list[i].view_count || 0) + 1 };
  safeWrite(list);
}

export function trackClick(id: string): void {
  const list = safeRead();
  const i = list.findIndex((b) => b.id === id);
  if (i === -1) return;
  list[i] = { ...list[i], click_count: (list[i].click_count || 0) + 1 };
  safeWrite(list);
}

/* ---------------- Popup seen / TTL ---------------- */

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

/* ---------------- Subscribe ---------------- */

export function subscribeBanners(cb: () => void): () => void {
  const handler = () => cb();
  window.addEventListener(EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}