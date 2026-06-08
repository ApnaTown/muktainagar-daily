import { BannerPlacement } from '@/lib/banners/types';
import { useBannersForPlacement } from '@/hooks/useBanners';
import { InlineBanner } from './InlineBanner';

interface Props {
  placement: Exclude<BannerPlacement, 'popup'>;
  className?: string;
}

/** Renders the first active banner for a placement, or nothing. */
export function BannerSlot({ placement, className }: Props) {
  const banners = useBannersForPlacement(placement);
  const banner = banners[0];
  if (!banner) return null;
  return (
    <div className={className}>
      <InlineBanner banner={banner} />
    </div>
  );
}