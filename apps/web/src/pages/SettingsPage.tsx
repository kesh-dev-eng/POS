import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  PERMISSIONS,
  storeSettingsSchema,
  type StoreSettingsDto,
  type StoreSettingsInput,
} from '@pos/shared';
import { Skeleton } from '@/components/ds';
import { Button } from '@/components/ui/button';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth.store';

export function SettingsPage() {
  const queryClient = useQueryClient();
  const canEdit = useAuthStore((s) => s.hasPermission(PERMISSIONS.SETTINGS_MANAGE));

  const { data, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch<StoreSettingsDto>('/settings'),
  });

  const form = useForm({
    resolver: zodResolver(storeSettingsSchema),
  });

  useEffect(() => {
    if (data) {
      form.reset({
        storeName: data.storeName,
        storeAddress: data.storeAddress,
        storePhone: data.storePhone,
        storeTaxNumber: data.storeTaxNumber,
        currency: data.currency,
        currencyDecimals: data.currencyDecimals,
        timezone: data.timezone,
        taxInclusive: data.taxInclusive,
        defaultTaxRatePercent: data.defaultTaxRatePercent,
        cashierMaxDiscountPercent: data.cashierMaxDiscountPercent,
        receiptHeader: data.receiptHeader,
        receiptFooter: data.receiptFooter,
        roundingMode: data.roundingMode,
      });
    }
  }, [data, form]);

  const mutation = useMutation({
    mutationFn: (values: StoreSettingsInput) =>
      apiFetch<StoreSettingsDto>('/settings', {
        method: 'PUT',
        body: JSON.stringify(values),
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['settings'], updated);
      toast.success('Store settings saved and logged to audit trail.');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save settings');
    },
  });

  if (isLoading) {
    return (
      <div className="max-w-3xl space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Store Settings</h1>
        <p className="text-sm text-muted-foreground">
          Configure store details, tax behavior, rounding, and receipt text.
        </p>
      </div>

      <form
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        className="space-y-6"
      >
        <section className="rounded-xl border bg-card p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Store Profile
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium">Store Name</label>
              <input
                {...form.register('storeName')}
                disabled={!canEdit}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Phone</label>
              <input
                {...form.register('storePhone')}
                disabled={!canEdit}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Tax / VAT Number</label>
              <input
                {...form.register('storeTaxNumber')}
                disabled={!canEdit}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Timezone</label>
              <input
                {...form.register('timezone')}
                disabled={!canEdit}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Store Address</label>
            <input
              {...form.register('storeAddress')}
              disabled={!canEdit}
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            />
          </div>
        </section>

        <section className="rounded-xl border bg-card p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Tax, Currency & Discount Limits
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium">Currency (3-letter)</label>
              <input
                {...form.register('currency')}
                disabled={!canEdit}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm uppercase"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Default Tax Rate (%)</label>
              <input
                type="number"
                step="0.01"
                {...form.register('defaultTaxRatePercent', { valueAsNumber: true })}
                disabled={!canEdit}
                className="font-numeric h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Cashier Max Discount (%)</label>
              <input
                type="number"
                step="0.01"
                {...form.register('cashierMaxDiscountPercent', { valueAsNumber: true })}
                disabled={!canEdit}
                className="font-numeric h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
            <div className="flex items-center gap-2.5 pt-7">
              <input
                id="taxInclusive"
                type="checkbox"
                {...form.register('taxInclusive')}
                disabled={!canEdit}
                className="h-4 w-4"
              />
              <label htmlFor="taxInclusive" className="text-sm font-medium">
                Prices include tax (Tax Inclusive)
              </label>
            </div>
          </div>
        </section>

        <section className="rounded-xl border bg-card p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Receipt Template
          </h2>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Receipt Header</label>
            <textarea
              rows={2}
              {...form.register('receiptHeader')}
              disabled={!canEdit}
              className="w-full rounded-md border bg-background p-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Receipt Footer</label>
            <textarea
              rows={2}
              {...form.register('receiptFooter')}
              disabled={!canEdit}
              className="w-full rounded-md border bg-background p-3 text-sm"
            />
          </div>
        </section>

        {canEdit && (
          <div className="flex justify-end">
            <Button type="submit" size="lg" disabled={mutation.isPending}>
              {mutation.isPending ? 'Saving...' : 'Save Store Settings'}
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
