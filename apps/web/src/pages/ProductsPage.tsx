import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { FolderPlus, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { fromMinorUnits, PERMISSIONS, toMinorUnits } from '@pos/shared';
import { DataTable, Dialog, Drawer, MoneyText, StatusPill } from '@/components/ds';
import { Button } from '@/components/ui/button';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth.store';

interface ProductRowItem {
  id: string;
  sku: string;
  name: string;
  barcode: string | null;
  categoryId: string | null;
  categoryName: string;
  brandId: string | null;
  brandName: string;
  baseUnitId: string;
  unitCode: string;
  costMinor: number;
  retailPriceMinor: number;
  taxRatePercent: number;
  reorderLevel: number;
  isActive: boolean;
  stockQty: number;
}

interface LookupOption {
  id: string;
  name: string;
  code?: string;
}

export function ProductsPage() {
  const queryClient = useQueryClient();
  const canWrite = useAuthStore((s) => s.hasPermission(PERMISSIONS.PRODUCTS_WRITE));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRowItem | null>(null);

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [baseUnitId, setBaseUnitId] = useState('');
  const [costMajor, setCostMajor] = useState('0');
  const [priceMajor, setPriceMajor] = useState('0');
  const [taxRatePercent, setTaxRatePercent] = useState('10');
  const [reorderLevel, setReorderLevel] = useState('5');
  const [initialStock, setInitialStock] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [lookupModal, setLookupModal] = useState<'category' | 'brand' | null>(null);
  const [lookupName, setLookupName] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['products-catalog'],
    queryFn: () => apiFetch<{ items: ProductRowItem[]; total: number }>('/products?pageSize=100'),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<LookupOption[]>('/categories'),
  });

  const { data: brands = [] } = useQuery({
    queryKey: ['brands'],
    queryFn: () => apiFetch<LookupOption[]>('/brands'),
  });

  const { data: units = [] } = useQuery({
    queryKey: ['units'],
    queryFn: () => apiFetch<LookupOption[]>('/units'),
  });

  const openCreate = () => {
    setEditing(null);
    setSku('');
    setName('');
    setBarcode('');
    setCategoryId(categories[0]?.id ?? '');
    setBrandId(brands[0]?.id ?? '');
    setBaseUnitId(units[0]?.id ?? '');
    setCostMajor('0.00');
    setPriceMajor('0.00');
    setTaxRatePercent('10');
    setReorderLevel('5');
    setInitialStock('0');
    setIsActive(true);
    setDrawerOpen(true);
  };

  const openEdit = (item: ProductRowItem) => {
    setEditing(item);
    setSku(item.sku);
    setName(item.name);
    setBarcode(item.barcode ?? '');
    setCategoryId(item.categoryId ?? '');
    setBrandId(item.brandId ?? '');
    setBaseUnitId(item.baseUnitId);
    setCostMajor(fromMinorUnits(item.costMinor).toFixed(2));
    setPriceMajor(fromMinorUnits(item.retailPriceMinor).toFixed(2));
    setTaxRatePercent(String(item.taxRatePercent));
    setReorderLevel(String(item.reorderLevel));
    setInitialStock('0');
    setIsActive(item.isActive);
    setDrawerOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        sku: sku.trim(),
        name: name.trim(),
        barcode: barcode.trim(),
        categoryId: categoryId || null,
        brandId: brandId || null,
        baseUnitId,
        costMinor: toMinorUnits(Number(costMajor) || 0),
        retailPriceMinor: toMinorUnits(Number(priceMajor) || 0),
        taxRatePercent: Number(taxRatePercent) || 0,
        reorderLevel: Number(reorderLevel) || 0,
        initialStock: editing ? 0 : Number(initialStock) || 0,
        isActive,
      };
      if (editing) {
        return apiFetch(`/products/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch('/products', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products-catalog'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success(editing ? 'Product updated and logged' : 'Product created and logged');
      setDrawerOpen(false);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save product');
    },
  });

  const createLookupMutation = useMutation({
    mutationFn: async () => {
      const endpoint = lookupModal === 'brand' ? '/brands' : '/categories';
      return apiFetch<LookupOption>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ name: lookupName.trim() }),
      });
    },
    onSuccess: (created) => {
      if (lookupModal === 'brand') {
        queryClient.invalidateQueries({ queryKey: ['brands'] });
        setBrandId(created.id);
        toast.success(`Brand "${created.name}" created`);
      } else {
        queryClient.invalidateQueries({ queryKey: ['categories'] });
        setCategoryId(created.id);
        toast.success(`Category "${created.name}" created`);
      }
      setLookupName('');
      setLookupModal(null);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create item');
    },
  });

  const columns: ColumnDef<ProductRowItem, unknown>[] = [
    {
      accessorKey: 'sku',
      header: 'SKU',
      cell: ({ row }) => <span className="font-numeric text-xs font-medium">{row.original.sku}</span>,
    },
    {
      accessorKey: 'name',
      header: 'Product Name',
      cell: ({ row }) => (
        <div>
          <p className="font-medium">{row.original.name}</p>
          {row.original.barcode && (
            <p className="font-numeric text-[11px] text-muted-foreground">{row.original.barcode}</p>
          )}
        </div>
      ),
    },
    { accessorKey: 'categoryName', header: 'Category' },
    { accessorKey: 'brandName', header: 'Brand' },
    {
      accessorKey: 'costMinor',
      header: 'Cost',
      cell: ({ row }) => <MoneyText minor={row.original.costMinor} className="text-muted-foreground" />,
    },
    {
      accessorKey: 'retailPriceMinor',
      header: 'Retail Price',
      cell: ({ row }) => <MoneyText minor={row.original.retailPriceMinor} className="font-semibold" />,
    },
    {
      accessorKey: 'stockQty',
      header: 'Stock',
      cell: ({ row }) => {
        const { stockQty, reorderLevel, unitCode } = row.original;
        const tone = stockQty <= 0 ? 'danger' : stockQty <= reorderLevel ? 'warning' : 'success';
        return (
          <StatusPill tone={tone}>
            {stockQty} {unitCode}
          </StatusPill>
        );
      },
    },
    ...(canWrite
      ? [
          {
            id: 'actions',
            header: '',
            cell: ({ row }) => (
              <Button variant="ghost" size="sm" onClick={() => openEdit(row.original)}>
                <Pencil className="mr-1 h-3.5 w-3.5" />
                Edit
              </Button>
            ),
          } satisfies ColumnDef<ProductRowItem, unknown>,
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Products & Pricing</h1>
          <p className="text-sm text-muted-foreground">
            Create and modify hardware SKUs, barcodes, costs, and retail prices.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data && <StatusPill tone="info">{data.total.toLocaleString()} SKUs</StatusPill>}
          {canWrite && (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setLookupName('');
                  setLookupModal('category');
                }}
              >
                <FolderPlus className="mr-1.5 h-4 w-4" />
                Add Category
              </Button>
              <Button onClick={openCreate}>
                <Plus className="mr-1.5 h-4 w-4" />
                Add Product
              </Button>
            </>
          )}
        </div>
      </div>

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Search by SKU, barcode, name, category, or brand..."
        exportFilename="hardware-products.csv"
      />

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? `Edit Product · ${editing.sku}` : 'Add New Product'}
        description="All changes are recorded in the audit trail with your user ID."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">SKU *</label>
              <input
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="font-numeric h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Primary Barcode</label>
              <input
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                className="font-numeric h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Product Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium">Category</label>
                <button
                  type="button"
                  onClick={() => {
                    setLookupName('');
                    setLookupModal('category');
                  }}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  + New
                </button>
              </div>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-10 w-full rounded-md border bg-background px-2.5 text-sm"
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium">Brand</label>
                <button
                  type="button"
                  onClick={() => {
                    setLookupName('');
                    setLookupModal('brand');
                  }}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  + New
                </button>
              </div>
              <select
                value={brandId}
                onChange={(e) => setBrandId(e.target.value)}
                className="h-10 w-full rounded-md border bg-background px-2.5 text-sm"
              >
                <option value="">Generic</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Base Unit *</label>
              <select
                required
                value={baseUnitId}
                onChange={(e) => setBaseUnitId(e.target.value)}
                className="h-10 w-full rounded-md border bg-background px-2.5 text-sm"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} ({u.name})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Tax Rate (%)</label>
              <input
                type="number"
                step="0.01"
                value={taxRatePercent}
                onChange={(e) => setTaxRatePercent(e.target.value)}
                className="font-numeric h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Cost Price (You Pay)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={costMajor}
                onChange={(e) => setCostMajor(e.target.value)}
                className="font-numeric h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Selling Price (Customer Pays) *</label>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={priceMajor}
                onChange={(e) => setPriceMajor(e.target.value)}
                className="font-numeric h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
          </div>

          {(() => {
            const c = Number(costMajor) || 0;
            const p = Number(priceMajor) || 0;
            const profit = p - c;
            const margin = p > 0 ? ((profit / p) * 100).toFixed(1) : '0.0';
            return (
              <div
                className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between ${
                  profit < 0
                    ? 'border-destructive/40 bg-destructive/10 text-destructive'
                    : 'bg-muted/50 text-muted-foreground'
                }`}
              >
                <span>Estimated Profit per Unit:</span>
                <span className="font-numeric font-semibold text-foreground">
                  Rs. {profit.toFixed(2)} ({margin}% margin)
                </span>
              </div>
            );
          })()}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Reorder Level</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="font-numeric h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
            {!editing && (
              <div>
                <label className="mb-1 block text-xs font-medium">Opening Stock</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={initialStock}
                  onChange={(e) => setInitialStock(e.target.value)}
                  className="font-numeric h-10 w-full rounded-md border bg-background px-3 text-sm"
                />
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4"
            />
            Product is active for sale
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
            </Button>
          </div>
        </form>
      </Drawer>

      <Dialog
        open={Boolean(lookupModal)}
        onClose={() => setLookupModal(null)}
        title={lookupModal === 'brand' ? 'Add New Brand' : 'Add New Category'}
        description={
          lookupModal === 'brand'
            ? 'Create a product brand for your store catalog.'
            : 'Create a product category (e.g. Plumbing, Electrical, Sand & Gravel).'
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createLookupMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium">
              {lookupModal === 'brand' ? 'Brand Name *' : 'Category Name *'}
            </label>
            <input
              required
              autoFocus
              value={lookupName}
              onChange={(e) => setLookupName(e.target.value)}
              placeholder={lookupModal === 'brand' ? 'e.g. DeWalt' : 'e.g. Plumbing'}
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLookupModal(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createLookupMutation.isPending}>
              {createLookupMutation.isPending ? 'Saving...' : 'Create'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
