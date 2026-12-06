import { useEffect } from 'react';
import { Command } from 'cmdk';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  LayoutDashboard,
  Package,
  Palette,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  UserCheck,
  Users,
} from 'lucide-react';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === 'Escape' && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  const go = (to: string) => {
    navigate(to);
    onOpenChange(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-[15vh] p-4 backdrop-blur-[1px]">
      <div className="fixed inset-0" onClick={() => onOpenChange(false)} aria-hidden="true" />
      <Command className="relative z-10 w-full max-w-lg overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-2xl">
        <div className="flex items-center border-b px-3">
          <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
          <Command.Input
            autoFocus
            placeholder="Jump to POS Register, Products, Inventory, Customers, Settings..."
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <Command.List className="max-h-80 overflow-y-auto p-2">
          <Command.Empty className="py-6 text-center text-sm text-muted-foreground">
            No matching screens.
          </Command.Empty>
          <Command.Group heading="Point of Sale" className="px-2 py-1 text-xs font-medium text-muted-foreground">
            <Command.Item
              onSelect={() => go('/register')}
              className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground aria-selected:bg-accent"
            >
              <ShoppingCart className="h-4 w-4" />
              POS Register (Checkout)
            </Command.Item>
            <Command.Item
              onSelect={() => go('/revenue')}
              className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground aria-selected:bg-accent"
            >
              <BarChart3 className="h-4 w-4" />
              Revenue & Reports
            </Command.Item>
            <Command.Item
              onSelect={() => go('/')}
              className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground aria-selected:bg-accent"
            >
              <LayoutDashboard className="h-4 w-4" />
              Store Overview
            </Command.Item>
          </Command.Group>
          <Command.Group heading="Catalog & Customers" className="px-2 py-1 text-xs font-medium text-muted-foreground">
            <Command.Item
              onSelect={() => go('/products')}
              className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground aria-selected:bg-accent"
            >
              <Package className="h-4 w-4" />
              Products & Pricing
            </Command.Item>
            <Command.Item
              onSelect={() => go('/inventory')}
              className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground aria-selected:bg-accent"
            >
              <Boxes className="h-4 w-4" />
              Inventory & Stock
            </Command.Item>
            <Command.Item
              onSelect={() => go('/customers')}
              className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground aria-selected:bg-accent"
            >
              <UserCheck className="h-4 w-4" />
              Customers & Credit
            </Command.Item>
          </Command.Group>
          <Command.Group heading="Back Office" className="px-2 py-1 text-xs font-medium text-muted-foreground">
            <Command.Item
              onSelect={() => go('/users')}
              className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground aria-selected:bg-accent"
            >
              <Users className="h-4 w-4" />
              Staff & Permissions
            </Command.Item>
            <Command.Item
              onSelect={() => go('/settings')}
              className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground aria-selected:bg-accent"
            >
              <Settings className="h-4 w-4" />
              Store Configuration
            </Command.Item>
            <Command.Item
              onSelect={() => go('/audit-logs')}
              className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground aria-selected:bg-accent"
            >
              <ShieldCheck className="h-4 w-4" />
              Security & Audit
            </Command.Item>
            <Command.Item
              onSelect={() => go('/ui-kit')}
              className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground aria-selected:bg-accent"
            >
              <Palette className="h-4 w-4" />
              Terminal &amp; Store Tools
            </Command.Item>
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}
