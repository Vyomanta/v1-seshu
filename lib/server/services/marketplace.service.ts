import { DeliveryPreference, DiamondShape, Prisma, RetailSellerChannel } from '@prisma/client';
import { AuthContext, requireRole, requireVerifiedKyc } from '../auth';
import { notifyOrganization, notifyUser, writeAuditLog } from '../audit';
import { lockRowForUpdate, prisma } from '../db';
import { Errors } from '../errors';
import { formatUsdFromCents, generateReferenceCode } from '../format';
import { serializeRetailListingPublic, serializeRetailOrder } from '../serializers';
import { lockEscrowFunds } from './escrow.service';
import { requireActiveMarketplaceSubscription } from './subscription.service';

const RETAIL_LISTING_INCLUDE = {
  asset: {
    include: {
      depository: true,
      originBoutique: { select: { id: true, code: true, name: true } },
    },
  },
  sellerOrg: { select: { id: true, code: true, name: true } },
  sellerUser: { select: { id: true, collectorAlias: true } },
} satisfies Prisma.RetailListingInclude;

/**
 * Lists Admin-approved listings on the Retail & Secondary Marketplace.
 * Wall 1: Strictly forbidden for TRADER accounts.
 */
export async function listApprovedMarketplaceListings(
  ctx: AuthContext,
  filters: {
    shape?: DiamondShape;
    channel?: RetailSellerChannel;
    search?: string;
    sort?: 'price_desc' | 'price_asc' | 'carats_desc';
    limit?: number;
    cursor?: string;
  }
) {
  // Wall 1: Traders cannot access the Retail Marketplace
  requireRole(ctx, ['CUSTOMER', 'SHOPKEEPER', 'ADMIN']);

  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 100);
  const where: Prisma.RetailListingWhereInput = {
    status: 'APPROVED',
    ...(filters.channel ? { channel: filters.channel } : {}),
    asset: {
      ...(filters.shape ? { shape: filters.shape } : {}),
    },
  };

  if (filters.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { asset: { name: { contains: q, mode: 'insensitive' } } },
      { asset: { certNumber: { contains: q, mode: 'insensitive' } } },
      { asset: { colorGrade: { contains: q, mode: 'insensitive' } } },
      { asset: { clarityGrade: { contains: q, mode: 'insensitive' } } },
      { sellerOrg: { name: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const orderBy: Prisma.RetailListingOrderByWithRelationInput =
    filters.sort === 'price_asc'
      ? { askingPriceCents: 'asc' }
      : filters.sort === 'carats_desc'
      ? { asset: { carats: 'desc' } }
      : { askingPriceCents: 'desc' };

  const [rows, total, volumeAgg] = await Promise.all([
    prisma.retailListing.findMany({
      where,
      include: RETAIL_LISTING_INCLUDE,
      orderBy,
      take: limit + 1,
      ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
    }),
    prisma.retailListing.count({ where }),
    prisma.retailListing.aggregate({
      where: { status: 'APPROVED' },
      _sum: { askingPriceCents: true },
      _count: { id: true },
    }),
  ]);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;

  return {
    items: page.map(serializeRetailListingPublic),
    meta: {
      total,
      nextCursor: hasMore ? page[page.length - 1]?.id : null,
      liveCount: volumeAgg._count.id,
      totalLiquidityCents: (volumeAgg._sum.askingPriceCents ?? 0n).toString(),
      totalLiquidityFormatted: formatUsdFromCents(volumeAgg._sum.askingPriceCents ?? 0n),
    },
  };
}

export async function getMarketplaceListingById(ctx: AuthContext, listingId: string) {
  requireRole(ctx, ['CUSTOMER', 'SHOPKEEPER', 'ADMIN']);

  const listing = await prisma.retailListing.findUnique({
    where: { id: listingId },
    include: RETAIL_LISTING_INCLUDE,
  });

  if (!listing) throw Errors.notFound('Marketplace listing not found');

  const isOwner =
    (ctx.role === 'SHOPKEEPER' && listing.sellerOrgId === ctx.organizationId) ||
    (ctx.role === 'CUSTOMER' && listing.sellerUserId === ctx.userId);

  if (listing.status !== 'APPROVED' && ctx.role !== 'ADMIN' && !isOwner) {
    throw Errors.notFound('Marketplace listing not found');
  }

  return serializeRetailListingPublic(listing);
}

/**
 * Customer acquires an Admin-approved Retail Marketplace solitaire.
 * - Strictly CUSTOMER only (Decision 2).
 * - Atomic row-level lock on listing + diamond asset + escrow account.
 * - Idempotent on Idempotency-Key.
 */
export async function acquireMarketplaceListing(
  ctx: AuthContext,
  params: {
    listingId: string;
    deliveryPreference: DeliveryPreference;
    idempotencyKey: string;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['CUSTOMER']);
  requireVerifiedKyc(ctx);
  await requireActiveMarketplaceSubscription(ctx);

  // Fast idempotency check
  const existingOrder = await prisma.retailOrder.findUnique({
    where: { idempotencyKey: params.idempotencyKey },
    include: {
      asset: { include: { depository: true, originBoutique: { select: { id: true, name: true } } } },
      buyerUser: { select: { id: true, fullName: true, collectorAlias: true } },
      sellerOrg: { select: { id: true, name: true } },
      sellerUser: { select: { id: true, collectorAlias: true } },
      trackingEvents: { orderBy: { recordedAt: 'asc' } },
      buyback: true,
    },
  });
  if (existingOrder) {
    if (existingOrder.buyerUserId !== ctx.userId) {
      throw Errors.conflict('Idempotency key already used by another request');
    }
    return serializeRetailOrder(existingOrder, { includeBuyerName: true });
  }

  return prisma.$transaction(async (tx) => {
    const locked = await lockRowForUpdate(tx, 'RetailListing', params.listingId);
    if (!locked) throw Errors.notFound('Marketplace listing not found');

    const listing = await tx.retailListing.findUniqueOrThrow({
      where: { id: params.listingId },
      include: RETAIL_LISTING_INCLUDE,
    });

    if (listing.status !== 'APPROVED') {
      throw Errors.conflict('This solitaire is no longer available for acquisition');
    }

    if (listing.sellerUserId && listing.sellerUserId === ctx.userId) {
      throw Errors.conflict('You cannot acquire your own secondary resale listing');
    }

    await lockRowForUpdate(tx, 'DiamondAsset', listing.assetId);

    const activeOrder = await tx.retailOrder.findFirst({
      where: { listingId: listing.id, status: { not: 'CANCELLED' } },
      select: { id: true },
    });
    if (activeOrder) {
      throw Errors.conflict('This listing already has an active acquisition order');
    }

    const buyerEscrow = await tx.escrowAccount.findUnique({
      where: { userId: ctx.userId },
    });
    if (!buyerEscrow) {
      throw Errors.insufficientFunds('No active Swiss Cash Vault escrow account found');
    }

    // Server-authoritative fee calculation: 1.5% boutique primary, 2.0% peer resale
    const feeBps = listing.channel === 'COLLECTOR_RESALE' ? 200n : 150n;
    const platformFeeCents = (listing.askingPriceCents * feeBps) / 10000n;
    const orderNumber = generateReferenceCode('ORD-LUM');

    await lockEscrowFunds(tx, {
      accountId: buyerEscrow.id,
      amountCents: listing.askingPriceCents,
      referenceType: 'RETAIL_ORDER',
      referenceId: orderNumber,
      idempotencyKey: params.idempotencyKey,
      description: `Escrow locked for ${listing.asset.name} (${orderNumber})`,
    });

    await tx.retailListing.update({
      where: { id: listing.id },
      data: { status: 'SOLD' },
    });

    await tx.diamondAsset.update({
      where: { id: listing.assetId },
      data: { custodyStatus: 'ESCROW_LOCKED' },
    });

    const courierName =
      params.deliveryPreference === 'SWISS_FREEPORT_VAULT'
        ? 'Swiss Freeport Internal Vault Transfer'
        : 'Ferrari Armored Logistics (Dedicated Air Escort)';

    const estDeliveryAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

    const order = await tx.retailOrder.create({
      data: {
        orderNumber,
        listingId: listing.id,
        assetId: listing.assetId,
        buyerUserId: ctx.userId,
        sellerOrgId: listing.sellerOrgId,
        sellerUserId: listing.sellerUserId,
        priceCents: listing.askingPriceCents,
        platformFeeCents,
        deliveryPreference: params.deliveryPreference,
        status: 'ORDER_PLACED',
        courierName,
        trackingCode: `FER-${orderNumber}`,
        insuranceValueCents: (listing.askingPriceCents * 110n) / 100n,
        estDeliveryAt,
        idempotencyKey: params.idempotencyKey,
        trackingEvents: {
          create: [
            {
              stage: 'ORDER_PLACED',
              label: 'Order Placed',
              description:
                params.deliveryPreference === 'SWISS_FREEPORT_VAULT'
                  ? 'Escrow locked in Swiss bonded depository for internal vault custody transfer.'
                  : 'Escrow locked. Scheduled for Ferrari Armored Logistics diplomatic dispatch.',
            },
          ],
        },
      },
      include: {
        asset: { include: { depository: true, originBoutique: { select: { id: true, name: true } } } },
        buyerUser: { select: { id: true, fullName: true, collectorAlias: true } },
        sellerOrg: { select: { id: true, name: true } },
        sellerUser: { select: { id: true, collectorAlias: true } },
        trackingEvents: { orderBy: { recordedAt: 'asc' } },
        buyback: true,
      },
    });

    // Notify buyer
    await notifyUser(tx, {
      userId: ctx.userId,
      category: 'ORDER',
      title: `Acquisition Locked: ${listing.asset.name}`,
      description: `Order #${orderNumber} confirmed for ${formatUsdFromCents(listing.askingPriceCents)}. Escrow secured pending vault verification.`,
      actionPath: '/dashboard/customer',
    });

    // Notify seller (Boutique org or Collector peer)
    if (listing.sellerOrgId) {
      await notifyOrganization(tx, listing.sellerOrgId, {
        category: 'ORDER',
        title: `New Boutique Sale: ${listing.asset.name}`,
        description: `Order #${orderNumber} (${formatUsdFromCents(listing.askingPriceCents)}) placed via Retail Marketplace. Prepare GIA verification.`,
        actionPath: '/dashboard/shopkeeper',
      });
    } else if (listing.sellerUserId) {
      await notifyUser(tx, {
        userId: listing.sellerUserId,
        category: 'ORDER',
        title: `Peer Resale Acquired: ${listing.asset.name}`,
        description: `Another verified collector acquired your secondary listing (${orderNumber}) for ${formatUsdFromCents(listing.askingPriceCents)}. Escrow settles upon vault custody transfer.`,
        actionPath: '/dashboard/customer',
      });
    }

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'RETAIL_ORDER_PLACED',
      entityType: 'RetailOrder',
      entityId: order.id,
      metadata: {
        orderNumber,
        listingId: listing.id,
        channel: listing.channel,
        priceCents: listing.askingPriceCents.toString(),
        deliveryPreference: params.deliveryPreference,
      },
      ipAddress: params.ipAddress,
    });

    return serializeRetailOrder(order, { includeBuyerName: true });
  });
}

/**
 * Admin approves a pending RetailListing (Boutique primary or Customer peer resale).
 */
export async function approveRetailListing(
  ctx: AuthContext,
  params: { listingId: string; ipAddress?: string | null }
) {
  requireRole(ctx, ['ADMIN']);

  return prisma.$transaction(async (tx) => {
    const locked = await lockRowForUpdate(tx, 'RetailListing', params.listingId);
    if (!locked) throw Errors.notFound('Listing not found');

    const listing = await tx.retailListing.findUniqueOrThrow({
      where: { id: params.listingId },
      include: RETAIL_LISTING_INCLUDE,
    });

    if (listing.status !== 'PENDING_APPROVAL') {
      throw Errors.conflict(`Listing cannot be approved from status ${listing.status}`);
    }

    const updated = await tx.retailListing.update({
      where: { id: listing.id },
      data: {
        status: 'APPROVED',
        reviewedByAdminId: ctx.userId,
        reviewedAt: new Date(),
        rejectionReason: null,
      },
      include: RETAIL_LISTING_INCLUDE,
    });

    if (updated.sellerOrgId) {
      await notifyOrganization(tx, updated.sellerOrgId, {
        category: 'CURATION',
        title: `Listing Approved: ${updated.asset.name}`,
        description: `Ref ${updated.referenceCode} passed Master Admin vault audit and is now live on the Retail Marketplace.`,
        actionPath: '/dashboard/shopkeeper',
      });
    } else if (updated.sellerUserId) {
      await notifyUser(tx, {
        userId: updated.sellerUserId,
        category: 'CURATION',
        title: `Peer Resale Approved: ${updated.asset.name}`,
        description: `Your secondary listing (${updated.referenceCode}) is now live on the Global Marketplace.`,
        actionPath: '/dashboard/customer',
      });
    }

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'RETAIL_LISTING_APPROVED',
      entityType: 'RetailListing',
      entityId: updated.id,
      metadata: { referenceCode: updated.referenceCode, channel: updated.channel },
      ipAddress: params.ipAddress,
    });

    return serializeRetailListingPublic(updated);
  });
}

/**
 * Admin rejects a pending RetailListing with an explicit audit reason.
 */
export async function rejectRetailListing(
  ctx: AuthContext,
  params: { listingId: string; reason: string; ipAddress?: string | null }
) {
  requireRole(ctx, ['ADMIN']);

  return prisma.$transaction(async (tx) => {
    const locked = await lockRowForUpdate(tx, 'RetailListing', params.listingId);
    if (!locked) throw Errors.notFound('Listing not found');

    const listing = await tx.retailListing.findUniqueOrThrow({
      where: { id: params.listingId },
      include: RETAIL_LISTING_INCLUDE,
    });

    if (listing.status !== 'PENDING_APPROVAL') {
      throw Errors.conflict(`Listing cannot be rejected from status ${listing.status}`);
    }

    const updated = await tx.retailListing.update({
      where: { id: listing.id },
      data: {
        status: 'REJECTED',
        reviewedByAdminId: ctx.userId,
        reviewedAt: new Date(),
        rejectionReason: params.reason.trim(),
      },
      include: RETAIL_LISTING_INCLUDE,
    });

    if (updated.sellerOrgId) {
      await notifyOrganization(tx, updated.sellerOrgId, {
        category: 'CURATION',
        title: `Listing Rejected: ${updated.asset.name}`,
        description: `Ref ${updated.referenceCode} was returned by Master Admin: ${params.reason}`,
        actionPath: '/dashboard/shopkeeper',
      });
    } else if (updated.sellerUserId) {
      await notifyUser(tx, {
        userId: updated.sellerUserId,
        category: 'CURATION',
        title: `Peer Resale Rejected: ${updated.asset.name}`,
        description: `Listing ${updated.referenceCode} was rejected: ${params.reason}`,
        actionPath: '/dashboard/customer',
      });
    }

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'RETAIL_LISTING_REJECTED',
      entityType: 'RetailListing',
      entityId: updated.id,
      metadata: { referenceCode: updated.referenceCode, reason: params.reason },
      ipAddress: params.ipAddress,
    });

    return serializeRetailListingPublic(updated);
  });
}
