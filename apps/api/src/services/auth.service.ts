import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { AuthResponse, AuthUser, PermissionCode, RoleCode } from '@pos/shared';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../lib/jwt.js';
import { userRepository } from '../repositories/user.repository.js';
import { auditService } from './audit.service.js';

type UserWithRole = NonNullable<Awaited<ReturnType<typeof userRepository.findByIdWithRole>>>;

function toAuthUser(user: UserWithRole): AuthUser {
  const permissions = user.useCustomPermissions
    ? user.userPermissions.map((up) => up.permission.code as PermissionCode)
    : user.role.permissions.map((rp) => rp.permission.code as PermissionCode);
  return {
    id: user.id,
    branchId: user.branchId,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    roleCode: user.role.code as RoleCode,
    roleName: user.role.name,
    permissions,
    isActive: user.isActive,
  };
}

async function issueTokens(user: UserWithRole): Promise<AuthResponse> {
  const authUser = toAuthUser(user);
  const accessToken = signAccessToken({
    sub: authUser.id,
    branchId: authUser.branchId,
    username: authUser.username,
    roleCode: authUser.roleCode,
    permissions: authUser.permissions,
  });

  const tokenId = crypto.randomUUID();
  const refreshToken = signRefreshToken({ sub: authUser.id, tokenId });
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await userRepository.createRefreshToken({
    id: tokenId,
    branchId: authUser.branchId,
    userId: authUser.id,
    tokenHash: hashToken(refreshToken),
    expiresAt,
  });

  return {
    user: authUser,
    accessToken,
    refreshToken,
  };
}

export class AuthError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message);
  }
}

export const authService = {
  async loginWithPassword(username: string, password: string, ipAddress?: string): Promise<AuthResponse> {
    const user = await userRepository.findByUsernameWithRole(username);
    if (!user || !user.isActive) {
      throw new AuthError(401, 'Invalid credentials');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      await auditService.log({
        branchId: user.branchId,
        userId: user.id,
        action: 'LOGIN_FAILED',
        entityType: 'USER',
        entityId: user.id,
        after: { method: 'PASSWORD' },
        ipAddress,
      });
      throw new AuthError(401, 'Invalid credentials');
    }

    await userRepository.updateLastLogin(user.id);
    await auditService.log({
      branchId: user.branchId,
      userId: user.id,
      action: 'LOGIN_SUCCESS',
      entityType: 'USER',
      entityId: user.id,
      after: { method: 'PASSWORD' },
      ipAddress,
    });

    return issueTokens(user);
  },

  async loginWithPin(username: string, pin: string, ipAddress?: string): Promise<AuthResponse> {
    const user = await userRepository.findByUsernameWithRole(username);
    if (!user || !user.isActive || !user.pinHash) {
      throw new AuthError(401, 'Invalid username or PIN');
    }

    const valid = await bcrypt.compare(pin, user.pinHash);
    if (!valid) {
      await auditService.log({
        branchId: user.branchId,
        userId: user.id,
        action: 'LOGIN_FAILED',
        entityType: 'USER',
        entityId: user.id,
        after: { method: 'PIN' },
        ipAddress,
      });
      throw new AuthError(401, 'Invalid username or PIN');
    }

    await userRepository.updateLastLogin(user.id);
    await auditService.log({
      branchId: user.branchId,
      userId: user.id,
      action: 'LOGIN_SUCCESS',
      entityType: 'USER',
      entityId: user.id,
      after: { method: 'PIN' },
      ipAddress,
    });

    return issueTokens(user);
  },

  async refresh(refreshToken: string): Promise<AuthResponse> {
    let payload: { sub: string; tokenId: string };
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw new AuthError(401, 'Invalid refresh token');
    }

    const existing = await userRepository.findValidRefreshToken(hashToken(refreshToken));
    if (!existing || existing.userId !== payload.sub) {
      throw new AuthError(401, 'Refresh token revoked or expired');
    }

    await userRepository.revokeRefreshToken(existing.id);

    const user = await userRepository.findByIdWithRole(payload.sub);
    if (!user || !user.isActive) {
      throw new AuthError(401, 'User inactive or not found');
    }

    return issueTokens(user);
  },

  async logout(refreshToken: string) {
    const existing = await userRepository.findValidRefreshToken(hashToken(refreshToken));
    if (existing) {
      await userRepository.revokeRefreshToken(existing.id);
    }
  },

  async getMe(userId: string): Promise<AuthUser> {
    const user = await userRepository.findByIdWithRole(userId);
    if (!user || !user.isActive) {
      throw new AuthError(404, 'User not found');
    }
    return toAuthUser(user);
  },
};
