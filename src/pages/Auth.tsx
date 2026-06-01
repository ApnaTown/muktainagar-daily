import { useState } from 'react';
import { PageSeo } from '@/components/seo/PageSeo';

import { useNavigate, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { MapPin, Mail, Lock, User as UserIcon, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type Mode = 'signin' | 'signup' | 'forgot';

export default function Auth() {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  const { user, loading: authLoading, signIn, signUp, resetPassword } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [params] = useSearchParams();
  const nextPath = params.get('next');
  const claimFlag = params.get('claim');
  const redirectTo = nextPath
    ? `${nextPath}${claimFlag ? (nextPath.includes('?') ? '&' : '?') + 'claim=1' : ''}`
    : '/';

  if (!authLoading && user) return <Navigate to={redirectTo} replace />;

  const friendlyError = (msg?: string) => {
    if (!msg) return 'Something went wrong. Please try again.';
    if (/network|fetch|failed/i.test(msg)) return 'Network error — check your internet and try again.';
    if (/invalid login credentials|invalid_credentials/i.test(msg)) return 'Invalid email or password.';
    if (/already registered|user.*exists/i.test(msg)) return 'An account with this email already exists. Try signing in.';
    if (/password.*short|at least/i.test(msg)) return 'Password must be at least 6 characters.';
    return msg;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (mode === 'signin') {
        const { error } = await signIn(email, password);
        if (error) { setError(friendlyError(error.message)); return; }
        toast({ title: 'Welcome back!', description: 'Signed in successfully.' });
        navigate(redirectTo);
      } else if (mode === 'signup') {
        if (password.length < 6) { setError('Password must be at least 6 characters.'); return; }
        if (password !== confirmPassword) { setError('Passwords do not match.'); return; }
        const { error } = await signUp(email, password, fullName.trim() || undefined);
        if (error) { setError(friendlyError(error.message)); return; }
        toast({
          title: 'Account created',
          description: 'Check your email to confirm your account, then sign in.',
        });
        setMode('signin');
        setPassword(''); setConfirmPassword('');
      } else if (mode === 'forgot') {
        const { error } = await resetPassword(email);
        if (error) { setError(friendlyError(error.message)); return; }
        setForgotSent(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
    setForgotSent(false);
  };

  return (
    <div className="min-h-screen bg-muted flex items-center justify-center px-4 py-8">
      <PageSeo title="Sign in — Muktainagar Daily" path="/auth" noindex />

      <div className="w-full max-w-sm">
        {/* Brand header */}
        <div className="text-center mb-6">
          <div className="flex items-center justify-center gap-2 mb-1.5">
            <MapPin className="w-6 h-6 text-primary" />
            <h1 className="text-xl font-bold text-foreground">Muktainagar Daily</h1>
          </div>
          <p className="text-muted-foreground text-sm">Local discovery, made simple</p>
        </div>

        <div className="bg-card rounded-2xl border border-border p-5 sm:p-6 shadow-lg">
          {/* Tabs (hidden in forgot mode) */}
          {mode !== 'forgot' && (
            <div className="grid grid-cols-2 bg-muted rounded-lg p-1 mb-5">
              <button
                onClick={() => switchMode('signin')}
                className={`py-2 rounded-md text-sm font-semibold transition-all ${
                  mode === 'signin' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                }`}
              >
                Sign In
              </button>
              <button
                onClick={() => switchMode('signup')}
                className={`py-2 rounded-md text-sm font-semibold transition-all ${
                  mode === 'signup' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          {mode === 'forgot' && (
            <button
              onClick={() => switchMode('signin')}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Back to sign in
            </button>
          )}

          <h2 className="font-bold text-lg text-foreground mb-1">
            {mode === 'signin' && 'Welcome back'}
            {mode === 'signup' && 'Create your account'}
            {mode === 'forgot' && 'Reset your password'}
          </h2>
          <p className="text-sm text-muted-foreground mb-5">
            {mode === 'signin' && 'Sign in to continue'}
            {mode === 'signup' && 'Join Muktainagar Daily in seconds'}
            {mode === 'forgot' && "We'll email you a reset link"}
          </p>

          {forgotSent ? (
            <div className="text-center py-4">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary/10 mb-3">
                <CheckCircle2 className="w-6 h-6 text-primary" />
              </div>
              <p className="font-semibold text-foreground mb-1">Check your inbox</p>
              <p className="text-sm text-muted-foreground mb-5">
                If an account exists for <span className="font-medium text-foreground">{email}</span>, you'll receive a reset link shortly.
              </p>
              <button
                onClick={() => switchMode('signin')}
                className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg font-semibold text-sm hover:bg-primary/90 transition-colors"
              >
                Back to sign in
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <Field label="Full name" icon={<UserIcon className="w-4 h-4" />}>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your name"
                    autoComplete="name"
                    className="w-full bg-transparent outline-none text-foreground placeholder:text-muted-foreground text-sm"
                  />
                </Field>
              )}

              <Field label="Email" icon={<Mail className="w-4 h-4" />}>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                  className="w-full bg-transparent outline-none text-foreground placeholder:text-muted-foreground text-sm"
                />
              </Field>

              {mode !== 'forgot' && (
                <Field label="Password" icon={<Lock className="w-4 h-4" />}>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    required
                    minLength={6}
                    className="w-full bg-transparent outline-none text-foreground placeholder:text-muted-foreground text-sm"
                  />
                </Field>
              )}

              {mode === 'signup' && (
                <Field label="Confirm password" icon={<Lock className="w-4 h-4" />}>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    className="w-full bg-transparent outline-none text-foreground placeholder:text-muted-foreground text-sm"
                  />
                </Field>
              )}

              {error && (
                <p className="text-destructive text-sm bg-destructive/10 px-3 py-2 rounded-lg">{error}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary text-primary-foreground py-3 rounded-lg font-bold text-base hover:bg-primary/90 transition-colors disabled:opacity-60"
              >
                {loading
                  ? 'Please wait...'
                  : mode === 'signin'
                  ? 'Sign In'
                  : mode === 'signup'
                  ? 'Create account'
                  : 'Send reset link'}
              </button>

              {mode === 'signin' && (
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="w-full text-center text-sm text-primary hover:underline font-medium"
                >
                  Forgot password?
                </button>
              )}
            </form>
          )}
        </div>

        <p className="text-center text-xs text-muted-foreground mt-5">
          {mode === 'signin' && (
            <>Don't have an account?{' '}
              <button onClick={() => switchMode('signup')} className="text-primary font-semibold hover:underline">
                Sign up
              </button>
            </>
          )}
          {mode === 'signup' && (
            <>Already have an account?{' '}
              <button onClick={() => switchMode('signin')} className="text-primary font-semibold hover:underline">
                Sign in
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function Field({
  label, icon, children,
}: { label: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-foreground mb-1.5">{label}</span>
      <span className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-input bg-background focus-within:ring-2 focus-within:ring-ring transition-all">
        <span className="text-muted-foreground shrink-0">{icon}</span>
        {children}
      </span>
    </label>
  );
}
