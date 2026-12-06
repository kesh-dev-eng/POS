import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Lock, Moon, Sun } from 'lucide-react';
import {
  loginSchema,
  pinLoginSchema,
  type AuthResponse,
  type LoginInput,
  type PinLoginInput,
} from '@pos/shared';
import { Button } from '@/components/ui/button';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth.store';

export function LoginPage() {
  const [mode, setMode] = useState<'password' | 'pin'>('password');
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const { setAuth, theme, toggleTheme } = useAuthStore();
  const navigate = useNavigate();

  const passwordForm = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '' },
  });

  const pinForm = useForm<PinLoginInput>({
    resolver: zodResolver(pinLoginSchema),
    defaultValues: { username: '', pin: '' },
  });

  const onPasswordSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      const res = await apiFetch<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setAuth(res);
      navigate('/', { replace: true });
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Login failed');
    }
  };

  const onPinSubmit = async (values: PinLoginInput) => {
    setServerError(null);
    try {
      const res = await apiFetch<AuthResponse>('/auth/pin-login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setAuth(res);
      navigate('/', { replace: true });
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'PIN login failed');
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle theme"
        className="absolute right-4 top-4 rounded-lg border bg-card p-2.5 text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
      </button>

      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border bg-card shadow-2xl md:grid-cols-2">
        {/* Left Hardware Brand Panel */}
        <div className="relative flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-slate-950 p-8 text-white text-center">
          <div className="flex h-48 w-48 items-center justify-center rounded-3xl border border-sky-400/25 bg-white/5 p-6 shadow-2xl backdrop-blur-xs">
            <img
              src="/atlas-logo.png"
              alt="ATLAS POS Logo"
              className="h-full w-full object-contain drop-shadow-[0_0_24px_rgba(56,189,248,0.35)]"
            />
          </div>
          <h2 className="mt-6 text-3xl font-extrabold tracking-tight leading-tight">
            ATLAS POS
          </h2>
        </div>

        {/* Right Login Form Panel */}
        <div className="flex flex-col justify-between p-8">
          <div>
            <div className="mb-6 text-center">
              <h1 className="text-2xl font-bold tracking-tight">Login</h1>
              <p className="text-sm text-muted-foreground">Log in to your store account</p>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-lg bg-muted p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('password');
                  setServerError(null);
                }}
                className={`flex items-center justify-center gap-2 rounded-md py-2 text-sm font-medium transition-colors ${mode === 'password' ? 'bg-background shadow-xs' : 'text-muted-foreground hover:text-foreground'
                  }`}
              >
                <Lock className="h-4 w-4" />
                Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('pin');
                  setServerError(null);
                }}
                className={`flex items-center justify-center gap-2 rounded-md py-2 text-sm font-medium transition-colors ${mode === 'pin' ? 'bg-background shadow-xs' : 'text-muted-foreground hover:text-foreground'
                  }`}
              >
                <KeyRound className="h-4 w-4" />
                Cashier PIN
              </button>
            </div>

            {serverError && (
              <div className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
                {serverError}
              </div>
            )}

            {mode === 'password' ? (
              <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Username or Email</label>
                  <input
                    {...passwordForm.register('username')}
                    autoFocus
                    placeholder="Username or Email"
                    className="h-11 w-full rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                  {passwordForm.formState.errors.username && (
                    <p className="mt-1 text-xs text-destructive">
                      {passwordForm.formState.errors.username.message}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      {...passwordForm.register('password')}
                      placeholder="••••••••"
                      className="h-11 w-full rounded-md border bg-background pl-3 pr-10 text-sm outline-none focus:ring-2 focus:ring-ring"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {passwordForm.formState.errors.password && (
                    <p className="mt-1 text-xs text-destructive">
                      {passwordForm.formState.errors.password.message}
                    </p>
                  )}
                </div>
                <Button
                  type="submit"
                  className="h-11 w-full bg-blue-600 hover:bg-blue-700 text-white text-base font-semibold"
                  disabled={passwordForm.formState.isSubmitting}
                >
                  {passwordForm.formState.isSubmitting ? 'Signing in...' : 'Login'}
                </Button>
              </form>
            ) : (
              <form onSubmit={pinForm.handleSubmit(onPinSubmit)} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Username or Email</label>
                  <input
                    {...pinForm.register('username')}
                    autoFocus
                    placeholder="Username or Email"
                    className="h-11 w-full rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                  {pinForm.formState.errors.username && (
                    <p className="mt-1 text-xs text-destructive">
                      {pinForm.formState.errors.username.message}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium">PIN (4–6 digits)</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    {...pinForm.register('pin')}
                    placeholder="••••"
                    className="font-numeric h-12 w-full rounded-md border bg-background px-3 text-center text-lg tracking-widest outline-none focus:ring-2 focus:ring-ring"
                  />
                  {pinForm.formState.errors.pin && (
                    <p className="mt-1 text-xs text-destructive">
                      {pinForm.formState.errors.pin.message}
                    </p>
                  )}
                </div>
                <Button
                  type="submit"
                  className="h-11 w-full bg-blue-600 hover:bg-blue-700 text-white text-base font-semibold"
                  disabled={pinForm.formState.isSubmitting}
                >
                  {pinForm.formState.isSubmitting ? 'Verifying PIN...' : 'Unlock Terminal'}
                </Button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
