import type { UpsertCustomerInput, UpsertProductInput } from '@pos/shared';
import { prisma } from '../lib/prisma.js';

export const catalogRepository = {
  async getDashboardData(branchId: string) {
    const [productCount, customerCount, staffCount, locations, products] = await Promise.all([
      prisma.product.count({ where: { branchId, deletedAt: null, isActive: true } }),
      prisma.customer.count({ where: { branchId, deletedAt: null } }),
      prisma.user.count({ where: { branchId, deletedAt: null, isActive: true } }),
      prisma.location.findMany({ where: { branchId, deletedAt: null }, orderBy: { isDefault: 'desc' } }),
      prisma.product.findMany({
        where: { branchId, deletedAt: null, isActive: true },
        select: {
          id: true,
          sku: true,
          name: true,
          costMinor: true,
          retailPriceMinor: true,
          reorderLevel: true,
          baseUnit: { select: { code: true } },
          stockLevels: { select: { quantity: true } },
        },
      }),
    ]);

    return { productCount, customerCount, staffCount, locations, products };
  },

  listCategories(branchId: string) {
    return prisma.category.findMany({
      where: { branchId, deletedAt: null },
      orderBy: { name: 'asc' },
    });
  },

  findCategoryByName(branchId: string, name: string) {
    return prisma.category.findFirst({
      where: { branchId, name, deletedAt: null },
    });
  },

  createCategory(branchId: string, name: string) {
    return prisma.category.create({
      data: { branchId, name },
    });
  },

  listBrands(branchId: string) {
    return prisma.brand.findMany({
      where: { branchId, deletedAt: null },
      orderBy: { name: 'asc' },
    });
  },

  findBrandByName(branchId: string, name: string) {
    return prisma.brand.findFirst({
      where: { branchId, name, deletedAt: null },
    });
  },

  createBrand(branchId: string, name: string) {
    return prisma.brand.create({
      data: { branchId, name },
    });
  },

  listUnits(branchId: string) {
    return prisma.unit.findMany({
      where: { branchId, deletedAt: null },
      orderBy: { code: 'asc' },
    });
  },

  listLocations(branchId: string) {
    return prisma.location.findMany({
      where: { branchId, deletedAt: null },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
  },

  listCustomerGroups(branchId: string) {
    return prisma.customerGroup.findMany({
      where: { branchId, deletedAt: null },
      orderBy: { name: 'asc' },
    });
  },

  findProductByBarcodeOrSku(branchId: string, code: string) {
    return prisma.product.findFirst({
      where: {
        branchId,
        deletedAt: null,
        isActive: true,
        OR: [
          { sku: code },
          { barcodes: { some: { barcode: code, deletedAt: null } } },
        ],
      },
      include: {
        category: { select: { id: true, name: true } },
        brand: { select: { id: true, name: true } },
        baseUnit: { select: { id: true, code: true, name: true, allowFractional: true } },
        barcodes: { select: { barcode: true, isPrimary: true } },
        stockLevels: { select: { quantity: true } },
      },
    });
  },

  async listProducts(params: {
    branchId: string;
    q?: string;
    categoryId?: string;
    page: number;
    pageSize: number;
  }) {
    const where = {
      branchId: params.branchId,
      deletedAt: null,
      ...(params.categoryId ? { categoryId: params.categoryId } : {}),
      ...(params.q
        ? {
            OR: [
              { sku: { contains: params.q } },
              { name: { contains: params.q } },
              { barcodes: { some: { barcode: { contains: params.q } } } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: {
          category: { select: { id: true, name: true } },
          brand: { select: { id: true, name: true } },
          baseUnit: { select: { id: true, code: true, name: true, allowFractional: true } },
          barcodes: { select: { barcode: true, isPrimary: true } },
          stockLevels: {
            select: {
              quantity: true,
              location: { select: { id: true, code: true, name: true } },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
      prisma.product.count({ where }),
    ]);

    return { rows, total };
  },

  findProductById(id: string, branchId: string) {
    return prisma.product.findFirst({
      where: { id, branchId, deletedAt: null },
      include: { barcodes: true },
    });
  },

  findProductBySku(sku: string) {
    return prisma.product.findUnique({ where: { sku } });
  },

  findBarcodeConflict(barcode: string, excludeProductId?: string) {
    return prisma.productBarcode.findFirst({
      where: {
        barcode,
        ...(excludeProductId ? { productId: { not: excludeProductId } } : {}),
      },
    });
  },

  async createProductWithStock(
    branchId: string,
    userId: string,
    data: UpsertProductInput
  ) {
    const defaultLoc = await prisma.location.findFirst({
      where: { branchId, deletedAt: null },
      orderBy: { isDefault: 'desc' },
    });

    return prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          branchId,
          sku: data.sku,
          name: data.name,
          categoryId: data.categoryId || null,
          brandId: data.brandId || null,
          baseUnitId: data.baseUnitId,
          taxRatePercent: data.taxRatePercent,
          costMinor: data.costMinor,
          retailPriceMinor: data.retailPriceMinor,
          reorderLevel: data.reorderLevel,
          isActive: data.isActive,
          ...(data.barcode
            ? {
                barcodes: {
                  create: { branchId, barcode: data.barcode, isPrimary: true },
                },
              }
            : {}),
        },
      });

      if (defaultLoc && data.initialStock > 0) {
        await tx.stockLevel.create({
          data: {
            branchId,
            productId: product.id,
            locationId: defaultLoc.id,
            quantity: data.initialStock,
          },
        });
        await tx.stockMovement.create({
          data: {
            branchId,
            productId: product.id,
            locationId: defaultLoc.id,
            type: 'ADJUSTMENT',
            quantityDelta: data.initialStock,
            unitCostMinor: data.costMinor,
            reason: 'Initial opening stock',
            createdById: userId,
          },
        });
      }

      return product;
    });
  },

  async updateProductWithBarcode(
    id: string,
    branchId: string,
    data: UpsertProductInput,
    existingBarcodes: Array<{ id: string; barcode: string; isPrimary: boolean }>
  ) {
    return prisma.$transaction(async (tx) => {
      const prod = await tx.product.update({
        where: { id },
        data: {
          sku: data.sku,
          name: data.name,
          categoryId: data.categoryId || null,
          brandId: data.brandId || null,
          baseUnitId: data.baseUnitId,
          taxRatePercent: data.taxRatePercent,
          costMinor: data.costMinor,
          retailPriceMinor: data.retailPriceMinor,
          reorderLevel: data.reorderLevel,
          isActive: data.isActive,
        },
      });

      if (data.barcode) {
        const primary = existingBarcodes.find((b) => b.isPrimary);
        if (primary && primary.barcode !== data.barcode) {
          await tx.productBarcode.update({
            where: { id: primary.id },
            data: { barcode: data.barcode },
          });
        } else if (!primary) {
          await tx.productBarcode.create({
            data: { branchId, productId: id, barcode: data.barcode, isPrimary: true },
          });
        }
      }

      return prod;
    });
  },

  findLocationById(id: string, branchId: string) {
    return prisma.location.findFirst({
      where: { id, branchId, deletedAt: null },
    });
  },

  async adjustStockTransactional(params: {
    branchId: string;
    userId: string;
    productId: string;
    locationId: string;
    quantityDelta: number;
    unitCostMinor: number;
    reason: string;
    onInsufficient: (currentQty: number) => never;
  }) {
    return prisma.$transaction(async (tx) => {
      const level = await tx.stockLevel.findUnique({
        where: {
          productId_locationId: {
            productId: params.productId,
            locationId: params.locationId,
          },
        },
      });
      const currentQty = level ? Number(level.quantity) : 0;
      const nextQty = currentQty + params.quantityDelta;
      if (nextQty < 0) {
        params.onInsufficient(currentQty);
      }

      await tx.stockLevel.upsert({
        where: {
          productId_locationId: {
            productId: params.productId,
            locationId: params.locationId,
          },
        },
        update: { quantity: nextQty },
        create: {
          branchId: params.branchId,
          productId: params.productId,
          locationId: params.locationId,
          quantity: nextQty,
        },
      });

      await tx.stockMovement.create({
        data: {
          branchId: params.branchId,
          productId: params.productId,
          locationId: params.locationId,
          type: 'ADJUSTMENT',
          quantityDelta: params.quantityDelta,
          unitCostMinor: params.unitCostMinor,
          reason: params.reason,
          createdById: params.userId,
        },
      });

      return { currentQty, nextQty };
    });
  },

  listCustomers(branchId: string) {
    return prisma.customer.findMany({
      where: { branchId, deletedAt: null },
      include: {
        customerGroup: { select: { id: true, name: true, priceTier: { select: { name: true } } } },
      },
      orderBy: { name: 'asc' },
    });
  },

  findCustomerById(id: string, branchId: string) {
    return prisma.customer.findFirst({ where: { id, branchId, deletedAt: null } });
  },

  findCustomerByCode(code: string) {
    return prisma.customer.findUnique({ where: { code } });
  },

  createCustomer(branchId: string, data: UpsertCustomerInput) {
    return prisma.customer.create({
      data: {
        branchId,
        code: data.code,
        name: data.name,
        phone: data.phone || null,
        email: data.email || null,
        address: data.address || null,
        taxNumber: data.taxNumber || null,
        customerGroupId: data.customerGroupId || null,
        creditLimitMinor: data.creditLimitMinor,
        paymentTermsDays: data.paymentTermsDays,
      },
    });
  },

  updateCustomer(id: string, data: UpsertCustomerInput) {
    return prisma.customer.update({
      where: { id },
      data: {
        code: data.code,
        name: data.name,
        phone: data.phone || null,
        email: data.email || null,
        address: data.address || null,
        taxNumber: data.taxNumber || null,
        customerGroupId: data.customerGroupId || null,
        creditLimitMinor: data.creditLimitMinor,
        paymentTermsDays: data.paymentTermsDays,
      },
    });
  },
};
