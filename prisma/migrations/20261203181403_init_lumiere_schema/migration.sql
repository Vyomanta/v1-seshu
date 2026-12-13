-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('CUSTOMER', 'SHOPKEEPER', 'TRADER', 'ADMIN');

-- CreateEnum
CREATE TYPE "OrganizationType" AS ENUM ('BOUTIQUE', 'TRADING_HOUSE', 'CUSTODIAN');

-- CreateEnum
CREATE TYPE "KycStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "DiamondShape" AS ENUM ('ROUND_BRILLIANT', 'CUSHION', 'EMERALD', 'RADIANT', 'OVAL', 'PEAR', 'MARQUISE', 'ASSCHER');

-- CreateEnum
CREATE TYPE "AssetCategory" AS ENUM ('SOLITAIRE', 'PARCEL', 'RING', 'EARRINGS', 'BRACELET', 'OTHER');

-- CreateEnum
CREATE TYPE "CustodyStatus" AS ENUM ('TRADER_VAULT', 'BOUTIQUE_SHOWROOM', 'BONDED_TRANSIT', 'CUSTOMER_VAULT', 'ESCROW_LOCKED');

-- CreateEnum
CREATE TYPE "WholesaleListingStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'RESERVED', 'SOLD', 'UNPUBLISHED');

-- CreateEnum
CREATE TYPE "BidStatus" AS ENUM ('PENDING', 'COUNTERED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'EXPIRED');

-- CreateEnum
CREATE TYPE "WholesaleOrderStatus" AS ENUM ('PENDING_ESCROW', 'IN_ESCROW', 'DISPATCHED', 'FULFILLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RetailSellerChannel" AS ENUM ('BOUTIQUE_PRIMARY', 'COLLECTOR_RESALE');

-- CreateEnum
CREATE TYPE "RetailListingStatus" AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SOLD', 'DELISTED');

-- CreateEnum
CREATE TYPE "DeliveryPreference" AS ENUM ('SWISS_FREEPORT_VAULT', 'ARMORED_COURIER');

-- CreateEnum
CREATE TYPE "RetailOrderStatus" AS ENUM ('ORDER_PLACED', 'VAULT_VERIFICATION', 'SHIPPED_ARMORED', 'OUT_FOR_DELIVERY', 'DELIVERED_CUSTODY', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BuybackStatus" AS ENUM ('PENDING_SETTLEMENT', 'SETTLED', 'FAILED');

-- CreateEnum
CREATE TYPE "EscrowAccountType" AS ENUM ('CUSTOMER_CASH_VAULT', 'BOUTIQUE_LIQUIDITY', 'TRADER_SETTLEMENT', 'PLATFORM_ESCROW_POOL', 'PLATFORM_REVENUE');

-- CreateEnum
CREATE TYPE "LedgerEntryType" AS ENUM ('DEPOSIT', 'ESCROW_LOCK', 'ESCROW_RELEASE', 'ORDER_REFUND', 'BUYBACK_PAYOUT', 'PLATFORM_COMMISSION', 'STAKING_YIELD', 'WITHDRAWAL');

-- CreateEnum
CREATE TYPE "ChatThreadType" AS ENUM ('CONCIERGE_B2C', 'OTC_B2B');

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "OrganizationType" NOT NULL,
    "badge" TEXT,
    "location" TEXT NOT NULL,
    "kycStatus" "KycStatus" NOT NULL DEFAULT 'PENDING',
    "rating" DECIMAL(3,2),
    "responseSpeedLabel" TEXT,
    "defaultVaultId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "collectorAlias" TEXT,
    "role" "UserRole" NOT NULL,
    "kycStatus" "KycStatus" NOT NULL DEFAULT 'PENDING',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "organizationId" TEXT,
    "title" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VaultDepository" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "insuredCapCents" BIGINT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VaultDepository_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VaultAudit" (
    "id" TEXT NOT NULL,
    "depositoryId" TEXT NOT NULL,
    "auditorFirm" TEXT NOT NULL,
    "assuranceStandard" TEXT NOT NULL DEFAULT 'ISAE 3402 Type II',
    "verifiedStones" INTEGER NOT NULL,
    "verifiedCarats" DECIMAL(12,2) NOT NULL,
    "reserveValueCents" BIGINT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'VERIFIED',
    "certificateRef" TEXT NOT NULL,
    "reportUrl" TEXT,
    "auditedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VaultAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiamondAsset" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "AssetCategory" NOT NULL DEFAULT 'SOLITAIRE',
    "shape" "DiamondShape" NOT NULL,
    "carats" DECIMAL(10,2) NOT NULL,
    "colorGrade" TEXT NOT NULL,
    "clarityGrade" TEXT NOT NULL,
    "certLab" TEXT NOT NULL,
    "certNumber" TEXT NOT NULL,
    "laserInscription" TEXT,
    "symmetry" TEXT,
    "fluorescence" TEXT,
    "description" TEXT,
    "custodyStatus" "CustodyStatus" NOT NULL,
    "depositoryId" TEXT,
    "vaultReceiptRef" TEXT,
    "ownerOrgId" TEXT,
    "ownerUserId" TEXT,
    "boutiqueCostCents" BIGINT,
    "originBoutiqueId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiamondAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WholesaleListing" (
    "id" TEXT NOT NULL,
    "referenceCode" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "traderOrgId" TEXT NOT NULL,
    "askingPriceCents" BIGINT NOT NULL,
    "pricePerCaratCents" BIGINT NOT NULL,
    "rapaportSpreadBps" INTEGER,
    "status" "WholesaleListingStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WholesaleListing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WholesaleBid" (
    "id" TEXT NOT NULL,
    "referenceCode" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "buyerOrgId" TEXT NOT NULL,
    "offeredPriceCents" BIGINT NOT NULL,
    "counterPriceCents" BIGINT,
    "note" TEXT,
    "status" "BidStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3),
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WholesaleBid_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WholesaleTradeRequest" (
    "id" TEXT NOT NULL,
    "referenceCode" TEXT NOT NULL,
    "buyerOrgId" TEXT NOT NULL,
    "targetTraderOrgId" TEXT,
    "specification" TEXT NOT NULL,
    "budgetCapCents" BIGINT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WholesaleTradeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WholesaleOrder" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "listingId" TEXT,
    "sellerOrgId" TEXT NOT NULL,
    "buyerOrgId" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "platformFeeCents" BIGINT NOT NULL DEFAULT 0,
    "usedMemoCredit" BOOLEAN NOT NULL DEFAULT false,
    "status" "WholesaleOrderStatus" NOT NULL DEFAULT 'IN_ESCROW',
    "courierName" TEXT,
    "trackingCode" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WholesaleOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemoCreditLine" (
    "id" TEXT NOT NULL,
    "traderOrgId" TEXT NOT NULL,
    "shopkeeperOrgId" TEXT NOT NULL,
    "creditLimitCents" BIGINT NOT NULL,
    "utilizedCents" BIGINT NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MemoCreditLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RetailListing" (
    "id" TEXT NOT NULL,
    "referenceCode" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "channel" "RetailSellerChannel" NOT NULL,
    "sellerOrgId" TEXT,
    "sellerUserId" TEXT,
    "sourceOrderId" TEXT,
    "askingPriceCents" BIGINT NOT NULL,
    "sellerNote" TEXT,
    "status" "RetailListingStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "reviewedByAdminId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RetailListing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RetailOrder" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "buyerUserId" TEXT NOT NULL,
    "sellerOrgId" TEXT,
    "sellerUserId" TEXT,
    "priceCents" BIGINT NOT NULL,
    "platformFeeCents" BIGINT NOT NULL,
    "deliveryPreference" "DeliveryPreference" NOT NULL,
    "status" "RetailOrderStatus" NOT NULL DEFAULT 'ORDER_PLACED',
    "courierName" TEXT,
    "trackingCode" TEXT,
    "insuranceValueCents" BIGINT,
    "vaultReceiptRef" TEXT,
    "estDeliveryAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RetailOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderTrackingEvent" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "stage" "RetailOrderStatus" NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderTrackingEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoutiqueBuyback" (
    "id" TEXT NOT NULL,
    "referenceCode" TEXT NOT NULL,
    "originalOrderId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "customerUserId" TEXT NOT NULL,
    "shopkeeperOrgId" TEXT NOT NULL,
    "originalPriceCents" BIGINT NOT NULL,
    "buybackRateBps" INTEGER NOT NULL DEFAULT 9600,
    "payoutCents" BIGINT NOT NULL,
    "status" "BuybackStatus" NOT NULL DEFAULT 'SETTLED',
    "idempotencyKey" TEXT NOT NULL,
    "settledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BoutiqueBuyback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EscrowAccount" (
    "id" TEXT NOT NULL,
    "code" TEXT,
    "accountType" "EscrowAccountType" NOT NULL,
    "userId" TEXT,
    "organizationId" TEXT,
    "availableCents" BIGINT NOT NULL DEFAULT 0,
    "lockedCents" BIGINT NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EscrowAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EscrowLedgerEntry" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "type" "LedgerEntryType" NOT NULL,
    "deltaCents" BIGINT NOT NULL,
    "balanceAfter" BIGINT NOT NULL,
    "referenceType" TEXT NOT NULL,
    "referenceId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EscrowLedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerYieldEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "rateLabel" TEXT NOT NULL,
    "amountCents" BIGINT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CLEARED',
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerYieldEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatThread" (
    "id" TEXT NOT NULL,
    "type" "ChatThreadType" NOT NULL,
    "customerUserId" TEXT,
    "shopkeeperOrgId" TEXT NOT NULL,
    "traderOrgId" TEXT,
    "isDisputed" BOOLEAN NOT NULL DEFAULT false,
    "disputeOpenedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChatThread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMessage" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "senderUserId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "actionPath" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "actorRole" "UserRole" NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "metadataJson" JSONB,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organization_code_key" ON "Organization"("code");

-- CreateIndex
CREATE INDEX "Organization_type_kycStatus_idx" ON "Organization"("type", "kycStatus");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_collectorAlias_key" ON "User"("collectorAlias");

-- CreateIndex
CREATE INDEX "User_role_kycStatus_idx" ON "User"("role", "kycStatus");

-- CreateIndex
CREATE INDEX "User_organizationId_idx" ON "User"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "VaultDepository_code_key" ON "VaultDepository"("code");

-- CreateIndex
CREATE UNIQUE INDEX "VaultAudit_certificateRef_key" ON "VaultAudit"("certificateRef");

-- CreateIndex
CREATE INDEX "VaultAudit_depositoryId_auditedAt_idx" ON "VaultAudit"("depositoryId", "auditedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DiamondAsset_sku_key" ON "DiamondAsset"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "DiamondAsset_certNumber_key" ON "DiamondAsset"("certNumber");

-- CreateIndex
CREATE INDEX "DiamondAsset_ownerOrgId_custodyStatus_idx" ON "DiamondAsset"("ownerOrgId", "custodyStatus");

-- CreateIndex
CREATE INDEX "DiamondAsset_ownerUserId_custodyStatus_idx" ON "DiamondAsset"("ownerUserId", "custodyStatus");

-- CreateIndex
CREATE INDEX "DiamondAsset_shape_category_idx" ON "DiamondAsset"("shape", "category");

-- CreateIndex
CREATE UNIQUE INDEX "WholesaleListing_referenceCode_key" ON "WholesaleListing"("referenceCode");

-- CreateIndex
CREATE INDEX "WholesaleListing_status_createdAt_idx" ON "WholesaleListing"("status", "createdAt");

-- CreateIndex
CREATE INDEX "WholesaleListing_traderOrgId_status_idx" ON "WholesaleListing"("traderOrgId", "status");

-- CreateIndex
CREATE INDEX "WholesaleListing_assetId_status_idx" ON "WholesaleListing"("assetId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "WholesaleBid_referenceCode_key" ON "WholesaleBid"("referenceCode");

-- CreateIndex
CREATE INDEX "WholesaleBid_listingId_status_idx" ON "WholesaleBid"("listingId", "status");

-- CreateIndex
CREATE INDEX "WholesaleBid_buyerOrgId_status_idx" ON "WholesaleBid"("buyerOrgId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "WholesaleTradeRequest_referenceCode_key" ON "WholesaleTradeRequest"("referenceCode");

-- CreateIndex
CREATE INDEX "WholesaleTradeRequest_status_targetTraderOrgId_idx" ON "WholesaleTradeRequest"("status", "targetTraderOrgId");

-- CreateIndex
CREATE INDEX "WholesaleTradeRequest_buyerOrgId_idx" ON "WholesaleTradeRequest"("buyerOrgId");

-- CreateIndex
CREATE UNIQUE INDEX "WholesaleOrder_orderNumber_key" ON "WholesaleOrder"("orderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "WholesaleOrder_idempotencyKey_key" ON "WholesaleOrder"("idempotencyKey");

-- CreateIndex
CREATE INDEX "WholesaleOrder_sellerOrgId_status_idx" ON "WholesaleOrder"("sellerOrgId", "status");

-- CreateIndex
CREATE INDEX "WholesaleOrder_buyerOrgId_status_idx" ON "WholesaleOrder"("buyerOrgId", "status");

-- CreateIndex
CREATE INDEX "MemoCreditLine_shopkeeperOrgId_idx" ON "MemoCreditLine"("shopkeeperOrgId");

-- CreateIndex
CREATE UNIQUE INDEX "MemoCreditLine_traderOrgId_shopkeeperOrgId_key" ON "MemoCreditLine"("traderOrgId", "shopkeeperOrgId");

-- CreateIndex
CREATE UNIQUE INDEX "RetailListing_referenceCode_key" ON "RetailListing"("referenceCode");

-- CreateIndex
CREATE INDEX "RetailListing_status_channel_submittedAt_idx" ON "RetailListing"("status", "channel", "submittedAt");

-- CreateIndex
CREATE INDEX "RetailListing_sellerOrgId_status_idx" ON "RetailListing"("sellerOrgId", "status");

-- CreateIndex
CREATE INDEX "RetailListing_sellerUserId_status_idx" ON "RetailListing"("sellerUserId", "status");

-- CreateIndex
CREATE INDEX "RetailListing_assetId_status_idx" ON "RetailListing"("assetId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "RetailOrder_orderNumber_key" ON "RetailOrder"("orderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "RetailOrder_idempotencyKey_key" ON "RetailOrder"("idempotencyKey");

-- CreateIndex
CREATE INDEX "RetailOrder_listingId_status_idx" ON "RetailOrder"("listingId", "status");

-- CreateIndex
CREATE INDEX "RetailOrder_buyerUserId_status_idx" ON "RetailOrder"("buyerUserId", "status");

-- CreateIndex
CREATE INDEX "RetailOrder_sellerOrgId_status_idx" ON "RetailOrder"("sellerOrgId", "status");

-- CreateIndex
CREATE INDEX "RetailOrder_sellerUserId_status_idx" ON "RetailOrder"("sellerUserId", "status");

-- CreateIndex
CREATE INDEX "OrderTrackingEvent_orderId_recordedAt_idx" ON "OrderTrackingEvent"("orderId", "recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "BoutiqueBuyback_referenceCode_key" ON "BoutiqueBuyback"("referenceCode");

-- CreateIndex
CREATE UNIQUE INDEX "BoutiqueBuyback_originalOrderId_key" ON "BoutiqueBuyback"("originalOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "BoutiqueBuyback_idempotencyKey_key" ON "BoutiqueBuyback"("idempotencyKey");

-- CreateIndex
CREATE INDEX "BoutiqueBuyback_shopkeeperOrgId_settledAt_idx" ON "BoutiqueBuyback"("shopkeeperOrgId", "settledAt");

-- CreateIndex
CREATE INDEX "BoutiqueBuyback_customerUserId_settledAt_idx" ON "BoutiqueBuyback"("customerUserId", "settledAt");

-- CreateIndex
CREATE UNIQUE INDEX "EscrowAccount_code_key" ON "EscrowAccount"("code");

-- CreateIndex
CREATE UNIQUE INDEX "EscrowAccount_userId_key" ON "EscrowAccount"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "EscrowAccount_organizationId_key" ON "EscrowAccount"("organizationId");

-- CreateIndex
CREATE INDEX "EscrowLedgerEntry_accountId_createdAt_idx" ON "EscrowLedgerEntry"("accountId", "createdAt");

-- CreateIndex
CREATE INDEX "EscrowLedgerEntry_referenceType_referenceId_idx" ON "EscrowLedgerEntry"("referenceType", "referenceId");

-- CreateIndex
CREATE UNIQUE INDEX "EscrowLedgerEntry_accountId_idempotencyKey_key" ON "EscrowLedgerEntry"("accountId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "CustomerYieldEntry_userId_recordedAt_idx" ON "CustomerYieldEntry"("userId", "recordedAt");

-- CreateIndex
CREATE INDEX "ChatThread_shopkeeperOrgId_type_idx" ON "ChatThread"("shopkeeperOrgId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "ChatThread_customerUserId_shopkeeperOrgId_key" ON "ChatThread"("customerUserId", "shopkeeperOrgId");

-- CreateIndex
CREATE UNIQUE INDEX "ChatThread_traderOrgId_shopkeeperOrgId_key" ON "ChatThread"("traderOrgId", "shopkeeperOrgId");

-- CreateIndex
CREATE INDEX "ChatMessage_threadId_createdAt_idx" ON "ChatMessage"("threadId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_createdAt_idx" ON "Notification"("userId", "isRead", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_actorUserId_createdAt_idx" ON "AuditLog"("actorUserId", "createdAt");

-- AddForeignKey
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_defaultVaultId_fkey" FOREIGN KEY ("defaultVaultId") REFERENCES "VaultDepository"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultAudit" ADD CONSTRAINT "VaultAudit_depositoryId_fkey" FOREIGN KEY ("depositoryId") REFERENCES "VaultDepository"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondAsset" ADD CONSTRAINT "DiamondAsset_depositoryId_fkey" FOREIGN KEY ("depositoryId") REFERENCES "VaultDepository"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondAsset" ADD CONSTRAINT "DiamondAsset_ownerOrgId_fkey" FOREIGN KEY ("ownerOrgId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondAsset" ADD CONSTRAINT "DiamondAsset_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondAsset" ADD CONSTRAINT "DiamondAsset_originBoutiqueId_fkey" FOREIGN KEY ("originBoutiqueId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WholesaleListing" ADD CONSTRAINT "WholesaleListing_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "DiamondAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WholesaleListing" ADD CONSTRAINT "WholesaleListing_traderOrgId_fkey" FOREIGN KEY ("traderOrgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WholesaleBid" ADD CONSTRAINT "WholesaleBid_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "WholesaleListing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WholesaleBid" ADD CONSTRAINT "WholesaleBid_buyerOrgId_fkey" FOREIGN KEY ("buyerOrgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WholesaleTradeRequest" ADD CONSTRAINT "WholesaleTradeRequest_buyerOrgId_fkey" FOREIGN KEY ("buyerOrgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WholesaleTradeRequest" ADD CONSTRAINT "WholesaleTradeRequest_targetTraderOrgId_fkey" FOREIGN KEY ("targetTraderOrgId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WholesaleOrder" ADD CONSTRAINT "WholesaleOrder_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "DiamondAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WholesaleOrder" ADD CONSTRAINT "WholesaleOrder_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "WholesaleListing"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WholesaleOrder" ADD CONSTRAINT "WholesaleOrder_sellerOrgId_fkey" FOREIGN KEY ("sellerOrgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WholesaleOrder" ADD CONSTRAINT "WholesaleOrder_buyerOrgId_fkey" FOREIGN KEY ("buyerOrgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoCreditLine" ADD CONSTRAINT "MemoCreditLine_traderOrgId_fkey" FOREIGN KEY ("traderOrgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoCreditLine" ADD CONSTRAINT "MemoCreditLine_shopkeeperOrgId_fkey" FOREIGN KEY ("shopkeeperOrgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetailListing" ADD CONSTRAINT "RetailListing_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "DiamondAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetailListing" ADD CONSTRAINT "RetailListing_sellerOrgId_fkey" FOREIGN KEY ("sellerOrgId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetailListing" ADD CONSTRAINT "RetailListing_sellerUserId_fkey" FOREIGN KEY ("sellerUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetailListing" ADD CONSTRAINT "RetailListing_reviewedByAdminId_fkey" FOREIGN KEY ("reviewedByAdminId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetailOrder" ADD CONSTRAINT "RetailOrder_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "RetailListing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetailOrder" ADD CONSTRAINT "RetailOrder_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "DiamondAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetailOrder" ADD CONSTRAINT "RetailOrder_buyerUserId_fkey" FOREIGN KEY ("buyerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetailOrder" ADD CONSTRAINT "RetailOrder_sellerOrgId_fkey" FOREIGN KEY ("sellerOrgId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetailOrder" ADD CONSTRAINT "RetailOrder_sellerUserId_fkey" FOREIGN KEY ("sellerUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderTrackingEvent" ADD CONSTRAINT "OrderTrackingEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "RetailOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoutiqueBuyback" ADD CONSTRAINT "BoutiqueBuyback_originalOrderId_fkey" FOREIGN KEY ("originalOrderId") REFERENCES "RetailOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoutiqueBuyback" ADD CONSTRAINT "BoutiqueBuyback_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "DiamondAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoutiqueBuyback" ADD CONSTRAINT "BoutiqueBuyback_customerUserId_fkey" FOREIGN KEY ("customerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoutiqueBuyback" ADD CONSTRAINT "BoutiqueBuyback_shopkeeperOrgId_fkey" FOREIGN KEY ("shopkeeperOrgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EscrowAccount" ADD CONSTRAINT "EscrowAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EscrowAccount" ADD CONSTRAINT "EscrowAccount_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EscrowLedgerEntry" ADD CONSTRAINT "EscrowLedgerEntry_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "EscrowAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerYieldEntry" ADD CONSTRAINT "CustomerYieldEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerYieldEntry" ADD CONSTRAINT "CustomerYieldEntry_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "DiamondAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatThread" ADD CONSTRAINT "ChatThread_customerUserId_fkey" FOREIGN KEY ("customerUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatThread" ADD CONSTRAINT "ChatThread_shopkeeperOrgId_fkey" FOREIGN KEY ("shopkeeperOrgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatThread" ADD CONSTRAINT "ChatThread_traderOrgId_fkey" FOREIGN KEY ("traderOrgId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "ChatThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_senderUserId_fkey" FOREIGN KEY ("senderUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================================
-- LUMIÈRE DATABASE-LEVEL INTEGRITY & PRIVACY WALL GUARDRAILS
-- ============================================================================

-- 1. Every physical DiamondAsset must have strictly ONE owner (Organization OR Customer User)
ALTER TABLE "DiamondAsset"
  ADD CONSTRAINT "DiamondAsset_single_owner_check"
  CHECK (("ownerOrgId" IS NOT NULL) <> ("ownerUserId" IS NOT NULL));

-- 2. RetailListing seller identity must match its channel (Boutique Primary vs Collector Resale)
ALTER TABLE "RetailListing"
  ADD CONSTRAINT "RetailListing_channel_seller_check"
  CHECK (
    ("channel" = 'BOUTIQUE_PRIMARY' AND "sellerOrgId" IS NOT NULL AND "sellerUserId" IS NULL)
    OR
    ("channel" = 'COLLECTOR_RESALE' AND "sellerUserId" IS NOT NULL AND "sellerOrgId" IS NULL)
  );

-- 3. RetailOrder must have strictly ONE seller (Boutique Org OR Peer Customer User)
ALTER TABLE "RetailOrder"
  ADD CONSTRAINT "RetailOrder_single_seller_check"
  CHECK (("sellerOrgId" IS NOT NULL) <> ("sellerUserId" IS NOT NULL));

-- 4. Prevent two concurrent active (non-cancelled) retail orders on the same listing
CREATE UNIQUE INDEX "RetailOrder_active_listingId_unique"
  ON "RetailOrder"("listingId")
  WHERE "status" <> 'CANCELLED';

-- 5. Enforce hard separation between CONCIERGE_B2C (Customer <-> Shopkeeper) and OTC_B2B (Trader <-> Shopkeeper)
ALTER TABLE "ChatThread"
  ADD CONSTRAINT "ChatThread_tier_isolation_check"
  CHECK (
    ("type" = 'CONCIERGE_B2C' AND "customerUserId" IS NOT NULL AND "traderOrgId" IS NULL)
    OR
    ("type" = 'OTC_B2B' AND "traderOrgId" IS NOT NULL AND "customerUserId" IS NULL)
  );

-- 6. Escrow accounts can never have negative available or locked balances
ALTER TABLE "EscrowAccount"
  ADD CONSTRAINT "EscrowAccount_non_negative_check"
  CHECK ("availableCents" >= 0 AND "lockedCents" >= 0);

-- 7. Memo credit lines cannot exceed their granted credit limit
ALTER TABLE "MemoCreditLine"
  ADD CONSTRAINT "MemoCreditLine_bounds_check"
  CHECK ("creditLimitCents" >= 0 AND "utilizedCents" >= 0 AND "utilizedCents" <= "creditLimitCents");
