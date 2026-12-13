import { AssetCategory, DiamondShape, Prisma, RetailOrderStatus } from '@prisma/client';
import { AuthContext, requireOrg, requireRole, requireVerifiedKyc } from '../auth';
import { notifyAdmins, notifyUser, writeAuditLog } from '../audit';
import { lockRowForUpdate, prisma } from '../db';
import { Errors } from '../errors';
import { buildSixMonthSeries, formatDateShort, formatUsdFromCents, generateReferenceCode } from '../format';
import {
  serializeBuybackRecord,
  serializeRetailListingPublic,
  serializeRetailOrder,
  serializeShopkeeperInventoryItem,
  serializeWholesaleBid,
} from '../serializers';

/**
 * Tier-2 Shopkeeper Dashboard Overview — strictly multi-tenant scoped to session.organizationId.
 * Wall 3: Never reads rival boutiques' inventory, listings, orders, buybacks, or clients.
 */
export async function getShopkeeperOverview(ctx: AuthContext) {
  requireRole(ctx, ['SHOPKEEPER']);
  const orgId = requireOrg(ctx);

  const [listings, showroomAssets, orders, buybacks, memoLines, escrow, outgoingBids, unreadNotifications] = await Promise.all([
    prisma.retailListing.findMany({
      where: { sellerOrgId: orgId },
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
      orderBy: { submittedAt: 'desc' },
    }),
    prisma.diamondAsset.findMany({
      where: { ownerOrgId: orgId, custodyStatus: 'BOUTIQUE_SHOWROOM' },
      include: {
        depository: true,
        retailListings: {
          where: { status: { in: ['PENDING_APPROVAL', 'APPROVED'] } },
          select: { id: true, askingPriceCents: true, status: true },
          take: 1,
        },
        _count: {
          select: {
            wholesaleOrders: true,
            buybacks: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.retailOrder.findMany({
      where: { sellerOrgId: orgId },
      include: {
        asset: { include: { depository: true, originBoutique: { select: { id: true, name: true } } } },
        buyerUser: { select: { id: true, fullName: true, collectorAlias: true } },
        sellerOrg: { select: { id: true, name: true } },
        sellerUser: { select: { id: true, collectorAlias: true } },
        trackingEvents: { orderBy: { recordedAt: 'asc' } },
        buyback: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.boutiqueBuyback.findMany({
      where: { shopkeeperOrgId: orgId },
      include: {
        originalOrder: { select: { orderNumber: true } },
        asset: { select: { name: true, shape: true, carats: true, certLab: true, certNumber: true } },
        shopkeeperOrg: { select: { id: true, code: true, name: true } },
      },
      orderBy: { settledAt: 'desc' },
    }),
    prisma.memoCreditLine.findMany({
      where: { shopkeeperOrgId: orgId, isActive: true },
      include: {
        traderOrg: { select: { id: true, code: true, name: true, location: true, badge: true, rating: true } },
      },
    }),
    prisma.escrowAccount.findUnique({ where: { organizationId: orgId } }),
    prisma.wholesaleBid.findMany({
      where: { buyerOrgId: orgId },
      include: {
        listing: {
          include: {
            asset: { select: { name: true, carats: true, certLab: true, certNumber: true } },
            traderOrg: { select: { id: true, name: true, location: true } },
          },
        },
        buyerOrg: { select: { id: true, name: true, location: true, badge: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.notification.count({ where: { userId: ctx.userId, isRead: false } }),
  ]);

  const nonCancelledOrders = orders.filter((o) => o.status !== 'CANCELLED');
  const totalSalesCents = nonCancelledOrders.reduce((acc, o) => acc + o.priceCents, 0n);
  const totalFeesCents = nonCancelledOrders.reduce((acc, o) => acc + o.platformFeeCents, 0n);
  const pendingOrdersCount = orders.filter(
    (o) => o.status !== 'DELIVERED_CUSTODY' && o.status !== 'CANCELLED'
  ).length;

  // Aggregate unique clients strictly from THIS boutique's orders
  const clientMap = new Map<
    string,
    {
      userId: string;
      name: string;
      ordersCount: number;
      totalSpentCents: bigint;
      lastPurchaseAt: Date;
      preferredCut: string;
    }
  >();

  for (const ord of nonCancelledOrders) {
    const existing = clientMap.get(ord.buyerUserId);
    if (!existing) {
      clientMap.set(ord.buyerUserId, {
        userId: ord.buyerUserId,
        name: ord.buyerUser.fullName,
        ordersCount: 1,
        totalSpentCents: ord.priceCents,
        lastPurchaseAt: ord.createdAt,
        preferredCut: `${ord.asset.shape} ${ord.asset.colorGrade}-${ord.asset.clarityGrade}`,
      });
    } else {
      existing.ordersCount += 1;
      existing.totalSpentCents += ord.priceCents;
      if (ord.createdAt > existing.lastPurchaseAt) {
        existing.lastPurchaseAt = ord.createdAt;
      }
    }
  }

  // Real showroom category breakdown & 6-month sales series
  const categoryMap = new Map<string, number>();
  for (const a of showroomAssets) {
    categoryMap.set(a.category, (categoryMap.get(a.category) ?? 0) + 1);
  }
  const monthlySales = buildSixMonthSeries(
    nonCancelledOrders.map((o) => ({ date: o.createdAt, amountCents: o.priceCents }))
  );

  return {
    kpis: {
      totalSales: formatUsdFromCents(totalSalesCents),
      totalSalesCents: totalSalesCents.toString(),
      netSettlement: formatUsdFromCents(totalSalesCents - totalFeesCents),
      pendingOrdersCount,
      activeListingsCount: listings.filter((l) => l.status === 'APPROVED').length,
      pendingApprovalsCount: listings.filter((l) => l.status === 'PENDING_APPROVAL').length,
      showroomCount: showroomAssets.length,
      buybacksCount: buybacks.length,
      connectedTradersCount: memoLines.length,
      clientsCount: clientMap.size,
      liquidityAvailable: formatUsdFromCents(escrow?.availableCents ?? 0n),
      liquidityLocked: formatUsdFromCents(escrow?.lockedCents ?? 0n),
      unreadNotifications,
    },
    monthlySales,
    inventoryBreakdown: Array.from(categoryMap.entries()).map(([category, count]) => ({
      category,
      count,
    })),
    listings: listings.map(serializeRetailListingPublic),
    showroomInventory: showroomAssets.map(serializeShopkeeperInventoryItem),
    orders: orders.map((o) => serializeRetailOrder(o, { includeBuyerName: true })),
    buybacks: buybacks.map(serializeBuybackRecord),
    outgoingBids: outgoingBids.map(serializeWholesaleBid),
    traders: memoLines.map((m) => ({
      id: m.id,
      traderOrgId: m.traderOrg.id,
      name: m.traderOrg.name,
      location: m.traderOrg.location,
      badge: m.traderOrg.badge ?? 'Authorized Bourse Supplier',
      memoLimit: formatUsdFromCents(m.creditLimitCents),
      memoAvailable: formatUsdFromCents(m.creditLimitCents - m.utilizedCents),
      rating: m.traderOrg.rating ? `${Number(m.traderOrg.rating).toFixed(1)}★` : '99.8%',
    })),
    clients: Array.from(clientMap.values()).map((c) => ({
      userId: c.userId,
      name: c.name,
      tier: c.totalSpentCents >= 50000000n ? 'High Joaillerie Patron' : 'Private Salon VIP',
      ordersCount: c.ordersCount,
      totalAcquisitions: formatUsdFromCents(c.totalSpentCents),
      lastPurchase: formatDateShort(c.lastPurchaseAt),
      preferredCut: c.preferredCut,
      status: 'Active VIP',
    })),
  };
}

/**
 * Submit a certified solitaire from Shopkeeper's salon to Admin Curation Queue (PENDING_APPROVAL).
 */
export async function submitShopkeeperRetailListing(
  ctx: AuthContext,
  input: {
    assetId?: string;
    name?: string;
    category?: AssetCategory;
    shape?: DiamondShape;
    carats?: number;
    colorGrade?: string;
    clarityGrade?: string;
    certLab?: string;
    certNumber?: string;
    askingPriceCents: bigint;
    boutiqueCostCents?: bigint;
    depositoryId?: string;
    symmetry?: string;
    fluorescence?: string;
    description?: string;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['SHOPKEEPER']);
  requireVerifiedKyc(ctx);
  const orgId = requireOrg(ctx);

  return prisma.$transaction(async (tx) => {
    let assetId = input.assetId;

    if (assetId) {
      await lockRowForUpdate(tx, 'DiamondAsset', assetId);
      const asset = await tx.diamondAsset.findUnique({ where: { id: assetId } });
      if (!asset || asset.ownerOrgId !== orgId) {
        throw Errors.forbidden('You can only list assets currently owned by your salon');
      }
      if (asset.custodyStatus !== 'BOUTIQUE_SHOWROOM') {
        throw Errors.conflict('Asset is not available in showroom custody');
      }
      const existingActive = await tx.retailListing.findFirst({
        where: { assetId, status: { in: ['PENDING_APPROVAL', 'APPROVED'] } },
      });
      if (existingActive) {
        throw Errors.conflict('This stone already has an active or pending marketplace listing');
      }
    } else {
      if (
        !input.name ||
        !input.shape ||
        !input.carats ||
        !input.colorGrade ||
        !input.clarityGrade ||
        !input.certNumber
      ) {
        throw Errors.validation('Complete solitaire specifications are required to submit a new stone');
      }

      const duplicateCert = await tx.diamondAsset.findUnique({
        where: { certNumber: input.certNumber },
        select: { id: true },
      });
      if (duplicateCert) {
        throw Errors.conflict(`Certificate ${input.certNumber} is already registered on Lumière`);
      }

      const depositoryId =
        input.depositoryId ??
        (await tx.vaultDepository.findFirst({ where: { isActive: true }, select: { id: true } }))?.id;

      const createdAsset = await tx.diamondAsset.create({
        data: {
          sku: generateReferenceCode('LUM-BTQ'),
          name: input.name,
          category: input.category ?? 'SOLITAIRE',
          shape: input.shape,
          carats: new Prisma.Decimal(input.carats.toFixed(2)),
          colorGrade: input.colorGrade,
          clarityGrade: input.clarityGrade,
          certLab: input.certLab ?? 'GIA',
          certNumber: input.certNumber,
          symmetry: input.symmetry ?? 'Triple Excellent',
          fluorescence: input.fluorescence ?? 'None',
          description: input.description,
          custodyStatus: 'BOUTIQUE_SHOWROOM',
          depositoryId,
          ownerOrgId: orgId,
          originBoutiqueId: orgId,
          boutiqueCostCents: input.boutiqueCostCents ?? (input.askingPriceCents * 70n) / 100n,
        },
      });
      assetId = createdAsset.id;
    }

    const listing = await tx.retailListing.create({
      data: {
        referenceCode: generateReferenceCode('MKT'),
        assetId,
        channel: 'BOUTIQUE_PRIMARY',
        sellerOrgId: orgId,
        askingPriceCents: input.askingPriceCents,
        sellerNote: input.description,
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
      title: `New Boutique Submission: ${listing.asset.name}`,
      description: `${ctx.organizationName ?? 'Authorized Boutique'} submitted ${listing.referenceCode} (${formatUsdFromCents(listing.askingPriceCents)}) for GIA audit.`,
      actionPath: '/dashboard/admin',
    });

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'RETAIL_LISTING_SUBMITTED',
      entityType: 'RetailListing',
      entityId: listing.id,
      metadata: { referenceCode: listing.referenceCode, channel: 'BOUTIQUE_PRIMARY' },
      ipAddress: input.ipAddress,
    });

    return serializeRetailListingPublic(listing);
  });
}

const SHOPKEEPER_TRANSIT_STAGES: RetailOrderStatus[] = [
  'VAULT_VERIFICATION',
  'SHIPPED_ARMORED',
  'OUT_FOR_DELIVERY',
];

/**
 * Shopkeeper advances armored delivery tracking stages for their own salon's B2C order.
 * Final DELIVERED_CUSTODY handover is exclusively confirmed by Admin Custodian.
 */
export async function advanceShopkeeperOrderTracking(
  ctx: AuthContext,
  params: {
    orderId: string;
    stage: RetailOrderStatus;
    description?: string;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['SHOPKEEPER']);
  const orgId = requireOrg(ctx);

  if (!SHOPKEEPER_TRANSIT_STAGES.includes(params.stage)) {
    throw Errors.forbidden(
      'Shopkeepers can only update transit stages; final vault handover requires Admin Custodian confirmation'
    );
  }

  return prisma.$transaction(async (tx) => {
    await lockRowForUpdate(tx, 'RetailOrder', params.orderId);
    const order = await tx.retailOrder.findUnique({
      where: { id: params.orderId },
      include: { asset: true },
    });
    if (!order || order.sellerOrgId !== orgId) {
      throw Errors.forbidden('You do not own this retail order');
    }
    if (order.status === 'CANCELLED' || order.status === 'DELIVERED_CUSTODY') {
      throw Errors.conflict(`Cannot update order in status ${order.status}`);
    }

    const stageLabels: Record<string, { label: string; defaultDesc: string }> = {
      VAULT_VERIFICATION: {
        label: 'Vault Verification',
        defaultDesc: 'Microscopic GIA laser inscription and Raman optical spectrum verified.',
      },
      SHIPPED_ARMORED: {
        label: 'Shipped (Armored Transit)',
        defaultDesc: 'High-security armored convoy dispatched under diplomatic seal.',
      },
      OUT_FOR_DELIVERY: {
        label: 'Out for Delivery',
        defaultDesc: 'Final armored escort en route to Swiss Cantonal Depository.',
      },
    };

    const meta = stageLabels[params.stage];

    await tx.diamondAsset.update({
      where: { id: order.assetId },
      data: { custodyStatus: 'BONDED_TRANSIT' },
    });

    const updated = await tx.retailOrder.update({
      where: { id: order.id },
      data: {
        status: params.stage,
        trackingEvents: {
          create: {
            stage: params.stage,
            label: meta.label,
            description: params.description ?? meta.defaultDesc,
          },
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

    await notifyUser(tx, {
      userId: order.buyerUserId,
      category: 'ORDER',
      title: `${meta.label}: ${order.asset.name}`,
      description: `Order #${order.orderNumber} updated — ${params.description ?? meta.defaultDesc}`,
      actionPath: '/dashboard/customer',
    });

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'RETAIL_ORDER_TRACKING_UPDATED',
      entityType: 'RetailOrder',
      entityId: order.id,
      metadata: { orderNumber: order.orderNumber, stage: params.stage },
      ipAddress: params.ipAddress,
    });

    return serializeRetailOrder(updated, { includeBuyerName: true });
  });
}
