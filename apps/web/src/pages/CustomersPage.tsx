import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { fromMinorUnits, PERMISSIONS, toMinorUnits } from '@pos/shared';
import { DataTable, Drawer, MoneyText, StatusPill } from '@/components/ds';
import { Button } from '@/components/ui/button';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth.store';

interface CustomerRow {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  taxNumber: string | null;
  customerGroupId: string | null;
  groupName: string;
  priceTierName: string;
  creditLimitMinor: number;
  balanceMinor: number;
  loyaltyPoints: number;
  paymentTermsDays: number;
}

interface CustomerGroupOption {
  id: string;
  name: string;
}

export function CustomersPage() {
  const queryClient = useQueryClient();
  const canWrite = useAuthStore((s) => s.hasPermission(PERMISSIONS.CUSTOMERS_WRITE));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRow | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [customerGroupId, setCustomerGroupId] = useState('');
  const [creditLimitMajor, setCreditLimitMajor] = useState('0');
  const [paymentTermsDays, setPaymentTermsDays] = useState('0');

  const { data = [], isLoading } = useQuery({
    queryKey: ['customers'],
    queryFn: () => apiFetch<CustomerRow[]>('/customers'),
  });

  const { data: groups = [] } = useQuery({
    queryKey: ['customer-groups'],
    queryFn: () => apiFetch<CustomerGroupOption[]>('/customer-groups'),
  });

  const openCreate = () => {
    setEditing(null);
    setCode(`CUST-${String(data.length + 1).padStart(3, '0')}`);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setTaxNumber('');
    setCustomerGroupId('');
    setCreditLimitMajor('0.00');
    setPaymentTermsDays('0');
    setDrawerOpen(true);
  };

  const openEdit = (c: CustomerRow) => {
    setEditing(c);
    setCode(c.code);
    setName(c.name);
    setPhone(c.phone ?? '');
    setEmail(c.email ?? '');
    setAddress(c.address ?? '');
    setTaxNumber(c.taxNumber ?? '');
    setCustomerGroupId(c.customerGroupId ?? '');
    setCreditLimitMajor(fromMinorUnits(c.creditLimitMinor).toFixed(2));
    setPaymentTermsDays(String(c.paymentTermsDays));
    setDrawerOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        code: code.trim(),
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        taxNumber: taxNumber.trim(),
        customerGroupId: customerGroupId || null,
        creditLimitMinor: toMinorUnits(Number(creditLimitMajor) || 0),
        paymentTermsDays: Number(paymentTermsDays) || 0,
      };
      if (editing) {
        return apiFetch(`/customers/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch('/customers', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success(editing ? 'Customer updated and logged' : 'Customer created and logged');
      setDrawerOpen(false);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save customer');
    },
  });

  const columns: ColumnDef<CustomerRow, unknown>[] = [
    {
      accessorKey: 'code',
      header: 'Account #',
      cell: ({ row }) => <span className="font-numeric text-xs font-medium">{row.original.code}</span>,
    },
    {
      accessorKey: 'name',
      header: 'Customer / Contractor',
      cell: ({ row }) => (
        <div>
          <p className="font-medium">{row.original.name}</p>
          {row.original.phone && (
            <p className="font-numeric text-[11px] text-muted-foreground">{row.original.phone}</p>
          )}
        </div>
      ),
    },
    { accessorKey: 'groupName', header: 'Group' },
    {
      accessorKey: 'priceTierName',
      header: 'Price Tier',
      cell: ({ row }) => <StatusPill tone="info">{row.original.priceTierName}</StatusPill>,
    },
    {
      accessorKey: 'creditLimitMinor',
      header: 'Credit Limit',
      cell: ({ row }) => <MoneyText minor={row.original.creditLimitMinor} />,
    },
    {
      accessorKey: 'balanceMinor',
      header: 'Balance Due',
      cell: ({ row }) => (
        <MoneyText
          minor={row.original.balanceMinor}
          className={row.original.balanceMinor > 0 ? 'text-amber-600 font-semibold' : ''}
        />
      ),
    },
    {
      accessorKey: 'loyaltyPoints',
      header: 'Points',
      cell: ({ row }) => <span className="font-numeric">{row.original.loyaltyPoints}</span>,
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
          } satisfies ColumnDef<CustomerRow, unknown>,
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customers & Credit</h1>
          <p className="text-sm text-muted-foreground">
            Create and manage retail customers, contractor charge accounts, and credit limits.
          </p>
        </div>
        {canWrite && (
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Customer
          </Button>
        )}
      </div>

      <DataTable
        data={data}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Search customers by name, code, or phone..."
        exportFilename="pos-customers.csv"
      />

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? `Edit Customer · ${editing.code}` : 'Add New Customer'}
        description="Tracked in the audit log under your staff account."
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
              <label className="mb-1 block text-xs font-medium">Account Code *</label>
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="font-numeric h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Customer Group</label>
              <select
                value={customerGroupId}
                onChange={(e) => setCustomerGroupId(e.target.value)}
                className="h-10 w-full rounded-md border bg-background px-2.5 text-sm"
              >
                <option value="">Retail (Default)</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Customer / Company Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Address</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Credit Limit</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={creditLimitMajor}
                onChange={(e) => setCreditLimitMajor(e.target.value)}
                className="font-numeric h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Payment Terms (Days)</label>
              <input
                type="number"
                min="0"
                value={paymentTermsDays}
                onChange={(e) => setPaymentTermsDays(e.target.value)}
                className="font-numeric h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Tax / VAT Number</label>
            <input
              value={taxNumber}
              onChange={(e) => setTaxNumber(e.target.value)}
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : editing ? 'Save Changes' : 'Create Customer'}
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
