-- Global key/value application settings table (used for Admin feature toggles such as Examiner Mode on /auth)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Public read access so unauthenticated /auth pages can check whether Examiner Mode is enabled
DROP POLICY IF EXISTS "App settings are publicly readable" ON public.app_settings;
CREATE POLICY "App settings are publicly readable"
  ON public.app_settings
  FOR SELECT
  USING (true);

-- Admin-only write access
DROP POLICY IF EXISTS "Admins manage app_settings" ON public.app_settings;
CREATE POLICY "Admins manage app_settings"
  ON public.app_settings
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.app_settings (key, value)
VALUES ('examiner_mode_enabled', 'true'::jsonb)
ON CONFLICT (key) DO NOTHING;
