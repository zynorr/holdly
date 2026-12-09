-- Citext is required by the @db.Citext email columns.
CREATE EXTENSION IF NOT EXISTS "citext";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CREATOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "DealStatus" AS ENUM ('DRAFT', 'AWAITING_PAYMENT', 'AWAITING_BOND', 'FUNDS_LOCKED', 'DELIVERED', 'DISPUTED', 'RELEASED', 'REFUNDED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "FiberInvoiceRole" AS ENUM ('PAYMENT', 'BOND');

-- CreateEnum
CREATE TYPE "BondStatus" AS ENUM ('NONE', 'AWAITING_FUNDING', 'FUNDED', 'RETURNED', 'SEIZED', 'SEIZURE_PAID');

-- CreateEnum
CREATE TYPE "DeliveryKeyStatus" AS ENUM ('PENDING', 'COMMITTED', 'REVEALED');

-- CreateEnum
CREATE TYPE "FiberInvoiceStatus" AS ENUM ('OPEN', 'RECEIVED', 'PAID', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "LedgerEntryType" AS ENUM ('BUYER_CHARGE', 'PLATFORM_FEE', 'CREATOR_PAYABLE', 'CASHOUT', 'REFUND', 'FIBER_FEE', 'BOND_DEPOSIT', 'BOND_RETURN', 'BOND_SEIZURE', 'BOND_PAYOUT');

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('OPEN', 'RESOLVED_RELEASE', 'RESOLVED_REFUND');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'RUNNING', 'DONE', 'FAILED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" CITEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "display_name" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreatorProfile" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "country" TEXT NOT NULL DEFAULT 'KE',
    "bio" TEXT,
    "payout_method" TEXT NOT NULL DEFAULT 'M_PESA_MOCK',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "CreatorProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deal" (
    "id" UUID NOT NULL,
    "publicId" TEXT NOT NULL,
    "creatorId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "buyer_email" CITEXT NOT NULL,
    "buyerName" TEXT,
    "deadline_at" TIMESTAMPTZ NOT NULL,
    "review_window_hours" INTEGER NOT NULL DEFAULT 48,
    "status" "DealStatus" NOT NULL DEFAULT 'DRAFT',
    "bond_bps" INTEGER NOT NULL DEFAULT 0,
    "bond_amount_minor" BIGINT NOT NULL DEFAULT 0,
    "bond_status" "BondStatus" NOT NULL DEFAULT 'NONE',
    "bond_funding_deadline_at" TIMESTAMPTZ,
    "delivery_key_status" "DeliveryKeyStatus" NOT NULL DEFAULT 'PENDING',
    "termsVersion" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Deal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FiberInvoice" (
    "id" UUID NOT NULL,
    "dealId" UUID NOT NULL,
    "role" "FiberInvoiceRole" NOT NULL DEFAULT 'PAYMENT',
    "payment_hash" TEXT NOT NULL,
    "invoiceString" TEXT,
    "amount_rusd_base_units" BIGINT NOT NULL,
    "state" "FiberInvoiceStatus" NOT NULL DEFAULT 'OPEN',
    "expires_at" TIMESTAMPTZ,
    "final_expiry_delta_ms" BIGINT NOT NULL DEFAULT 604800000,
    "received_at" TIMESTAMPTZ,
    "tlc_expiry_at" TIMESTAMPTZ,
    "hold_deadline_at" TIMESTAMPTZ,
    "settled_at" TIMESTAMPTZ,
    "txHash" TEXT,
    "rawJson" JSONB,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "FiberInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Preimage" (
    "id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "keyVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Preimage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Delivery" (
    "id" UUID NOT NULL,
    "dealId" UUID NOT NULL,
    "note" TEXT,
    "fileKey" TEXT,
    "fileName" TEXT,
    "fileSize" INTEGER,
    "mimeType" TEXT,
    "encrypted" BOOLEAN NOT NULL DEFAULT false,
    "manifest" JSONB,
    "ciphertext_hash" TEXT,
    "plaintext_hash" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dispute" (
    "id" UUID NOT NULL,
    "dealId" UUID NOT NULL,
    "reason" TEXT,
    "evidence" TEXT,
    "status" "DisputeStatus" NOT NULL DEFAULT 'OPEN',
    "resolutionNote" TEXT,
    "resolvedBy" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMPTZ,

    CONSTRAINT "Dispute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerEntry" (
    "id" UUID NOT NULL,
    "dealId" UUID NOT NULL,
    "type" "LedgerEntryType" NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "currency" TEXT NOT NULL,
    "txHash" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DealEvent" (
    "id" UUID NOT NULL,
    "dealId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "data" JSONB,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DealEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" UUID NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "metadata" JSONB,
    "ip" INET,
    "userAgent" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Job" (
    "id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "runAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "lastError" TEXT,
    "lockedAt" TIMESTAMPTZ,
    "lockedBy" TEXT,

    CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdempotencyKey" (
    "key" TEXT NOT NULL,
    "userId" TEXT,
    "requestHash" TEXT NOT NULL,
    "responseJson" JSONB,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IdempotencyKey_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "CreatorProfile_userId_key" ON "CreatorProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Deal_publicId_key" ON "Deal"("publicId");

-- CreateIndex
CREATE UNIQUE INDEX "FiberInvoice_payment_hash_key" ON "FiberInvoice"("payment_hash");

-- CreateIndex
CREATE UNIQUE INDEX "FiberInvoice_dealId_role_key" ON "FiberInvoice"("dealId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "Preimage_invoice_id_key" ON "Preimage"("invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "Dispute_dealId_key" ON "Dispute"("dealId");

-- AddForeignKey
ALTER TABLE "CreatorProfile" ADD CONSTRAINT "CreatorProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiberInvoice" ADD CONSTRAINT "FiberInvoice_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Preimage" ADD CONSTRAINT "Preimage_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "FiberInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealEvent" ADD CONSTRAINT "DealEvent_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
