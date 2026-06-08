import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useBannersForPlacement } from '@/hooks/useBanners';
import {
  markPopupSeen,
  trackClick,
  trackView,
  wasPopupSeenRecently,
} from '@/lib/banners/store';

/**
 * Full-screen popup banner. Shown once per 7 days per banner (localStorage).
 * Honors popup_delay_seconds before showing; X is disabled until
 * close_enable_seconds countdown reaches 0.
 */
export function BannerPopup() {
  const banners = useBannersForPlacement('popup');
  const banner = banners[0];

  const [open, setOpen] = useState(false);
  const [remaining, setRemaining] = useState(0);

  // Decide whether & when to open
  useEffect(() => {
    if (!banner) return;
    if (wasPopupSeenRecently(banner.id)) return;
    const delay = Math.max(0, banner.popup_delay_seconds || 0) * 1000;
    const t = window.setTimeout(() => {
      setOpen(true);
      setRemaining(Math.max(0, banner.close_enable_seconds || 0));
      trackView(banner.id);
    }, delay);
    return () => window.clearTimeout(t);
  }, [banner?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Countdown for close button
  useEffect(() => {
    if (!open || remaining <= 0) return;
    const t = window.setInterval(() => {
      setRemaining((r) => (r <= 1 ? 0 : r - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [open, remaining]);

  // Lock body scroll while open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  if (!banner || !open) return null;

  const canClose = remaining <= 0;

  const handleClose = () => {
    if (!canClose) return;
    markPopupSeen(banner.id);
    setOpen(false);
  };

  const handleVisit = () => {
    trackClick(banner.id);
    markPopupSeen(banner.id);
    window.open(banner.target_url, '_blank', 'noopener,noreferrer');
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={banner.title}
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
    >
      <div className="relative w-full max-w-sm rounded-3xl overflow-hidden bg-card shadow-2xl">
        {/* Close button */}
        <button
          type="button"
          onClick={handleClose}
          disabled={!canClose}
          aria-label={canClose ? 'Close advertisement' : `Close available in ${remaining}s`}
          className={`absolute top-3 right-3 z-10 inline-flex items-center justify-center rounded-full text-white transition ${
            canClose
              ? 'w-9 h-9 bg-black/60 hover:bg-black/80 active:scale-95 cursor-pointer'
              : 'min-w-[44px] h-9 px-3 bg-black/55 cursor-not-allowed text-xs font-bold gap-1'
          }`}
        >
          {canClose ? <X className="w-5 h-5" /> : <><X className="w-3.5 h-3.5 opacity-70" /> {remaining}s</>}
        </button>

        {/* Image — clickable */}
        <button
          type="button"
          onClick={handleVisit}
          className="block w-full overflow-hidden bg-muted"
          style={{ aspectRatio: '3 / 4' }}
        >
          <img
            src={banner.image_url}
            alt={banner.title}
            className="w-full h-full object-cover"
          />
        </button>

        {/* Footer CTA */}
        <div className="p-4 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-foreground truncate">{banner.title}</p>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Sponsored</p>
          </div>
          <button
            type="button"
            onClick={handleVisit}
            className="shrink-0 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold active:scale-95 transition"
          >
            Visit
          </button>
        </div>
      </div>
    </div>
  );
}