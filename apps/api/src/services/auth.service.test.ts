import { describe, expect, it, vi, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';
import { PERMISSIONS } from '@pos/shared';

process.env.DATABASE_URL = 'postgresql://pos_user:pos_password@localhost:5432/hardware_pos';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long';
process.env.NODE_ENV = 'test';

import { userRepository } from '../repositories/user.repository.js';
import { auditService } from './audit.service.js';
import { AuthError, authService } from './auth.service.js';

describe('authService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('logs in with valid PIN and records LOGIN_SUCCESS audit log', async () => {
    const pinHash = await bcrypt.hash('3333', 10);
    vi.spyOn(userRepository, 'findByUsernameWithRole').mockResolvedValue({
      id: 'u-1',
      branchId: 'b-1',
      username: 'cashier',
      email: 'cashier@hardwarepos.local',
      fullName: 'Counter Cashier 1',
      passwordHash: 'unused',
      pinHash,
      roleId: 'r-1',
      useCustomPermissions: false,
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
      userPermissions: [],
      role: {
        id: 'r-1',
        branchId: 'b-1',
        code: 'CASHIER',
        name: 'Cashier',
        description: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        permissions: [
          {
            id: 'rp-1',
            branchId: 'b-1',
            roleId: 'r-1',
            permissionId: 'p-1',
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            permission: {
              id: 'p-1',
              branchId: 'b-1',
              code: PERMISSIONS.POS_CHECKOUT,
              name: 'POS CHECKOUT',
              module: 'pos',
              createdAt: new Date(),
              updatedAt: new Date(),
              deletedAt: null,
            },
          },
        ],
      },
    });
    vi.spyOn(userRepository, 'updateLastLogin').mockResolvedValue({} as never);
    vi.spyOn(userRepository, 'createRefreshToken').mockResolvedValue({} as never);
    const auditSpy = vi.spyOn(auditService, 'log').mockResolvedValue({} as never);

    const res = await authService.loginWithPin('cashier', '3333', '127.0.0.1');

    expect(res.user.username).toBe('cashier');
    expect(res.user.roleCode).toBe('CASHIER');
    expect(res.accessToken).toBeTruthy();
    expect(res.refreshToken).toBeTruthy();
    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'LOGIN_SUCCESS',
        entityType: 'USER',
        userId: 'u-1',
      })
    );
  });

  it('throws AuthError and records LOGIN_FAILED on wrong password', async () => {
    const passwordHash = await bcrypt.hash('Correct@123', 10);
    vi.spyOn(userRepository, 'findByUsernameWithRole').mockResolvedValue({
      id: 'u-2',
      branchId: 'b-1',
      username: 'admin',
      email: 'admin@hardwarepos.local',
      fullName: 'Store Admin',
      passwordHash,
      pinHash: null,
      roleId: 'r-2',
      useCustomPermissions: false,
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
      userPermissions: [],
      role: {
        id: 'r-2',
        branchId: 'b-1',
        code: 'ADMIN',
        name: 'Administrator',
        description: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        permissions: [],
      },
    });
    const auditSpy = vi.spyOn(auditService, 'log').mockResolvedValue({} as never);

    await expect(authService.loginWithPassword('admin', 'wrong')).rejects.toThrow(AuthError);
    expect(auditSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'LOGIN_FAILED',
        userId: 'u-2',
      })
    );
  });

  it('uses customPermissions when useCustomPermissions is true for a sub-account', async () => {
    const pinHash = await bcrypt.hash('4444', 10);
    vi.spyOn(userRepository, 'findByUsernameWithRole').mockResolvedValue({
      id: 'u-sub',
      branchId: 'b-1',
      username: 'stockclerk',
      email: null,
      fullName: 'Stock Clerk',
      passwordHash: 'unused',
      pinHash,
      roleId: 'r-1',
      useCustomPermissions: true,
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
      userPermissions: [
        {
          id: 'up-1',
          branchId: 'b-1',
          userId: 'u-sub',
          permissionId: 'p-inv',
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          permission: {
            id: 'p-inv',
            branchId: 'b-1',
            code: PERMISSIONS.INVENTORY_ADJUST,
            name: 'INVENTORY ADJUST',
            module: 'inventory',
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
          },
        },
      ],
      role: {
        id: 'r-1',
        branchId: 'b-1',
        code: 'CASHIER',
        name: 'Cashier',
        description: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        permissions: [
          {
            id: 'rp-1',
            branchId: 'b-1',
            roleId: 'r-1',
            permissionId: 'p-pos',
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            permission: {
              id: 'p-pos',
              branchId: 'b-1',
              code: PERMISSIONS.POS_CHECKOUT,
              name: 'POS CHECKOUT',
              module: 'pos',
              createdAt: new Date(),
              updatedAt: new Date(),
              deletedAt: null,
            },
          },
        ],
      },
    });
    vi.spyOn(userRepository, 'updateLastLogin').mockResolvedValue({} as never);
    vi.spyOn(userRepository, 'createRefreshToken').mockResolvedValue({} as never);
    vi.spyOn(auditService, 'log').mockResolvedValue({} as never);

    const res = await authService.loginWithPin('stockclerk', '4444');
    expect(res.user.permissions).toEqual([PERMISSIONS.INVENTORY_ADJUST]);
    expect(res.user.permissions).not.toContain(PERMISSIONS.POS_CHECKOUT);
  });
});
