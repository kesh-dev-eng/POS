import { describe, expect, it, beforeEach } from 'vitest';
import { PERMISSIONS } from '@pos/shared';
import { useAuthStore } from './auth.store';

describe('useAuthStore', () => {
  beforeEach(() => {
    useAuthStore.getState().clearAuth();
  });

  it('stores auth session and checks permissions', () => {
    useAuthStore.getState().setAuth({
      user: {
        id: 'u-1',
        branchId: 'b-1',
        username: 'cashier',
        email: null,
        fullName: 'Cashier 1',
        roleCode: 'CASHIER',
        roleName: 'Cashier',
        permissions: [PERMISSIONS.POS_CHECKOUT],
        isActive: true,
      },
      accessToken: 'acc-123',
      refreshToken: 'ref-123',
    });

    const state = useAuthStore.getState();
    expect(state.user?.username).toBe('cashier');
    expect(state.hasPermission(PERMISSIONS.POS_CHECKOUT)).toBe(true);
    expect(state.hasPermission(PERMISSIONS.SETTINGS_MANAGE)).toBe(false);
  });

  it('clears auth on logout', () => {
    useAuthStore.getState().clearAuth();
    expect(useAuthStore.getState().accessToken).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
  });
});
