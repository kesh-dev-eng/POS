import { Delete } from 'lucide-react';
import { cn } from '@/lib/utils';

interface NumPadProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit?: () => void;
  submitLabel?: string;
  allowDecimal?: boolean;
  replaceOnFirstDigit?: boolean;
  onFirstDigitConsumed?: () => void;
  className?: string;
}

export function NumPad({
  value,
  onChange,
  onSubmit,
  submitLabel = 'Enter',
  allowDecimal = true,
  replaceOnFirstDigit = false,
  onFirstDigitConsumed,
  className,
}: NumPadProps) {
  const press = (key: string) => {
    if (key === 'BACK') {
      onFirstDigitConsumed?.();
      onChange(value.slice(0, -1));
      return;
    }
    if (key === 'CLEAR') {
      onFirstDigitConsumed?.();
      onChange('');
      return;
    }
    if (key === '.' && !allowDecimal) {
      return;
    }
    if (replaceOnFirstDigit) {
      onFirstDigitConsumed?.();
      onChange(key === '.' ? '0.' : key);
      return;
    }
    if (key === '.' && value.includes('.')) {
      return;
    }
    onChange(value + key);
  };

  const keys = ['7', '8', '9', '4', '5', '6', '1', '2', '3', allowDecimal ? '.' : '00', '0', 'BACK'];

  return (
    <div className={cn('space-y-2', className)}>
      <div className="grid grid-cols-3 gap-2">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className="font-numeric flex h-14 items-center justify-center rounded-lg border bg-card text-lg font-semibold transition-colors hover:bg-muted active:scale-[0.98]"
          >
            {k === 'BACK' ? <Delete className="h-5 w-5" /> : k}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => press('CLEAR')}
          className="flex h-12 items-center justify-center rounded-lg border bg-muted/50 text-sm font-medium hover:bg-muted"
        >
          Clear
        </button>
        {onSubmit && (
          <button
            type="button"
            onClick={onSubmit}
            className="flex h-12 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            {submitLabel}
          </button>
        )}
      </div>
    </div>
  );
}
