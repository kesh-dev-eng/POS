import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Boxes,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Palette,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { PERMISSIONS, type PermissionCode, type StoreSettingsDto } from '@pos/shared';
import { CommandPalette, StatusPill } from '@/components/ds';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: PermissionCode;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Point of Sale',
    items: [
      { to: '/register', label: 'POS Register', icon: ShoppingCart, permission: PERMISSIONS.POS_CHECKOUT },
      { to: '/revenue', label: 'Revenue & Reports', icon: BarChart3, permission: PERMISSIONS.REPORTS_VIEW },
      { to: '/', label: 'Overview', icon: LayoutDashboard },
    ],
  },
  {
    title: 'Catalog & Stock',
    items: [
      { to: '/products', label: 'Products & Pricing', icon: Package, permission: PERMISSIONS.PRODUCTS_READ },
      { to: '/inventory', label: 'Inventory & Stock', icon: Boxes, permission: PERMISSIONS.INVENTORY_READ },
    ],
  },
  {
    title: 'Customers',
    items: [
      { to: '/customers', label: 'Customers & Credit', icon: UserCheck, permission: PERMISSIONS.CUSTOMERS_READ },
    ],
  },
  {
    title: 'Back Office',
    items: [
      { to: '/users', label: 'Staff & Permissions', icon: Users, permission: PERMISSIONS.USERS_READ },
      { to: '/settings', label: 'Store Configuration', icon: Settings, permission: PERMISSIONS.SETTINGS_READ },
      { to: '/audit-logs', label: 'Security & Audit', icon: ShieldCheck, permission: PERMISSIONS.AUDIT_VIEW },
      { to: '/ui-kit', label: 'Terminal & Tools', icon: Palette },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Store Overview',
  '/register': 'POS Register',
  '/revenue': 'Revenue & Reports',
  '/products': 'Products & Pricing',
  '/inventory': 'Inventory & Stock',
  '/customers': 'Customers & Credit',
  '/users': 'Staff & Permissions',
  '/settings': 'Store Configuration',
  '/audit-logs': 'Security & Audit',
  '/ui-kit': 'Terminal & Store Tools',
};

export function AppShell() {
  const [cmdOpen, setCmdOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const {
    user,
    refreshToken,
    clearAuth,
    hasPermission,
    theme,
    toggleTheme,
    serverOnline,
  } = useAuthStore();
  const navigate = useNavigate();

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch<StoreSettingsDto>('/settings'),
  });

  const handleLogout = async () => {
    try {
      if (refreshToken) {
        await apiFetch('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refreshToken }),
        });
      }
    } catch {
      // ignore network error on logout
    } finally {
      clearAuth();
      navigate('/login', { replace: true });
    }
  };

  const pageTitle = ROUTE_TITLES[location.pathname] || 'ATLAS POS';

  const renderNavContent = (isMobile = false) => (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b px-3.5">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900/5 dark:bg-white/10 p-1">
            <img src="/atlas-logo.png" alt="ATLAS POS" className="h-full w-full object-contain" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-tight">ATLAS POS</p>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto p-2.5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.permission || hasPermission(item.permission)
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.title} className="space-y-1">
              {(!collapsed || isMobile) && (
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.title}
                </p>
              )}
              {visibleItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => isMobile && setMobileOpen(false)}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors min-h-[40px]',
                        collapsed && !isMobile && 'justify-center px-2',
                        isActive
                          ? 'bg-primary text-primary-foreground shadow-xs'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="border-t p-3 space-y-2.5">
        {(!collapsed || isMobile) && (
          <div className="rounded-lg bg-muted/60 px-3 py-2">
            <p className="truncate text-sm font-medium">{user?.fullName}</p>
            <p className="truncate text-xs text-muted-foreground">
              {user?.roleName} · @{user?.username}
            </p>
          </div>
        )}
        <div className={cn('flex gap-2', collapsed && !isMobile && 'flex-col')}>
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={toggleTheme}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={handleLogout}
            title="Sign Out"
          >
            <LogOut className="h-4 w-4" />
            {(!collapsed || isMobile) && <span className="ml-1.5">Sign Out</span>}
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <OfflineBanner />
      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />

      <div className="flex flex-1">
        <aside
          className={cn(
            'hidden md:flex shrink-0 flex-col border-r bg-card transition-all duration-150',
            collapsed ? 'w-[68px]' : 'w-64'
          )}
        >
          {renderNavContent(false)}
        </aside>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 flex w-64 flex-col border-r bg-card shadow-xl">
              {renderNavContent(true)}
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-card/95 px-4 backdrop-blur-sm">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-md p-2 text-muted-foreground hover:bg-muted md:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="truncate font-semibold text-foreground">
                    {settings?.storeName || 'ATLAS POS'}
                  </span>
                  <span>/</span>
                  <span className="truncate font-medium text-foreground">{pageTitle}</span>
                </div>
                <div className="hidden sm:flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="font-numeric">Register #1</span>
                  <span>·</span>
                  <span>Shift Ready</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {location.pathname !== '/register' && hasPermission(PERMISSIONS.POS_CHECKOUT) && (
                <Link to="/register">
                  <Button size="sm" className="hidden sm:inline-flex">
                    <ShoppingCart className="mr-1.5 h-3.5 w-3.5" />
                    Open Register
                  </Button>
                </Link>
              )}

              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Search</span>
                <kbd className="rounded border bg-background px-1.5 py-0.5 font-numeric text-[10px]">
                  Ctrl+K
                </kbd>
              </button>

              <StatusPill tone={serverOnline ? 'success' : 'danger'} dot>
                {serverOnline ? 'Online' : 'Offline'}
              </StatusPill>

              <StatusPill tone="info" className="hidden lg:inline-flex">
                Sync 0
              </StatusPill>
            </div>
          </header>

          <main className="flex-1 overflow-auto p-4 sm:p-6">
            <div className="mx-auto max-w-7xl">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
