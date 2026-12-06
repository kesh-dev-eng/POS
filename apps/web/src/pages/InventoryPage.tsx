import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { PERMISSIONS } from '@pos/shared';
import { DataTable, Dialog, MoneyText, StatusPill } from '@/components/ds';
import { Button } from '@/components/ui/button';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth.store';

interface InventoryRow {
  id: string;
  sku: string;
  name: string;
  categoryName: string;
  unitCode: string;
  costMinor: number;
  reorderLevel: number;
  stockQty: number;
}

interface LocationOption {
  id: string;
  code: string;
  name: string;
}

export function InventoryPage() {
  const queryClient = useQueryClient();
  const canAdjust = useAuthStore((s) => s.hasPermission(PERMISSIONS.INVENTORY_ADJUST));
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'out'>('all');
  const [adjustItem, setAdjustItem] = useState<InventoryRow | null>(null);
  const [locationId, setLocationId] = useState('');
  const [adjustDirection, setAdjustDirection] = useState<'add' | 'remove'>('add');
  const [adjustQty, setAdjustQty] = useState('1');
  const [reason, setReason] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['inventory-list'],
    queryFn: () => apiFetch<{ items: InventoryRow[]; total: number }>('/products?pageSize=100'),
  });

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => apiFetch<LocationOption[]>('/locations'),
  });

  const openAdjust = (item: InventoryRow) => {
    setAdjustItem(item);
    setLocationId(locations[0]?.id ?? '');
    setAdjustDirection('add');
    setAdjustQty('1');
    setReason('');
  };

  const signedDelta =
    adjustDirection === 'add' ? Math.abs(Number(adjustQty) || 0) : -Math.abs(Number(adjustQty) || 0);

  const adjustMutation = useMutation({
    mutationFn: () =>
      apiFetch('/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          productId: adjustItem!.id,
          locationId,
          quantityDelta: signedDelta,
          reason: reason.trim(),
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-list'] });
      queryClient.invalidateQueries({ queryKey: ['products-catalog'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('Stock adjustment posted to ledger and audit log');
      setAdjustItem(null);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Stock adjustment failed');
    },
  });

  const filtered = (data?.items ?? []).filter((item) => {
    if (filterMode === 'out') return item.stockQty <= 0;
    if (filterMode === 'low') return item.stockQty > 0 && item.stockQty <= item.reorderLevel;
    return true;
  });

  const columns: ColumnDef<InventoryRow, unknown>[] = [
    {
      accessorKey: 'sku',
      header: 'SKU',
      cell: ({ row }) => <span className="font-numeric text-xs font-medium">{row.original.sku}</span>,
    },
    { accessorKey: 'name', header: 'Item' },
    { accessorKey: 'categoryName', header: 'Category' },
    {
      accessorKey: 'stockQty',
      header: 'On Hand',
      cell: ({ row }) => (
        <span className="font-numeric font-semibold">
          {row.original.stockQty} {row.original.unitCode}
        </span>
      ),
    },
    {
      accessorKey: 'reorderLevel',
      header: 'Reorder Pt',
      cell: ({ row }) => (
        <span className="font-numeric text-xs text-muted-foreground">
          {row.original.reorderLevel} {row.original.unitCode}
        </span>
      ),
    },
    {
      id: 'valuation',
      header: 'Stock Value',
      cell: ({ row }) => (
        <MoneyText minor={Math.round(row.original.stockQty * row.original.costMinor)} />
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const { stockQty, reorderLevel } = row.original;
        if (stockQty <= 0) return <StatusPill tone="danger" dot>Out of Stock</StatusPill>;
        if (stockQty <= reorderLevel) return <StatusPill tone="warning" dot>Reorder</StatusPill>;
        return <StatusPill tone="success" dot>Healthy</StatusPill>;
      },
    },
    ...(canAdjust
      ? [
          {
            id: 'actions',
            header: '',
            cell: ({ row }) => (
              <Button variant="ghost" size="sm" onClick={() => openAdjust(row.original)}>
                <SlidersHorizontal className="mr-1 h-3.5 w-3.5" />
                Adjust
              </Button>
            ),
          } satisfies ColumnDef<InventoryRow, unknown>,
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventory & Stock</h1>
          <p className="text-sm text-muted-foreground">
            Ledger-backed stock balances, reorder alerts, and authorized stock adjustments.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={filterMode === 'all' ? 'default' : 'outline'}
            onClick={() => setFilterMode('all')}
          >
            All Items
          </Button>
          <Button
            size="sm"
            variant={filterMode === 'low' ? 'default' : 'outline'}
            onClick={() => setFilterMode('low')}
          >
            Low Stock
          </Button>
          <Button
            size="sm"
            variant={filterMode === 'out' ? 'default' : 'outline'}
            onClick={() => setFilterMode('out')}
          >
            Out of Stock
          </Button>
        </div>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Filter inventory by SKU, name, or category..."
        exportFilename="inventory-stock.csv"
      />

      <Dialog
        open={Boolean(adjustItem)}
        onClose={() => setAdjustItem(null)}
        title={`Adjust Stock · ${adjustItem?.sku ?? ''}`}
        description={adjustItem?.name}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            adjustMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium">Location</label>
            <select
              required
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              className="h-10 w-full rounded-md border bg-background px-2.5 text-sm"
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} ({loc.code})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={adjustDirection === 'add' ? 'default' : 'outline'}
              onClick={() => setAdjustDirection('add')}
            >
              + Add Stock (Received)
            </Button>
            <Button
              type="button"
              variant={adjustDirection === 'remove' ? 'destructive' : 'outline'}
              onClick={() => setAdjustDirection('remove')}
            >
              - Remove (Damaged / Lost)
            </Button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">
              How many {adjustItem?.unitCode ?? 'units'}?
            </label>
            <input
              required
              type="number"
              step="0.01"
              min="0.01"
              value={adjustQty}
              onChange={(e) => setAdjustQty(e.target.value)}
              className="font-numeric h-11 w-full rounded-md border bg-background px-3 text-base font-semibold"
            />
          </div>

          {adjustItem && (
            <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2 text-xs">
              <span className="text-muted-foreground">Stock Preview:</span>
              <span className="font-numeric font-semibold">
                {adjustItem.stockQty} → {Math.max(0, adjustItem.stockQty + signedDelta)}{' '}
                {adjustItem.unitCode}
              </span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium">Reason *</label>
            <input
              required
              placeholder="e.g. Cycle count correction, damaged item"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAdjustItem(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={adjustMutation.isPending}>
              {adjustMutation.isPending ? 'Posting...' : 'Post Adjustment'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
