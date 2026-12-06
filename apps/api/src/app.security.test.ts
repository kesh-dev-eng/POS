import { describe, expect, it } from 'vitest';
import { PERMISSIONS } from '@pos/shared';
import { buildApp } from './app.js';
import { signAccessToken } from './lib/jwt.js';

describe('API security hardening', () => {
  it('sets Helmet security headers on responses', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/auth/me' });

    expect(res.statusCode).toBe(401);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    await app.close();
  });

  it('rejects unauthenticated requests on all protected endpoints', async () => {
    const app = await buildApp();
    const protectedRoutes = [
      { method: 'GET' as const, url: '/api/products' },
      { method: 'GET' as const, url: '/api/products/scan?code=123' },
      { method: 'GET' as const, url: '/api/customers' },
      { method: 'GET' as const, url: '/api/users' },
      { method: 'GET' as const, url: '/api/settings' },
      { method: 'GET' as const, url: '/api/audit-logs' },
      { method: 'POST' as const, url: '/api/inventory/adjust' },
    ];

    for (const route of protectedRoutes) {
      const res = await app.inject(route);
      expect(res.statusCode).toBe(401);
    }
    await app.close();
  });

  it('enforces RBAC and blocks cashier from admin/manager write routes', async () => {
    const app = await buildApp();
    const cashierToken = signAccessToken({
      sub: 'cashier-1',
      branchId: 'branch-1',
      username: 'cashier',
      roleCode: 'CASHIER',
      permissions: [PERMISSIONS.POS_CHECKOUT, PERMISSIONS.PRODUCTS_READ],
    });

    const forbiddenRoutes = [
      { method: 'GET' as const, url: '/api/users' },
      { method: 'PUT' as const, url: '/api/settings', payload: {} },
      { method: 'POST' as const, url: '/api/products', payload: {} },
      { method: 'POST' as const, url: '/api/inventory/adjust', payload: {} },
      { method: 'GET' as const, url: '/api/audit-logs' },
    ];

    for (const route of forbiddenRoutes) {
      const res = await app.inject({
        ...route,
        headers: { authorization: `Bearer ${cashierToken}` },
      });
      expect(res.statusCode).toBe(403);
    }
    await app.close();
  });

  it('rejects malformed UUID path params with 400 ValidationError', async () => {
    const app = await buildApp();
    const adminToken = signAccessToken({
      sub: 'admin-1',
      branchId: 'branch-1',
      username: 'admin',
      roleCode: 'ADMIN',
      permissions: [PERMISSIONS.PRODUCTS_WRITE, PERMISSIONS.CUSTOMERS_WRITE, PERMISSIONS.USERS_MANAGE],
    });

    const badCalls = [
      { method: 'PUT' as const, url: '/api/products/not-a-uuid', payload: {} },
      { method: 'PUT' as const, url: '/api/customers/12345', payload: {} },
      { method: 'PUT' as const, url: '/api/users/bad-id', payload: {} },
      { method: 'DELETE' as const, url: '/api/users/bad-id' },
    ];

    for (const call of badCalls) {
      const res = await app.inject({
        ...call,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      expect(res.statusCode).toBe(400);
    }
    await app.close();
  });

  it('prevents an admin from deleting their own account', async () => {
    const app = await buildApp();
    const selfId = '11111111-1111-4111-8111-111111111111';
    const adminToken = signAccessToken({
      sub: selfId,
      branchId: 'branch-1',
      username: 'admin',
      roleCode: 'ADMIN',
      permissions: [PERMISSIONS.USERS_MANAGE],
    });

    const res = await app.inject({
      method: 'DELETE',
      url: `/api/users/${selfId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });

    expect(res.statusCode).toBe(400);
    await app.close();
  });
});
