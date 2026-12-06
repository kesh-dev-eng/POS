import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  PauseCircle,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { calculateLineTotals, toMinorUnits, type StoreSettingsDto } from '@pos/shared';
import {
  BarcodeInput,
  Dialog,
  MoneyText,
  NumPad,
  ProductTile,
  QtyInput,
  type ProductCardData,
} from '@/components/ds';
import { Button } from '@/components/ui/button';
import { ApiError, apiFetch } from '@/lib/api';
import { printThermalReceipt, type ReceiptData } from '@/lib/receipt';
import { useAuthStore } from '@/stores/auth.store';

interface ApiProduct extends ProductCardData {
  barcode: string | null;
  categoryId: string | null;
  categoryName: string;
  allowFractional: boolean;
  retailPriceMinor: number;
  taxRatePercent: number;
}

interface CategoryItem {
  id: string;
  name: string;
}

interface CustomerOption {
  id: string;
  code: string;
  name: string;
}

interface CartLine {
  product: ApiProduct;
  quantity: number;
}

export function RegisterPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [billType, setBillType] = useState<'CASH' | 'CARD' | 'CUSTOMER_ACCOUNT'>('CASH');
  const [autoPrint, setAutoPrint] = useState(true);
  const [showCatalog, setShowCatalog] = useState(true);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [tenderStr, setTenderStr] = useState('');
  const [lastSaleChange, setLastSaleChange] = useState<{
    invoiceNumber: string;
    totalMinor: number;
    changeMinor: number;
    receipt: ReceiptData;
  } | null>(null);
  const [todayLabel] = useState(() => new Date().toLocaleDateString());
  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null);

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch<StoreSettingsDto>('/settings'),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<CategoryItem[]>('/categories'),
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: () => apiFetch<CustomerOption[]>('/customers'),
  });

  const { data: productPage } = useQuery({
    queryKey: ['register-products', search, selectedCategory],
    queryFn: () => {
      const params = new URLSearchParams({ pageSize: '24' });
      if (search.trim()) params.set('q', search.trim());
      if (selectedCategory) params.set('categoryId', selectedCategory);
      return apiFetch<{ items: ApiProduct[]; total: number }>(`/products?${params.toString()}`);
    },
  });

  const currency = settings?.currency ?? 'LKR';
  const decimals = settings?.currencyDecimals ?? 2;
  const taxInclusive = settings?.taxInclusive ?? false;

  const products = useMemo<ApiProduct[]>(
    () =>
      (productPage?.items ?? []).map((p) => ({
        ...p,
        priceMinor: p.retailPriceMinor,
      })),
    [productPage]
  );

  const addToCart = (product: ApiProduct) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        return prev.map((l) =>
          l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleScan = async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;

    const localMatch = products.find(
      (p) =>
        p.barcode?.toLowerCase() === trimmed.toLowerCase() ||
        p.sku.toLowerCase() === trimmed.toLowerCase()
    );
    if (localMatch) {
      addToCart(localMatch);
      toast.success(`Added: ${localMatch.name}`);
      return;
    }

    try {
      const scanned = await apiFetch<ApiProduct>(
        `/products/scan?code=${encodeURIComponent(trimmed)}`
      );
      addToCart({ ...scanned, priceMinor: scanned.retailPriceMinor });
      toast.success(`Added: ${scanned.name}`);
    } catch {
      setUnknownBarcode(trimmed);
    }
  };

  const totals = useMemo(() => {
    let subtotalMinor = 0;
    let taxMinor = 0;
    let totalMinor = 0;

    for (const line of cart) {
      const calc = calculateLineTotals({
        quantity: line.quantity,
        unitPriceMinor: line.product.retailPriceMinor,
        taxRatePercent: line.product.taxRatePercent,
        taxInclusive,
      });
      subtotalMinor += calc.netMinor;
      taxMinor += calc.taxMinor;
      totalMinor += calc.totalMinor;
    }

    return { subtotalMinor, taxMinor, totalMinor };
  }, [cart, taxInclusive]);

  const effectiveTenderStr = tenderStr === '' && cart.length > 0
    ? (totals.totalMinor / 10 ** decimals).toFixed(decimals)
    : tenderStr;

  const tenderMinor = toMinorUnits(Number(effectiveTenderStr) || 0, decimals);
  const changeMinor = Math.max(0, tenderMinor - totals.totalMinor);

  const saleMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ sale: { invoiceNumber: string; totalMinor: number }; changeMinor: number }>(
        '/sales',
        {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey: crypto.randomUUID(),
            customerId: selectedCustomerId || null,
            paymentMethod: billType,
            tenderedMinor: tenderMinor,
            items: cart.map((l) => ({
              productId: l.product.id,
              quantity: l.quantity,
            })),
          }),
        }
      ),
    onSuccess: (res) => {
      const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);
      const receipt: ReceiptData = {
        storeName: settings?.storeName ?? 'ATLAS POS',
        storeAddress: settings?.storeAddress,
        storePhone: settings?.storePhone,
        storeTaxNumber: settings?.storeTaxNumber,
        receiptHeader: settings?.receiptHeader,
        receiptFooter: settings?.receiptFooter,
        invoiceNumber: res.sale.invoiceNumber,
        dateTime: new Date().toLocaleString(),
        cashierName: user?.fullName ?? user?.username ?? 'Cashier',
        customerName: selectedCustomer?.name ?? 'Walk-in Customer',
        currency,
        decimals,
        items: cart.map((line) => {
          const calc = calculateLineTotals({
            quantity: line.quantity,
            unitPriceMinor: line.product.retailPriceMinor,
            taxRatePercent: line.product.taxRatePercent,
            taxInclusive,
          });
          return {
            name: line.product.name,
            quantity: line.quantity,
            unitCode: line.product.unitCode,
            unitPriceMinor: line.product.retailPriceMinor,
            totalMinor: calc.totalMinor,
          };
        }),
        subtotalMinor: totals.subtotalMinor,
        taxMinor: totals.taxMinor,
        totalMinor: res.sale.totalMinor,
        tenderedMinor: tenderMinor,
        changeMinor: res.changeMinor,
      };

      queryClient.invalidateQueries({ queryKey: ['revenue'] });
      queryClient.invalidateQueries({ queryKey: ['register-products'] });
      queryClient.invalidateQueries({ queryKey: ['products-catalog'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-list'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      setLastSaleChange({
        invoiceNumber: res.sale.invoiceNumber,
        totalMinor: res.sale.totalMinor,
        changeMinor: res.changeMinor,
        receipt,
      });
      setCart([]);
      setTenderStr('');
      toast.success(`Invoice ${res.sale.invoiceNumber} saved!`);
      if (autoPrint) {
        printThermalReceipt(receipt);
      }
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Failed to complete sale');
    },
  });

  const handleCompleteSale = () => {
    if (cart.length === 0) return;
    if (billType === 'CASH' && tenderMinor < totals.totalMinor) {
      toast.error('Cash received is less than the total due.');
      return;
    }
    if (!saleMutation.isPending) {
      saleMutation.mutate();
    }
  };

  const completeSaleRef = useRef<() => void>(() => {});

  useEffect(() => {
    completeSaleRef.current = handleCompleteSale;
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F8' && cart.length > 0) {
        e.preventDefault();
        completeSaleRef.current();
      } else if (e.key === 'F6' && cart.length > 0) {
        e.preventDefault();
        toast.info('Basket held locally');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cart.length]);

  const quickCashOptions = useMemo(() => {
    const exactMajor = totals.totalMinor / 10 ** decimals;
    const roundUp5 = Math.ceil(exactMajor / 5) * 5;
    const roundUp10 = Math.ceil(exactMajor / 10) * 10;
    const roundUp50 = Math.ceil(exactMajor / 50) * 50;
    return Array.from(new Set([exactMajor, roundUp5, roundUp10, roundUp50].filter((v) => v > 0))).slice(0, 4);
  }, [totals.totalMinor, decimals]);

  return (
    <div className="space-y-3">
      {/* Top Invoice Header Strip (matching POS LAB Sales screen) */}
      <div className="grid gap-3 rounded-xl border bg-card p-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Cashier:</span>
            <strong className="text-foreground">{user?.username}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Date:</span>
            <span className="font-numeric">{todayLabel}</span>
          </div>
        </div>

        <div className="text-xs space-y-1">
          <label className="block text-muted-foreground">Bill Type</label>
          <select
            value={billType}
            onChange={(e) => setBillType(e.target.value as 'CASH' | 'CARD' | 'CUSTOMER_ACCOUNT')}
            className="h-8 w-full rounded border bg-background px-2 text-xs font-medium"
          >
            <option value="CASH">Cash</option>
            <option value="CARD">Card</option>
            <option value="CUSTOMER_ACCOUNT">Customer Credit</option>
          </select>
        </div>

        <div className="text-xs space-y-1 lg:col-span-2">
          <label className="block text-muted-foreground">Customer</label>
          <select
            aria-label="Customer"
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="h-8 w-full rounded border bg-background px-2 text-xs font-medium"
          >
            <option value="">(0) Walk-in Customer (Retail)</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main 2-Column Sales Screen: Left Table + Catalog, Right Keypad + Actions */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Barcode Bar + Invoice Items Table + Catalog */}
        <div className="flex flex-col gap-3 lg:col-span-8">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[240px]">
              <BarcodeInput
                value={search}
                onChange={setSearch}
                onScan={handleScan}
                placeholder="Scan Barcode or search Product Name / SKU (F2)..."
                autoFocus
              />
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCatalog((s) => !s)}
            >
              <Search className="mr-1.5 h-4 w-4" />
              {showCatalog ? 'Hide Catalog' : 'Show Catalog'}
            </Button>
          </div>

          {/* Invoice Items Table with Orange Header */}
          <div className="overflow-hidden rounded-xl border bg-card">
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 z-10 bg-orange-600 text-xs font-bold uppercase text-white">
                  <tr>
                    <th className="px-3 py-2.5">SKU</th>
                    <th className="px-3 py-2.5">Description</th>
                    <th className="px-3 py-2.5">Qty</th>
                    <th className="px-3 py-2.5 text-right">Unit Price</th>
                    <th className="px-3 py-2.5 text-right">Net Total</th>
                    <th className="px-3 py-2.5 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {cart.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                        No items yet. Scan a barcode or tap a product below.
                      </td>
                    </tr>
                  ) : (
                    cart.map((line) => {
                      const calc = calculateLineTotals({
                        quantity: line.quantity,
                        unitPriceMinor: line.product.retailPriceMinor,
                        taxRatePercent: line.product.taxRatePercent,
                        taxInclusive,
                      });
                      return (
                        <tr key={line.product.id} className="hover:bg-muted/30">
                          <td className="font-numeric px-3 py-2 text-xs text-muted-foreground">
                            {line.product.sku}
                          </td>
                          <td className="px-3 py-2 font-medium">{line.product.name}</td>
                          <td className="px-3 py-2">
                            <QtyInput
                              value={line.quantity}
                              allowFractional={line.product.allowFractional}
                              unitCode={line.product.unitCode}
                              min={line.product.allowFractional ? 0.01 : 1}
                              onChange={(next) =>
                                setCart((prev) =>
                                  prev.map((l) =>
                                    l.product.id === line.product.id ? { ...l, quantity: next } : l
                                  )
                                )
                              }
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <MoneyText minor={line.product.retailPriceMinor} currency={currency} />
                          </td>
                          <td className="px-3 py-2 text-right font-bold">
                            <MoneyText minor={calc.totalMinor} currency={currency} />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) => prev.filter((l) => l.product.id !== line.product.id))
                              }
                              aria-label="Remove line"
                              className="rounded p-1.5 text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Summary Strip matching POS LAB */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t bg-muted/30 px-4 py-3">
              <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoPrint}
                  onChange={(e) => setAutoPrint(e.target.checked)}
                  className="h-4 w-4"
                />
                Print Invoice Automatically
              </label>

              <div className="flex flex-wrap items-center gap-6 text-sm">
                <div>
                  <span className="text-muted-foreground mr-2">Sub Total:</span>
                  <MoneyText minor={totals.subtotalMinor} currency={currency} className="font-semibold" />
                </div>
                <div>
                  <span className="text-muted-foreground mr-2">Tax:</span>
                  <MoneyText minor={totals.taxMinor} currency={currency} className="font-semibold" />
                </div>
                <div className="text-base font-bold text-red-600 dark:text-red-400">
                  <span className="mr-2">Net Amount:</span>
                  <MoneyText minor={totals.totalMinor} currency={currency} className="text-xl" />
                </div>
              </div>
            </div>
          </div>

          {/* Quick Product Catalog */}
          {showCatalog && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('')}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${
                    selectedCategory === ''
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'bg-card text-muted-foreground hover:text-foreground'
                  }`}
                >
                  All Items
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${
                      selectedCategory === cat.id
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                {products.map((p) => (
                  <ProductTile
                    key={p.id}
                    product={p}
                    currency={currency}
                    onSelect={() => addToCart(p)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Quick Action Buttons + Always-Visible Keypad */}
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 lg:col-span-4 lg:sticky lg:top-16 lg:self-start">
          {/* Quick Action Grid */}
          <div className="grid grid-cols-4 gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-12 flex-col gap-0.5 text-[11px]"
              disabled={cart.length === 0}
              onClick={() => toast.info('Basket held locally')}
            >
              <PauseCircle className="h-4 w-4 text-amber-600" />
              Hold
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-12 flex-col gap-0.5 text-[11px]"
              disabled={!lastSaleChange}
              onClick={() =>
                lastSaleChange &&
                printThermalReceipt({ ...lastSaleChange.receipt, isCopy: true })
              }
            >
              <Printer className="h-4 w-4 text-blue-600" />
              Reprint
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-12 flex-col gap-0.5 text-[11px]"
              disabled={cart.length === 0}
              onClick={() => {
                setCart([]);
                setTenderStr('');
              }}
            >
              <X className="h-4 w-4 text-destructive" />
              Clear
            </Button>
            <Button
              type="button"
              className="h-12 flex-col gap-0.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px]"
              disabled={cart.length === 0 || saleMutation.isPending}
              onClick={handleCompleteSale}
            >
              <Check className="h-4 w-4" />
              Pay (F8)
            </Button>
          </div>

          {/* Cash Received & Change Box */}
          <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">Cash Received</span>
              <input
                type="text"
                inputMode="decimal"
                aria-label="Cash Received"
                value={tenderStr}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/[^0-9.]/g, '');
                  const parts = cleaned.split('.');
                  setTenderStr(
                    parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned
                  );
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCompleteSale();
                  }
                }}
                placeholder={
                  cart.length > 0
                    ? (totals.totalMinor / 10 ** decimals).toFixed(decimals)
                    : '0.00'
                }
                className="font-numeric h-10 w-36 rounded-md border bg-background px-2.5 text-right text-lg font-bold text-foreground outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="flex items-center justify-between border-t pt-1.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              <span>Change</span>
              <MoneyText minor={changeMinor} currency={currency} />
            </div>
          </div>

          {/* Quick Cash Notes */}
          <div className="grid grid-cols-4 gap-1.5">
            {quickCashOptions.map((amt, idx) => (
              <Button
                key={amt}
                type="button"
                variant="outline"
                size="sm"
                className="font-numeric h-9 text-xs"
                onClick={() => setTenderStr(amt.toFixed(decimals))}
              >
                {idx === 0 ? 'Exact' : amt.toFixed(0)}
              </Button>
            ))}
          </div>

          {/* Integrated Always-Visible Keypad */}
          <NumPad
            value={tenderStr}
            onChange={setTenderStr}
            submitLabel={saleMutation.isPending ? 'Saving...' : 'Complete & Print'}
            onSubmit={handleCompleteSale}
          />
        </div>
      </div>

      {/* Sale Complete Modal */}
      <Dialog
        open={Boolean(lastSaleChange)}
        onClose={() => setLastSaleChange(null)}
        title="Sale Complete!"
      >
        {lastSaleChange && (
          <div className="space-y-4 text-center py-2">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Change to give the customer:</p>
              <p className="font-numeric mt-1 text-4xl font-bold text-emerald-600 dark:text-emerald-400">
                <MoneyText minor={lastSaleChange.changeMinor} currency={currency} />
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              Invoice <strong className="font-numeric text-foreground">{lastSaleChange.invoiceNumber}</strong> saved &amp; stock updated.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-12"
                onClick={() =>
                  printThermalReceipt({ ...lastSaleChange.receipt, isCopy: true })
                }
              >
                <Printer className="mr-2 h-4 w-4" />
                Reprint (COPY)
              </Button>
              <Button
                size="lg"
                className="h-12 text-base"
                onClick={() => setLastSaleChange(null)}
              >
                Start Next Sale
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Unknown Barcode Prompt */}
      <Dialog
        open={Boolean(unknownBarcode)}
        onClose={() => setUnknownBarcode(null)}
        title="Barcode Not Found"
        description="This barcode or SKU is not in your store catalog yet."
      >
        <div className="space-y-4">
          <div className="rounded-lg border bg-muted/40 px-4 py-3 text-center">
            <p className="text-xs text-muted-foreground">Scanned Code</p>
            <p className="font-numeric mt-1 text-lg font-bold">{unknownBarcode}</p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setUnknownBarcode(null)}>
              Keep Selling
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
