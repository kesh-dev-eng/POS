import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Database,
  Keyboard,
  Moon,
  Search,
  Server,
  Sun,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { calculateLineTotals, type StoreSettingsDto } from '@pos/shared';
import {
  BarcodeInput,
  KpiCard,
  MoneyText,
  ProductRow,
  QtyInput,
  StatusPill,
  type ProductCardData,
} from '@/components/ds';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth.store';

interface ScannedProduct extends ProductCardData {
  barcode: string | null;
  categoryName: string;
  allowFractional: boolean;
  retailPriceMinor: number;
  taxRatePercent: number;
}

interface DashboardSummary {
  productCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalValuationMinor: number;
}

const SHORTCUTS = [
  { key: 'F2', label: 'Focus barcode / product search bar' },
  { key: 'F6', label: 'Hold current customer basket' },
  { key: 'F8', label: 'Open payment dialog & finish sale' },
  { key: 'Ctrl + K', label: 'Quick jump to any POS screen' },
  { key: 'Enter', label: 'Add scanned barcode or SKU to basket' },
];

export function UiKitPage() {
  const { theme, toggleTheme, serverOnline } = useAuthStore();
  const [checkedProduct, setCheckedProduct] = useState<ScannedProduct | null>(null);
  const [checkQty, setCheckQty] = useState(1);

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch<StoreSettingsDto>('/settings'),
  });

  const { data: summary } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiFetch<DashboardSummary>('/dashboard/summary'),
  });

  const { data: health } = useQuery({
    queryKey: ['health-check'],
    queryFn: () => apiFetch<{ status: string; db: string; timestamp: string }>('/health'),
  });

  const currency = settings?.currency ?? 'LKR';
  const decimals = settings?.currencyDecimals ?? 2;

  const handlePriceCheck = async (code: string) => {
    try {
      const product = await apiFetch<ScannedProduct>(
        `/products/scan?code=${encodeURIComponent(code.trim())}`
      );
      setCheckedProduct({ ...product, priceMinor: product.retailPriceMinor });
      setCheckQty(1);
      toast.success(`Found: ${product.name}`);
    } catch {
      setCheckedProduct(null);
      toast.warning(`No product found for "${code}"`);
    }
  };

  const linePreview = checkedProduct
    ? calculateLineTotals({
        quantity: checkQty,
        unitPriceMinor: checkedProduct.retailPriceMinor,
        taxRatePercent: checkedProduct.taxRatePercent,
        taxInclusive: settings?.taxInclusive ?? false,
      })
    : null;

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Terminal &amp; Store Tools</h1>
          <p className="text-sm text-muted-foreground">
            Live system health, instant barcode price checker, and cashier keyboard shortcuts.
          </p>
        </div>
        <Button variant="outline" onClick={toggleTheme}>
          {theme === 'light' ? <Moon className="mr-2 h-4 w-4" /> : <Sun className="mr-2 h-4 w-4" />}
          Switch to {theme === 'light' ? 'Dark' : 'Light'} Mode
        </Button>
      </div>

      {/* Live System Health */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold">Live System Status</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border bg-card p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>POS Server</span>
              <Server className="h-4 w-4 text-primary" />
            </div>
            <StatusPill tone={serverOnline ? 'success' : 'danger'} dot>
              {serverOnline ? 'Online (LAN Ready)' : 'Offline'}
            </StatusPill>
          </div>

          <div className="rounded-xl border bg-card p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>XAMPP Database</span>
              <Database className="h-4 w-4 text-primary" />
            </div>
            <StatusPill tone={health?.db === 'connected' ? 'success' : 'warning'} dot>
              {health?.db === 'connected' ? 'MySQL Connected' : 'Checking...'}
            </StatusPill>
          </div>

          <KpiCard
            label="Active Store Catalog"
            value={summary ? `${summary.productCount.toLocaleString()} SKUs` : '—'}
            delta={summary ? `${summary.lowStockCount} low stock` : ''}
            deltaTone={summary && summary.lowStockCount > 0 ? 'negative' : 'positive'}
          />

          <KpiCard
            label="Tax & Currency"
            value={settings ? `${settings.currency} · ${settings.defaultTaxRatePercent}%` : '—'}
            delta={settings?.taxInclusive ? 'Tax Inclusive' : 'Tax Exclusive'}
            deltaTone="neutral"
          />
        </div>
      </section>

      {/* Live Barcode Price & Stock Checker */}
      <section className="rounded-xl border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-primary" />
          <div>
            <h2 className="text-base font-semibold">Instant Price &amp; Stock Checker</h2>
            <p className="text-xs text-muted-foreground">
              Scan any barcode or type a SKU (e.g. <span className="font-numeric">8901001000011</span> or{' '}
              <span className="font-numeric">8902000000350</span>) to check live price and stock without starting a sale.
            </p>
          </div>
        </div>

        <BarcodeInput
          onScan={handlePriceCheck}
          placeholder="Scan barcode or type SKU and press Enter..."
        />

        {checkedProduct && linePreview && (
          <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
            <ProductRow product={checkedProduct} currency={currency} />

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t">
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-muted-foreground">
                  Calculate quantity ({checkedProduct.unitCode}):
                </span>
                <QtyInput
                  value={checkQty}
                  allowFractional={checkedProduct.allowFractional}
                  min={checkedProduct.allowFractional ? 0.01 : 1}
                  onChange={setCheckQty}
                />
              </div>

              <div className="text-right">
                <p className="text-xs text-muted-foreground">
                  Total (incl. {checkedProduct.taxRatePercent}% tax)
                </p>
                <MoneyText
                  minor={linePreview.totalMinor}
                  currency={currency}
                  decimals={decimals}
                  className="text-xl font-bold text-primary"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Cashier Keyboard Shortcuts */}
      <section className="rounded-xl border bg-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Keyboard className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold">Cashier Keyboard Shortcuts</h2>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {SHORTCUTS.map((s) => (
            <div
              key={s.key}
              className="flex items-center justify-between rounded-lg border bg-muted/20 px-3.5 py-2.5 text-sm"
            >
              <span className="text-muted-foreground">{s.label}</span>
              <kbd className="rounded border bg-background px-2 py-0.5 font-numeric text-xs font-semibold">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>
      </section>

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Wrench className="h-3.5 w-3.5" />
        <span>ATLAS POS Terminal Diagnostics · Local-First Mode</span>
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
      </div>
    </div>
  );
}
