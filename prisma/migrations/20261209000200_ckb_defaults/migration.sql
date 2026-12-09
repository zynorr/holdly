-- CKB is the currently funded and live-proven testnet settlement rail.
-- Existing rows keep their explicit stored asset; only future defaults change.
ALTER TABLE "Deal"
ALTER COLUMN "settlement_asset" SET DEFAULT 'CKB';

ALTER TABLE "FiberInvoice"
ALTER COLUMN "settlement_asset" SET DEFAULT 'CKB';