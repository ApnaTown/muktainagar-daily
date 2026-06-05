/**
 * Marathi mirror field — pairs with an English source input.
 *
 * Behavior:
 *  - Shows a "Translate" / "Retranslate" button that calls MyMemory via the
 *    cached client in `src/lib/translateApi.ts`.
 *  - When `sourceBlurSignal` increments (parent bumps it from the English
 *    input's onBlur), auto-translates IF the user has not edited the MR
 *    value yet AND the MR field is empty. Cache hits resolve synchronously.
 *  - User can always edit the resulting Marathi text. Manual edits are
 *    preserved (auto-translate won't overwrite them).
 *
 * Phase 1 = pure UI. No database persistence inside this component.
 */
import { useEffect, useRef, useState } from 'react';
import { Loader2, Languages } from 'lucide-react';
import { toast } from 'sonner';
import { getCachedTranslation, translateEnToMr } from '@/lib/translateApi';

const baseInputCls =
  'w-full px-3 py-2.5 rounded-lg border border-input bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring text-sm';

interface Props {
  label: string;
  /** English source text (parent owns it). */
  source: string;
  /** Current MR value. */
  value: string;
  onChange: (v: string) => void;
  textarea?: boolean;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
  /** Increment to trigger auto-translate from the parent (e.g. on English blur). */
  sourceBlurSignal?: number;
  /** Disable auto-translate on blur (manual button only). Default false. */
  manualOnly?: boolean;
}

export function MarathiMirrorField({
  label,
  source,
  value,
  onChange,
  textarea,
  rows = 3,
  maxLength,
  placeholder,
  sourceBlurSignal,
  manualOnly,
}: Props) {
  const [loading, setLoading] = useState(false);
  // If parent loaded a saved MR value, treat it as user-edited so we don't overwrite.
  const [userEdited, setUserEdited] = useState<boolean>(!!value.trim());
  const lastSignal = useRef<number | undefined>(sourceBlurSignal);

  const runTranslate = async (force: boolean) => {
    const src = source.trim();
    if (!src) return;
    if (!force && value.trim()) return;
    // Synchronous cache check first — zero API cost.
    const cached = getCachedTranslation(src, 'en|mr');
    if (cached && !force) {
      onChange(cached);
      return;
    }
    setLoading(true);
    try {
      const mr = await translateEnToMr(src);
      if (mr) onChange(mr);
      else toast.error('Could not translate. Please type Marathi manually.');
    } catch {
      toast.error('Translation service unavailable. Please type Marathi manually.');
    } finally {
      setLoading(false);
    }
  };

  // Auto-translate when parent signals an English-field blur.
  useEffect(() => {
    if (manualOnly) return;
    if (sourceBlurSignal === undefined) return;
    if (lastSignal.current === sourceBlurSignal) return;
    lastSignal.current = sourceBlurSignal;
    if (!userEdited && !value.trim()) {
      void runTranslate(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceBlurSignal]);

  const handleChange = (next: string) => {
    setUserEdited(true);
    onChange(next);
  };

  const btnLabel = value.trim() ? 'Retranslate' : 'Translate';

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5 gap-2">
        <label className="text-sm font-semibold text-foreground">{label}</label>
        <button
          type="button"
          onClick={() => runTranslate(true)}
          disabled={!source.trim() || loading}
          className="shrink-0 flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline disabled:opacity-40 disabled:no-underline disabled:cursor-not-allowed"
          title="Auto-translate the English value to Marathi"
        >
          {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Languages className="w-3 h-3" />}
          {loading ? 'Translating…' : btnLabel}
        </button>
      </div>
      {textarea ? (
        <textarea
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          className={baseInputCls + ' resize-y min-h-[72px]'}
          rows={rows}
          lang="mr"
          maxLength={maxLength}
          placeholder={placeholder}
        />
      ) : (
        <input
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          className={baseInputCls}
          lang="mr"
          maxLength={maxLength}
          placeholder={placeholder}
        />
      )}
    </div>
  );
}
