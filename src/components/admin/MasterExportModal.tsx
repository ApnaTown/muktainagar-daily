import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Download, Database, Store, Tag, Image as ImageIcon, Inbox, KeyRound, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

/**
 * Master Export modal (UI-only for now).
 *
 * Shows the admin exactly what will be bundled into the master export so
 * they understand the scope before triggering it. The actual export
 * pipeline (CSV + image archive) will be wired up later — this component
 * focuses on the UX shell:
 *  - clear inventory of what is included
 *  - a single primary action with simulated progress
 *  - graceful "preparing…" feedback so the admin knows something is happening
 */
export function MasterExportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const items = [
    { icon: <Store className="w-4 h-4" />, label: 'Shops', detail: 'All shops with full details, contacts, hours, location, owner link' },
    { icon: <Tag className="w-4 h-4" />, label: 'Categories', detail: 'All categories with active state + shop ↔ category links' },
    { icon: <Inbox className="w-4 h-4" />, label: 'Listing Requests', detail: 'Pending / approved / rejected with submitter info' },
    { icon: <KeyRound className="w-4 h-4" />, label: 'Ownership Claims', detail: 'Claim status, requested shop, claimant details' },
    { icon: <ImageIcon className="w-4 h-4" />, label: 'Images', detail: 'Direct URLs to every shop image (one row per image)' },
    { icon: <Database className="w-4 h-4" />, label: 'Metadata', detail: 'Export timestamp, app version, total counts (header rows)' },
  ];

  const handleExport = async () => {
    setBusy(true);
    setDone(false);
    // UI-only stub — real export pipeline will be wired up next.
    toast({ title: 'Preparing master export…', description: 'Bundling all app data into a single CSV.' });
    await new Promise((r) => setTimeout(r, 1400));
    setBusy(false);
    setDone(true);
    toast({
      title: 'Export not yet wired',
      description: 'UI is ready. Backend export pipeline will be enabled shortly.',
    });
  };

  const handleClose = () => {
    if (busy) return;
    setDone(false);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle>Master Export</DialogTitle>
              <DialogDescription className="text-xs">
                One CSV with everything in the app
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-2.5">
          <p className="text-xs text-muted-foreground">
            The master export bundles the items below into a single downloadable file. Use this as
            a full snapshot for backup or migration.
          </p>

          <ul className="rounded-lg border bg-muted/30 divide-y">
            {items.map((it) => (
              <li key={it.label} className="flex items-start gap-3 p-2.5">
                <div className="mt-0.5 w-7 h-7 rounded-md bg-background border flex items-center justify-center text-muted-foreground shrink-0">
                  {it.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-foreground leading-tight">{it.label}</div>
                  <div className="text-[11px] text-muted-foreground leading-snug mt-0.5">{it.detail}</div>
                </div>
                <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-1.5" />
              </li>
            ))}
          </ul>

          <div className="rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 leading-snug">
            Images are referenced by URL inside the CSV (one row per image). The actual image
            files stay in storage — no re-upload needed.
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={busy}
            className="px-4 py-2.5 rounded-lg border text-sm font-medium hover:bg-muted disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={busy}
            className="px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {busy ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Preparing…</>
            ) : done ? (
              <><CheckCircle2 className="w-4 h-4" /> Done</>
            ) : (
              <><Download className="w-4 h-4" /> Download Master CSV</>
            )}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
