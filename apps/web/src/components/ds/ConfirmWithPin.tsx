import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from './Dialog';

interface ConfirmWithPinProps {
  open: boolean;
  onClose: () => void;
  title: string;
  reason: string;
  onConfirm: (pin: string) => Promise<void> | void;
}

export function ConfirmWithPin({
  open,
  onClose,
  title,
  reason,
  onConfirm,
}: ConfirmWithPinProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(pin)) {
      setError('Enter a 4 to 6 digit manager PIN');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await onConfirm(pin);
      setPin('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authorization failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={title} description="Supervisor approval required">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{reason}</span>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Manager PIN</label>
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="••••"
            className="font-numeric h-12 w-full rounded-md border bg-background px-3 text-center text-lg tracking-widest outline-none focus:ring-2 focus:ring-ring"
          />
          {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? 'Verifying...' : 'Authorize'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
