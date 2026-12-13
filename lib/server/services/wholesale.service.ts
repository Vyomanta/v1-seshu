import { AssetCategory, DiamondShape, Prisma, WholesaleOrderStatus } from '@prisma/client';
import { AuthContext, requireOrg, requireRole, requireVerifiedKyc } from '../auth';
import { notifyOrganization, writeAuditLog } from '../audit';
import { lockRowForUpdate, prisma } from '../db';
import { Errors } from '../errors';
import {
  buildSixMonthSeries,
  decimalToNumber,
  formatDateShort,
  formatUsdFromCents,
  generateReferenceCode,
} from '../format';
import {
  serializeWholesaleBid,
  serializeWholesaleListing,
  serializeWholesaleOrder,
} from '../serializers';
import { lockEscrowFunds, releaseEscrowToSeller } from './escrow.service';

const WHOLESALE_LISTING_INCLUDE = {
  asset: { include: { depository: true } },
  traderOrg: { select: { id: true, code: true, name: true, location: true, badge: true } },
  _count: { select: { bids: { where: { status: 'PENDING' } } } },
} satisfies Prisma.WholesaleListingInclude;

const WHOLESALE_BID_INCLUDE = {
  listing: {
    include: {
      asset: { select: { name: true, carats: true, certLab: true, certNumber: true } },
      traderOrg: { select: { id: true, name: true, location: true } },
    },
  },
  buyerOrg: { select: { id: true, name: true, location: true, badge: true } },
} satisfies Prisma.WholesaleBidInclude;

const WHOLESALE_ORDER_INCLUDE = {
  asset: { select: { name: true, carats: true, shape: true, certLab: true, certNumber: true } },
  sellerOrg: { select: { id: true, name: true, location: true } },
  buyerOrg: { select: { id: true, name: true, location: true } },
} satisfies Prisma.WholesaleOrderInclude;

/**
 * Trader Dashboard Overview — strictly B2B wholesale data only.
 * Wall 1: Never queries RetailOrder, RetailListing, or Customer records.
 */
export async function getTraderOverview(ctx: AuthContext) {
  requireRole(ctx, ['TRADER']);
  const traderOrgId = requireOrg(ctx);

  const [listings, bids, orders, memoLines, tradeRequests, escrow, unreadNotifications] = await Promise.all([
    prisma.wholesaleListing.findMany({
      where: { traderOrgId },
      include: WHOLESALE_LISTING_INCLUDE,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.wholesaleBid.findMany({
      where: { listing: { traderOrgId } },
      include: WHOLESALE_BID_INCLUDE,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.wholesaleOrder.findMany({
      where: { OR: [{ sellerOrgId: traderOrgId }, { buyerOrgId: traderOrgId }] },
      include: WHOLESALE_ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.memoCreditLine.findMany({
      where: { traderOrgId, isActive: true },
      include: {
        shopkeeperOrg: {
          select: { id: true, code: true, name: true, location: true, badge: true },
        },
      },
      orderBy: { creditLimitCents: 'desc' },
    }),
    prisma.wholesaleTradeRequest.findMany({
      where: {
        status: { in: ['OPEN', 'NEGOTIATING'] },
        OR: [{ targetTraderOrgId: null }, { targetTraderOrgId: traderOrgId }],
      },
      include: { buyerOrg: { select: { id: true, name: true, location: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.escrowAccount.findUnique({ where: { organizationId: traderOrgId } }),
    prisma.notification.count({ where: { userId: ctx.userId, isRead: false } }),
  ]);

  const totalSalesCents = orders
    .filter((o) => o.sellerOrgId === traderOrgId && o.status !== 'CANCELLED')
    .reduce((acc, o) => acc + o.amountCents, 0n);

  const pendingOrdersCount = orders.filter(
    (o) => o.status === 'IN_ESCROW' || o.status === 'DISPATCHED'
  ).length;
  const activeListingsCount = listings.filter((l) => l.status === 'PUBLISHED').length;
  const pendingBidsCount = bids.filter((b) => b.status === 'PENDING').length;

  // Group assets by category for real inventory donut chart
  const categoryMap = new Map<string, number>();
  for (const l of listings) {
    if (l.status !== 'SOLD') {
      categoryMap.set(l.asset.category, (categoryMap.get(l.asset.category) ?? 0) + 1);
    }
  }

  const monthlySales = buildSixMonthSeries(
    orders
      .filter((o) => o.sellerOrgId === traderOrgId && o.status !== 'CANCELLED')
      .map((o) => ({ date: o.createdAt, amountCents: o.amountCents }))
  );

  return {
    kpis: {
      totalSales: formatUsdFromCents(totalSalesCents),
      totalSalesCents: totalSalesCents.toString(),
      pendingOrdersCount,
      activeListingsCount,
      totalInventoryCount: listings.filter((l) => l.status !== 'SOLD').length,
      pendingBidsCount,
      tradeRequestsCount: tradeRequests.length,
      connectedShopkeepersCount: memoLines.length,
      escrowAvailable: formatUsdFromCents(escrow?.availableCents ?? 0n),
      escrowLocked: formatUsdFromCents(escrow?.lockedCents ?? 0n),
      unreadNotifications,
    },
    monthlySales,
    inventoryBreakdown: Array.from(categoryMap.entries()).map(([category, count]) => ({
      category,
      count,
    })),
    listings: listings.map(serializeWholesaleListing),
    bids: bids.map(serializeWholesaleBid),
    orders: orders.map((o) => serializeWholesaleOrder(o, traderOrgId)),
    tradeRequests: tradeRequests.map((r) => ({
      id: r.id,
      referenceCode: r.referenceCode,
      fromOrgId: r.buyerOrg.id,
      fromName: r.buyerOrg.name,
      fromLocation: r.buyerOrg.location,
      specification: r.specification,
      budget: formatUsdFromCents(r.budgetCapCents),
      budgetCapCents: r.budgetCapCents.toString(),
      status: r.status,
      date: formatDateShort(r.createdAt),
    })),
    shopkeeperPartners: memoLines.map((m) => ({
      id: m.id,
      shopkeeperOrgId: m.shopkeeperOrg.id,
      name: m.shopkeeperOrg.name,
      city: m.shopkeeperOrg.location,
      tier: m.shopkeeperOrg.badge ?? 'Authorized Boutique',
      creditLimit: formatUsdFromCents(m.creditLimitCents),
      creditLimitCents: m.creditLimitCents.toString(),
      utilized: formatUsdFromCents(m.utilizedCents),
      utilizedCents: m.utilizedCents.toString(),
      available: formatUsdFromCents(m.creditLimitCents - m.utilizedCents),
    })),
  };
}

export async function listTraderInventory(ctx: AuthContext) {
  requireRole(ctx, ['TRADER']);
  const traderOrgId = requireOrg(ctx);

  const listings = await prisma.wholesaleListing.findMany({
    where: { traderOrgId, status: { not: 'SOLD' } },
    include: WHOLESALE_LISTING_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });

  return listings.map(serializeWholesaleListing);
}

export async function createTraderInventoryItem(
  ctx: AuthContext,
  input: {
    name: string;
    category: AssetCategory;
    shape: DiamondShape;
    carats: number;
    colorGrade: string;
    clarityGrade: string;
    certLab: string;
    certNumber: string;
    askingPriceCents: bigint;
    rapaportSpreadBps?: number;
    published?: boolean;
    depositoryId?: string;
    description?: string;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['TRADER']);
  requireVerifiedKyc(ctx);
  const traderOrgId = requireOrg(ctx);

  return prisma.$transaction(async (tx) => {
    const existingCert = await tx.diamondAsset.findUnique({
      where: { certNumber: input.certNumber },
      select: { id: true },
    });
    if (existingCert) {
      throw Errors.conflict(`Certificate number ${input.certNumber} is already registered`);
    }

    const defaultVault =
      input.depositoryId ??
      (await tx.vaultDepository.findFirst({ where: { isActive: true }, select: { id: true } }))?.id;

    const sku = generateReferenceCode('TRD-INV');
    const asset = await tx.diamondAsset.create({
      data: {
        sku,
        name: input.name,
        category: input.category,
        shape: input.shape,
        carats: new Prisma.Decimal(input.carats.toFixed(2)),
        colorGrade: input.colorGrade,
        clarityGrade: input.clarityGrade,
        certLab: input.certLab,
        certNumber: input.certNumber,
        description: input.description,
        custodyStatus: 'TRADER_VAULT',
        depositoryId: defaultVault,
        ownerOrgId: traderOrgId,
      },
    });

    const pricePerCaratCents = BigInt(
      Math.max(1, Math.round(Number(input.askingPriceCents) / Math.max(input.carats, 0.01)))
    );

    const publish = input.published ?? true;
    const listing = await tx.wholesaleListing.create({
      data: {
        referenceCode: generateReferenceCode('LOT'),
        assetId: asset.id,
        traderOrgId,
        askingPriceCents: input.askingPriceCents,
        pricePerCaratCents,
        rapaportSpreadBps: input.rapaportSpreadBps,
        status: publish ? 'PUBLISHED' : 'DRAFT',
        publishedAt: publish ? new Date() : null,
      },
      include: WHOLESALE_LISTING_INCLUDE,
    });

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'WHOLESALE_INVENTORY_CREATED',
      entityType: 'WholesaleListing',
      entityId: listing.id,
      metadata: { referenceCode: listing.referenceCode, certNumber: input.certNumber },
      ipAddress: input.ipAddress,
    });

    return serializeWholesaleListing(listing);
  });
}

export async function updateTraderInventoryItem(
  ctx: AuthContext,
  listingId: string,
  patch: {
    published?: boolean;
    askingPriceCents?: bigint;
    remove?: boolean;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['TRADER']);
  const traderOrgId = requireOrg(ctx);

  return prisma.$transaction(async (tx) => {
    const locked = await lockRowForUpdate(tx, 'WholesaleListing', listingId);
    if (!locked) throw Errors.notFound('Wholesale listing not found');

    const listing = await tx.wholesaleListing.findUniqueOrThrow({
      where: { id: listingId },
      include: { asset: true, _count: { select: { orders: true, bids: { where: { status: 'PENDING' } } } } },
    });

    if (listing.traderOrgId !== traderOrgId) {
      throw Errors.forbidden('You do not own this wholesale inventory item');
    }
    if (listing.status === 'SOLD') {
      throw Errors.conflict('Cannot modify a sold wholesale lot');
    }

    if (patch.remove) {
      if (listing._count.orders > 0) {
        throw Errors.conflict('Cannot remove a lot with historical orders; unpublish instead');
      }
      await tx.wholesaleBid.updateMany({
        where: { listingId: listing.id, status: { in: ['PENDING', 'COUNTERED'] } },
        data: { status: 'EXPIRED' },
      });
      await tx.wholesaleListing.delete({ where: { id: listing.id } });
      await tx.diamondAsset.delete({ where: { id: listing.assetId } });
      await writeAuditLog(tx, {
        actorUserId: ctx.userId,
        actorRole: ctx.role,
        action: 'WHOLESALE_INVENTORY_REMOVED',
        entityType: 'WholesaleListing',
        entityId: listing.id,
        ipAddress: patch.ipAddress,
      });
      return { removed: true, id: listing.id };
    }

    const carats = decimalToNumber(listing.asset.carats) || 1;
    const nextAsking = patch.askingPriceCents ?? listing.askingPriceCents;
    const nextPerCarat = BigInt(Math.max(1, Math.round(Number(nextAsking) / carats)));
    const nextStatus =
      patch.published === undefined
        ? listing.status
        : patch.published
        ? 'PUBLISHED'
        : 'UNPUBLISHED';

    const updated = await tx.wholesaleListing.update({
      where: { id: listing.id },
      data: {
        askingPriceCents: nextAsking,
        pricePerCaratCents: nextPerCarat,
        status: nextStatus,
        publishedAt: nextStatus === 'PUBLISHED' ? listing.publishedAt ?? new Date() : listing.publishedAt,
      },
      include: WHOLESALE_LISTING_INCLUDE,
    });

    return serializeWholesaleListing(updated);
  });
}

/**
 * Browse live B2B wholesale exchange (Shopkeepers, Traders, Admin).
 * Wall 2: Strictly forbidden for CUSTOMER accounts.
 */
export async function listWholesaleExchangeListings(
  ctx: AuthContext,
  filters: { shape?: DiamondShape; search?: string }
) {
  requireRole(ctx, ['SHOPKEEPER', 'TRADER', 'ADMIN']);

  const where: Prisma.WholesaleListingWhereInput = {
    status: 'PUBLISHED',
    asset: {
      ...(filters.shape ? { shape: filters.shape } : {}),
    },
  };

  if (filters.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { asset: { name: { contains: q, mode: 'insensitive' } } },
      { asset: { certNumber: { contains: q, mode: 'insensitive' } } },
      { traderOrg: { name: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const rows = await prisma.wholesaleListing.findMany({
    where,
    include: WHOLESALE_LISTING_INCLUDE,
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  return rows.map(serializeWholesaleListing);
}

/**
 * Shopkeeper places a bid on a Trader's published wholesale listing.
 */
export async function placeWholesaleBid(
  ctx: AuthContext,
  input: {
    listingId: string;
    offeredPriceCents: bigint;
    note?: string;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['SHOPKEEPER']);
  requireVerifiedKyc(ctx);
  const buyerOrgId = requireOrg(ctx);

  return prisma.$transaction(async (tx) => {
    const listing = await tx.wholesaleListing.findUnique({
      where: { id: input.listingId },
      include: { asset: true },
    });
    if (!listing || listing.status !== 'PUBLISHED') {
      throw Errors.notFound('Published wholesale listing not found');
    }

    const bid = await tx.wholesaleBid.create({
      data: {
        referenceCode: generateReferenceCode('BID'),
        listingId: listing.id,
        buyerOrgId,
        offeredPriceCents: input.offeredPriceCents,
        note: input.note,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
      },
      include: WHOLESALE_BID_INCLUDE,
    });

    await notifyOrganization(tx, listing.traderOrgId, {
      category: 'BID',
      title: `Wholesale Bid Received on ${listing.referenceCode}`,
      description: `${ctx.organizationName ?? 'Boutique Partner'} placed a bid of ${formatUsdFromCents(input.offeredPriceCents)} on ${listing.asset.name}.`,
      actionPath: '/dashboard/trader',
    });

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'WHOLESALE_BID_PLACED',
      entityType: 'WholesaleBid',
      entityId: bid.id,
      metadata: { listingId: listing.id, offeredPriceCents: input.offeredPriceCents.toString() },
      ipAddress: input.ipAddress,
    });

    return serializeWholesaleBid(bid);
  });
}

export async function listWholesaleBids(ctx: AuthContext) {
  requireRole(ctx, ['TRADER', 'SHOPKEEPER', 'ADMIN']);

  const where: Prisma.WholesaleBidWhereInput =
    ctx.role === 'TRADER'
      ? { listing: { traderOrgId: requireOrg(ctx) } }
      : ctx.role === 'SHOPKEEPER'
      ? { buyerOrgId: requireOrg(ctx) }
      : {};

  const bids = await prisma.wholesaleBid.findMany({
    where,
    include: WHOLESALE_BID_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });

  return bids.map(serializeWholesaleBid);
}

/**
 * Respond to a B2B wholesale bid.
 * - TRADER (listing owner): ACCEPT | COUNTER | REJECT
 * - SHOPKEEPER (bid owner): WITHDRAW | ACCEPT_COUNTER
 */
export async function respondToWholesaleBid(
  ctx: AuthContext,
  params: {
    bidId: string;
    action: 'ACCEPT' | 'COUNTER' | 'REJECT' | 'WITHDRAW' | 'ACCEPT_COUNTER';
    counterPriceCents?: bigint;
    useMemoCredit?: boolean;
    idempotencyKey: string;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['TRADER', 'SHOPKEEPER']);
  requireVerifiedKyc(ctx);
  const actorOrgId = requireOrg(ctx);

  return prisma.$transaction(async (tx) => {
    const lockedBid = await lockRowForUpdate(tx, 'WholesaleBid', params.bidId);
    if (!lockedBid) throw Errors.notFound('Wholesale bid not found');

    const bid = await tx.wholesaleBid.findUniqueOrThrow({
      where: { id: params.bidId },
      include: {
        listing: { include: { asset: true, traderOrg: true } },
        buyerOrg: true,
      },
    });

    const isTraderOwner = ctx.role === 'TRADER' && bid.listing.traderOrgId === actorOrgId;
    const isShopkeeperOwner = ctx.role === 'SHOPKEEPER' && bid.buyerOrgId === actorOrgId;

    if (!isTraderOwner && !isShopkeeperOwner) {
      throw Errors.forbidden('You are not a party to this wholesale negotiation');
    }

    // Validate action permissions per party
    if (['ACCEPT', 'COUNTER', 'REJECT'].includes(params.action) && !isTraderOwner) {
      throw Errors.forbidden('Only the listing Trader can accept, counter, or reject a bid');
    }
    if (['WITHDRAW', 'ACCEPT_COUNTER'].includes(params.action) && !isShopkeeperOwner) {
      throw Errors.forbidden('Only the bidding Shopkeeper can withdraw or accept a counteroffer');
    }

    if (params.action === 'REJECT') {
      if (bid.status !== 'PENDING' && bid.status !== 'COUNTERED') {
        throw Errors.conflict(`Bid is already ${bid.status}`);
      }
      const updated = await tx.wholesaleBid.update({
        where: { id: bid.id },
        data: { status: 'REJECTED', respondedAt: new Date() },
        include: WHOLESALE_BID_INCLUDE,
      });
      await notifyOrganization(tx, bid.buyerOrgId, {
        category: 'BID',
        title: `Wholesale Bid Declined (${bid.referenceCode})`,
        description: `${bid.listing.traderOrg.name} declined your bid on ${bid.listing.asset.name}.`,
        actionPath: '/dashboard/shopkeeper',
      });
      return { bid: serializeWholesaleBid(updated), order: null };
    }

    if (params.action === 'WITHDRAW') {
      if (bid.status !== 'PENDING' && bid.status !== 'COUNTERED') {
        throw Errors.conflict(`Bid is already ${bid.status}`);
      }
      const updated = await tx.wholesaleBid.update({
        where: { id: bid.id },
        data: { status: 'WITHDRAWN', respondedAt: new Date() },
        include: WHOLESALE_BID_INCLUDE,
      });
      return { bid: serializeWholesaleBid(updated), order: null };
    }

    if (params.action === 'COUNTER') {
      if (bid.status !== 'PENDING') {
        throw Errors.conflict('Only pending bids can be countered');
      }
      const counterAmount = params.counterPriceCents ?? bid.listing.askingPriceCents;
      const updated = await tx.wholesaleBid.update({
        where: { id: bid.id },
        data: {
          status: 'COUNTERED',
          counterPriceCents: counterAmount,
          respondedAt: new Date(),
        },
        include: WHOLESALE_BID_INCLUDE,
      });
      await notifyOrganization(tx, bid.buyerOrgId, {
        category: 'BID',
        title: `Counteroffer Received (${bid.referenceCode})`,
        description: `${bid.listing.traderOrg.name} countered at ${formatUsdFromCents(counterAmount)} for ${bid.listing.asset.name}.`,
        actionPath: '/dashboard/shopkeeper',
      });
      return { bid: serializeWholesaleBid(updated), order: null };
    }

    // ACCEPT or ACCEPT_COUNTER -> Atomic settlement lock & WholesaleOrder creation
    if (params.action === 'ACCEPT' && bid.status !== 'PENDING') {
      throw Errors.conflict(`Cannot accept a bid in status ${bid.status}`);
    }
    if (params.action === 'ACCEPT_COUNTER' && bid.status !== 'COUNTERED') {
      throw Errors.conflict('No active counteroffer to accept');
    }

    await lockRowForUpdate(tx, 'WholesaleListing', bid.listingId);
    await lockRowForUpdate(tx, 'DiamondAsset', bid.listing.assetId);

    const freshListing = await tx.wholesaleListing.findUniqueOrThrow({
      where: { id: bid.listingId },
    });
    if (freshListing.status !== 'PUBLISHED') {
      throw Errors.conflict('This wholesale lot is no longer available');
    }

    const agreedPriceCents =
      params.action === 'ACCEPT_COUNTER'
        ? bid.counterPriceCents ?? bid.offeredPriceCents
        : bid.offeredPriceCents;
    const platformFeeCents = (agreedPriceCents * 100n) / 10000n; // 1.0% B2B clearing fee
    const orderNumber = generateReferenceCode('ORD-TRD');

    let usedMemoCredit = false;
    if (params.useMemoCredit) {
      const memoLine = await tx.memoCreditLine.findUnique({
        where: {
          traderOrgId_shopkeeperOrgId: {
            traderOrgId: bid.listing.traderOrgId,
            shopkeeperOrgId: bid.buyerOrgId,
          },
        },
      });
      if (
        memoLine &&
        memoLine.isActive &&
        memoLine.creditLimitCents - memoLine.utilizedCents >= agreedPriceCents
      ) {
        await tx.memoCreditLine.update({
          where: { id: memoLine.id },
          data: { utilizedCents: { increment: agreedPriceCents } },
        });
        usedMemoCredit = true;
      }
    }

    if (!usedMemoCredit) {
      const buyerEscrow = await tx.escrowAccount.findUnique({
        where: { organizationId: bid.buyerOrgId },
      });
      if (!buyerEscrow) {
        throw Errors.insufficientFunds('Buyer organization does not have an active escrow account');
      }
      await lockEscrowFunds(tx, {
        accountId: buyerEscrow.id,
        amountCents: agreedPriceCents,
        referenceType: 'WHOLESALE_ORDER',
        referenceId: orderNumber,
        idempotencyKey: params.idempotencyKey,
        description: `B2B escrow locked for ${bid.listing.asset.name} (${orderNumber})`,
      });
    }

    const updatedBid = await tx.wholesaleBid.update({
      where: { id: bid.id },
      data: { status: 'ACCEPTED', respondedAt: new Date() },
      include: WHOLESALE_BID_INCLUDE,
    });

    // Reject competing bids on the same lot
    await tx.wholesaleBid.updateMany({
      where: { listingId: bid.listingId, id: { not: bid.id }, status: { in: ['PENDING', 'COUNTERED'] } },
      data: { status: 'REJECTED', respondedAt: new Date() },
    });

    await tx.wholesaleListing.update({
      where: { id: bid.listingId },
      data: { status: 'SOLD' },
    });

    await tx.diamondAsset.update({
      where: { id: bid.listing.assetId },
      data: { custodyStatus: 'BONDED_TRANSIT' },
    });

    const order = await tx.wholesaleOrder.create({
      data: {
        orderNumber,
        assetId: bid.listing.assetId,
        listingId: bid.listingId,
        sellerOrgId: bid.listing.traderOrgId,
        buyerOrgId: bid.buyerOrgId,
        amountCents: agreedPriceCents,
        platformFeeCents,
        usedMemoCredit,
        status: 'IN_ESCROW',
        courierName: 'Ferrari B2B Bonded Courier',
        trackingCode: `B2B-${orderNumber}`,
        idempotencyKey: params.idempotencyKey,
      },
      include: WHOLESALE_ORDER_INCLUDE,
    });

    await notifyOrganization(tx, bid.buyerOrgId, {
      category: 'ORDER',
      title: `Wholesale Bid Accepted (${orderNumber})`,
      description: `B2B acquisition of ${bid.listing.asset.name} locked for ${formatUsdFromCents(agreedPriceCents)}.`,
      actionPath: '/dashboard/shopkeeper',
    });

    await notifyOrganization(tx, bid.listing.traderOrgId, {
      category: 'ORDER',
      title: `Wholesale Order Created (${orderNumber})`,
      description: `${bid.buyerOrg.name} locked ${formatUsdFromCents(agreedPriceCents)} for ${bid.listing.asset.name}. Ready for dispatch.`,
      actionPath: '/dashboard/trader',
    });

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'WHOLESALE_ORDER_CREATED',
      entityType: 'WholesaleOrder',
      entityId: order.id,
      metadata: {
        orderNumber,
        bidId: bid.id,
        amountCents: agreedPriceCents.toString(),
        usedMemoCredit,
      },
      ipAddress: params.ipAddress,
    });

    return {
      bid: serializeWholesaleBid(updatedBid),
      order: serializeWholesaleOrder(order, actorOrgId),
    };
  });
}

export async function listWholesaleOrders(ctx: AuthContext) {
  requireRole(ctx, ['TRADER', 'SHOPKEEPER', 'ADMIN']);

  const viewerOrgId = ctx.role === 'ADMIN' ? null : requireOrg(ctx);
  const where: Prisma.WholesaleOrderWhereInput =
    viewerOrgId
      ? { OR: [{ sellerOrgId: viewerOrgId }, { buyerOrgId: viewerOrgId }] }
      : {};

  const orders = await prisma.wholesaleOrder.findMany({
    where,
    include: WHOLESALE_ORDER_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });

  return orders.map((o) => serializeWholesaleOrder(o, viewerOrgId));
}

/**
 * Advances B2B Wholesale Order fulfillment:
 * - Trader marks DISPATCHED
 * - Shopkeeper confirms FULFILLED -> transfers DiamondAsset ownership to Shopkeeper with private boutiqueCostCents
 */
export async function updateWholesaleOrderStatus(
  ctx: AuthContext,
  params: {
    orderId: string;
    nextStatus: WholesaleOrderStatus;
    trackingCode?: string;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['TRADER', 'SHOPKEEPER']);
  const actorOrgId = requireOrg(ctx);

  return prisma.$transaction(async (tx) => {
    const order = await tx.wholesaleOrder.findUnique({
      where: { id: params.orderId },
      include: WHOLESALE_ORDER_INCLUDE,
    });
    if (!order) throw Errors.notFound('Wholesale order not found');

    if (params.nextStatus === 'DISPATCHED') {
      if (ctx.role !== 'TRADER' || order.sellerOrgId !== actorOrgId) {
        throw Errors.forbidden('Only the selling Trader can mark this order dispatched');
      }
      if (order.status !== 'IN_ESCROW') {
        throw Errors.conflict(`Order cannot transition from ${order.status} to DISPATCHED`);
      }

      const updated = await tx.wholesaleOrder.update({
        where: { id: order.id },
        data: {
          status: 'DISPATCHED',
          trackingCode: params.trackingCode ?? order.trackingCode,
        },
        include: WHOLESALE_ORDER_INCLUDE,
      });

      await notifyOrganization(tx, order.buyerOrgId, {
        category: 'ORDER',
        title: `Wholesale Shipment Dispatched (${order.orderNumber})`,
        description: `${order.sellerOrg.name} dispatched ${order.asset.name} via bonded courier.`,
        actionPath: '/dashboard/shopkeeper',
      });

      return serializeWholesaleOrder(updated, actorOrgId);
    }

    if (params.nextStatus === 'FULFILLED') {
      if (ctx.role !== 'SHOPKEEPER' || order.buyerOrgId !== actorOrgId) {
        throw Errors.forbidden('Only the purchasing Shopkeeper can confirm receipt');
      }
      if (order.status !== 'DISPATCHED' && order.status !== 'IN_ESCROW') {
        throw Errors.conflict(`Order cannot transition from ${order.status} to FULFILLED`);
      }

      await lockRowForUpdate(tx, 'DiamondAsset', order.assetId);

      // Transfer physical asset to Shopkeeper's private showroom inventory with private cost basis
      await tx.diamondAsset.update({
        where: { id: order.assetId },
        data: {
          ownerOrgId: order.buyerOrgId,
          ownerUserId: null,
          originBoutiqueId: order.buyerOrgId,
          boutiqueCostCents: order.amountCents, // Strictly private to this Shopkeeper!
          custodyStatus: 'BOUTIQUE_SHOWROOM',
        },
      });

      if (!order.usedMemoCredit) {
        const [buyerEscrow, sellerEscrow] = await Promise.all([
          tx.escrowAccount.findUniqueOrThrow({ where: { organizationId: order.buyerOrgId } }),
          tx.escrowAccount.findUniqueOrThrow({ where: { organizationId: order.sellerOrgId } }),
        ]);

        await releaseEscrowToSeller(tx, {
          buyerAccountId: buyerEscrow.id,
          sellerAccountId: sellerEscrow.id,
          totalCents: order.amountCents,
          platformFeeCents: order.platformFeeCents,
          referenceType: 'WHOLESALE_ORDER',
          referenceId: order.orderNumber,
          idempotencyKey: `${order.id}:fulfill`,
          description: `B2B settlement for ${order.orderNumber}`,
        });
      }

      const updated = await tx.wholesaleOrder.update({
        where: { id: order.id },
        data: { status: 'FULFILLED' },
        include: WHOLESALE_ORDER_INCLUDE,
      });

      await writeAuditLog(tx, {
        actorUserId: ctx.userId,
        actorRole: ctx.role,
        action: 'WHOLESALE_ORDER_FULFILLED',
        entityType: 'WholesaleOrder',
        entityId: order.id,
        metadata: { orderNumber: order.orderNumber, buyerOrgId: order.buyerOrgId },
        ipAddress: params.ipAddress,
      });

      return serializeWholesaleOrder(updated, actorOrgId);
    }

    throw Errors.badRequest(`Unsupported wholesale order transition to ${params.nextStatus}`);
  });
}

export async function listWholesaleTradeRequests(ctx: AuthContext) {
  requireRole(ctx, ['TRADER', 'SHOPKEEPER', 'ADMIN']);

  const where: Prisma.WholesaleTradeRequestWhereInput =
    ctx.role === 'SHOPKEEPER'
      ? { buyerOrgId: requireOrg(ctx) }
      : ctx.role === 'TRADER'
      ? { OR: [{ targetTraderOrgId: null }, { targetTraderOrgId: requireOrg(ctx) }] }
      : {};

  const rows = await prisma.wholesaleTradeRequest.findMany({
    where,
    include: {
      buyerOrg: { select: { id: true, name: true, location: true } },
      targetTraderOrg: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return rows.map((r) => ({
    id: r.id,
    referenceCode: r.referenceCode,
    fromOrgId: r.buyerOrg.id,
    fromName: r.buyerOrg.name,
    fromLocation: r.buyerOrg.location,
    targetTraderName: r.targetTraderOrg?.name ?? 'Open Bourse RFQ',
    specification: r.specification,
    budget: formatUsdFromCents(r.budgetCapCents),
    budgetCapCents: r.budgetCapCents.toString(),
    status: r.status,
    date: formatDateShort(r.createdAt),
  }));
}

export async function createWholesaleTradeRequest(
  ctx: AuthContext,
  input: {
    specification: string;
    budgetCapCents: bigint;
    targetTraderOrgId?: string;
  }
) {
  requireRole(ctx, ['SHOPKEEPER']);
  requireVerifiedKyc(ctx);
  const buyerOrgId = requireOrg(ctx);

  const req = await prisma.wholesaleTradeRequest.create({
    data: {
      referenceCode: generateReferenceCode('REQ'),
      buyerOrgId,
      targetTraderOrgId: input.targetTraderOrgId ?? null,
      specification: input.specification,
      budgetCapCents: input.budgetCapCents,
      status: 'OPEN',
    },
    include: {
      buyerOrg: { select: { id: true, name: true, location: true } },
    },
  });

  if (input.targetTraderOrgId) {
    await notifyOrganization(prisma, input.targetTraderOrgId, {
      category: 'BID',
      title: `Direct Wholesale Request (${req.referenceCode})`,
      description: `${req.buyerOrg.name} requested OTC stock up to ${formatUsdFromCents(req.budgetCapCents)}.`,
      actionPath: '/dashboard/trader',
    });
  }

  return {
    id: req.id,
    referenceCode: req.referenceCode,
    fromName: req.buyerOrg.name,
    specification: req.specification,
    budget: formatUsdFromCents(req.budgetCapCents),
    status: req.status,
    date: formatDateShort(req.createdAt),
  };
}

export async function listMemoCreditLines(ctx: AuthContext) {
  requireRole(ctx, ['TRADER', 'SHOPKEEPER', 'ADMIN']);

  const where: Prisma.MemoCreditLineWhereInput =
    ctx.role === 'TRADER'
      ? { traderOrgId: requireOrg(ctx) }
      : ctx.role === 'SHOPKEEPER'
      ? { shopkeeperOrgId: requireOrg(ctx) }
      : {};

  const lines = await prisma.memoCreditLine.findMany({
    where,
    include: {
      traderOrg: { select: { id: true, code: true, name: true, location: true, badge: true, rating: true } },
      shopkeeperOrg: { select: { id: true, code: true, name: true, location: true, badge: true } },
    },
    orderBy: { creditLimitCents: 'desc' },
  });

  return lines.map((m) => ({
    id: m.id,
    traderOrg: m.traderOrg,
    shopkeeperOrg: m.shopkeeperOrg,
    creditLimit: formatUsdFromCents(m.creditLimitCents),
    creditLimitCents: m.creditLimitCents.toString(),
    utilized: formatUsdFromCents(m.utilizedCents),
    utilizedCents: m.utilizedCents.toString(),
    available: formatUsdFromCents(m.creditLimitCents - m.utilizedCents),
    isActive: m.isActive,
  }));
}

export async function upsertMemoCreditLine(
  ctx: AuthContext,
  input: { shopkeeperOrgId: string; creditLimitCents: bigint; isActive?: boolean; ipAddress?: string | null }
) {
  requireRole(ctx, ['TRADER']);
  const traderOrgId = requireOrg(ctx);

  const shopkeeper = await prisma.organization.findFirst({
    where: { id: input.shopkeeperOrgId, type: 'BOUTIQUE' },
    select: { id: true, name: true },
  });
  if (!shopkeeper) throw Errors.notFound('Boutique organization not found');

  const line = await prisma.memoCreditLine.upsert({
    where: {
      traderOrgId_shopkeeperOrgId: { traderOrgId, shopkeeperOrgId: input.shopkeeperOrgId },
    },
    update: {
      creditLimitCents: input.creditLimitCents,
      isActive: input.isActive ?? true,
    },
    create: {
      traderOrgId,
      shopkeeperOrgId: input.shopkeeperOrgId,
      creditLimitCents: input.creditLimitCents,
      isActive: input.isActive ?? true,
    },
    include: {
      traderOrg: { select: { id: true, code: true, name: true, location: true, badge: true, rating: true } },
      shopkeeperOrg: { select: { id: true, code: true, name: true, location: true, badge: true } },
    },
  });

  await writeAuditLog(prisma, {
    actorUserId: ctx.userId,
    actorRole: ctx.role,
    action: 'MEMO_CREDIT_LINE_UPDATED',
    entityType: 'MemoCreditLine',
    entityId: line.id,
    metadata: { shopkeeperOrgId: input.shopkeeperOrgId, creditLimitCents: input.creditLimitCents.toString() },
    ipAddress: input.ipAddress,
  });

  return {
    id: line.id,
    traderOrg: line.traderOrg,
    shopkeeperOrg: line.shopkeeperOrg,
    creditLimit: formatUsdFromCents(line.creditLimitCents),
    utilized: formatUsdFromCents(line.utilizedCents),
    isActive: line.isActive,
  };
}
