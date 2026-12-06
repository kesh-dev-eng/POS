import { describe, expect, it, vi } from 'vitest';
import { PERMISSIONS } from '@pos/shared';

process.env.DATABASE_URL = 'postgresql://pos_user:pos_password@localhost:5432/hardware_pos';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-minimum-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-minimum-32-characters-long';
process.env.NODE_ENV = 'test';

import { signAccessToken, verifyAccessToken } from '../lib/jwt.js';
import { requirePermission } from './auth.js';

describe('JWT and RBAC middleware', () => {
  it('signs and verifies access token payload', () => {
    const token = signAccessToken({
      sub: 'user-1',
      branchId: 'branch-1',
      username: 'cashier',
      roleCode: 'CASHIER',
      permissions: [PERMISSIONS.POS_CHECKOUT],
    });

    const decoded = verifyAccessToken(token);
    expect(decoded.sub).toBe('user-1');
    expect(decoded.roleCode).toBe('CASHIER');
    expect(decoded.permissions).toContain(PERMISSIONS.POS_CHECKOUT);
  });

  it('denies access when required permission is missing', async () => {
    const guard = requirePermission(PERMISSIONS.SETTINGS_MANAGE);
    const reply = {
      code: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
    };

    await guard(
      {
        authUser: {
          sub: 'user-1',
          branchId: 'branch-1',
          username: 'cashier',
          roleCode: 'CASHIER',
          permissions: [PERMISSIONS.POS_CHECKOUT],
        },
      } as never,
      reply as never
    );

    expect(reply.code).toHaveBeenCalledWith(403);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'Forbidden' })
    );
  });

  it('allows access when required permission is present', async () => {
    const guard = requirePermission(PERMISSIONS.POS_CHECKOUT);
    const reply = {
      code: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
    };

    await guard(
      {
        authUser: {
          sub: 'user-1',
          branchId: 'branch-1',
          username: 'cashier',
          roleCode: 'CASHIER',
          permissions: [PERMISSIONS.POS_CHECKOUT],
        },
      } as never,
      reply as never
    );

    expect(reply.code).not.toHaveBeenCalled();
  });
});
