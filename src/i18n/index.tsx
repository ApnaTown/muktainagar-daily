/**
 * i18n provider for Muktainagar Daily.
 *
 * Static UI strings are bundled (no runtime translation API). English is
 * shipped in the main bundle; Marathi is lazy-loaded the first time the
 * user picks it. The selected locale is persisted to localStorage and (when
 * signed in) mirrored to profiles.locale.
 *
 * Usage:
 *   const { t, locale, setLocale } = useT();
 *   t('shop.openUntil', { time: '9:00 PM' })
 */
import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
} from 'react';
import en from './en.json';
import { supabase } from '@/integrations/supabase/client';

export type Locale = 'en' | 'mr';

const STORAGE_KEY = 'md.locale';

type Dict = Record<string, string>;
const dictionaries: Record<Locale, Dict> = {
  en: en as Dict,
  mr: {} as Dict, // filled on first switch
};
let mrLoadPromise: Promise<Dict> | null = null;

async function loadMr(): Promise<Dict> {
  if (Object.keys(dictionaries.mr).length) return dictionaries.mr;
  if (!mrLoadPromise) {
    mrLoadPromise = import('./mr.json').then((m) => {
      dictionaries.mr = m.default as Dict;
      return dictionaries.mr;
    });
  }
  return mrLoadPromise;
}

function readInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  try {
    const url = new URL(window.location.href);
    const fromUrl = url.searchParams.get('lang');
    if (fromUrl === 'en' || fromUrl === 'mr') return fromUrl;
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'en' || stored === 'mr') return stored;
  } catch { /* noop */ }
  return 'en';
}

function interpolate(str: string, vars?: Record<string, string | number>) {
  if (!vars) return str;
  return str.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

interface I18nContextValue {
  locale: Locale;
  ready: boolean;
  setLocale: (l: Locale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  formatNumber: (n: number) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'en',
  ready: true,
  setLocale: () => {},
  t: (k) => k,
  formatNumber: (n) => String(n),
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(readInitialLocale);
  const [ready, setReady] = useState<boolean>(locale === 'en');
  // Bump on dictionary load so consumers re-render.
  const [, force] = useState(0);

  // Ensure Marathi dict is loaded when needed.
  useEffect(() => {
    if (locale === 'mr' && Object.keys(dictionaries.mr).length === 0) {
      setReady(false);
      loadMr().then(() => { setReady(true); force((x) => x + 1); });
    } else {
      setReady(true);
    }
  }, [locale]);

  // Reflect to <html lang>, body class, and persist.
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      document.body.classList.toggle('lang-mr', locale === 'mr');
    }
    try { window.localStorage.setItem(STORAGE_KEY, locale); } catch {}
  }, [locale]);

  // On auth state change, hydrate from profiles.locale if it differs.
  // Dedupe: both `getSession()` and `onAuthStateChange(INITIAL_SESSION)`
  // resolve on mount with the same user, and `TOKEN_REFRESHED` fires again
  // for the same user shortly after. Without this guard we were re-fetching
  // profiles.locale on every event, which looked like the page loaded twice.
  useEffect(() => {
    let cancelled = false;
    let lastSyncedUserId: string | null | undefined = undefined;
    const sync = async (userId: string | null) => {
      if (userId === lastSyncedUserId) return;
      lastSyncedUserId = userId;
      if (!userId) return;
      try {
        const { data } = await supabase
          .from('profiles')
          .select('locale')
          .eq('id', userId)
          .maybeSingle();
        if (cancelled) return;
        const dbLocale = (data as any)?.locale as Locale | undefined;
        if (dbLocale && dbLocale !== locale) setLocaleState(dbLocale);
      } catch { /* table/column may not exist yet — silently ignore */ }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      sync(session?.user?.id ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      sync(session?.user?.id ?? null);
    });
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    // Persist to profile if signed in (fire-and-forget).
    supabase.auth.getSession().then(({ data: { session } }) => {
      const uid = session?.user?.id;
      if (!uid) return;
      supabase.from('profiles').update({ locale: next } as any).eq('id', uid).then(() => {});
    });
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const dict = dictionaries[locale];
      const fallback = dictionaries.en;
      const raw = (dict && dict[key]) || fallback[key] || key;
      return interpolate(raw, vars);
    },
    [locale],
  );

  const formatNumber = useCallback(
    (n: number) => new Intl.NumberFormat(locale === 'mr' ? 'mr-IN' : 'en-IN').format(n),
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ locale, ready, setLocale, t, formatNumber }),
    [locale, ready, setLocale, t, formatNumber],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useT = () => useContext(I18nContext);
