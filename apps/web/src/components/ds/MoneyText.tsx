import { formatMoney } from '@pos/shared';
import { cn } from '@/lib/utils';

interface MoneyTextProps {
  minor: number;
  currency?: string;
  decimals?: number;
  className?: string;
  showSign?: boolean;
}

export function MoneyText({
  minor,
  currency = 'LKR',
  decimals = 2,
  className,
  showSign = false,
}: MoneyTextProps) {
  const formatted = formatMoney(Math.abs(minor), currency, decimals);
  const prefix = minor < 0 ? '-' : showSign && minor > 0 ? '+' : '';

  return (
    <span className={cn('font-numeric font-medium tracking-tight', className)}>
      {prefix}
      {formatted}
    </span>
  );
}
