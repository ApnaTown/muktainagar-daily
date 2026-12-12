import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, Upload, ShieldCheck, Database, Wrench, ArrowRight, GraduationCap, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import {
  fetchExaminerModeEnabled,
  readLocalExaminerModeFallback,
  setExaminerModeEnabled,
} from '@/lib/appSettings';
import { MasterExportModal } from '@/components/admin/MasterExportModal';
import { MasterImportModal } from '@/components/admin/MasterImportModal';
import { BranchTabs } from '@/components/admin/layout/BranchTabs';
import { ADMIN_NAV } from '@/components/admin/layout/adminNav';

export default function SystemData() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [showExport, setShowExport] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [examinerEnabled, setExaminerEnabled] = useState<boolean>(() => readLocalExaminerModeFallback());
  const [savingExaminer, setSavingExaminer] = useState(false);
  const hub = ADMIN_NAV.find((h) => h.key === 'system')!;

  useEffect(() => {
    let active = true;
    fetchExaminerModeEnabled().then((val) => {
      if (active) setExaminerEnabled(val);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleExaminer = async (next: boolean) => {
    setSavingExaminer(true);
    const prev = examinerEnabled;
    setExaminerEnabled(next);
    const res = await setExaminerModeEnabled(next);
    setSavingExaminer(false);
    if (!res.ok) {
      setExaminerEnabled(prev);
      toast.error(res.error || 'Failed to update Examiner Mode setting');
      return;
    }
    if (res.persistedToDb) {
      toast.success(
        next
          ? 'Examiner Mode button is now visible on /auth'
          : 'Examiner Mode button is now hidden on /auth',
      );
    } else {
      toast.warning(
        `Saved locally on this browser. Run the app_settings SQL migration to sync globally (${res.error || 'table pending'}).`,
      );
    }
  };

  return (
    <div className="space-y-4">
      <BranchTabs leaves={hub.leaves} />

      {/* Backup and Restore */}
      <div className="rounded-xl border bg-card p-5">
        <div className="flex items-center gap-2 mb-1">
          <Database className="w-5 h-5 text-primary" />
          <h2 className="font-semibold text-foreground">Master Backup &amp; Restore</h2>
        </div>
        <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
          Full offline backup or restore across Shops, Mess &amp; PG, Education Portal (Schools &amp; Notices), Bus Timetable, Local News, Banners, Essential Services, Requests, Claims, and uploaded images.
        </p>

        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => setShowExport(true)}
            className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition shadow-sm flex items-center gap-2 active:scale-95"
          >
            <Download className="w-4 h-4" /> Export Complete Backup (ZIP / CSV)
          </button>
          <button
            onClick={() => setShowImport(true)}
            className="px-4 py-2 rounded-xl border border-border bg-background text-foreground text-xs font-semibold hover:bg-muted transition flex items-center gap-2 active:scale-95"
          >
            <Upload className="w-4 h-4" /> Restore from Bundle
          </button>
        </div>
      </div>

      {/* Storage and Health shortcut */}
      <div className="rounded-xl border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-amber-600" />
            <h3 className="text-sm font-semibold text-foreground">Storage &amp; System Health</h3>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Run live Supabase/Edge diagnostics, audit storage orphans &amp; claim PII retention, probe broken media URLs, fix listing hygiene, and clean city-scoped areas &amp; duplicates.
          </p>
        </div>
        <button
          onClick={() => navigate('/admin/system/quality')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-muted/40 hover:bg-muted text-xs font-semibold text-foreground transition-all shrink-0"
        >
          <span>Open Health Tools</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Examiner Mode Login Button Toggle */}
      <div className="rounded-xl border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <GraduationCap className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
            <h3 className="text-sm font-semibold text-foreground">Examiner Mode (1-Tap Admin Login)</h3>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                examinerEnabled
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-muted text-muted-foreground border-border'
              }`}
            >
              {examinerEnabled ? 'Visible on /auth' : 'Hidden on /auth'}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            Show or hide the 1-tap Examiner Mode Admin login button on the Sign In / Sign Up page (<code className="font-mono">/auth</code>). Disable this when deploying for general public use.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {savingExaminer && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />}
          <Switch
            aria-label="Toggle Examiner Mode login button"
            checked={examinerEnabled}
            disabled={savingExaminer}
            onCheckedChange={(checked) => void handleToggleExaminer(checked)}
          />
        </div>
      </div>

      <MasterExportModal open={showExport} onClose={() => setShowExport(false)} />
      {showImport && (
        <MasterImportModal
          onClose={() => setShowImport(false)}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ['admin-shops'] });
            qc.invalidateQueries({ queryKey: ['admin-shops-quality'] });
            qc.invalidateQueries({ queryKey: ['admin-categories'] });
            qc.invalidateQueries({ queryKey: ['admin-categories-names'] });
            qc.invalidateQueries({ queryKey: ['admin-stats'] });
            qc.invalidateQueries({ queryKey: ['living-messes'] });
            qc.invalidateQueries({ queryKey: ['living-pgs'] });
            qc.invalidateQueries({ queryKey: ['admin-schools'] });
            qc.invalidateQueries({ queryKey: ['admin-schools-quality'] });
            qc.invalidateQueries({ queryKey: ['schools'] });
            qc.invalidateQueries({ queryKey: ['admin-translations-mr-ids'] });
            qc.invalidateQueries({ queryKey: ['admin-bus-timetable'] });
            qc.invalidateQueries({ queryKey: ['admin-bus-stand-info'] });
            qc.invalidateQueries({ queryKey: ['bus_stand_info'] });
            qc.invalidateQueries({ queryKey: ['bus-stand-info'] });
            qc.invalidateQueries({ queryKey: ['local-news'] });
            qc.invalidateQueries({ queryKey: ['news-sources'] });
            qc.invalidateQueries({ queryKey: ['banners'] });
            qc.invalidateQueries({ queryKey: ['authority-announcements'] });
            qc.invalidateQueries({ queryKey: ['admin-requests'] });
            qc.invalidateQueries({ queryKey: ['admin-claims'] });
          }}
        />
      )}
    </div>
  );
}
