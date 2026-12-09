-- AlterTable
ALTER TABLE "Deal" ADD COLUMN "buyer_token_hash" TEXT,
ADD COLUMN "buyer_token_expires_at" TIMESTAMPTZ;

-- CreateIndex
CREATE INDEX "Deal_buyer_token_hash_idx" ON "Deal"("buyer_token_hash");
