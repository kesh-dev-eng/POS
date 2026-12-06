import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Sparkline } from './Sparkline';

interface KpiCardProps {
  label: string;
  value: ReactNode;
  delta?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral';
  sparklineData?: Array<{ value: number }>;
  className?: string;
}

export function KpiCard({
  label,
  value,
  delta,
  deltaTone = 'neutral',
  sparklineData,
  className,
}: KpiCardProps) {
  return (
    <div className={cn('rounded-lg border bg-card p-4', className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
        {delta && (
          <span
            className={cn('font-numeric text-xs font-medium', {
              'text-emerald-600 dark:text-emerald-400': deltaTone === 'positive',
              'text-red-600 dark:text-red-400': deltaTone === 'negative',
              'text-muted-foreground': deltaTone === 'neutral',
            })}
          >
            {delta}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        <div className="font-numeric text-2xl font-bold tracking-tight">{value}</div>
        {sparklineData && sparklineData.length > 1 && (
          <div className="w-24 text-primary">
            <Sparkline data={sparklineData} />
          </div>
        )}
      </div>
    </div>
  );
}
