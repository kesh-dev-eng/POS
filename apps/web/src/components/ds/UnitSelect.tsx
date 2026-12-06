import { cn } from '@/lib/utils';

export interface UnitOption {
  code: string;
  name: string;
  allowFractional?: boolean;
  decimalPrecision?: number;
}

interface UnitSelectProps {
  value: string;
  options: UnitOption[];
  onChange: (code: string) => void;
  disabled?: boolean;
  className?: string;
}

export function UnitSelect({
  value,
  options,
  onChange,
  disabled,
  className,
}: UnitSelectProps) {
  return (
    <select
      aria-label="Unit of measure"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'h-11 rounded-md border bg-background px-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-ring disabled:opacity-50',
        className
      )}
    >
      {options.map((u) => (
        <option key={u.code} value={u.code}>
          {u.code} ({u.name})
        </option>
      ))}
    </select>
  );
}
