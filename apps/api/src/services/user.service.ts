import bcrypt from 'bcryptjs';
import {
  ALL_PERMISSIONS,
  type CreateUserInput,
  type PermissionCode,
  type UpdateUserInput,
} from '@pos/shared';
import { userRepository } from '../repositories/user.repository.js';
import { auditService } from './audit.service.js';
import { ServiceError } from './catalog.service.js';

async function resolvePermissionIds(
  branchId: string,
  codes: string[] | undefined
): Promise<string[]> {
  if (!codes || codes.length === 0) return [];
  const validSet = new Set<string>(ALL_PERMISSIONS);
  for (const c of codes) {
    if (!validSet.has(c)) {
      throw new ServiceError(400, 'ValidationError', `Unknown permission code: ${c}`);
    }
  }
  const allDbPerms = await userRepository.listPermissions(branchId);
  const idByCode = new Map(allDbPerms.map((p) => [p.code, p.id]));
  return codes
    .map((c) => idByCode.get(c))
    .filter((id): id is string => Boolean(id));
}

export const userService = {
  listRoles(branchId: string) {
    return userRepository.listRoles(branchId);
  },

  listPermissions(branchId: string) {
    return userRepository.listPermissions(branchId);
  },

  async listUsers(branchId: string) {
    const users = await userRepository.listByBranch(branchId);
    return users.map((u) => ({
      id: u.id,
      branchId: u.branchId,
      username: u.username,
      email: u.email,
      fullName: u.fullName,
      roleCode: u.role.code,
      roleName: u.role.name,
      useCustomPermissions: u.useCustomPermissions,
      customPermissions: u.userPermissions.map((up) => up.permission.code as PermissionCode),
      isActive: u.isActive,
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      createdAt: u.createdAt.toISOString(),
    }));
  },

  async createUser(
    branchId: string,
    actorId: string,
    data: CreateUserInput,
    ipAddress?: string
  ) {
    const existing = await userRepository.findByUsernameWithRole(data.username);
    if (existing) {
      throw new ServiceError(409, 'Conflict', 'Username already exists');
    }

    const role = await userRepository.findRoleByCode(data.roleCode);
    if (!role) {
      throw new ServiceError(400, 'ValidationError', 'Invalid roleCode');
    }

    const permissionIds = data.useCustomPermissions
      ? await resolvePermissionIds(branchId, data.customPermissions)
      : [];

    const passwordHash = await bcrypt.hash(data.password, 10);
    const pinHash = data.pin ? await bcrypt.hash(data.pin, 10) : null;

    const created = await userRepository.createUserWithPermissions({
      branchId,
      username: data.username,
      email: data.email || null,
      fullName: data.fullName,
      passwordHash,
      pinHash,
      roleId: role.id,
      useCustomPermissions: data.useCustomPermissions,
      permissionIds,
      isActive: data.isActive,
    });

    await auditService.log({
      branchId,
      userId: actorId,
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: created.id,
      after: {
        username: created.username,
        fullName: created.fullName,
        roleCode: created.role.code,
        useCustomPermissions: data.useCustomPermissions,
        customPermissions: data.useCustomPermissions ? data.customPermissions : undefined,
        isActive: created.isActive,
      },
      ipAddress,
    });

    return {
      id: created.id,
      branchId: created.branchId,
      username: created.username,
      email: created.email,
      fullName: created.fullName,
      roleCode: created.role.code,
      roleName: created.role.name,
      useCustomPermissions: created.useCustomPermissions,
      customPermissions: data.useCustomPermissions ? data.customPermissions ?? [] : [],
      isActive: created.isActive,
      createdAt: created.createdAt.toISOString(),
    };
  },

  async updateUser(
    id: string,
    branchId: string,
    actorId: string,
    data: UpdateUserInput,
    ipAddress?: string
  ) {
    const existing = await userRepository.findByIdInBranch(id, branchId);
    if (!existing) {
      throw new ServiceError(404, 'NotFound', 'User not found');
    }

    const role = await userRepository.findRoleByCode(data.roleCode);
    if (!role) {
      throw new ServiceError(400, 'ValidationError', 'Invalid roleCode');
    }

    const permissionIds = data.useCustomPermissions
      ? await resolvePermissionIds(branchId, data.customPermissions)
      : [];

    const passwordHash = data.password ? await bcrypt.hash(data.password, 10) : undefined;
    const pinHash = data.pin ? await bcrypt.hash(data.pin, 10) : undefined;

    const updated = await userRepository.updateUserWithPermissions(id, branchId, {
      email: data.email || null,
      fullName: data.fullName,
      roleId: role.id,
      useCustomPermissions: data.useCustomPermissions,
      permissionIds,
      isActive: data.isActive,
      ...(passwordHash ? { passwordHash } : {}),
      ...(pinHash ? { pinHash } : {}),
    });

    await userRepository.revokeAllForUser(id);

    await auditService.log({
      branchId,
      userId: actorId,
      action: 'USER_UPDATED',
      entityType: 'USER',
      entityId: updated.id,
      before: {
        fullName: existing.fullName,
        roleCode: existing.role.code,
        useCustomPermissions: existing.useCustomPermissions,
        isActive: existing.isActive,
      },
      after: {
        fullName: updated.fullName,
        roleCode: updated.role.code,
        useCustomPermissions: updated.useCustomPermissions,
        customPermissions: data.useCustomPermissions ? data.customPermissions : undefined,
        isActive: updated.isActive,
        passwordChanged: Boolean(passwordHash),
        pinChanged: Boolean(pinHash),
      },
      ipAddress,
    });

    return {
      id: updated.id,
      branchId: updated.branchId,
      username: updated.username,
      email: updated.email,
      fullName: updated.fullName,
      roleCode: updated.role.code,
      roleName: updated.role.name,
      useCustomPermissions: updated.useCustomPermissions,
      customPermissions: data.useCustomPermissions ? data.customPermissions ?? [] : [],
      isActive: updated.isActive,
    };
  },

  async deleteUser(
    id: string,
    branchId: string,
    actorId: string,
    ipAddress?: string
  ) {
    if (id === actorId) {
      throw new ServiceError(400, 'BadRequest', 'You cannot delete your own active account');
    }

    const existing = await userRepository.findByIdInBranch(id, branchId);
    if (!existing) {
      throw new ServiceError(404, 'NotFound', 'User not found');
    }

    if (existing.role.code === 'ADMIN' && existing.isActive) {
      const adminCount = await userRepository.countActiveAdmins(branchId);
      if (adminCount <= 1) {
        throw new ServiceError(409, 'Conflict', 'Cannot delete the last active administrator');
      }
    }

    const archivedUsername = `${existing.username}__deleted_${Date.now()}`;
    await userRepository.softDeleteUser(id, archivedUsername);

    await auditService.log({
      branchId,
      userId: actorId,
      action: 'USER_DELETED',
      entityType: 'USER',
      entityId: id,
      before: {
        username: existing.username,
        fullName: existing.fullName,
        roleCode: existing.role.code,
      },
      ipAddress,
    });
  },
};
