# Architectural & Domain Decisions

1. **Database Engine (XAMPP MariaDB / MySQL on port 3307)**:
   - Per user environment setup, Prisma is configured with `provider = "mysql"` targeting `mysql://root@127.0.0.1:3307/hardware_pos` (`utf8mb4_general_ci`), while keeping `docker-compose.yml` available for containerized workflows.
2. **Money & Quantities**:
   - Money is stored and computed in integer minor units (`Int`) in `@pos/shared` (`packages/shared/src/money.ts`).
   - Quantities use `Decimal(14, 4)` in Prisma so fractional hardware units (meters, kg, litres) are exact.
3. **Sync-Ready Schema**:
   - Business tables carry UUID `id`, `branch_id`, `created_at`, `updated_at`, and `deleted_at` (soft delete).
4. **Tax & Rounding Defaults**:
   - Store-wide `taxInclusive` flag + per-product `taxRatePercent`, and `roundingMode` (`NONE | NEAREST_5 | NEAREST_10`) on `settings`.
5. **Tracking Mode**:
   - Products use `trackingMode: NONE | SERIAL | BATCH` on `products`.
6. **Virtual Bundles**:
   - Bundles deduct component `Decimal` quantities from `stock_movements` at sale time inside a single DB transaction.
