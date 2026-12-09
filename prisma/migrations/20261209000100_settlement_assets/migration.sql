-- Make settlement asset and Fiber amount units explicit without changing
-- existing RUSD rows. Existing deals/invoices remain RUSD by default.
CREATE TYPE "SettlementAsset" AS ENUM ('CKB', 'RUSD');

ALTER TABLE "Deal"
ADD COLUMN "settlement_asset" "SettlementAsset" NOT NULL DEFAULT 'RUSD';

ALTER TABLE "FiberInvoice"
ADD COLUMN "settlement_asset" "SettlementAsset" NOT NULL DEFAULT 'RUSD';

ALTER TABLE "FiberInvoice"
RENAME COLUMN "amount_rusd_base_units" TO "amount_base_units";