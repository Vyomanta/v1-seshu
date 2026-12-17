import { Prisma } from '@prisma/client';
import { AuthContext, requireRole, requireVerifiedKyc } from '../auth';
import { notifyAdmins, notifyOrganization, notifyUser, writeAuditLog } from '../audit';
import { lockRowForUpdate, prisma } from '../db';
import { Errors } from '../errors';
import { buildSixMonthSeries, formatDateShort, formatUsdFromCents, generateReferenceCode } from '../format';
import {
  serializeBuybackRecord,
  serializeRetailListingPublic,
  serializeRetailOrder,
} from '../serializers';
import { refundLockedEscrow, settleBuybackPayout } from './escrow.service';
import { requireActiveMarketplaceSubscription } from './subscription.service';

const BUYBACK_RATE_BPS = 9600n; // Server-authoritative 96.00% guaranteed liquidity

const CUSTOMER_ORDER_INCLUDE = {
  asset: {
    include: {
      depository: true,
      originBoutique: { select: { id: true, name: true } },
    },
  },
  buyerUser: { select: { id: true, fullName: true, collectorAlias: true } },
  sellerOrg: { select: { id: true, name: true } },
  sellerUser: { select: { id: true, collectorAlias: true } },
  trackingEvents: { orderBy: { recordedAt: 'asc' } },
  buyback: true,
} satisfies Prisma.RetailOrderInclude;

/**
 * Customer Dashboard Overview — strictly scoped to session.userId.
 */
export async function getCustomerOverview(ctx: AuthContext) {
  requireRole(ctx, ['CUSTOMER']);

  const [orders, myResales, yields, escrow, unreadNotifications, totalBoutiquesCount] = await Promise.all([
    prisma.retailOrder.findMany({
      where: { buyerUserId: ctx.userId },
      include: CUSTOMER_ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.retailListing.findMany({
      where: { sellerUserId: ctx.userId, channel: 'COLLECTOR_RESALE' },
      select: { id: true, assetId: true, sourceOrderId: true, status: true, askingPriceCents: true },
      orderBy: { submittedAt: 'desc' },
    }),
    prisma.customerYieldEntry.findMany({
      where: { userId: ctx.userId },
      include: { asset: { select: { name: true, carats: true } } },
      orderBy: { recordedAt: 'desc' },
    }),
    prisma.escrowAccount.findUnique({ where: { userId: ctx.userId } }),
    prisma.notification.count({ where: { userId: ctx.userId, isRead: false } }),
    prisma.organization.count({ where: { type: 'BOUTIQUE', kycStatus: 'VERIFIED' } }),
  ]);

  const resaleByOrderId = new Map<string, (typeof myResales)[number]>();
  for (const r of myResales) {
    if (r.sourceOrderId && r.status !== 'DELISTED' && r.status !== 'REJECTED') {
      if (!resaleByOrderId.has(r.sourceOrderId)) {
        resaleByOrderId.set(r.sourceOrderId, r);
      }
    }
  }

  const inTransitCount = orders.filter(
    (o) => o.status !== 'DELIVERED_CUSTODY' && o.status !== 'CANCELLED'
  ).length;

  const vaultOrders = orders.filter(
    (o) => o.status === 'DELIVERED_CUSTODY' && !o.buyback && resaleByOrderId.get(o.id)?.status !== 'SOLD'
  );
  const portfolioValuationCents = vaultOrders.reduce((acc, o) => acc + o.priceCents, 0n);
  const totalYieldCents = yields.reduce((acc, y) => acc + y.amountCents, 0n);
  const activeResalesCount = myResales.filter(
    (r) => r.status === 'PENDING_APPROVAL' || r.status === 'APPROVED'
  ).length;
  const connectedShopkeeperIds = new Set(
    orders.map((o) => o.sellerOrgId).filter((id): id is string => Boolean(id))
  );

  // Real yield breakdown by category
  const yieldBreakdown = {
    appreciation: 0,
    vaultYield: 0,
    consignment: 0,
    spreadRebates: 0,
  };
  for (const y of yields) {
    const dollars = Number(y.amountCents) / 100;
    if (y.category === 'APPRECIATION') yieldBreakdown.appreciation += dollars;
    else if (y.category === 'VAULT_STAKING') yieldBreakdown.vaultYield += dollars;
    else if (y.category === 'CONSIGNMENT') yieldBreakdown.consignment += dollars;
    else yieldBreakdown.spreadRebates += dollars;
  }

  const monthlyEarnings = buildSixMonthSeries(
    yields.map((y) => ({ date: y.recordedAt, amountCents: y.amountCents }))
  );

  return {
    kpis: {
      totalEarnings: formatUsdFromCents(totalYieldCents, true),
      totalEarningsCents: totalYieldCents.toString(),
      portfolioValuation: formatUsdFromCents(portfolioValuationCents),
      portfolioValuationCents: portfolioValuationCents.toString(),
      vaultStonesCount: vaultOrders.length,
      inTransitCount,
      activeResalesCount,
      connectedShopkeepersCount: connectedShopkeeperIds.size,
      totalBoutiquesCount,
      cashVaultAvailable: formatUsdFromCents(escrow?.availableCents ?? 0n),
      cashVaultLocked: formatUsdFromCents(escrow?.lockedCents ?? 0n),
      unreadNotifications,
    },
    monthlyEarnings,
    yieldBreakdown,
    recentOrders: orders.slice(0, 6).map((o) =>
      serializeRetailOrder(o, {
        includeBuyerName: true,
        activeResaleListing: resaleByOrderId.get(o.id) ?? null,
      })
    ),
  };
}

/**
 * Unified Customer Orders (Placed/In-Transit, Received/Vault, Resales).
 * Single source of truth for both OrdersTab and ShopkeepersTab.
 */
export async function listCustomerOrders(ctx: AuthContext) {
  requireRole(ctx, ['CUSTOMER']);

  const [orders, myResales] = await Promise.all([
    prisma.retailOrder.findMany({
      where: { buyerUserId: ctx.userId },
      include: CUSTOMER_ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.retailListing.findMany({
      where: { sellerUserId: ctx.userId, channel: 'COLLECTOR_RESALE' },
      orderBy: { submittedAt: 'desc' },
    }),
  ]);

  const resaleByOrderId = new Map<string, (typeof myResales)[number]>();
  for (const r of myResales) {
    if (r.sourceOrderId && r.status !== 'DELISTED' && r.status !== 'REJECTED') {
      if (!resaleByOrderId.has(r.sourceOrderId)) {
        resaleByOrderId.set(r.sourceOrderId, r);
      }
    }
  }

  const serialized = orders.map((o) =>
    serializeRetailOrder(o, {
      includeBuyerName: true,
      activeResaleListing: resaleByOrderId.get(o.id) ?? null,
    })
  );

  return {
    placed: serialized.filter((o) => o.deliveryStatus === 'yet_to_receive'),
    received: serialized.filter((o) => o.deliveryStatus === 'received'),
    resales: serialized.filter((o) => o.resaleStatus !== 'in_vault'),
    all: serialized,
  };
}

/**
 * Customer cancels an in-transit order prior to Swiss Vault Custody Handover.
 * Atomically refunds locked escrow and restores listing & asset to seller.
 */
export async function cancelCustomerOrder(
  ctx: AuthContext,
  params: {
    orderId: string;
    reason?: string;
    idempotencyKey: string;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['CUSTOMER']);

  return prisma.$transaction(async (tx) => {
    const locked = await lockRowForUpdate(tx, 'RetailOrder', params.orderId);
    if (!locked) throw Errors.notFound('Order not found');

    const order = await tx.retailOrder.findUniqueOrThrow({
      where: { id: params.orderId },
      include: { listing: true, asset: true },
    });

    if (order.buyerUserId !== ctx.userId) {
      throw Errors.forbidden('You do not own this order');
    }
    if (order.status === 'CANCELLED') {
      throw Errors.conflict('This order has already been cancelled');
    }
    if (order.status === 'DELIVERED_CUSTODY') {
      throw Errors.conflict(
        'Delivered vault assets cannot be cancelled; use Boutique Buyback or Peer Resale instead'
      );
    }

    await lockRowForUpdate(tx, 'RetailListing', order.listingId);
    await lockRowForUpdate(tx, 'DiamondAsset', order.assetId);

    const buyerEscrow = await tx.escrowAccount.findUniqueOrThrow({
      where: { userId: ctx.userId },
    });

    await refundLockedEscrow(tx, {
      accountId: buyerEscrow.id,
      amountCents: order.priceCents,
      referenceType: 'RETAIL_ORDER',
      referenceId: order.orderNumber,
      idempotencyKey: params.idempotencyKey,
      description: `Full escrow refund for cancelled order ${order.orderNumber}`,
    });

    // Restore listing to APPROVED and asset back to seller custody
    await tx.retailListing.update({
      where: { id: order.listingId },
      data: { status: 'APPROVED' },
    });

    await tx.diamondAsset.update({
      where: { id: order.assetId },
      data: {
        custodyStatus: order.sellerOrgId ? 'BOUTIQUE_SHOWROOM' : 'CUSTOMER_VAULT',
      },
    });

    const updated = await tx.retailOrder.update({
      where: { id: order.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancellationReason: params.reason ?? 'Cancelled by collector prior to vault handover',
        trackingEvents: {
          create: {
            stage: 'CANCELLED',
            label: 'Order Cancelled (Recall)',
            description: 'Armored transit recalled to origin. Full escrow refunded to Swiss Cash Vault.',
          },
        },
      },
      include: CUSTOMER_ORDER_INCLUDE,
    });

    if (order.sellerOrgId) {
      await notifyOrganization(tx, order.sellerOrgId, {
        category: 'ORDER',
        title: `Order Cancelled: ${order.asset.name}`,
        description: `Order #${order.orderNumber} was cancelled prior to vault handover. Listing restored to active catalog.`,
        actionPath: '/dashboard/shopkeeper',
      });
    } else if (order.sellerUserId) {
      await notifyUser(tx, {
        userId: order.sellerUserId,
        category: 'ORDER',
        title: `Peer Resale Order Cancelled (${order.orderNumber})`,
        description: `The buyer cancelled prior to handover. Your listing for ${order.asset.name} is live again.`,
        actionPath: '/dashboard/customer',
      });
    }

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'RETAIL_ORDER_CANCELLED',
      entityType: 'RetailOrder',
      entityId: order.id,
      metadata: { orderNumber: order.orderNumber, refundCents: order.priceCents.toString() },
      ipAddress: params.ipAddress,
    });

    return serializeRetailOrder(updated, { includeBuyerName: true });
  });
}

/**
 * Customer executes Guaranteed 96% Boutique Buyback against the originating Shopkeeper.
 * - Server-authoritative payout calculation (floor(originalPriceCents * 0.96)).
 * - Instant automatic settlement if boutique liquidity suffices; else PENDING_SETTLEMENT.
 * - No Admin approval required.
 */
export async function executeBoutiqueBuyback(
  ctx: AuthContext,
  params: {
    assetId: string;
    idempotencyKey: string;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['CUSTOMER']);
  requireVerifiedKyc(ctx);

  const existing = await prisma.boutiqueBuyback.findUnique({
    where: { idempotencyKey: params.idempotencyKey },
    include: {
      originalOrder: { select: { orderNumber: true } },
      asset: { select: { name: true, shape: true, carats: true, certLab: true, certNumber: true } },
      shopkeeperOrg: { select: { id: true, code: true, name: true } },
    },
  });
  if (existing) {
    if (existing.customerUserId !== ctx.userId) {
      throw Errors.conflict('Idempotency key conflict');
    }
    return serializeBuybackRecord(existing);
  }

  return prisma.$transaction(async (tx) => {
    const locked = await lockRowForUpdate(tx, 'DiamondAsset', params.assetId);
    if (!locked) throw Errors.notFound('Diamond asset not found');

    const asset = await tx.diamondAsset.findUniqueOrThrow({
      where: { id: params.assetId },
    });

    if (asset.ownerUserId !== ctx.userId) {
      throw Errors.forbidden('You do not own this vault asset');
    }
    if (asset.custodyStatus !== 'CUSTOMER_VAULT') {
      throw Errors.conflict('Only received stones in vault custody are eligible for buyback');
    }
    if (!asset.originBoutiqueId) {
      throw Errors.conflict('This stone does not have an eligible originating boutique for buyback');
    }

    const activeResale = await tx.retailListing.findFirst({
      where: { assetId: asset.id, status: { in: ['PENDING_APPROVAL', 'APPROVED'] } },
      select: { id: true },
    });
    if (activeResale) {
      throw Errors.conflict('Delist this solitaire from the marketplace before requesting buyback');
    }

    const originalOrder = await tx.retailOrder.findFirst({
      where: {
        assetId: asset.id,
        buyerUserId: ctx.userId,
        status: 'DELIVERED_CUSTODY',
      },
      orderBy: { deliveredAt: 'desc' },
    });
    if (!originalOrder) {
      throw Errors.conflict('No delivered acquisition order found for this asset');
    }

    const existingBuyback = await tx.boutiqueBuyback.findUnique({
      where: { originalOrderId: originalOrder.id },
    });
    if (existingBuyback) {
      throw Errors.conflict('A buyback has already been executed for this order');
    }

    // Server-authoritative 96% calculation
    const payoutCents = (originalOrder.priceCents * BUYBACK_RATE_BPS) / 10000n;
    const referenceCode = generateReferenceCode('BB');

    const [shopkeeperEscrow, customerEscrow] = await Promise.all([
      tx.escrowAccount.findUniqueOrThrow({ where: { organizationId: asset.originBoutiqueId } }),
      tx.escrowAccount.findUniqueOrThrow({ where: { userId: ctx.userId } }),
    ]);

    const settlementStatus = await settleBuybackPayout(tx, {
      shopkeeperAccountId: shopkeeperEscrow.id,
      customerAccountId: customerEscrow.id,
      payoutCents,
      referenceId: referenceCode,
      idempotencyKey: params.idempotencyKey,
      description: `96% Guaranteed Boutique Buyback for ${asset.name} (${referenceCode})`,
    });

    const buyback = await tx.boutiqueBuyback.create({
      data: {
        referenceCode,
        originalOrderId: originalOrder.id,
        assetId: asset.id,
        customerUserId: ctx.userId,
        shopkeeperOrgId: asset.originBoutiqueId,
        originalPriceCents: originalOrder.priceCents,
        buybackRateBps: Number(BUYBACK_RATE_BPS),
        payoutCents,
        status: settlementStatus,
        idempotencyKey: params.idempotencyKey,
      },
      include: {
        originalOrder: { select: { orderNumber: true } },
        asset: { select: { name: true, shape: true, carats: true, certLab: true, certNumber: true } },
        shopkeeperOrg: { select: { id: true, code: true, name: true } },
      },
    });

    // If settled immediately, transfer ownership back to originating Shopkeeper's showroom
    if (settlementStatus === 'SETTLED') {
      await tx.diamondAsset.update({
        where: { id: asset.id },
        data: {
          ownerUserId: null,
          ownerOrgId: asset.originBoutiqueId,
          custodyStatus: 'BOUTIQUE_SHOWROOM',
          boutiqueCostCents: payoutCents,
        },
      });
    }

    await notifyOrganization(tx, asset.originBoutiqueId, {
      category: 'ORDER',
      title: `Boutique Buyback ${settlementStatus === 'SETTLED' ? 'Settled' : 'Pending Liquidity'} (${referenceCode})`,
      description: `${asset.name} (${formatUsdFromCents(payoutCents)}) repurchased from collector under 96% guarantee.`,
      actionPath: '/dashboard/shopkeeper',
    });

    await notifyUser(tx, {
      userId: ctx.userId,
      category: 'VAULT',
      title: `Boutique Buyback ${settlementStatus === 'SETTLED' ? 'Credited' : 'Queued'} (${referenceCode})`,
      description:
        settlementStatus === 'SETTLED'
          ? `${formatUsdFromCents(payoutCents)} credited to your Swiss Cash Vault from ${buyback.shopkeeperOrg.name}.`
          : `Buyback registered for ${formatUsdFromCents(payoutCents)} awaiting boutique liquidity top-up.`,
      actionPath: '/dashboard/customer',
    });

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'BOUTIQUE_BUYBACK_EXECUTED',
      entityType: 'BoutiqueBuyback',
      entityId: buyback.id,
      metadata: {
        referenceCode,
        payoutCents: payoutCents.toString(),
        status: settlementStatus,
        shopkeeperOrgId: asset.originBoutiqueId,
      },
      ipAddress: params.ipAddress,
    });

    return serializeBuybackRecord(buyback);
  });
}

/**
 * Customer submits a vault-custodied stone for Peer Secondary Resale on the Retail Marketplace.
 * Always enters PENDING_APPROVAL for Admin Curation Desk review.
 */
export async function submitCollectorPeerResale(
  ctx: AuthContext,
  params: {
    assetId: string;
    askingPriceCents: bigint;
    sellerNote?: string;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['CUSTOMER']);
  requireVerifiedKyc(ctx);
  await requireActiveMarketplaceSubscription(ctx);

  return prisma.$transaction(async (tx) => {
    const locked = await lockRowForUpdate(tx, 'DiamondAsset', params.assetId);
    if (!locked) throw Errors.notFound('Diamond asset not found');

    const asset = await tx.diamondAsset.findUniqueOrThrow({ where: { id: params.assetId } });
    if (asset.ownerUserId !== ctx.userId) {
      throw Errors.forbidden('You can only resell diamond assets that you own');
    }
    if (asset.custodyStatus !== 'CUSTOMER_VAULT') {
      throw Errors.conflict('Only delivered vault-custodied stones can be listed for resale');
    }

    const activeListing = await tx.retailListing.findFirst({
      where: { assetId: asset.id, status: { in: ['PENDING_APPROVAL', 'APPROVED'] } },
      select: { id: true },
    });
    if (activeListing) {
      throw Errors.conflict('This solitaire already has a pending or live marketplace listing');
    }

    const originalOrder = await tx.retailOrder.findFirst({
      where: { assetId: asset.id, buyerUserId: ctx.userId, status: 'DELIVERED_CUSTODY' },
      orderBy: { deliveredAt: 'desc' },
      select: { id: true },
    });

    const listing = await tx.retailListing.create({
      data: {
        referenceCode: generateReferenceCode('MKT-RESALE'),
        assetId: asset.id,
        channel: 'COLLECTOR_RESALE',
        sellerUserId: ctx.userId,
        sourceOrderId: originalOrder?.id,
        askingPriceCents: params.askingPriceCents,
        sellerNote: params.sellerNote,
        status: 'PENDING_APPROVAL',
      },
      include: {
        asset: {
          include: {
            depository: true,
            originBoutique: { select: { id: true, code: true, name: true } },
          },
        },
        sellerOrg: { select: { id: true, code: true, name: true } },
        sellerUser: { select: { id: true, collectorAlias: true } },
      },
    });

    await notifyAdmins(tx, {
      category: 'CURATION',
      title: `Collector Peer Resale Submitted: ${asset.name}`,
      description: `${ctx.collectorAlias ?? 'Verified Collector'} submitted ${listing.referenceCode} at ${formatUsdFromCents(params.askingPriceCents)} for Admin verification.`,
      actionPath: '/dashboard/admin',
    });

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'COLLECTOR_RESALE_SUBMITTED',
      entityType: 'RetailListing',
      entityId: listing.id,
      metadata: { referenceCode: listing.referenceCode, askingPriceCents: params.askingPriceCents.toString() },
      ipAddress: params.ipAddress,
    });

    return serializeRetailListingPublic(listing);
  });
}

export async function delistCollectorPeerResale(
  ctx: AuthContext,
  params: { listingId: string; ipAddress?: string | null }
) {
  requireRole(ctx, ['CUSTOMER']);

  return prisma.$transaction(async (tx) => {
    const locked = await lockRowForUpdate(tx, 'RetailListing', params.listingId);
    if (!locked) throw Errors.notFound('Resale listing not found');

    const listing = await tx.retailListing.findUniqueOrThrow({ where: { id: params.listingId } });
    if (listing.sellerUserId !== ctx.userId) {
      throw Errors.forbidden('You do not own this resale listing');
    }
    if (listing.status !== 'PENDING_APPROVAL' && listing.status !== 'APPROVED') {
      throw Errors.conflict(`Cannot delist listing in status ${listing.status}`);
    }

    await tx.retailListing.update({
      where: { id: listing.id },
      data: { status: 'DELISTED' },
    });

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'COLLECTOR_RESALE_DELISTED',
      entityType: 'RetailListing',
      entityId: listing.id,
      ipAddress: params.ipAddress,
    });

    return { delisted: true, id: listing.id };
  });
}

export async function getCustomerEarnings(
  ctx: AuthContext,
  timeframe: 'day' | 'week' | 'month' | 'custom',
  startDate?: Date,
  endDate?: Date
) {
  requireRole(ctx, ['CUSTOMER']);

  const now = new Date();
  let gte: Date | undefined;
  let lte: Date | undefined = now;

  if (timeframe === 'day') {
    gte = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  } else if (timeframe === 'week') {
    gte = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (timeframe === 'month') {
    gte = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  } else if (timeframe === 'custom') {
    gte = startDate;
    lte = endDate ?? now;
  }

  const entries = await prisma.customerYieldEntry.findMany({
    where: {
      userId: ctx.userId,
      ...(gte || lte
        ? {
            recordedAt: {
              ...(gte ? { gte } : {}),
              ...(lte ? { lte } : {}),
            },
          }
        : {}),
    },
    include: { asset: { select: { name: true, carats: true } } },
    orderBy: { recordedAt: 'desc' },
  });

  let totalCents = 0n;
  let clearedCents = 0n;
  const breakdown = {
    appreciation: 0,
    vaultYield: 0,
    consignment: 0,
    spreadRebates: 0,
  };

  for (const e of entries) {
    totalCents += e.amountCents;
    if (e.status === 'CLEARED') clearedCents += e.amountCents;
    const dollars = Number(e.amountCents) / 100;
    if (e.category === 'APPRECIATION') breakdown.appreciation += dollars;
    else if (e.category === 'VAULT_STAKING') breakdown.vaultYield += dollars;
    else if (e.category === 'CONSIGNMENT') breakdown.consignment += dollars;
    else breakdown.spreadRebates += dollars;
  }

  return {
    timeframe,
    total: formatUsdFromCents(totalCents, true),
    totalCents: totalCents.toString(),
    payoutsCleared: `${formatUsdFromCents(clearedCents, true)} Cleared`,
    apy: '14.6% APY',
    breakdown,
    transactions: entries.map((e) => ({
      id: e.id,
      date: formatDateShort(e.recordedAt),
      asset: `${e.asset.name} (${Number(e.asset.carats).toFixed(2)}ct)`,
      category: e.category.replace(/_/g, ' '),
      rate: e.rateLabel,
      amount: `+${formatUsdFromCents(e.amountCents, true)}`,
      status: e.status === 'CLEARED' ? 'Cleared' : 'Processing',
    })),
  };
}

/**
 * Lists ALL verified Shopkeeper Boutiques (connected salons + discoverable new boutiques),
 * together with each boutique's live Admin-approved jewelry/solitaire collection,
 * ONLY this customer's own past orders with that salon, and their private CONCIERGE_B2C chat thread.
 * Wall 2 & Wall 4 enforced: zero Traders, zero wholesale costs, zero rival customer orders.
 */
export async function listCustomerConnectedShopkeepers(ctx: AuthContext) {
  requireRole(ctx, ['CUSTOMER']);

  const [boutiques, approvedListings, orders, myResales, threads] = await Promise.all([
    prisma.organization.findMany({
      where: { type: 'BOUTIQUE', kycStatus: 'VERIFIED' },
      include: {
        users: {
          where: { role: 'SHOPKEEPER', isActive: true },
          select: { fullName: true, title: true },
          take: 1,
        },
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.retailListing.findMany({
      where: {
        status: 'APPROVED',
        channel: 'BOUTIQUE_PRIMARY',
        sellerOrgId: { not: null },
      },
      include: {
        asset: {
          include: {
            depository: true,
            originBoutique: { select: { id: true, code: true, name: true } },
          },
        },
        sellerOrg: { select: { id: true, code: true, name: true } },
        sellerUser: { select: { id: true, collectorAlias: true } },
      },
      orderBy: { reviewedAt: 'desc' },
    }),
    prisma.retailOrder.findMany({
      where: { buyerUserId: ctx.userId, sellerOrgId: { not: null } },
      include: CUSTOMER_ORDER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.retailListing.findMany({
      where: { sellerUserId: ctx.userId, channel: 'COLLECTOR_RESALE' },
      orderBy: { submittedAt: 'desc' },
    }),
    prisma.chatThread.findMany({
      where: { type: 'CONCIERGE_B2C', customerUserId: ctx.userId },
      select: { id: true, shopkeeperOrgId: true },
    }),
  ]);

  const resaleByOrderId = new Map<string, (typeof myResales)[number]>();
  for (const r of myResales) {
    if (r.sourceOrderId && r.status !== 'DELISTED' && r.status !== 'REJECTED') {
      if (!resaleByOrderId.has(r.sourceOrderId)) resaleByOrderId.set(r.sourceOrderId, r);
    }
  }

  const threadByShopId = new Map(threads.map((t) => [t.shopkeeperOrgId, t.id]));

  const catalogByShopId = new Map<string, ReturnType<typeof serializeRetailListingPublic>[]>();
  for (const listing of approvedListings) {
    if (!listing.sellerOrgId) continue;
    const arr = catalogByShopId.get(listing.sellerOrgId) ?? [];
    arr.push(serializeRetailListingPublic(listing));
    catalogByShopId.set(listing.sellerOrgId, arr);
  }

  const ordersByShopId = new Map<
    string,
    { orders: typeof orders; totalSpentCents: bigint }
  >();
  for (const ord of orders) {
    if (!ord.sellerOrgId) continue;
    const entry = ordersByShopId.get(ord.sellerOrgId) ?? { orders: [], totalSpentCents: 0n };
    entry.orders.push(ord);
    if (ord.status !== 'CANCELLED') entry.totalSpentCents += ord.priceCents;
    ordersByShopId.set(ord.sellerOrgId, entry);
  }

  const result = boutiques.map((org) => {
    const concierge = org.users[0];
    const salonOrderData = ordersByShopId.get(org.id);
    const salonOrders = salonOrderData?.orders ?? [];
    const totalSpentCents = salonOrderData?.totalSpentCents ?? 0n;
    const catalogItems = catalogByShopId.get(org.id) ?? [];
    const chatThreadId = threadByShopId.get(org.id) ?? null;
    const isConnected = salonOrders.length > 0 || Boolean(chatThreadId);

    return {
      id: org.id,
      code: org.code,
      name: org.name,
      badge: org.badge ?? 'Authorized Haute Joaillerie Maison',
      location: org.location,
      rating: org.rating ? Number(org.rating) : 4.98,
      isConnected,
      catalogCount: catalogItems.length,
      catalogItems,
      ordersCount: salonOrders.length,
      totalSpent: formatUsdFromCents(totalSpentCents),
      avatarLetter: org.name.charAt(0).toUpperCase(),
      conciergeName: concierge?.fullName ?? 'Maison VIP Concierge',
      conciergeRole: concierge?.title ?? 'Master Gemologist & VIP Director',
      responseSpeed: org.responseSpeedLabel ?? '< 5 mins',
      chatThreadId,
      items: salonOrders.map((o) =>
        serializeRetailOrder(o, {
          includeBuyerName: true,
          activeResaleListing: resaleByOrderId.get(o.id) ?? null,
        })
      ),
    };
  });

  // Connected boutiques first, then newly available boutiques by live catalog size
  result.sort((a, b) => {
    if (a.isConnected !== b.isConnected) return a.isConnected ? -1 : 1;
    return b.catalogCount - a.catalogCount;
  });

  return result;
}
