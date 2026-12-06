import { execSync } from 'node:child_process';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_CODES,
  type RoleCode,
} from '@pos/shared';
import { prisma } from './prisma.js';

async function hasUsersTable(): Promise<boolean> {
  try {
    const rows = await prisma.$queryRaw<Array<{ cnt: bigint }>>`
      SELECT COUNT(*) AS cnt
      FROM information_schema.tables
      WHERE table_schema = DATABASE()
        AND table_name = 'users'
    `;
    return Number(rows[0]?.cnt ?? 0) > 0;
  } catch {
    return false;
  }
}

function pushPrismaSchema() {
  const schemaPath = path.resolve(import.meta.dirname, '../../prisma/schema.prisma');
  const rootDir = path.resolve(import.meta.dirname, '../../../../');
  execSync(`npx prisma db push --skip-generate --schema="${schemaPath}"`, {
    cwd: rootDir,
    stdio: 'inherit',
  });
}

async function seedEssentialSystemData() {
  const branch = await prisma.branch.upsert({
    where: { code: 'MAIN' },
    update: {},
    create: {
      code: 'MAIN',
      name: 'ATLAS POS Main Store',
      isDefault: true,
    },
  });

  await prisma.location.upsert({
    where: { code: 'SHOP' },
    update: {},
    create: { branchId: branch.id, code: 'SHOP', name: 'Shop Floor', isDefault: true },
  });

  await prisma.location.upsert({
    where: { code: 'WH' },
    update: {},
    create: { branchId: branch.id, code: 'WH', name: 'Main Warehouse', isDefault: false },
  });

  const permIds = new Map<string, string>();
  for (const code of ALL_PERMISSIONS) {
    const [moduleName] = code.split(':');
    const perm = await prisma.permission.upsert({
      where: { code },
      update: {},
      create: {
        branchId: branch.id,
        code,
        name: code.replace(':', ' ').toUpperCase(),
        module: moduleName,
      },
    });
    permIds.set(code, perm.id);
  }

  const roleDefs: Array<{ code: RoleCode; name: string; description: string }> = [
    { code: ROLE_CODES.ADMIN, name: 'Administrator', description: 'Full system access' },
    { code: ROLE_CODES.MANAGER, name: 'Store Manager', description: 'Operations, approvals, purchasing, reports' },
    { code: ROLE_CODES.CASHIER, name: 'Cashier', description: 'POS checkout, holds, customer lookup' },
  ];

  const roleIds = new Map<RoleCode, string>();
  for (const def of roleDefs) {
    const role = await prisma.role.upsert({
      where: { code: def.code },
      update: {},
      create: { branchId: branch.id, ...def },
    });
    roleIds.set(def.code, role.id);

    for (const permCode of DEFAULT_ROLE_PERMISSIONS[def.code]) {
      const permissionId = permIds.get(permCode);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { branchId: branch.id, roleId: role.id, permissionId },
      });
    }
  }

  const defaultUsers = [
    {
      username: 'admin',
      email: 'admin@atlaspos.local',
      fullName: 'Store Administrator',
      password: 'Admin@123',
      pin: '1111',
      roleCode: ROLE_CODES.ADMIN,
    },
    {
      username: 'manager',
      email: 'manager@atlaspos.local',
      fullName: 'Floor Manager',
      password: 'Manager@123',
      pin: '2222',
      roleCode: ROLE_CODES.MANAGER,
    },
    {
      username: 'cashier',
      email: 'cashier@atlaspos.local',
      fullName: 'Counter Cashier 1',
      password: 'Cashier@123',
      pin: '3333',
      roleCode: ROLE_CODES.CASHIER,
    },
  ];

  for (const u of defaultUsers) {
    const passwordHash = await bcrypt.hash(u.password, 10);
    const pinHash = await bcrypt.hash(u.pin, 10);
    await prisma.user.upsert({
      where: { username: u.username },
      update: {},
      create: {
        branchId: branch.id,
        username: u.username,
        email: u.email,
        fullName: u.fullName,
        passwordHash,
        pinHash,
        roleId: roleIds.get(u.roleCode)!,
        isActive: true,
      },
    });
  }

  await prisma.setting.upsert({
    where: { branchId: branch.id },
    update: {},
    create: {
      branchId: branch.id,
      storeName: 'ATLAS POS',
      storeAddress: '',
      storePhone: '',
      storeTaxNumber: '',
      currency: 'LKR',
      currencyDecimals: 2,
      timezone: 'UTC',
      taxInclusive: false,
      defaultTaxRatePercent: 10,
      cashierMaxDiscountPercent: 5,
      receiptHeader: 'ATLAS POS\nQuality Tools & Building Supplies',
      receiptFooter: 'Thank you for your business!',
      roundingMode: 'NONE',
    },
  });

  const sequences = [
    { key: 'INVOICE', prefix: 'INV-' },
    { key: 'QUOTATION', prefix: 'QUO-' },
    { key: 'PURCHASE_ORDER', prefix: 'PO-' },
    { key: 'GRN', prefix: 'GRN-' },
    { key: 'REFUND', prefix: 'RET-' },
    { key: 'STOCKTAKE', prefix: 'STK-' },
  ];
  for (const seq of sequences) {
    await prisma.numberSequence.upsert({
      where: { branchId_key: { branchId: branch.id, key: seq.key } },
      update: {},
      create: { branchId: branch.id, key: seq.key, prefix: seq.prefix, nextValue: 1, padLength: 6 },
    });
  }

  const units = [
    { code: 'PCS', name: 'Piece', allowFractional: false, decimalPrecision: 0 },
    { code: 'BOX', name: 'Box', allowFractional: false, decimalPrecision: 0 },
    { code: 'CTN', name: 'Carton', allowFractional: false, decimalPrecision: 0 },
    { code: 'BAG', name: 'Bag', allowFractional: false, decimalPrecision: 0 },
    { code: 'M', name: 'Meter', allowFractional: true, decimalPrecision: 2 },
    { code: 'FT', name: 'Foot', allowFractional: true, decimalPrecision: 2 },
    { code: 'KG', name: 'Kilogram', allowFractional: true, decimalPrecision: 3 },
    { code: 'TON', name: 'Metric Ton', allowFractional: true, decimalPrecision: 3 },
    { code: 'L', name: 'Litre', allowFractional: true, decimalPrecision: 2 },
    { code: 'CUBE', name: 'Cube (m³)', allowFractional: true, decimalPrecision: 3 },
  ];
  for (const u of units) {
    await prisma.unit.upsert({
      where: { code: u.code },
      update: {},
      create: { branchId: branch.id, ...u },
    });
  }

  for (const tier of [
    { code: 'RETAIL', name: 'Retail' },
    { code: 'CONTRACTOR', name: 'Contractor' },
    { code: 'WHOLESALE', name: 'Wholesale' },
  ]) {
    await prisma.priceTier.upsert({
      where: { code: tier.code },
      update: {},
      create: { branchId: branch.id, ...tier },
    });
  }
}

export async function bootstrapDatabase() {
  const exists = await hasUsersTable();
  if (!exists) {
    console.log('Database tables missing — creating ATLAS POS schema automatically...');
    pushPrismaSchema();
  }

  const userCount = await prisma.user.count();
  if (userCount === 0) {
    console.log('Empty database detected — seeding essential ATLAS POS system data...');
    await seedEssentialSystemData();
  }
}
