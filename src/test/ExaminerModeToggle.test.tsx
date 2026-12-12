import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import SystemData from '@/pages/admin/SystemData';
import Auth from '@/pages/Auth';
import {
  EXAMINER_MODE_SETTING_KEY,
  fetchExaminerModeEnabled,
  setExaminerModeEnabled,
} from '@/lib/appSettings';

const { mockMaybeSingle, mockUpsert } = vi.hoisted(() => ({
  mockMaybeSingle: vi.fn(),
  mockUpsert: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: (table: string) => {
      if (table === 'app_settings') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: mockMaybeSingle,
            }),
          }),
          upsert: mockUpsert,
        };
      }
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: () => Promise.resolve({ data: null, error: null }),
            order: () => Promise.resolve({ data: [], error: null }),
          }),
          order: () => Promise.resolve({ data: [], error: null }),
        }),
      };
    },
  },
}));

vi.mock('@/hooks/useCity', () => {
  const ctx = {
    currentCity: {
      id: '644b68eb-472c-40d3-9f83-c7d26e121498',
      slug: 'muktainagar',
      name: 'Muktainagar',
      name_mr: 'मुक्ताईनगर',
      district_id: 'dist-1',
      is_active: true,
    },
    allVillages: [],
    currentVillage: null,
    townName: 'Muktainagar',
    townBrand: 'ApnaTown',
  };
  return { useCity: () => ctx, useOptionalCity: () => ctx };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    resetPassword: vi.fn(),
  }),
}));

vi.mock('@/components/admin/MasterExportModal', () => ({
  MasterExportModal: () => null,
}));
vi.mock('@/components/admin/MasterImportModal', () => ({
  MasterImportModal: () => null,
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <HelmetProvider>
      <QueryClientProvider client={qc}>
        <I18nProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </I18nProvider>
      </QueryClientProvider>
    </HelmetProvider>
  );
}

describe('Examiner Mode Admin Toggle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mockMaybeSingle.mockResolvedValue({ data: { value: true }, error: null });
    mockUpsert.mockResolvedValue({ error: null });
  });

  it('persists and reads examiner_mode_enabled via app_settings with local fallback', async () => {
    mockMaybeSingle.mockResolvedValueOnce({ data: { value: false }, error: null });
    expect(await fetchExaminerModeEnabled()).toBe(false);

    const res = await setExaminerModeEnabled(true);
    expect(res).toEqual({ ok: true, persistedToDb: true });
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        key: EXAMINER_MODE_SETTING_KEY,
        value: true,
      }),
      { onConflict: 'key' },
    );
  });

  it('toggles Examiner Mode visibility in Admin SystemData page', async () => {
    render(wrap(<SystemData />));

    expect(await screen.findByText('Visible on /auth')).toBeInTheDocument();
    const toggle = screen.getByRole('switch', { name: /Toggle Examiner Mode login button/i });
    fireEvent.click(toggle);

    await waitFor(() => {
      expect(mockUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          key: EXAMINER_MODE_SETTING_KEY,
          value: false,
        }),
        { onConflict: 'key' },
      );
    });
    expect(await screen.findByText('Hidden on /auth')).toBeInTheDocument();
  });

  it('hides Examiner Mode button on /auth when disabled in settings', async () => {
    mockMaybeSingle.mockResolvedValue({ data: { value: false }, error: null });
    render(wrap(<Auth />));

    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: /Examiner Mode \(1-Tap Admin\)/i }),
      ).not.toBeInTheDocument();
    });
  });
});
