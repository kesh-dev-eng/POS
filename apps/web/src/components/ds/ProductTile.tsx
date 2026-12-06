import { Package } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MoneyText } from './MoneyText';
import { StatusPill } from './StatusPill';

export interface ProductCardData {
  id: string;
  sku: string;
  name: string;
  priceMinor: number;
  unitCode: string;
  stockQty: number;
  reorderLevel?: number;
  variantCount?: number;
  imageUrl?: string | null;
}

interface ProductTileProps {
  product: ProductCardData;
  currency?: string;
  onSelect?: (product: ProductCardData) => void;
  className?: string;
}

export function ProductTile({
  product,
  currency = 'LKR',
  onSelect,
  className,
}: ProductTileProps) {
  const isOut = product.stockQty <= 0;
  const isLow = !isOut && product.reorderLevel !== undefined && product.stockQty <= product.reorderLevel;

  return (
    <button
      type="button"
      onClick={() => onSelect?.(product)}
      className={cn(
        'group flex flex-col justify-between rounded-lg border bg-card p-3 text-left transition-all hover:border-primary/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-[140px]',
        isOut && 'opacity-70',
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          {product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              className="h-10 w-10 rounded-md object-cover"
            />
          ) : (
            <Package className="h-5 w-5" />
          )}
        </div>
        <StatusPill tone={isOut ? 'danger' : isLow ? 'warning' : 'success'}>
          {isOut ? 'Out' : `${product.stockQty} ${product.unitCode}`}
        </StatusPill>
      </div>

      <div className="mt-2.5 space-y-1">
        <p className="line-clamp-2 text-sm font-medium leading-snug">{product.name}</p>
        <p className="font-numeric text-xs text-muted-foreground">{product.sku}</p>
      </div>

      <div className="mt-3 flex items-baseline justify-between gap-2">
        <div className="text-sm font-bold">
          <MoneyText minor={product.priceMinor} currency={currency} />
          <span className="ml-1 text-xs font-normal text-muted-foreground">/{product.unitCode}</span>
        </div>
        {product.variantCount && product.variantCount > 0 ? (
          <span className="text-[11px] text-muted-foreground">{product.variantCount} vars</span>
        ) : null}
      </div>
    </button>
  );
}
