import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const TONE_CLASSES: Record<StatusTone, string> = {
  success: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  warning: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
  danger: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30',
  info: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  neutral: 'bg-muted text-muted-foreground border-border',
};

interface StatusPillProps {
  tone?: StatusTone;
  dot?: boolean;
  children: ReactNode;
  className?: string;
}

export function StatusPill({
  tone = 'neutral',
  dot = false,
  children,
  className,
}: StatusPillProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        TONE_CLASSES[tone],
        className
      )}
    >
      {dot && (
        <span
          className={cn('h-1.5 w-1.5 rounded-full', {
            'bg-emerald-500': tone === 'success',
            'bg-amber-500': tone === 'warning',
            'bg-red-500': tone === 'danger',
            'bg-sky-500': tone === 'info',
            'bg-muted-foreground': tone === 'neutral',
          })}
        />
      )}
      {children}
    </span>
  );
}
