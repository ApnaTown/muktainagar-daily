import { supabase } from '@/integrations/supabase/client';
import { EXAMINER_MODE_ENABLED } from '@/lib/devHelpers';

export const EXAMINER_MODE_SETTING_KEY = 'examiner_mode_enabled';
const EXAMINER_MODE_LOCAL_KEY = 'apnatown:examiner_mode_enabled';

export function readLocalExaminerModeFallback(): boolean {
  try {
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem(EXAMINER_MODE_LOCAL_KEY);
      if (stored === 'false') return false;
      if (stored === 'true') return true;
    }
  } catch {
    // ignore storage errors
  }
  return EXAMINER_MODE_ENABLED;
}

function writeLocalExaminerModeFallback(enabled: boolean): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(EXAMINER_MODE_LOCAL_KEY, enabled ? 'true' : 'false');
    }
  } catch {
    // ignore storage errors
  }
}

export async function fetchExaminerModeEnabled(): Promise<boolean> {
  try {
    const { data, error } = await (supabase as any)
      .from('app_settings')
      .select('value')
      .eq('key', EXAMINER_MODE_SETTING_KEY)
      .maybeSingle();

    if (!error && data && typeof data.value === 'boolean') {
      writeLocalExaminerModeFallback(data.value);
      return data.value;
    }
  } catch {
    // ignore network / missing table errors and fall back
  }
  return readLocalExaminerModeFallback();
}

export async function setExaminerModeEnabled(
  enabled: boolean,
): Promise<{ ok: boolean; persistedToDb: boolean; error?: string }> {
  writeLocalExaminerModeFallback(enabled);
  try {
    const { error } = await (supabase as any)
      .from('app_settings')
      .upsert(
        {
          key: EXAMINER_MODE_SETTING_KEY,
          value: enabled,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' },
      );

    if (error) {
      return { ok: true, persistedToDb: false, error: error.message };
    }
    return { ok: true, persistedToDb: true };
  } catch (err: any) {
    return {
      ok: true,
      persistedToDb: false,
      error: err?.message || 'Unable to sync setting to Supabase',
    };
  }
}
