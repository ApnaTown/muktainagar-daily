/**
 * React Query-backed banner hooks (phase 2).
 *
 * Replaces the phase-1 useSyncExternalStore variant — the previous
 * implementation returned a fresh array each render, which triggered
 * React error #185 ("Maximum update depth exceeded") in production.
 */
import { useQuery } from '@tanstack/react-query';
import { Banner, BannerPlacement } from '@/lib/banners/types';
import { listBanners, listBannersByPlacement } from '@/lib/banners/store';

const EMPTY: Banner[] = [];

/** All banners (admin). */
export function useAllBanners(): {
  banners: Banner[];
  isLoading: boolean;
  error: unknown;
  refetch: () => void;
} {
  const q = useQuery({
    queryKey: ['banners', 'all'],
    queryFn: listBanners,
    staleTime: 30_000,
  });
  return {
    banners: q.data ?? EMPTY,
    isLoading: q.isLoading,
    error: q.error,
    refetch: () => { void q.refetch(); },
  };
}

/** Active, in-window banners for a placement. */
export function useBannersForPlacement(p: BannerPlacement): Banner[] {
  const q = useQuery({
    queryKey: ['banners', 'placement', p],
    queryFn: () => listBannersByPlacement(p),
    staleTime: 60_000,
  });
  return q.data ?? EMPTY;
}
