import { useSyncExternalStore } from 'react';
import { Banner, BannerPlacement } from '@/lib/banners/types';
import {
  listBanners,
  listBannersByPlacement,
  subscribeBanners,
} from '@/lib/banners/store';

/** All banners (admin) — re-renders on store change. */
export function useAllBanners(): Banner[] {
  return useSyncExternalStore(subscribeBanners, listBanners, () => []);
}

/** Active, live banners for a given placement. */
export function useBannersForPlacement(p: BannerPlacement): Banner[] {
  return useSyncExternalStore(
    subscribeBanners,
    () => listBannersByPlacement(p),
    () => [],
  );
}