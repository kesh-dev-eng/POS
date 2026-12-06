import { prisma } from '../lib/prisma.js';

export const userRepository = {
  async findByUsernameWithRole(identifier: string) {
    return prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [{ username: identifier }, { email: identifier }],
      },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
        userPermissions: {
          include: { permission: true },
        },
      },
    });
  },

  async findByIdWithRole(id: string) {
    return prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
        userPermissions: {
          include: { permission: true },
        },
      },
    });
  },

  async listByBranch(branchId: string) {
    return prisma.user.findMany({
      where: { branchId, deletedAt: null },
      include: {
        role: { select: { id: true, code: true, name: true } },
        userPermissions: {
          include: { permission: { select: { code: true } } },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  },

  async listPermissions(branchId: string) {
    return prisma.permission.findMany({
      where: { branchId, deletedAt: null },
      orderBy: [{ module: 'asc' }, { code: 'asc' }],
    });
  },

  async updateLastLogin(userId: string) {
    return prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date() },
    });
  },

  async createRefreshToken(data: {
    id: string;
    branchId: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }) {
    return prisma.refreshToken.create({ data });
  },

  async findValidRefreshToken(tokenHash: string) {
    return prisma.refreshToken.findFirst({
      where: {
        tokenHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
  },

  async revokeRefreshToken(id: string) {
    return prisma.refreshToken.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
  },

  async revokeAllForUser(userId: string) {
    return prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  async listRoles(branchId: string) {
    return prisma.role.findMany({
      where: { branchId, deletedAt: null },
      include: {
        permissions: {
          include: { permission: { select: { code: true, name: true, module: true } } },
        },
      },
      orderBy: { code: 'asc' },
    });
  },

  async findRoleByCode(code: string) {
    return prisma.role.findUnique({ where: { code } });
  },

  async findByIdInBranch(id: string, branchId: string) {
    return prisma.user.findFirst({
      where: { id, branchId, deletedAt: null },
      include: {
        role: { select: { code: true, name: true } },
        userPermissions: { include: { permission: { select: { code: true } } } },
      },
    });
  },

  async createUserWithPermissions(data: {
    branchId: string;
    username: string;
    email: string | null;
    fullName: string;
    passwordHash: string;
    pinHash: string | null;
    roleId: string;
    useCustomPermissions: boolean;
    permissionIds: string[];
    isActive: boolean;
  }) {
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          branchId: data.branchId,
          username: data.username,
          email: data.email,
          fullName: data.fullName,
          passwordHash: data.passwordHash,
          pinHash: data.pinHash,
          roleId: data.roleId,
          useCustomPermissions: data.useCustomPermissions,
          isActive: data.isActive,
        },
        include: { role: { select: { code: true, name: true } } },
      });

      if (data.useCustomPermissions && data.permissionIds.length > 0) {
        await tx.userPermission.createMany({
          data: data.permissionIds.map((permissionId) => ({
            branchId: data.branchId,
            userId: user.id,
            permissionId,
          })),
        });
      }

      return user;
    });
  },

  async updateUserWithPermissions(
    id: string,
    branchId: string,
    data: {
      email: string | null;
      fullName: string;
      roleId: string;
      useCustomPermissions: boolean;
      permissionIds: string[];
      isActive: boolean;
      passwordHash?: string;
      pinHash?: string;
    }
  ) {
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          email: data.email,
          fullName: data.fullName,
          roleId: data.roleId,
          useCustomPermissions: data.useCustomPermissions,
          isActive: data.isActive,
          ...(data.passwordHash ? { passwordHash: data.passwordHash } : {}),
          ...(data.pinHash ? { pinHash: data.pinHash } : {}),
        },
        include: { role: { select: { code: true, name: true } } },
      });

      await tx.userPermission.deleteMany({ where: { userId: id } });
      if (data.useCustomPermissions && data.permissionIds.length > 0) {
        await tx.userPermission.createMany({
          data: data.permissionIds.map((permissionId) => ({
            branchId,
            userId: id,
            permissionId,
          })),
        });
      }

      return user;
    });
  },

  async countActiveAdmins(branchId: string) {
    return prisma.user.count({
      where: {
        branchId,
        deletedAt: null,
        isActive: true,
        role: { code: 'ADMIN' },
      },
    });
  },

  async softDeleteUser(id: string, archivedUsername: string) {
    return prisma.$transaction(async (tx) => {
      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.userPermission.deleteMany({ where: { userId: id } });
      return tx.user.update({
        where: { id },
        data: {
          username: archivedUsername,
          email: null,
          isActive: false,
          deletedAt: new Date(),
        },
      });
    });
  },
};
