import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  Calendar,
  Clock,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { PERMISSIONS, type PermissionCode, type StoreSettingsDto } from '@pos/shared';
import { MoneyText, StatusPill } from '@/components/ds';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth.store';

interface DashboardSummary {
  productCount: number;
  customerCount: number;
  staffCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalValuationMinor: number;
}

interface LauncherTile {
  to: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: PermissionCode;
  gradient: string;
}

export function DashboardPage() {
  const { user, hasPermission } = useAuthStore();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch<StoreSettingsDto>('/settings'),
  });

  const { data: summary } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiFetch<DashboardSummary>('/dashboard/summary'),
  });

  const currency = settings?.currency ?? 'LKR';

  const tiles: LauncherTile[] = [
    {
      to: '/register',
      title: 'SALES INVOICE',
      subtitle: 'POS Billing & Receipt Print',
      icon: Receipt,
      permission: PERMISSIONS.POS_CHECKOUT,
      gradient: 'from-blue-600 to-blue-800',
    },
    {
      to: '/users',
      title: 'USER MANAGEMENT',
      subtitle: `${summary?.staffCount ?? 0} Active Staff & Sub-Accounts`,
      icon: Users,
      permission: PERMISSIONS.USERS_READ,
      gradient: 'from-sky-600 to-blue-700',
    },
    {
      to: '/products',
      title: 'PRODUCTS MANAGEMENT',
      subtitle: `${summary?.productCount ?? 0} Hardware SKUs & Prices`,
      icon: Package,
      permission: PERMISSIONS.PRODUCTS_READ,
      gradient: 'from-blue-600 to-indigo-700',
    },
    {
      to: '/inventory',
      title: 'INVENTORY & STOCK',
      subtitle: `${summary?.lowStockCount ?? 0} Low Stock Alerts`,
      icon: Boxes,
      permission: PERMISSIONS.INVENTORY_READ,
      gradient: 'from-cyan-600 to-blue-700',
    },
    {
      to: '/customers',
      title: 'CUSTOMER MANAGEMENT',
      subtitle: `${summary?.customerCount ?? 0} Accounts & Credit`,
      icon: UserCheck,
      permission: PERMISSIONS.CUSTOMERS_READ,
      gradient: 'from-blue-600 to-blue-800',
    },
    {
      to: '/revenue',
      title: 'REPORTS CENTER',
      subtitle: 'Daily, Weekly, Monthly & Yearly',
      icon: BarChart3,
      permission: PERMISSIONS.REPORTS_VIEW,
      gradient: 'from-indigo-600 to-blue-800',
    },
    {
      to: '/audit-logs',
      title: 'SECURITY & AUDIT',
      subtitle: 'Activity & Login Trail',
      icon: ShieldCheck,
      permission: PERMISSIONS.AUDIT_VIEW,
      gradient: 'from-blue-700 to-slate-800',
    },
    {
      to: '/settings',
      title: 'SETTINGS',
      subtitle: 'Store, Tax & Receipt Setup',
      icon: Settings,
      permission: PERMISSIONS.SETTINGS_READ,
      gradient: 'from-sky-700 to-blue-900',
    },
    {
      to: '/ui-kit',
      title: 'TERMINAL & TOOLS',
      subtitle: 'Price Checker & Diagnostics',
      icon: Wrench,
      gradient: 'from-slate-600 to-slate-800',
    },
  ].filter((t) => !t.permission || hasPermission(t.permission));

  return (
    <div className="space-y-5">
      {/* Top Store Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-gradient-to-r from-slate-50 via-blue-50 to-sky-50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 px-6 py-4 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border bg-white/80 dark:bg-slate-950/60 p-2 shadow-sm">
            <img src="/atlas-logo.png" alt="ATLAS POS" className="h-full w-full object-contain" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-blue-700 dark:text-sky-400">
              {settings?.storeName || 'ATLAS POS'}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <StatusPill tone="success" dot>
                Terminal Ready
              </StatusPill>
              {summary && (
                <span>
                  Stock Value:{' '}
                  <strong className="text-foreground">
                    <MoneyText minor={summary.totalValuationMinor} currency={currency} />
                  </strong>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1 text-right text-sm">
          <div className="flex items-center justify-end gap-2 font-semibold">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span>{user?.username} ({user?.roleName})</span>
          </div>
          <div className="flex items-center justify-end gap-2 text-xs text-muted-foreground">
            <Calendar className="h-3.5 w-3.5" />
            <span>
              {now.toLocaleDateString('en-US', {
                month: 'long',
                day: '2-digit',
                year: 'numeric',
              })}
            </span>
          </div>
          <div className="font-numeric flex items-center justify-end gap-2 text-xs text-muted-foreground">
            <Clock className="h-3.5 w-3.5" />
            <span>{now.toLocaleTimeString('en-GB')}</span>
          </div>
        </div>
      </div>

      {/* Bold 3-4 Column Tile Launcher Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.to}
              to={tile.to}
              className={`group relative flex h-32 items-center gap-4 overflow-hidden rounded-xl bg-gradient-to-br ${tile.gradient} p-5 text-white shadow-md transition-all hover:scale-[1.01] hover:shadow-lg active:scale-[0.99]`}
            >
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-xs transition-transform group-hover:scale-105">
                <Icon className="h-9 w-9 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-extrabold tracking-wide uppercase leading-tight">
                  {tile.title}
                </p>
                <p className="mt-1 truncate text-xs text-white/80">{tile.subtitle}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
