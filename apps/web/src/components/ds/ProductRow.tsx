import { Package } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MoneyText } from './MoneyText';
import type { ProductCardData } from './ProductTile';
import { StatusPill } from './StatusPill';

interface ProductRowProps {
  product: ProductCardData;
  currency?: string;
  onSelect?: (product: ProductCardData) => void;
  className?: string;
}

export function ProductRow({
  product,
  currency = 'LKR',
  onSelect,
  className,
}: ProductRowProps) {
  const isOut = product.stockQty <= 0;
  const isLow = !isOut && product.reorderLevel !== undefined && product.stockQty <= product.reorderLevel;

  return (
    <button
      type="button"
      onClick={() => onSelect?.(product)}
      className={cn(
        'flex w-full items-center justify-between gap-3 rounded-lg border bg-card px-3 py-2.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-[52px]',
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <Package className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{product.name}</p>
          <p className="font-numeric text-xs text-muted-foreground">{product.sku}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <StatusPill tone={isOut ? 'danger' : isLow ? 'warning' : 'success'}>
          {isOut ? 'Out' : `${product.stockQty} ${product.unitCode}`}
        </StatusPill>
        <div className="w-24 text-right text-sm font-semibold">
          <MoneyText minor={product.priceMinor} currency={currency} />
        </div>
      </div>
    </button>
  );
}
