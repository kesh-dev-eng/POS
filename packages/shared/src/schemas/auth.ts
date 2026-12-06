import { z } from 'zod';
import type { PermissionCode, RoleCode } from '../rbac.js';

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username or email is required'),
  password: z.string().min(1, 'Password is required'),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const pinLoginSchema = z.object({
  username: z.string().trim().min(1, 'Username or email is required'),
  pin: z.string().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits'),
});

export type PinLoginInput = z.infer<typeof pinLoginSchema>;

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;

export const createUserSchema = z.object({
  username: z.string().trim().min(3).max(50),
  email: z.string().email().optional().or(z.literal('')),
  fullName: z.string().trim().min(2).max(100),
  password: z.string().min(6).max(100),
  pin: z.string().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits').optional(),
  roleCode: z.enum(['ADMIN', 'MANAGER', 'CASHIER']),
  useCustomPermissions: z.boolean().default(false),
  customPermissions: z.array(z.string()).optional(),
  isActive: z.boolean().default(true),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  email: z.string().email().optional().or(z.literal('')),
  fullName: z.string().trim().min(2).max(100),
  password: z.string().min(6).max(100).optional().or(z.literal('')),
  pin: z.string().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits').optional().or(z.literal('')),
  roleCode: z.enum(['ADMIN', 'MANAGER', 'CASHIER']),
  useCustomPermissions: z.boolean().default(false),
  customPermissions: z.array(z.string()).optional(),
  isActive: z.boolean().default(true),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export interface AuthUser {
  id: string;
  branchId: string;
  username: string;
  email: string | null;
  fullName: string;
  roleCode: RoleCode;
  roleName: string;
  permissions: PermissionCode[];
  isActive: boolean;
}

export interface AuthResponse {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}
