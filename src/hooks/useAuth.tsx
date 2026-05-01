import { useState, useEffect, createContext, useContext } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

/**
 * Until the `user_roles` table + `has_role` RPC are set up (see docs/AUTH_WIREUP.md),
 * setting this to `true` lets ANY logged-in user reach /admin so you don't lock
 * yourself out. Flip to `false` AFTER you've granted yourself the 'admin' role.
 */
const FALLBACK_ALLOW_ANY_USER_AS_ADMIN = true;

export type AppRole = 'admin' | 'user';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: AppRole | null;
  isAdmin: boolean;
  loading: boolean;
  signIn:         (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp:         (email: string, password: string, fullName?: string) => Promise<{ error: Error | null }>;
  resetPassword:  (email: string) => Promise<{ error: Error | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: Error | null }>;
  signOut:        () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  role: null,
  isAdmin: false,
  loading: true,
  signIn: async () => ({ error: null }),
  signUp: async () => ({ error: null }),
  resetPassword: async () => ({ error: null }),
  updatePassword: async () => ({ error: null }),
  signOut: async () => {},
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);

  // Fetch role for a given user. Defer the actual call so we don't block the auth listener.
  const fetchRole = (userId: string | undefined) => {
    if (!userId) { setRole(null); return; }

    // WIREUP: After running the SQL in docs/AUTH_WIREUP.md, this RPC will return true/false.
    // Until then it errors silently and we fall back below.
    setTimeout(async () => {
      try {
        const { data, error } = await (supabase as any).rpc('has_role', {
          _user_id: userId,
          _role: 'admin',
        });
        if (error) throw error;
        setRole(data === true ? 'admin' : 'user');
      } catch {
        // Wireup not done yet — use safe fallback
        setRole(FALLBACK_ALLOW_ANY_USER_AS_ADMIN ? 'admin' : 'user');
      }
    }, 0);
  };

  useEffect(() => {
    // Set up listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      fetchRole(session?.user?.id);
      setLoading(false);
    });

    // THEN check existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      fetchRole(session?.user?.id);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error };
  };

  const signUp = async (email: string, password: string, fullName?: string) => {
    const redirectUrl = `${window.location.origin}/`;
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: fullName ? { full_name: fullName } : undefined,
      },
    });
    return { error };
  };

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    return { error };
  };

  const updatePassword = async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    return { error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setRole(null);
  };

  const isAdmin = role === 'admin';

  return (
    <AuthContext.Provider
      value={{ user, session, role, isAdmin, loading, signIn, signUp, resetPassword, updatePassword, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
