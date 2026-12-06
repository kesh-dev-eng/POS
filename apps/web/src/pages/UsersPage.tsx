import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, Shield, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
  type PermissionCode,
  type RoleCode,
} from '@pos/shared';
import { DataTable, Dialog, Drawer, StatusPill } from '@/components/ds';
import { Button } from '@/components/ui/button';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth.store';

interface UserRow {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  roleCode: RoleCode;
  roleName: string;
  useCustomPermissions: boolean;
  customPermissions: PermissionCode[];
  isActive: boolean;
  lastLoginAt: string | null;
}

interface PermissionItem {
  id: string;
  code: PermissionCode;
  name: string;
  module: string;
}

export function UsersPage() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.USERS_MANAGE));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserRow | null>(null);

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [roleCode, setRoleCode] = useState<RoleCode>('CASHIER');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [useCustomPermissions, setUseCustomPermissions] = useState(false);
  const [selectedPerms, setSelectedPerms] = useState<PermissionCode[]>(
    DEFAULT_ROLE_PERMISSIONS.CASHIER
  );

  const { data = [], isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<UserRow[]>('/users'),
  });

  const { data: allPermissions = [] } = useQuery({
    queryKey: ['permissions'],
    queryFn: () => apiFetch<PermissionItem[]>('/permissions'),
  });

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, PermissionItem[]>();
    for (const p of allPermissions) {
      const list = groups.get(p.module) ?? [];
      list.push(p);
      groups.set(p.module, list);
    }
    return Array.from(groups.entries());
  }, [allPermissions]);

  const openCreate = () => {
    setEditing(null);
    setUsername('');
    setFullName('');
    setEmail('');
    setRoleCode('CASHIER');
    setPassword('');
    setPin('');
    setIsActive(true);
    setUseCustomPermissions(false);
    setSelectedPerms(DEFAULT_ROLE_PERMISSIONS.CASHIER);
    setDrawerOpen(true);
  };

  const openEdit = (u: UserRow) => {
    setEditing(u);
    setUsername(u.username);
    setFullName(u.fullName);
    setEmail(u.email ?? '');
    setRoleCode(u.roleCode);
    setPassword('');
    setPin('');
    setIsActive(u.isActive);
    setUseCustomPermissions(u.useCustomPermissions);
    setSelectedPerms(
      u.useCustomPermissions ? u.customPermissions : DEFAULT_ROLE_PERMISSIONS[u.roleCode]
    );
    setDrawerOpen(true);
  };

  const handleRoleChange = (nextRole: RoleCode) => {
    setRoleCode(nextRole);
    if (!useCustomPermissions) {
      setSelectedPerms(DEFAULT_ROLE_PERMISSIONS[nextRole]);
    }
  };

  const togglePerm = (code: PermissionCode) => {
    setUseCustomPermissions(true);
    setSelectedPerms((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const permsPayload = useCustomPermissions ? selectedPerms : undefined;
      if (editing) {
        return apiFetch(`/users/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            roleCode,
            useCustomPermissions,
            customPermissions: permsPayload,
            isActive,
            password: password.trim(),
            pin: pin.trim(),
          }),
        });
      }
      return apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({
          username: username.trim(),
          fullName: fullName.trim(),
          email: email.trim(),
          roleCode,
          useCustomPermissions,
          customPermissions: permsPayload,
          isActive,
          password: password.trim(),
          pin: pin.trim() || undefined,
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success(editing ? 'Sub-account updated' : 'Sub-account created');
      setDrawerOpen(false);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save staff account');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/users/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success('User account deleted and access revoked');
      setDeletingUser(null);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Failed to delete account');
    },
  });

  const columns: ColumnDef<UserRow, unknown>[] = [
    { accessorKey: 'username', header: 'Username' },
    { accessorKey: 'fullName', header: 'Full Name' },
    { accessorKey: 'roleName', header: 'Base Role' },
    {
      id: 'permissions',
      header: 'Permissions',
      cell: ({ row }) =>
        row.original.useCustomPermissions ? (
          <StatusPill tone="warning">
            Custom ({row.original.customPermissions.length})
          </StatusPill>
        ) : (
          <StatusPill tone="info">Role Default</StatusPill>
        ),
    },
    {
      accessorKey: 'isActive',
      header: 'Status',
      cell: ({ row }) => (
        <StatusPill tone={row.original.isActive ? 'success' : 'neutral'} dot>
          {row.original.isActive ? 'Active' : 'Disabled'}
        </StatusPill>
      ),
    },
    {
      accessorKey: 'lastLoginAt',
      header: 'Last Login',
      cell: ({ row }) => (
        <span className="font-numeric text-xs text-muted-foreground">
          {row.original.lastLoginAt
            ? new Date(row.original.lastLoginAt).toLocaleString()
            : 'Never'}
        </span>
      ),
    },
    ...(canManage
      ? [
          {
            id: 'actions',
            header: '',
            cell: ({ row }) => {
              const isSelf = row.original.id === currentUser?.id;
              return (
                <div className="flex items-center justify-end gap-1">
                  <Button variant="ghost" size="sm" onClick={() => openEdit(row.original)}>
                    <Pencil className="mr-1 h-3.5 w-3.5" />
                    Edit
                  </Button>
                  {isSelf ? (
                    <span className="px-2 text-xs text-muted-foreground">(You)</span>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => setDeletingUser(row.original)}
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      Delete
                    </Button>
                  )}
                </div>
              );
            },
          } satisfies ColumnDef<UserRow, unknown>,
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Staff & Sub-Account Permissions</h1>
          <p className="text-sm text-muted-foreground">
            Create staff sub-accounts with role defaults or custom per-account permissions.
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate}>
            <UserPlus className="mr-1.5 h-4 w-4" />
            Add Sub-Account
          </Button>
        )}
      </div>

      <DataTable
        data={data}
        columns={columns}
        loading={isLoading}
        searchPlaceholder="Search staff by name, username, or role..."
        exportFilename="pos-users.csv"
      />

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? `Edit Sub-Account · @${editing.username}` : 'Create Sub-Account'}
        description="Assign a base role and optionally customize exact permissions for this account."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          {!editing && (
            <div>
              <label className="mb-1 block text-xs font-medium">Username *</label>
              <input
                required
                minLength={3}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. cashier2 or stock_clerk"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium">Full Name *</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Base Role *</label>
              <select
                value={roleCode}
                onChange={(e) => handleRoleChange(e.target.value as RoleCode)}
                className="h-10 w-full rounded-md border bg-background px-2.5 text-sm"
              >
                <option value="CASHIER">Cashier</option>
                <option value="MANAGER">Store Manager</option>
                <option value="ADMIN">Administrator</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">
                {editing ? 'New Password (optional)' : 'Password *'}
              </label>
              <input
                type="password"
                required={!editing}
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editing ? 'Leave blank to keep' : 'Min 6 chars'}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                {editing ? 'New PIN (optional)' : 'Cashier PIN (4–6 digits)'}
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder={editing ? 'Leave blank to keep' : 'e.g. 4444'}
                className="font-numeric h-10 w-full rounded-md border bg-background px-3 text-sm"
              />
            </div>
          </div>

          {/* Custom Permissions Section */}
          <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Shield className="h-3.5 w-3.5 text-primary" />
                <span>Sub-Account Permissions</span>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setUseCustomPermissions(false);
                    setSelectedPerms(DEFAULT_ROLE_PERMISSIONS[roleCode]);
                  }}
                  className={`rounded px-2 py-1 text-[11px] font-medium ${
                    !useCustomPermissions
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-background border text-muted-foreground'
                  }`}
                >
                  Role Default
                </button>
                <button
                  type="button"
                  onClick={() => setUseCustomPermissions(true)}
                  className={`rounded px-2 py-1 text-[11px] font-medium ${
                    useCustomPermissions
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-background border text-muted-foreground'
                  }`}
                >
                  Custom ({selectedPerms.length})
                </button>
              </div>
            </div>

            {useCustomPermissions && (
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Check only what this sub-account can access:</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => setSelectedPerms(allPermissions.map((p) => p.code))}
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    className="text-destructive hover:underline"
                    onClick={() => setSelectedPerms([])}
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            <div className="max-h-56 overflow-y-auto space-y-2.5 pr-1">
              {groupedPermissions.map(([moduleName, perms]) => (
                <div key={moduleName} className="space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {moduleName}
                  </p>
                  <div className="grid grid-cols-1 gap-1">
                    {perms.map((p) => {
                      const checked = selectedPerms.includes(p.code);
                      return (
                        <label
                          key={p.id}
                          className="flex items-center gap-2 rounded px-2 py-1 text-xs hover:bg-muted/50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePerm(p.code)}
                            className="h-3.5 w-3.5"
                          />
                          <span className="font-mono text-[11px]">{p.code}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4"
            />
            Account is active
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending
                ? 'Saving...'
                : editing
                  ? 'Save Changes'
                  : 'Create Sub-Account'}
            </Button>
          </div>
        </form>
      </Drawer>

      <Dialog
        open={Boolean(deletingUser)}
        onClose={() => setDeletingUser(null)}
        title="Delete User Account"
        description="This immediately revokes login access for this account."
      >
        {deletingUser && (
          <div className="space-y-4">
            <p className="text-sm">
              Are you sure you want to delete{' '}
              <strong>{deletingUser.fullName}</strong> (
              <span className="font-mono text-xs">@{deletingUser.username}</span>)?
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDeletingUser(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deletingUser.id)}
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete Account'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
