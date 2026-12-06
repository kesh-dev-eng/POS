import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable, StatusPill } from '@/components/ds';
import { apiFetch } from '@/lib/api';

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  createdAt: string;
  user: { username: string; fullName: string } | null;
}

const columns: ColumnDef<AuditRow, unknown>[] = [
  {
    accessorKey: 'createdAt',
    header: 'Timestamp',
    cell: ({ row }) => (
      <span className="font-numeric text-xs text-muted-foreground">
        {new Date(row.original.createdAt).toLocaleString()}
      </span>
    ),
  },
  {
    id: 'user',
    header: 'User',
    cell: ({ row }) => row.original.user?.username ?? 'System',
  },
  {
    accessorKey: 'action',
    header: 'Action',
    cell: ({ row }) => {
      const action = row.original.action;
      const tone = action.includes('FAILED')
        ? 'danger'
        : action.includes('UPDATED')
          ? 'warning'
          : 'info';
      return <StatusPill tone={tone}>{action}</StatusPill>;
    },
  },
  { accessorKey: 'entityType', header: 'Entity' },
  {
    accessorKey: 'ipAddress',
    header: 'IP Address',
    cell: ({ row }) => (
      <span className="font-numeric text-xs text-muted-foreground">
        {row.original.ipAddress ?? '—'}
      </span>
    ),
  },
];

export function AuditLogsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => apiFetch<{ items: AuditRow[]; total: number }>('/audit-logs?pageSize=50'),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Audit Logs</h1>
        <p className="text-sm text-muted-foreground">
          Security, settings, and sensitive operational events.
        </p>
      </div>

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Filter audit events..."
        exportFilename="pos-audit-logs.csv"
      />
    </div>
  );
}
