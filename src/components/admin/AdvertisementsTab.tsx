import { useState } from 'react';
import { Plus, Pencil, Megaphone } from 'lucide-react';
import { Banner, PLACEMENT_LABELS } from '@/lib/banners/types';
import { useAllBanners } from '@/hooks/useBanners';
import { removeBanner, toggleActive } from '@/lib/banners/store';
import { BannerModal } from './BannerModal';
import { ConfirmTapButton } from './_shared/ConfirmTapButton';
import { EmptyState } from './_shared/EmptyState';

export function AdvertisementsTab() {
  const banners = useAllBanners();
  const [editing, setEditing] = useState<Banner | null | undefined>(undefined);

  return (
    <div className="space-y-3">
      {/* Phase 1 notice */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-900 px-3 py-2 text-xs flex items-start gap-2 dark:bg-amber-950/30 dark:border-amber-900 dark:text-amber-200">
        <Megaphone className="w-4 h-4 mt-0.5 shrink-0" />
        <p>
          Phase 1 — banners are stored locally for UI preview. Real upload, analytics and cross-device sync will be wired up in phase 2.
        </p>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{banners.length} banner{banners.length === 1 ? '' : 's'}</p>
        <button
          onClick={() => setEditing(null)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 active:scale-95 transition"
        >
          <Plus className="w-4 h-4" /> New banner
        </button>
      </div>

      {banners.length === 0 ? (
        <EmptyState
          icon="📣"
          title="No banners yet"
          hint="Create your first banner to promote shops, festivals or local notices."
        />
      ) : (
        <div className="space-y-2">
          {banners.map((b) => (
            <article
              key={b.id}
              className="bg-card rounded-xl border border-border p-3 flex gap-3"
            >
              <div className="w-20 h-20 rounded-lg overflow-hidden bg-muted shrink-0 border border-border">
                {b.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={b.image_url} alt={b.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xl">🖼️</div>
                )}
              </div>
              <div className="min-w-0 flex-1 flex flex-col gap-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-foreground truncate">{b.title}</h3>
                  <button
                    onClick={() => toggleActive(b.id)}
                    className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide ${
                      b.is_active
                        ? 'bg-success/15 text-success border border-success/30'
                        : 'bg-muted text-muted-foreground border border-border'
                    }`}
                  >
                    {b.is_active ? 'Active' : 'Inactive'}
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground truncate">
                  {PLACEMENT_LABELS[b.placement]}
                </p>
                <p className="text-[11px] text-muted-foreground truncate" title={b.target_url}>
                  → {b.target_url}
                </p>
                <div className="flex items-center justify-between gap-2 mt-1">
                  <div
                    className="flex items-center gap-3 text-[11px] text-muted-foreground"
                    title="Local-only counters (phase 1)"
                  >
                    <span><strong className="text-foreground">{b.view_count}</strong> views</span>
                    <span><strong className="text-foreground">{b.click_count}</strong> clicks</span>
                    {(b.start_date || b.end_date) && (
                      <span>📅 {b.start_date || '…'} → {b.end_date || '…'}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setEditing(b)}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-foreground border border-border hover:bg-muted"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <ConfirmTapButton
                      onConfirm={() => removeBanner(b.id)}
                      className="px-2 py-1.5 rounded-lg text-xs font-semibold border border-destructive/30 text-destructive hover:bg-destructive/10"
                      confirmClassName="px-2 py-1.5 rounded-lg text-xs font-bold bg-destructive text-destructive-foreground"
                      confirmLabel="Tap to delete"
                    >
                      Delete
                    </ConfirmTapButton>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing !== undefined && (
        <BannerModal
          banner={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => setEditing(undefined)}
        />
      )}
    </div>
  );
}