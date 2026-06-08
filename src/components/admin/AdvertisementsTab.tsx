import { useState } from 'react';
import { Plus, Pencil, Megaphone, Loader2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Banner, PLACEMENT_LABELS } from '@/lib/banners/types';
import { useAllBanners } from '@/hooks/useBanners';
import { removeBanner, toggleActive } from '@/lib/banners/store';
import { BannerModal } from './BannerModal';
import { ConfirmTapButton } from './_shared/ConfirmTapButton';
import { EmptyState } from './_shared/EmptyState';
import { toast } from '@/hooks/use-toast';

export function AdvertisementsTab() {
  const { banners, isLoading, error, refetch } = useAllBanners();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Banner | null | undefined>(undefined);
  const [busyId, setBusyId] = useState<string | null>(null);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['banners'] });
  };

  const handleToggle = async (b: Banner) => {
    setBusyId(b.id);
    try {
      await toggleActive(b.id, !b.is_active);
      invalidate();
    } catch (e) {
      toast({ title: 'Failed', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (b: Banner) => {
    setBusyId(b.id);
    try {
      await removeBanner(b.id, b.image_url);
      invalidate();
    } catch (e) {
      toast({ title: 'Delete failed', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {isLoading ? 'Loading…' : `${banners.length} banner${banners.length === 1 ? '' : 's'}`}
        </p>
        <button
          onClick={() => setEditing(null)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 active:scale-95 transition"
        >
          <Plus className="w-4 h-4" /> New banner
        </button>
      </div>

      {error && (
        <div className="text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg px-3 py-2">
          Failed to load banners. <button className="underline" onClick={refetch}>Retry</button>
        </div>
      )}

      {!isLoading && banners.length === 0 ? (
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
                  <img src={b.image_url} alt={b.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xl">🖼️</div>
                )}
              </div>
              <div className="min-w-0 flex-1 flex flex-col gap-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-foreground truncate">{b.title}</h3>
                  <button
                    onClick={() => handleToggle(b)}
                    disabled={busyId === b.id}
                    className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide ${
                      b.is_active
                        ? 'bg-success/15 text-success border border-success/30'
                        : 'bg-muted text-muted-foreground border border-border'
                    } ${busyId === b.id ? 'opacity-60' : ''}`}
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
                  <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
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
                      onConfirm={() => handleDelete(b)}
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
          onSaved={() => { setEditing(undefined); invalidate(); }}
        />
      )}
    </div>
  );
}
