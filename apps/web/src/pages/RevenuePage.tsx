import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Calendar, TrendingUp } from 'lucide-react';
import { fromMinorUnits, type RevenuePeriod, type StoreSettingsDto } from '@pos/shared';
import { DataTable, KpiCard, MoneyText, StatusPill } from '@/components/ds';
import { apiFetch } from '@/lib/api';

interface UserRevenueRow {
  userId: string;
  username: string;
  fullName: string;
  roleName: string;
  saleCount: number;
  itemsSold: number;
  totalRevenueMinor: number;
  sharePercent: number;
}

interface RecentSaleRow {
  id: string;
  invoiceNumber: string | null;
  cashierName: string;
  cashierUsername: string;
  customerName: string;
  totalMinor: number;
  createdAt: string;
}

interface RevenueReportResponse {
  period: RevenuePeriod;
  start: string;
  end: string;
  totalRevenueMinor: number;
  totalTaxMinor: number;
  totalDiscountMinor: number;
  saleCount: number;
  averageSaleMinor: number;
  byUser: UserRevenueRow[];
  trend: Array<{ label: string; revenueMinor: number }>;
  recentSales: RecentSaleRow[];
}

const PERIOD_TABS: Array<{ key: RevenuePeriod; label: string; subtitle: string }> = [
  { key: 'daily', label: 'Daily', subtitle: 'Today' },
  { key: 'weekly', label: 'Weekly', subtitle: 'Last 7 Days' },
  { key: 'monthly', label: 'Monthly', subtitle: 'This Month' },
  { key: 'yearly', label: 'Yearly', subtitle: 'This Year' },
];

export function RevenuePage() {
  const [period, setPeriod] = useState<RevenuePeriod>('daily');

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch<StoreSettingsDto>('/settings'),
  });

  const { data: report, isLoading } = useQuery({
    queryKey: ['revenue', period],
    queryFn: () => apiFetch<RevenueReportResponse>(`/reports/revenue?period=${period}`),
  });

  const currency = settings?.currency ?? 'LKR';
  const decimals = settings?.currencyDecimals ?? 2;

  const userColumns: ColumnDef<UserRevenueRow, unknown>[] = [
    {
      accessorKey: 'fullName',
      header: 'Staff Member',
      cell: ({ row }) => (
        <div>
          <p className="font-medium">{row.original.fullName}</p>
          <p className="text-xs text-muted-foreground">@{row.original.username}</p>
        </div>
      ),
    },
    { accessorKey: 'roleName', header: 'Role' },
    {
      accessorKey: 'saleCount',
      header: 'Sales Made',
      cell: ({ row }) => <span className="font-numeric">{row.original.saleCount}</span>,
    },
    {
      accessorKey: 'itemsSold',
      header: 'Units Sold',
      cell: ({ row }) => <span className="font-numeric">{row.original.itemsSold}</span>,
    },
    {
      accessorKey: 'totalRevenueMinor',
      header: 'Total Revenue Made',
      cell: ({ row }) => (
        <MoneyText
          minor={row.original.totalRevenueMinor}
          currency={currency}
          decimals={decimals}
          className="font-bold text-emerald-600 dark:text-emerald-400"
        />
      ),
    },
    {
      accessorKey: 'sharePercent',
      header: 'Share',
      cell: ({ row }) => (
        <StatusPill tone={row.original.sharePercent > 0 ? 'info' : 'neutral'}>
          {row.original.sharePercent}%
        </StatusPill>
      ),
    },
  ];

  const saleColumns: ColumnDef<RecentSaleRow, unknown>[] = [
    {
      accessorKey: 'invoiceNumber',
      header: 'Invoice #',
      cell: ({ row }) => (
        <span className="font-numeric font-medium">{row.original.invoiceNumber ?? '—'}</span>
      ),
    },
    {
      accessorKey: 'cashierName',
      header: 'Sold By',
      cell: ({ row }) => (
        <span>
          {row.original.cashierName}{' '}
          <span className="text-xs text-muted-foreground">(@{row.original.cashierUsername})</span>
        </span>
      ),
    },
    { accessorKey: 'customerName', header: 'Customer' },
    {
      accessorKey: 'totalMinor',
      header: 'Amount',
      cell: ({ row }) => (
        <MoneyText minor={row.original.totalMinor} currency={currency} decimals={decimals} />
      ),
    },
    {
      accessorKey: 'createdAt',
      header: 'Time',
      cell: ({ row }) => (
        <span className="font-numeric text-xs text-muted-foreground">
          {new Date(row.original.createdAt).toLocaleString()}
        </span>
      ),
    },
  ];

  const chartData = (report?.trend ?? []).map((t) => ({
    label: t.label,
    revenue: fromMinorUnits(t.revenueMinor, decimals),
  }));

  const activeTab = PERIOD_TABS.find((t) => t.key === period)!;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Revenue & Staff Performance</h1>
          <p className="text-sm text-muted-foreground">
            Track daily, weekly, monthly, and yearly revenue and total sales made by each staff user.
          </p>
        </div>

        {/* Period Switcher Tabs */}
        <div className="inline-flex rounded-xl border bg-card p-1 shadow-xs">
          {PERIOD_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setPeriod(tab.key)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                period === tab.key
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Period Summary Banner */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Calendar className="h-3.5 w-3.5 text-primary" />
        <span>
          Showing <strong className="text-foreground">{activeTab.label} ({activeTab.subtitle})</strong>
          {report ? ` · ${new Date(report.start).toLocaleDateString()} – ${new Date(report.end).toLocaleDateString()}` : ''}
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label={`${activeTab.label} Total Revenue`}
          value={
            report ? (
              <MoneyText minor={report.totalRevenueMinor} currency={currency} decimals={decimals} />
            ) : (
              '—'
            )
          }
          delta={`${report?.saleCount ?? 0} sales`}
          deltaTone="positive"
        />
        <KpiCard
          label="Transactions"
          value={report ? report.saleCount.toLocaleString() : '—'}
          delta={activeTab.subtitle}
          deltaTone="neutral"
        />
        <KpiCard
          label="Average Sale"
          value={
            report ? (
              <MoneyText minor={report.averageSaleMinor} currency={currency} decimals={decimals} />
            ) : (
              '—'
            )
          }
          delta="Per invoice"
          deltaTone="neutral"
        />
        <KpiCard
          label="Tax Collected"
          value={
            report ? (
              <MoneyText minor={report.totalTaxMinor} currency={currency} decimals={decimals} />
            ) : (
              '—'
            )
          }
          delta="Included in revenue"
          deltaTone="neutral"
        />
      </div>

      {/* Revenue Trend Chart */}
      <div className="rounded-xl border bg-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold">{activeTab.label} Revenue Trend</h2>
        </div>
        {chartData.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            No completed sales recorded in this period yet. Complete a sale in POS Register to see live charts.
          </p>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="label" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Bar dataKey="revenue" fill="var(--primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Total Revenue Made by Each User */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold">Total Revenue by Staff User</h2>
        <DataTable
          data={report?.byUser ?? []}
          columns={userColumns}
          loading={isLoading}
          searchPlaceholder="Filter staff by name or role..."
          exportFilename={`revenue-by-user-${period}.csv`}
        />
      </div>

      {/* Recent Invoices in Period */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold">Recent Sales in Period</h2>
        <DataTable
          data={report?.recentSales ?? []}
          columns={saleColumns}
          loading={isLoading}
          searchPlaceholder="Filter invoices by number, cashier, or customer..."
          exportFilename={`sales-${period}.csv`}
        />
      </div>
    </div>
  );
}
