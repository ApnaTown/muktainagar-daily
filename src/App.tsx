import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useParams, useNavigate, useLocation } from "react-router-dom";
import { useEffect, useRef } from "react";
import { IN_APP_HISTORY_FLAG } from "@/hooks/useSmartBack";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import Home from "./pages/Home";
import Shops from "./pages/Shops";
import ShopDetail from "./pages/ShopDetail";
import AdminLogin from "./pages/AdminLogin";
import AdminDashboard from "./pages/AdminDashboard";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import MyShop from "./pages/MyShop";
import SavedShops from "./pages/SavedShops";
import NotFound from "./pages/NotFound";
import BadRequest from "./pages/BadRequest";
import Unauthorized from "./pages/Unauthorized";
import Forbidden from "./pages/Forbidden";
import InternalError from "./pages/InternalError";
import BadGateway from "./pages/BadGateway";
import ServiceUnavailable from "./pages/ServiceUnavailable";
import { useToast } from "@/hooks/use-toast";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,       // 30s — don't re-fetch if data is fresh
      gcTime: 300_000,         // 5min — keep in cache after unmount
      retry: 1,                // only one retry on failure (helps on slow networks)
      refetchOnWindowFocus: false, // prevent jarring re-fetches when switching tabs
    },
  },
});

function ProtectedRoute({
  children,
  requireRole,
}: {
  children: React.ReactNode;
  requireRole?: 'admin' | 'shopkeeper';
}) {
  const { user, isAdmin, isShopkeeper, loading, rolesLoading } = useAuth();
  const { toast } = useToast();
  const notifiedRef = useRef(false);

  if (loading || (user && requireRole && rolesLoading)) return (
    <div className="min-h-screen bg-background flex items-center justify-center text-muted-foreground">
      Loading...
    </div>
  );
  if (!user) return <Navigate to="/auth" replace />;
  const ok =
    !requireRole ||
    (requireRole === 'admin' && isAdmin) ||
    (requireRole === 'shopkeeper' && (isShopkeeper || isAdmin));
  if (!ok) {
    if (!notifiedRef.current) {
      notifiedRef.current = true;
      toast({
        title: requireRole === 'admin' ? 'Admin access required' : 'Shop owner access required',
        description: 'You do not have permission to view that page.',
        variant: 'destructive',
      });
    }
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

/** Marks that the user has navigated within the app at least once.
 *  Used by useSmartBack to fall back when there's no in-app history. */
function HistoryTracker() {
  const location = useLocation();
  const isFirst = useRef(true);
  const previous = useRef<string | null>(null);
  useEffect(() => {
    const current = location.pathname + location.search;
    if (isFirst.current) {
      isFirst.current = false;
      previous.current = current;
      return;
    }
    // Stash the route we're leaving so useSmartBack can use it as a smarter fallback.
    if (previous.current && previous.current !== current) {
      sessionStorage.setItem('prevInAppRoute', previous.current);
    }
    previous.current = current;
    sessionStorage.setItem(IN_APP_HISTORY_FLAG, '1');
  }, [location.key]);
  return null;
}

function CategoryRedirect() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  useEffect(() => {
    if (!id) { navigate('/shops', { replace: true }); return; }
    supabase.from('categories').select('name').eq('id', id).single().then(({ data }) => {
      if (data?.name) navigate(`/shops?category=${encodeURIComponent(data.name)}`, { replace: true });
      else navigate('/shops', { replace: true });
    });
  }, [id, navigate]);
  return (
    <div className="min-h-screen bg-background flex items-center justify-center text-muted-foreground text-sm">
      Loading…
    </div>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <HistoryTracker />
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/shops" element={<Shops />} />
            <Route path="/category/:id" element={<CategoryRedirect />} />
            <Route path="/shop/:id" element={<ShopDetail />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route path="/admin" element={<ProtectedRoute requireRole="admin"><AdminDashboard /></ProtectedRoute>} />
            <Route path="/my-shop" element={<ProtectedRoute><MyShop /></ProtectedRoute>} />
            <Route path="/saved-shops" element={<ProtectedRoute><SavedShops /></ProtectedRoute>} />
            <Route path="/error/400" element={<BadRequest />} />
            <Route path="/error/401" element={<Unauthorized />} />
            <Route path="/error/403" element={<Forbidden />} />
            <Route path="/error/500" element={<InternalError />} />
            <Route path="/error/502" element={<BadGateway />} />
            <Route path="/error/503" element={<ServiceUnavailable />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
