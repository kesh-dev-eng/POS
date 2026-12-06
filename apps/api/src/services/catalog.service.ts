import type {
  AdjustStockInput,
  UpsertCustomerInput,
  UpsertProductInput,
} from '@pos/shared';
import { catalogRepository } from '../repositories/catalog.repository.js';
import { auditService } from './audit.service.js';

export class ServiceError extends Error {
  constructor(
    public statusCode: number,
    public errorCode: string,
    message: string
  ) {
    super(message);
  }
}

export const catalogService = {
  async createCategory(branchId: string, userId: string, name: string, ipAddress?: string) {
    const existing = await catalogRepository.findCategoryByName(branchId, name);
    if (existing) {
      throw new ServiceError(409, 'Conflict', `Category "${name}" already exists`);
    }
    const created = await catalogRepository.createCategory(branchId, name);
    await auditService.log({
      branchId,
      userId,
      action: 'CATEGORY_CREATED',
      entityType: 'CATEGORY',
      entityId: created.id,
      after: { name: created.name },
      ipAddress,
    });
    return created;
  },

  async createBrand(branchId: string, userId: string, name: string, ipAddress?: string) {
    const existing = await catalogRepository.findBrandByName(branchId, name);
    if (existing) {
      throw new ServiceError(409, 'Conflict', `Brand "${name}" already exists`);
    }
    const created = await catalogRepository.createBrand(branchId, name);
    await auditService.log({
      branchId,
      userId,
      action: 'BRAND_CREATED',
      entityType: 'BRAND',
      entityId: created.id,
      after: { name: created.name },
      ipAddress,
    });
    return created;
  },

  async getDashboardSummary(branchId: string) {
    const { productCount, customerCount, staffCount, locations, products } =
      await catalogRepository.getDashboardData(branchId);

    let lowStockCount = 0;
    let outOfStockCount = 0;
    let totalValuationMinor = 0;
    const lowStockItems: Array<{
      id: string;
      sku: string;
      name: string;
      unitCode: string;
      stockQty: number;
      reorderLevel: number;
    }> = [];

    for (const p of products) {
      const qty = p.stockLevels.reduce((sum, sl) => sum + Number(sl.quantity), 0);
      const reorder = Number(p.reorderLevel);
      totalValuationMinor += Math.round(qty * p.costMinor);
      if (qty <= 0) outOfStockCount++;
      if (qty <= reorder) {
        lowStockCount++;
        if (lowStockItems.length < 8) {
          lowStockItems.push({
            id: p.id,
            sku: p.sku,
            name: p.name,
            unitCode: p.baseUnit.code,
            stockQty: qty,
            reorderLevel: reorder,
          });
        }
      }
    }

    return {
      productCount,
      customerCount,
      staffCount,
      locationCount: locations.length,
      lowStockCount,
      outOfStockCount,
      totalValuationMinor,
      lowStockItems,
    };
  },

  async scanProduct(branchId: string, code: string) {
    const product = await catalogRepository.findProductByBarcodeOrSku(branchId, code);
    if (!product) {
      throw new ServiceError(404, 'NotFound', `No product found for "${code}"`);
    }

    const stockQty = product.stockLevels.reduce((sum, s) => sum + Number(s.quantity), 0);
    return {
      id: product.id,
      sku: product.sku,
      name: product.name,
      barcode:
        product.barcodes.find((b) => b.isPrimary)?.barcode ??
        product.barcodes[0]?.barcode ??
        code,
      categoryId: product.categoryId,
      categoryName: product.category?.name ?? 'Uncategorized',
      brandName: product.brand?.name ?? 'Generic',
      unitCode: product.baseUnit.code,
      unitName: product.baseUnit.name,
      allowFractional: product.baseUnit.allowFractional,
      costMinor: product.costMinor,
      retailPriceMinor: product.retailPriceMinor,
      taxRatePercent: Number(product.taxRatePercent),
      reorderLevel: Number(product.reorderLevel),
      stockQty,
    };
  },

  async listProducts(params: {
    branchId: string;
    q?: string;
    categoryId?: string;
    page: number;
    pageSize: number;
  }) {
    const { rows, total } = await catalogRepository.listProducts(params);
    return {
      items: rows.map((p) => {
        const stockQty = p.stockLevels.reduce((sum, s) => sum + Number(s.quantity), 0);
        return {
          id: p.id,
          sku: p.sku,
          name: p.name,
          barcode: p.barcodes.find((b) => b.isPrimary)?.barcode ?? p.barcodes[0]?.barcode ?? null,
          categoryId: p.categoryId,
          categoryName: p.category?.name ?? 'Uncategorized',
          brandId: p.brandId,
          brandName: p.brand?.name ?? 'Generic',
          baseUnitId: p.baseUnitId,
          unitCode: p.baseUnit.code,
          unitName: p.baseUnit.name,
          allowFractional: p.baseUnit.allowFractional,
          costMinor: p.costMinor,
          retailPriceMinor: p.retailPriceMinor,
          taxRatePercent: Number(p.taxRatePercent),
          reorderLevel: Number(p.reorderLevel),
          isActive: p.isActive,
          stockQty,
          stockByLocation: p.stockLevels.map((sl) => ({
            locationId: sl.location.id,
            locationCode: sl.location.code,
            locationName: sl.location.name,
            quantity: Number(sl.quantity),
          })),
        };
      }),
      total,
      page: params.page,
      pageSize: params.pageSize,
    };
  },

  async createProduct(branchId: string, userId: string, data: UpsertProductInput, ipAddress?: string) {
    const existingSku = await catalogRepository.findProductBySku(data.sku);
    if (existingSku) {
      throw new ServiceError(409, 'Conflict', 'SKU already exists');
    }
    if (data.barcode) {
      const dupBarcode = await catalogRepository.findBarcodeConflict(data.barcode);
      if (dupBarcode) {
        throw new ServiceError(409, 'Conflict', 'Barcode already assigned');
      }
    }

    const created = await catalogRepository.createProductWithStock(branchId, userId, data);

    await auditService.log({
      branchId,
      userId,
      action: 'PRODUCT_CREATED',
      entityType: 'PRODUCT',
      entityId: created.id,
      after: { sku: created.sku, name: created.name, retailPriceMinor: created.retailPriceMinor },
      ipAddress,
    });

    return created;
  },

  async updateProduct(
    id: string,
    branchId: string,
    userId: string,
    data: UpsertProductInput,
    ipAddress?: string
  ) {
    const existing = await catalogRepository.findProductById(id, branchId);
    if (!existing) {
      throw new ServiceError(404, 'NotFound', 'Product not found');
    }
    if (data.sku !== existing.sku) {
      const dupSku = await catalogRepository.findProductBySku(data.sku);
      if (dupSku) {
        throw new ServiceError(409, 'Conflict', 'SKU already exists');
      }
    }
    if (data.barcode) {
      const dupBarcode = await catalogRepository.findBarcodeConflict(data.barcode, id);
      if (dupBarcode) {
        throw new ServiceError(409, 'Conflict', 'Barcode already assigned to another product');
      }
    }

    const updated = await catalogRepository.updateProductWithBarcode(
      id,
      branchId,
      data,
      existing.barcodes
    );

    await auditService.log({
      branchId,
      userId,
      action: 'PRODUCT_UPDATED',
      entityType: 'PRODUCT',
      entityId: updated.id,
      before: {
        sku: existing.sku,
        name: existing.name,
        costMinor: existing.costMinor,
        retailPriceMinor: existing.retailPriceMinor,
      },
      after: {
        sku: updated.sku,
        name: updated.name,
        costMinor: updated.costMinor,
        retailPriceMinor: updated.retailPriceMinor,
      },
      ipAddress,
    });

    return updated;
  },

  async adjustStock(branchId: string, userId: string, data: AdjustStockInput, ipAddress?: string) {
    const [product, location] = await Promise.all([
      catalogRepository.findProductById(data.productId, branchId),
      catalogRepository.findLocationById(data.locationId, branchId),
    ]);
    if (!product) {
      throw new ServiceError(404, 'NotFound', 'Product not found');
    }
    if (!location) {
      throw new ServiceError(404, 'NotFound', 'Location not found');
    }

    const result = await catalogRepository.adjustStockTransactional({
      branchId,
      userId,
      productId: data.productId,
      locationId: data.locationId,
      quantityDelta: data.quantityDelta,
      unitCostMinor: product.costMinor,
      reason: data.reason,
      onInsufficient: (currentQty) => {
        throw new ServiceError(
          409,
          'InsufficientStock',
          `Insufficient stock: current ${currentQty}, adjustment ${data.quantityDelta}`
        );
      },
    });

    await auditService.log({
      branchId,
      userId,
      action: 'STOCK_ADJUSTED',
      entityType: 'PRODUCT',
      entityId: data.productId,
      before: { quantity: result.currentQty, locationId: data.locationId },
      after: {
        quantity: result.nextQty,
        quantityDelta: data.quantityDelta,
        reason: data.reason,
        locationId: data.locationId,
      },
      ipAddress,
    });

    return { productId: data.productId, locationId: data.locationId, quantity: result.nextQty };
  },

  async listCustomers(branchId: string) {
    const rows = await catalogRepository.listCustomers(branchId);
    return rows.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      phone: c.phone,
      email: c.email,
      address: c.address,
      taxNumber: c.taxNumber,
      customerGroupId: c.customerGroupId,
      groupName: c.customerGroup?.name ?? 'Retail',
      priceTierName: c.customerGroup?.priceTier?.name ?? 'Retail',
      creditLimitMinor: c.creditLimitMinor,
      balanceMinor: c.balanceMinor,
      loyaltyPoints: c.loyaltyPoints,
      paymentTermsDays: c.paymentTermsDays,
    }));
  },

  async createCustomer(branchId: string, userId: string, data: UpsertCustomerInput, ipAddress?: string) {
    const dup = await catalogRepository.findCustomerByCode(data.code);
    if (dup) {
      throw new ServiceError(409, 'Conflict', 'Customer code already exists');
    }

    const created = await catalogRepository.createCustomer(branchId, data);

    await auditService.log({
      branchId,
      userId,
      action: 'CUSTOMER_CREATED',
      entityType: 'CUSTOMER',
      entityId: created.id,
      after: { code: created.code, name: created.name, creditLimitMinor: created.creditLimitMinor },
      ipAddress,
    });

    return created;
  },

  async updateCustomer(
    id: string,
    branchId: string,
    userId: string,
    data: UpsertCustomerInput,
    ipAddress?: string
  ) {
    const existing = await catalogRepository.findCustomerById(id, branchId);
    if (!existing) {
      throw new ServiceError(404, 'NotFound', 'Customer not found');
    }
    if (data.code !== existing.code) {
      const dupCode = await catalogRepository.findCustomerByCode(data.code);
      if (dupCode) {
        throw new ServiceError(409, 'Conflict', 'Customer code already exists');
      }
    }

    const updated = await catalogRepository.updateCustomer(id, data);

    await auditService.log({
      branchId,
      userId,
      action: 'CUSTOMER_UPDATED',
      entityType: 'CUSTOMER',
      entityId: updated.id,
      before: { name: existing.name, creditLimitMinor: existing.creditLimitMinor },
      after: { name: updated.name, creditLimitMinor: updated.creditLimitMinor },
      ipAddress,
    });

    return updated;
  },
};
