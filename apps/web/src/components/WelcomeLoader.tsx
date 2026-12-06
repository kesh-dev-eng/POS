import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

export function WelcomeLoader() {
  const [visible, setVisible] = useState(() => {
    try {
      return sessionStorage.getItem('atlas-pos-welcomed') !== '1';
    } catch {
      return false;
    }
  });
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem('atlas-pos-welcomed', '1');
    } catch {
      // ignore
    }

    const fadeTimer = window.setTimeout(() => setFading(true), 1000);
    const hideTimer = window.setTimeout(() => setVisible(false), 1350);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      aria-live="polite"
      className={cn(
        'fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-950 text-white transition-opacity duration-350',
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      )}
    >
      <div className="flex flex-col items-center gap-5 px-6 text-center animate-welcome-in">
        <div className="flex h-28 w-28 items-center justify-center rounded-3xl border border-sky-400/25 bg-white/5 p-4 shadow-2xl">
          <img
            src="/atlas-logo.png"
            alt="ATLAS POS"
            className="h-full w-full object-contain drop-shadow-[0_0_20px_rgba(56,189,248,0.4)] animate-pulse"
          />
        </div>

        <div className="space-y-1">
          <h1 className="text-3xl font-extrabold tracking-wide text-white">ATLAS POS</h1>
          <p className="text-sm text-sky-300/90">Welcome · Starting terminal...</p>
        </div>

        <div className="h-1.5 w-48 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-blue-500 animate-welcome-bar" />
        </div>
      </div>
    </div>
  );
}
