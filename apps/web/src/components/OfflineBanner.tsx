import { useEffect } from 'react';
import { WifiOff } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth.store';

export function OfflineBanner() {
  const serverOnline = useAuthStore((s) => s.serverOnline);
  const setServerOnline = useAuthStore((s) => s.setServerOnline);

  useEffect(() => {
    let active = true;

    const checkHealth = async () => {
      try {
        await apiFetch<{ status: string }>('/health');
        if (active) setServerOnline(true);
      } catch {
        if (active) setServerOnline(false);
      }
    };

    checkHealth();
    const timer = window.setInterval(checkHealth, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [setServerOnline]);

  if (serverOnline) return null;

  return (
    <div
      role="alert"
      className="flex items-center justify-center gap-2 bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>
        Local POS server is unreachable. Check your LAN connection. Nothing is queued silently.
      </span>
    </div>
  );
}
