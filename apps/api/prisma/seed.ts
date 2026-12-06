import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_CODES,
  type RoleCode,
} from '@pos/shared';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Hardware POS database...');

  // 1. Default Branch
  const branch = await prisma.branch.upsert({
    where: { code: 'MAIN' },
    update: {},
    create: {
      code: 'MAIN',
      name: 'Main Hardware Store',
      isDefault: true,
    },
  });

  // 2. Locations
  const shopFloor = await prisma.location.upsert({
    where: { code: 'SHOP' },
    update: {},
    create: {
      branchId: branch.id,
      code: 'SHOP',
      name: 'Shop Floor',
      isDefault: true,
    },
  });

  await prisma.location.upsert({
    where: { code: 'WH' },
    update: {},
    create: {
      branchId: branch.id,
      code: 'WH',
      name: 'Main Warehouse',
      isDefault: false,
    },
  });

  // 3. Permissions
  const permissionRecords = new Map<string, string>();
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
    permissionRecords.set(code, perm.id);
  }

  // 4. Roles & RolePermissions
  const roleDefinitions: Array<{ code: RoleCode; name: string; description: string }> = [
    { code: ROLE_CODES.ADMIN, name: 'Administrator', description: 'Full system access' },
    { code: ROLE_CODES.MANAGER, name: 'Store Manager', description: 'Operations, approvals, purchasing, reports' },
    { code: ROLE_CODES.CASHIER, name: 'Cashier', description: 'POS checkout, holds, customer lookup' },
  ];

  const roleIds = new Map<RoleCode, string>();
  for (const def of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { code: def.code },
      update: { name: def.name, description: def.description },
      create: {
        branchId: branch.id,
        code: def.code,
        name: def.name,
        description: def.description,
      },
    });
    roleIds.set(def.code, role.id);

    const perms = DEFAULT_ROLE_PERMISSIONS[def.code];
    for (const permCode of perms) {
      const permId = permissionRecords.get(permCode);
      if (!permId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
        update: {},
        create: {
          branchId: branch.id,
          roleId: role.id,
          permissionId: permId,
        },
      });
    }
  }

  // 5. Default Users
  const seedUsers = [
    {
      username: 'admin',
      email: 'admin@hardwarepos.local',
      fullName: 'Store Administrator',
      password: 'Admin@123',
      pin: '1111',
      roleCode: ROLE_CODES.ADMIN,
    },
    {
      username: 'manager',
      email: 'manager@hardwarepos.local',
      fullName: 'Floor Manager',
      password: 'Manager@123',
      pin: '2222',
      roleCode: ROLE_CODES.MANAGER,
    },
    {
      username: 'cashier',
      email: 'cashier@hardwarepos.local',
      fullName: 'Counter Cashier 1',
      password: 'Cashier@123',
      pin: '3333',
      roleCode: ROLE_CODES.CASHIER,
    },
  ];

  let adminUserId = '';
  for (const u of seedUsers) {
    const passwordHash = await bcrypt.hash(u.password, 10);
    const pinHash = await bcrypt.hash(u.pin, 10);
    const roleId = roleIds.get(u.roleCode)!;

    const user = await prisma.user.upsert({
      where: { username: u.username },
      update: {},
      create: {
        branchId: branch.id,
        username: u.username,
        email: u.email,
        fullName: u.fullName,
        passwordHash,
        pinHash,
        roleId,
        isActive: true,
      },
    });
    if (u.username === 'admin') adminUserId = user.id;
  }

  // 6. Store Settings
  await prisma.setting.upsert({
    where: { branchId: branch.id },
    update: {},
    create: {
      branchId: branch.id,
      storeName: 'ATLAS POS',
      storeAddress: '100 Industrial Way, Suite 1',
      storePhone: '+1-555-0100',
      storeTaxNumber: 'TAX-9001234',
      currency: 'LKR',
      currencyDecimals: 2,
      timezone: 'UTC',
      taxInclusive: false,
      defaultTaxRatePercent: 10,
      cashierMaxDiscountPercent: 5,
      receiptHeader: 'ATLAS POS\nQuality Tools & Building Supplies',
      receiptFooter: 'Thank you for building with us! Returns within 14 days with receipt.',
      roundingMode: 'NONE',
    },
  });

  // 7. Number Sequences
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
      create: {
        branchId: branch.id,
        key: seq.key,
        prefix: seq.prefix,
        nextValue: 1,
        padLength: 6,
      },
    });
  }

  // 8. Units of Measure
  const unitDefs = [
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
  const unitIds = new Map<string, string>();
  for (const u of unitDefs) {
    const unit = await prisma.unit.upsert({
      where: { code: u.code },
      update: {},
      create: { branchId: branch.id, ...u },
    });
    unitIds.set(u.code, unit.id);
  }

  // 9. Price Tiers
  const tierDefs = [
    { code: 'RETAIL', name: 'Retail' },
    { code: 'CONTRACTOR', name: 'Contractor' },
    { code: 'WHOLESALE', name: 'Wholesale' },
  ];
  const tierIds = new Map<string, string>();
  for (const t of tierDefs) {
    const tier = await prisma.priceTier.upsert({
      where: { code: t.code },
      update: {},
      create: { branchId: branch.id, ...t },
    });
    tierIds.set(t.code, tier.id);
  }

  // 10. Categories & Brands
  const existingCategories = await prisma.category.findMany({ where: { branchId: branch.id } });
  const catMap = new Map(existingCategories.map((c) => [c.name, c.id]));
  for (const name of ['Hand Tools', 'Power Tools', 'Fasteners', 'Electrical', 'Plumbing', 'Paint & Adhesives', 'Sand & Gravel']) {
    if (!catMap.has(name)) {
      const cat = await prisma.category.create({ data: { branchId: branch.id, name } });
      catMap.set(name, cat.id);
    }
  }

  const existingBrands = await prisma.brand.findMany({ where: { branchId: branch.id } });
  const brandMap = new Map(existingBrands.map((b) => [b.name, b.id]));
  for (const name of ['DeWalt', 'Bosch', 'Stanley', '3M', 'Generic']) {
    if (!brandMap.has(name)) {
      const brand = await prisma.brand.create({ data: { branchId: branch.id, name } });
      brandMap.set(name, brand.id);
    }
  }

  // 11. Sample + 500 Realistic Hardware Products (idempotent)
  const ctnUnit = await prisma.unit.upsert({
    where: { code: 'CTN' },
    update: {},
    create: { branchId: branch.id, code: 'CTN', name: 'Carton', allowFractional: false, decimalPrecision: 0 },
  });
  unitIds.set('CTN', ctnUnit.id);

  const sampleProducts = [
    {
      sku: 'HW-HAM-001',
      name: 'Stanley Claw Hammer 16oz',
      barcode: '8901001000011',
      categoryName: 'Hand Tools',
      brandName: 'Stanley',
      unitCode: 'PCS',
      costMinor: 850,
      retailPriceMinor: 1499,
      reorderLevel: 10,
      initialStock: 25,
    },
    {
      sku: 'HW-CBL-002',
      name: '2.5mm Twin & Earth Electrical Cable (per Meter)',
      barcode: '8901001000028',
      categoryName: 'Electrical',
      brandName: 'Generic',
      unitCode: 'M',
      costMinor: 120,
      retailPriceMinor: 225,
      reorderLevel: 50,
      initialStock: 200,
    },
    {
      sku: 'HW-SCR-003',
      name: 'Drywall Screws 3.5x25mm (Box of 100)',
      barcode: '8901001000035',
      categoryName: 'Fasteners',
      brandName: 'Generic',
      unitCode: 'BOX',
      costMinor: 300,
      retailPriceMinor: 550,
      reorderLevel: 20,
      initialStock: 60,
    },
    {
      sku: 'HW-PNT-004',
      name: 'Interior Matte White Paint (Litre)',
      barcode: '8901001000042',
      categoryName: 'Paint & Adhesives',
      brandName: '3M',
      unitCode: 'L',
      costMinor: 600,
      retailPriceMinor: 1150,
      reorderLevel: 15,
      initialStock: 40,
    },
    {
      sku: 'HW-DRL-005',
      name: 'DeWalt 20V Cordless Hammer Drill',
      barcode: '8901001000059',
      categoryName: 'Power Tools',
      brandName: 'DeWalt',
      unitCode: 'PCS',
      costMinor: 9500,
      retailPriceMinor: 14900,
      reorderLevel: 3,
      initialStock: 8,
    },
  ];

  const templates = [
    { prefix: 'PVC Pipe', cat: 'Plumbing', brand: 'Generic', unit: 'M', cost: 180, price: 320 },
    { prefix: 'CPVC Elbow 90°', cat: 'Plumbing', brand: 'Generic', unit: 'PCS', cost: 45, price: 95 },
    { prefix: 'Ball Valve Brass', cat: 'Plumbing', brand: 'Stanley', unit: 'PCS', cost: 650, price: 1150 },
    { prefix: 'Copper Wire', cat: 'Electrical', brand: 'Generic', unit: 'M', cost: 140, price: 250 },
    { prefix: 'MCB Breaker', cat: 'Electrical', brand: 'Bosch', unit: 'PCS', cost: 520, price: 890 },
    { prefix: 'LED Floodlight', cat: 'Electrical', brand: 'Bosch', unit: 'PCS', cost: 1800, price: 2950 },
    { prefix: 'Hex Bolt M8', cat: 'Fasteners', brand: 'Generic', unit: 'BOX', cost: 420, price: 750 },
    { prefix: 'Wood Screw', cat: 'Fasteners', brand: 'Generic', unit: 'KG', cost: 380, price: 680 },
    { prefix: 'Anchor Bolt', cat: 'Fasteners', brand: 'Generic', unit: 'PCS', cost: 35, price: 75 },
    { prefix: 'Enamel Paint', cat: 'Paint & Adhesives', brand: '3M', unit: 'L', cost: 720, price: 1290 },
    { prefix: 'Epoxy Adhesive', cat: 'Paint & Adhesives', brand: '3M', unit: 'PCS', cost: 310, price: 590 },
    { prefix: 'Angle Grinder Disc', cat: 'Power Tools', brand: 'DeWalt', unit: 'PCS', cost: 190, price: 350 },
    { prefix: 'Combination Spanner', cat: 'Hand Tools', brand: 'Stanley', unit: 'PCS', cost: 480, price: 850 },
  ];
  const sizes = ['10mm', '12mm', '16mm', '20mm', '25mm', '32mm', '40mm', '50mm', '63mm', '75mm'];
  const grades = ['Std', 'Heavy', 'Pro', 'Galv'];

  const totalExisting = await prisma.product.count();
  if (totalExisting < 500) {
    for (let i = 1; i <= 500; i++) {
      const base = sampleProducts[i - 1];
      const tpl = templates[(i - 1) % templates.length];
      const size = sizes[(i - 1) % sizes.length];
      const grade = grades[Math.floor((i - 1) / sizes.length) % grades.length];

      const sku = base ? base.sku : `HW-${String(i).padStart(4, '0')}`;
      const name = base ? base.name : `${tpl.prefix} ${size} ${grade} #${i}`;
      const barcode = base ? base.barcode : `890200${String(i).padStart(7, '0')}`;
      const catName = base ? base.categoryName : tpl.cat;
      const brandName = base ? base.brandName : tpl.brand;
      const unitCode = base ? base.unitCode : tpl.unit;
      const costMinor = base ? base.costMinor : tpl.cost + (i % 15) * 25;
      const retailPriceMinor = base ? base.retailPriceMinor : tpl.price + (i % 15) * 45;
      const reorderLevel = base ? base.reorderLevel : 5 + (i % 20);
      const initialStock = base ? base.initialStock : (i % 17 === 0 ? 0 : 10 + (i % 80));

      const existing = await prisma.product.findUnique({ where: { sku } });
      if (!existing) {
        const product = await prisma.product.create({
          data: {
            branchId: branch.id,
            sku,
            name,
            categoryId: catMap.get(catName),
            brandId: brandMap.get(brandName),
            baseUnitId: unitIds.get(unitCode)!,
            taxRatePercent: 10,
            costMinor,
            retailPriceMinor,
            reorderLevel,
            barcodes: {
              create: {
                branchId: branch.id,
                barcode,
                isPrimary: true,
              },
            },
            stockLevels: {
              create: {
                branchId: branch.id,
                locationId: shopFloor.id,
                quantity: initialStock,
              },
            },
            stockMovements: {
              create: {
                branchId: branch.id,
                locationId: shopFloor.id,
                type: 'ADJUSTMENT',
                quantityDelta: initialStock,
                unitCostMinor: costMinor,
                reason: 'Initial seed stock',
                createdById: adminUserId,
              },
            },
          },
        });

        const contractorTierId = tierIds.get('CONTRACTOR');
        if (contractorTierId) {
          await prisma.productPrice.create({
            data: {
              branchId: branch.id,
              productId: product.id,
              priceTierId: contractorTierId,
              priceMinor: Math.round(retailPriceMinor * 0.9),
            },
          });
        }
      }
    }
  }

  // 11b. Bulk Aggregates (Sand, Gravel, Quarry Dust in CUBE & KG)
  const bulkProducts = [
    {
      sku: 'AGG-SND-001',
      name: 'Washed River Sand (per Cube)',
      barcode: '8903001000015',
      categoryName: 'Sand & Gravel',
      brandName: 'Generic',
      unitCode: 'CUBE',
      costMinor: 8500,
      retailPriceMinor: 12000,
      reorderLevel: 5,
      initialStock: 40,
    },
    {
      sku: 'AGG-SND-002',
      name: 'Manufactured Sand / M-Sand (per KG)',
      barcode: '8903001000022',
      categoryName: 'Sand & Gravel',
      brandName: 'Generic',
      unitCode: 'KG',
      costMinor: 15,
      retailPriceMinor: 25,
      reorderLevel: 500,
      initialStock: 5000,
    },
    {
      sku: 'AGG-GRV-001',
      name: '20mm Crushed Gravel / Metal (per Cube)',
      barcode: '8903001000039',
      categoryName: 'Sand & Gravel',
      brandName: 'Generic',
      unitCode: 'CUBE',
      costMinor: 9500,
      retailPriceMinor: 13500,
      reorderLevel: 5,
      initialStock: 35,
    },
    {
      sku: 'AGG-GRV-002',
      name: '10mm Fine Gravel Chip (per KG)',
      barcode: '8903001000046',
      categoryName: 'Sand & Gravel',
      brandName: 'Generic',
      unitCode: 'KG',
      costMinor: 18,
      retailPriceMinor: 30,
      reorderLevel: 300,
      initialStock: 3000,
    },
    {
      sku: 'AGG-QRY-001',
      name: 'Quarry Dust (per Cube)',
      barcode: '8903001000053',
      categoryName: 'Sand & Gravel',
      brandName: 'Generic',
      unitCode: 'CUBE',
      costMinor: 6500,
      retailPriceMinor: 9500,
      reorderLevel: 4,
      initialStock: 25,
    },
  ];

  for (const p of bulkProducts) {
    const existing = await prisma.product.findUnique({ where: { sku: p.sku } });
    if (!existing) {
      await prisma.product.create({
        data: {
          branchId: branch.id,
          sku: p.sku,
          name: p.name,
          categoryId: catMap.get(p.categoryName),
          brandId: brandMap.get(p.brandName),
          baseUnitId: unitIds.get(p.unitCode)!,
          taxRatePercent: 10,
          costMinor: p.costMinor,
          retailPriceMinor: p.retailPriceMinor,
          reorderLevel: p.reorderLevel,
          barcodes: {
            create: { branchId: branch.id, barcode: p.barcode, isPrimary: true },
          },
          stockLevels: {
            create: { branchId: branch.id, locationId: shopFloor.id, quantity: p.initialStock },
          },
          stockMovements: {
            create: {
              branchId: branch.id,
              locationId: shopFloor.id,
              type: 'ADJUSTMENT',
              quantityDelta: p.initialStock,
              unitCostMinor: p.costMinor,
              reason: 'Initial aggregate seed stock',
              createdById: adminUserId,
            },
          },
        },
      });
    }
  }

  // 12. Sample Customer Group & Customers
  let contractorGroup = await prisma.customerGroup.findFirst({
    where: { branchId: branch.id, name: 'Contractors' },
  });
  if (!contractorGroup) {
    contractorGroup = await prisma.customerGroup.create({
      data: {
        branchId: branch.id,
        name: 'Contractors',
        priceTierId: tierIds.get('CONTRACTOR'),
      },
    });
  }

  await prisma.customer.upsert({
    where: { code: 'CUST-WALKIN' },
    update: {},
    create: {
      branchId: branch.id,
      code: 'CUST-WALKIN',
      name: 'Walk-in Customer',
    },
  });

  await prisma.customer.upsert({
    where: { code: 'CUST-001' },
    update: {},
    create: {
      branchId: branch.id,
      code: 'CUST-001',
      name: 'BuildRight Contractors LLC',
      phone: '+1-555-0199',
      email: 'accounts@buildright.local',
      customerGroupId: contractorGroup.id,
      creditLimitMinor: 500000, // $5,000.00
      paymentTermsDays: 30,
    },
  });

  // 13. Sample Supplier
  await prisma.supplier.upsert({
    where: { code: 'SUP-001' },
    update: {},
    create: {
      branchId: branch.id,
      code: 'SUP-001',
      name: 'National Hardware Distributors',
      phone: '+1-555-0200',
      email: 'orders@nhdist.local',
    },
  });

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
