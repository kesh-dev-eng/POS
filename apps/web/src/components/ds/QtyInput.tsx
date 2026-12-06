import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { UnitSelect, type UnitOption } from './UnitSelect';

interface QtyInputProps {
  value: number;
  onChange: (next: number) => void;
  step?: number;
  min?: number;
  allowFractional?: boolean;
  unitCode?: string;
  units?: UnitOption[];
  onUnitChange?: (code: string) => void;
  className?: string;
}

export function QtyInput({
  value,
  onChange,
  step = 1,
  min = 0,
  allowFractional = false,
  unitCode,
  units,
  onUnitChange,
  className,
}: QtyInputProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const effectiveStep = allowFractional ? Math.min(step, 0.25) : step;

  const update = (raw: number) => {
    const clamped = Math.max(min, allowFractional ? Number(raw.toFixed(3)) : Math.round(raw));
    setDraft(String(clamped));
    onChange(clamped);
  };

  const displayValue = editing ? draft : String(value);

  return (
    <div className={cn('inline-flex items-center gap-2', className)}>
      <div className="inline-flex items-center rounded-md border bg-background">
        <button
          type="button"
          aria-label="Decrease quantity"
          onClick={() => update(value - effectiveStep)}
          className="flex h-11 w-11 items-center justify-center border-r text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Minus className="h-4 w-4" />
        </button>
        <input
          type="text"
          inputMode={allowFractional ? 'decimal' : 'numeric'}
          aria-label="Quantity"
          value={displayValue}
          onFocus={(e) => {
            setDraft(String(value));
            setEditing(true);
            e.currentTarget.select();
          }}
          onChange={(e) => {
            const raw = e.target.value;
            const pattern = allowFractional ? /^\d*\.?\d{0,3}$/ : /^\d*$/;
            if (!pattern.test(raw)) return;
            setDraft(raw);
            if (raw !== '' && !raw.endsWith('.')) {
              const parsed = Number(raw);
              if (!Number.isNaN(parsed) && parsed >= min) {
                onChange(allowFractional ? Number(parsed.toFixed(3)) : Math.round(parsed));
              }
            }
          }}
          onBlur={() => {
            setEditing(false);
            const parsed = Number(draft);
            if (draft === '' || Number.isNaN(parsed) || parsed < min) {
              update(min);
            } else {
              update(parsed);
            }
          }}
          className="font-numeric h-11 w-20 bg-transparent px-2 text-center text-sm font-semibold outline-none"
        />
        <button
          type="button"
          aria-label="Increase quantity"
          onClick={() => update(value + effectiveStep)}
          className="flex h-11 w-11 items-center justify-center border-l text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
      {units && unitCode && onUnitChange ? (
        <UnitSelect value={unitCode} options={units} onChange={onUnitChange} />
      ) : unitCode ? (
        <span className="font-numeric text-xs font-medium text-muted-foreground">{unitCode}</span>
      ) : null}
    </div>
  );
}
