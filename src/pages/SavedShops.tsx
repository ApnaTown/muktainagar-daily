import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Bookmark } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useSmartBack } from '@/hooks/useSmartBack';
import { ShopCard } from '@/components/ShopCard';
import { UserMenuDrawer } from '@/components/UserMenuDrawer';
import { PageSeo } from '@/components/seo/PageSeo';


export default function SavedShops() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const goBack = useSmartBack();

  useEffect(() => {
    if (!loading && !user) navigate('/auth?redirect=/saved-shops', { replace: true });
  }, [user, loading, navigate]);

  // Title + noindex handled by <PageSeo> below (private surface — should not be indexed).


  const { data: shops, isLoading } = useQuery({
    queryKey: ['saved-shops', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data: bookmarks, error } = await supabase
        .from('shop_bookmarks' as any)
        .select('shop_id, created_at')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      const ids = (bookmarks ?? []).map((b: any) => b.shop_id);
      if (ids.length === 0) return [];
      const { data: shopRows, error: e2 } = await supabase
        .from('shops')
        .select('*, shop_categories(categories(name, icon, is_active))')
        .in('id', ids)
        .eq('is_active', true);
      if (e2) throw e2;
      // Preserve bookmark order
      const order = new Map(ids.map((id, i) => [id, i]));
      return (shopRows ?? []).slice().sort((a: any, b: any) => (order.get(a.id)! - order.get(b.id)!));
    },
  });

  return (
    <div className="min-h-screen bg-background">
      <PageSeo title="Saved Shops — Muktainagar Daily" path="/saved-shops" noindex />

      <header className="bg-primary text-primary-foreground px-4 py-4 sticky top-0 z-10 shadow-md">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          <button
            onClick={() => goBack('/')}
            className="p-1 hover:bg-primary-foreground/10 rounded-lg transition-colors shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <h1 className="font-bold text-lg leading-tight truncate flex-1 flex items-center gap-2">
            <Bookmark className="w-5 h-5" /> Saved Shops
          </h1>
          <UserMenuDrawer />
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-5 pb-28 space-y-3">
        {isLoading || loading ? (
          <p className="text-sm text-muted-foreground text-center py-8">Loading…</p>
        ) : !shops || shops.length === 0 ? (
          <div className="text-center py-12">
            <Bookmark className="w-12 h-12 mx-auto text-muted-foreground/50 mb-3" />
            <p className="font-semibold text-foreground">No saved shops yet</p>
            <p className="text-sm text-muted-foreground mt-1">
              Tap the bookmark icon on any shop to save it here.
            </p>
            <button
              onClick={() => navigate('/shops')}
              className="mt-5 inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-sm font-semibold"
              style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
            >
              Browse Shops
            </button>
          </div>
        ) : (
          shops.map((s: any) => <ShopCard key={s.id} shop={s} />)
        )}
      </main>
    </div>
  );
}
