import { useEffect, useRef, useState } from 'react';
import { Barcode, Search } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BarcodeInputProps {
  value?: string;
  onChange?: (val: string) => void;
  onScan: (code: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
}

export function BarcodeInput({
  value: controlledValue,
  onChange,
  onScan,
  placeholder = 'Scan barcode or search SKU / product name (F2)...',
  autoFocus = false,
  className,
}: BarcodeInputProps) {
  const [internal, setInternal] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const value = controlledValue ?? internal;

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  const setVal = (next: string) => {
    if (onChange) onChange(next);
    else setInternal(next);
  };

  return (
    <div className={cn('relative flex items-center', className)}>
      <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted-foreground" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && value.trim()) {
            e.preventDefault();
            onScan(value.trim());
            setVal('');
          }
        }}
        placeholder={placeholder}
        className="h-12 w-full rounded-md border bg-background pl-10 pr-10 text-sm outline-none focus:ring-2 focus:ring-ring"
      />
      <Barcode className="pointer-events-none absolute right-3.5 h-4 w-4 text-muted-foreground" />
    </div>
  );
}
