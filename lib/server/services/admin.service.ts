import { KycStatus, OrganizationType, Prisma } from '@prisma/client';
import { AuthContext, hashPassword, requireRole } from '../auth';
import { notifyOrganization, notifyUser, writeAuditLog } from '../audit';
import { lockRowForUpdate, prisma } from '../db';
import { Errors } from '../errors';
import { buildSixMonthSeries, formatDateShort, formatUsdFromCents, generateReferenceCode } from '../format';
import { serializeRetailListingPublic, serializeRetailOrder, serializeWholesaleOrder } from '../serializers';
import {
  PLATFORM_ESCROW_POOL_CODE,
  PLATFORM_REVENUE_CODE,
  releaseEscrowToSeller,
} from './escrow.service';

export async function getAdminOverview(ctx: AuthContext) {
  requireRole(ctx, ['ADMIN']);

  const [
    pendingListings,
    approvedListings,
    retailOrders,
    wholesaleOrders,
    depositories,
    audits,
    users,
    organizations,
    platformAccounts,
    recentLogs,
    allAssets,
    disputedThreads,
    unreadNotifications,
  ] = await Promise.all([
    prisma.retailListing.findMany({
      where: { status: 'PENDING_APPROVAL' },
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
      orderBy: { submittedAt: 'asc' },
    }),
    prisma.retailListing.findMany({
      where: { status: 'APPROVED' },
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
      include: {
        asset: { include: { depository: true, originBoutique: { select: { id: true, name: true } } } },
        buyerUser: { select: { id: true, fullName: true, collectorAlias: true } },
        sellerOrg: { select: { id: true, name: true } },
        sellerUser: { select: { id: true, collectorAlias: true } },
        trackingEvents: { orderBy: { recordedAt: 'asc' } },
        buyback: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.wholesaleOrder.findMany({
      include: {
        asset: { select: { name: true, carats: true, shape: true, certLab: true, certNumber: true } },
        sellerOrg: { select: { id: true, name: true, location: true } },
        buyerOrg: { select: { id: true, name: true, location: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.vaultDepository.findMany({
      where: { isActive: true },
      include: { _count: { select: { assets: true } } },
      orderBy: { insuredCapCents: 'desc' },
    }),
    prisma.vaultAudit.findMany({
      include: { depository: { select: { id: true, name: true, code: true } } },
      orderBy: { auditedAt: 'desc' },
      take: 20,
    }),
    prisma.user.findMany({
      select: {
        id: true,
        email: true,
        fullName: true,
        collectorAlias: true,
        role: true,
        kycStatus: true,
        isActive: true,
        organization: { select: { id: true, name: true, type: true } },
        escrowAccount: { select: { availableCents: true, lockedCents: true } },
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.organization.findMany({
      include: {
        escrowAccount: { select: { availableCents: true, lockedCents: true } },
        _count: { select: { users: true, ownedAssets: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.escrowAccount.findMany({
      where: { code: { in: [PLATFORM_ESCROW_POOL_CODE, PLATFORM_REVENUE_CODE] } },
    }),
    prisma.auditLog.findMany({
      include: { actorUser: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.diamondAsset.findMany({
      select: { category: true, custodyStatus: true },
    }),
    prisma.chatThread.findMany({
      where: { isDisputed: true },
      include: {
        customerUser: { select: { id: true, fullName: true } },
        shopkeeperOrg: { select: { id: true, name: true } },
        traderOrg: { select: { id: true, name: true } },
        _count: { select: { messages: true } },
      },
      orderBy: { disputeOpenedAt: 'desc' },
    }),
    prisma.notification.count({ where: { userId: ctx.userId, isRead: false } }),
  ]);

  const poolAccount = platformAccounts.find((a) => a.code === PLATFORM_ESCROW_POOL_CODE);
  const revAccount = platformAccounts.find((a) => a.code === PLATFORM_REVENUE_CODE);

  const retailVolumeCents = retailOrders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce((acc, o) => acc + o.priceCents, 0n);
  const wholesaleVolumeCents = wholesaleOrders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce((acc, o) => acc + o.amountCents, 0n);
  const totalAuditedReserveCents = audits.reduce((acc, a) => acc + a.reserveValueCents, 0n);

  const categoryMap = new Map<string, number>();
  for (const a of allAssets) {
    categoryMap.set(a.category, (categoryMap.get(a.category) ?? 0) + 1);
  }

  const monthlyVolume = buildSixMonthSeries([
    ...retailOrders
      .filter((o) => o.status !== 'CANCELLED')
      .map((o) => ({ date: o.createdAt, amountCents: o.priceCents })),
    ...wholesaleOrders
      .filter((o) => o.status !== 'CANCELLED')
      .map((o) => ({ date: o.createdAt, amountCents: o.amountCents })),
  ]);

  return {
    kpis: {
      totalPlatformVolume: formatUsdFromCents(retailVolumeCents + wholesaleVolumeCents),
      retailVolume: formatUsdFromCents(retailVolumeCents),
      wholesaleVolume: formatUsdFromCents(wholesaleVolumeCents),
      pendingApprovalsCount: pendingListings.length,
      approvedListingsCount: approvedListings.length,
      retailOrdersCount: retailOrders.length,
      wholesaleOrdersCount: wholesaleOrders.length,
      customersCount: users.filter((u) => u.role === 'CUSTOMER').length,
      shopkeepersCount: organizations.filter((o) => o.type === 'BOUTIQUE').length,
      tradersCount: organizations.filter((o) => o.type === 'TRADING_HOUSE').length,
      disputedThreadsCount: disputedThreads.length,
      escrowPoolLocked: formatUsdFromCents(poolAccount?.lockedCents ?? 0n),
      platformCommissionRevenue: formatUsdFromCents(revAccount?.availableCents ?? 0n, true),
      totalAuditedReserves: formatUsdFromCents(totalAuditedReserveCents),
      unreadNotifications,
    },
    monthlyVolume,
    inventoryBreakdown: Array.from(categoryMap.entries()).map(([category, count]) => ({
      category,
      count,
    })),
    disputedThreads: disputedThreads.map((t) => ({
      id: t.id,
      type: t.type,
      shopkeeperName: t.shopkeeperOrg.name,
      counterpartyName:
        t.type === 'CONCIERGE_B2C'
          ? t.customerUser?.fullName ?? 'Collector'
          : t.traderOrg?.name ?? 'Trading House',
      messageCount: t._count.messages,
      disputeOpenedAt: t.disputeOpenedAt ? formatDateShort(t.disputeOpenedAt) : '',
    })),
    pendingSubmissions: pendingListings.map(serializeRetailListingPublic),
    approvedListings: approvedListings.map(serializeRetailListingPublic),
    retailOrders: retailOrders.map((o) => serializeRetailOrder(o, { includeBuyerName: true })),
    wholesaleOrders: wholesaleOrders.map((o) => serializeWholesaleOrder(o, null)),
    depositories: depositories.map((d) => ({
      id: d.id,
      code: d.code,
      name: d.name,
      city: d.city,
      country: d.country,
      insuredCap: formatUsdFromCents(d.insuredCapCents),
      assetsCount: d._count.assets,
    })),
    vaultAudits: audits.map((a) => ({
      id: a.id,
      depositoryId: a.depositoryId,
      depository: a.depository.name,
      auditor: a.auditorFirm,
      assuranceStandard: a.assuranceStandard,
      stones: `${a.verifiedStones} Solitaires`,
      carats: `${Number(a.verifiedCarats).toFixed(2)} ct`,
      reserveVal: formatUsdFromCents(a.reserveValueCents),
      certificateRef: a.certificateRef,
      status: a.status,
      auditDate: formatDateShort(a.auditedAt),
    })),
    users: users.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      collectorAlias: u.collectorAlias,
      role: u.role,
      kycStatus: u.kycStatus,
      isActive: u.isActive,
      organizationName: u.organization?.name ?? null,
      escrowAvailable: u.escrowAccount ? formatUsdFromCents(u.escrowAccount.availableCents) : '—',
      createdAt: formatDateShort(u.createdAt),
    })),
    organizations: organizations.map((o) => ({
      id: o.id,
      code: o.code,
      name: o.name,
      type: o.type,
      badge: o.badge,
      location: o.location,
      kycStatus: o.kycStatus,
      usersCount: o._count.users,
      assetsCount: o._count.ownedAssets,
      escrowAvailable: o.escrowAccount ? formatUsdFromCents(o.escrowAccount.availableCents) : '—',
    })),
    auditLogs: recentLogs.map((l) => ({
      id: l.id,
      actorName: l.actorUser.fullName,
      actorRole: l.actorRole,
      action: l.action,
      entityType: l.entityType,
      entityId: l.entityId,
      metadata: l.metadataJson,
      createdAt: l.createdAt.toISOString(),
    })),
  };
}

/**
 * Admin Custodian confirms physical Swiss Vault handover of a RetailOrder:
 * - Transfers DiamondAsset ownership to buyerUserId (CUSTOMER_VAULT)
 * - Issues official vaultReceiptRef
 * - Releases locked escrow funds from buyer to seller minus platformFeeCents
 */
export async function confirmRetailOrderVaultHandover(
  ctx: AuthContext,
  params: { orderId: string; ipAddress?: string | null }
) {
  requireRole(ctx, ['ADMIN']);

  return prisma.$transaction(async (tx) => {
    const locked = await lockRowForUpdate(tx, 'RetailOrder', params.orderId);
    if (!locked) throw Errors.notFound('Retail order not found');

    const order = await tx.retailOrder.findUniqueOrThrow({
      where: { id: params.orderId },
      include: { asset: true },
    });

    if (order.status === 'DELIVERED_CUSTODY') {
      throw Errors.conflict('Order handover has already been confirmed');
    }
    if (order.status === 'CANCELLED') {
      throw Errors.conflict('Cannot confirm handover for a cancelled order');
    }

    await lockRowForUpdate(tx, 'DiamondAsset', order.assetId);

    const vaultReceiptRef = generateReferenceCode('VREC-CH');

    // Transfer legal custody of physical diamond to Customer
    await tx.diamondAsset.update({
      where: { id: order.assetId },
      data: {
        ownerUserId: order.buyerUserId,
        ownerOrgId: null,
        custodyStatus: 'CUSTOMER_VAULT',
        vaultReceiptRef,
      },
    });

    const buyerEscrow = await tx.escrowAccount.findUniqueOrThrow({
      where: { userId: order.buyerUserId },
    });

    const sellerEscrow = order.sellerOrgId
      ? await tx.escrowAccount.findUniqueOrThrow({ where: { organizationId: order.sellerOrgId } })
      : order.sellerUserId
      ? await tx.escrowAccount.findUniqueOrThrow({ where: { userId: order.sellerUserId } })
      : null;

    if (!sellerEscrow) {
      throw Errors.notFound('Seller settlement escrow account not found');
    }

    await releaseEscrowToSeller(tx, {
      buyerAccountId: buyerEscrow.id,
      sellerAccountId: sellerEscrow.id,
      totalCents: order.priceCents,
      platformFeeCents: order.platformFeeCents,
      referenceType: 'RETAIL_ORDER',
      referenceId: order.orderNumber,
      idempotencyKey: `${order.id}:handover`,
      description: `Vault custody settlement for ${order.orderNumber}`,
    });

    const updated = await tx.retailOrder.update({
      where: { id: order.id },
      data: {
        status: 'DELIVERED_CUSTODY',
        vaultReceiptRef,
        deliveredAt: new Date(),
        trackingEvents: {
          create: {
            stage: 'DELIVERED_CUSTODY',
            label: 'Vault Custody Handover',
            description: `Biometric custody receipt ${vaultReceiptRef} issued by Master Vault Custodian. Escrow settled.`,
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
      category: 'VAULT',
      title: `Vault Custody Issued: ${order.asset.name}`,
      description: `Receipt ${vaultReceiptRef} registered to your portfolio for Order #${order.orderNumber}.`,
      actionPath: '/dashboard/customer',
    });

    if (order.sellerOrgId) {
      await notifyOrganization(tx, order.sellerOrgId, {
        category: 'ORDER',
        title: `Escrow Settled: Order #${order.orderNumber}`,
        description: `Custody handover verified. Net proceeds credited to your salon account.`,
        actionPath: '/dashboard/shopkeeper',
      });
    } else if (order.sellerUserId) {
      await notifyUser(tx, {
        userId: order.sellerUserId,
        category: 'VAULT',
        title: `Resale Payout Settled: ${order.asset.name}`,
        description: `Net resale proceeds from Order #${order.orderNumber} credited to your Swiss Cash Vault.`,
        actionPath: '/dashboard/customer',
      });
    }

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'VAULT_HANDOVER_CONFIRMED',
      entityType: 'RetailOrder',
      entityId: order.id,
      metadata: { orderNumber: order.orderNumber, vaultReceiptRef },
      ipAddress: params.ipAddress,
    });

    return serializeRetailOrder(updated, { includeBuyerName: true });
  });
}

export async function updateUserKycStatus(
  ctx: AuthContext,
  params: {
    targetUserId: string;
    kycStatus: KycStatus;
    isActive?: boolean;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['ADMIN']);

  if (params.targetUserId === ctx.userId && params.isActive === false) {
    throw Errors.badRequest('Admin cannot suspend their own account');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: params.targetUserId },
      data: {
        kycStatus: params.kycStatus,
        ...(params.isActive !== undefined ? { isActive: params.isActive } : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        kycStatus: true,
        isActive: true,
      },
    });

    if (params.isActive === false) {
      // Immediately revoke active sessions of suspended user
      await tx.session.deleteMany({ where: { userId: updated.id } });
    }

    await notifyUser(tx, {
      userId: updated.id,
      category: 'VAULT',
      title: `Compliance Status Updated: ${updated.kycStatus}`,
      description: `Your Lumière KYC status was updated to ${updated.kycStatus} by Master Vault Governance.`,
    });

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'USER_KYC_UPDATED',
      entityType: 'User',
      entityId: updated.id,
      metadata: { kycStatus: updated.kycStatus, isActive: updated.isActive },
      ipAddress: params.ipAddress,
    });

    return updated;
  });
}

export async function recordVaultAudit(
  ctx: AuthContext,
  input: {
    depositoryId: string;
    auditorFirm: string;
    verifiedStones: number;
    verifiedCarats: number;
    reserveValueCents: bigint;
    assuranceStandard?: string;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['ADMIN']);

  const depository = await prisma.vaultDepository.findUnique({ where: { id: input.depositoryId } });
  if (!depository) throw Errors.notFound('Vault depository not found');

  const audit = await prisma.vaultAudit.create({
    data: {
      depositoryId: input.depositoryId,
      auditorFirm: input.auditorFirm,
      assuranceStandard: input.assuranceStandard ?? 'ISAE 3402 Type II',
      verifiedStones: input.verifiedStones,
      verifiedCarats: new Prisma.Decimal(input.verifiedCarats.toFixed(2)),
      reserveValueCents: input.reserveValueCents,
      certificateRef: generateReferenceCode('AUD-CH'),
      auditedAt: new Date(),
    },
    include: { depository: { select: { name: true } } },
  });

  await writeAuditLog(prisma, {
    actorUserId: ctx.userId,
    actorRole: ctx.role,
    action: 'VAULT_AUDIT_RECORDED',
    entityType: 'VaultAudit',
    entityId: audit.id,
    metadata: {
      depository: depository.code,
      auditorFirm: audit.auditorFirm,
      certificateRef: audit.certificateRef,
    },
    ipAddress: input.ipAddress,
  });

  return {
    id: audit.id,
    depository: audit.depository.name,
    auditor: audit.auditorFirm,
    certificateRef: audit.certificateRef,
    reserveVal: formatUsdFromCents(audit.reserveValueCents),
    auditDate: formatDateShort(audit.auditedAt),
  };
}

/**
 * Admin-only onboarding of a verified Shopkeeper Boutique or Trader House organization
 * along with its primary director user account and escrow liquidity account.
 */
export async function onboardPartnerOrganization(
  ctx: AuthContext,
  input: {
    type: Extract<OrganizationType, 'BOUTIQUE' | 'TRADING_HOUSE'>;
    organizationName: string;
    location: string;
    badge?: string;
    directorFullName: string;
    directorEmail: string;
    directorPassword: string;
    initialEscrowCents?: bigint;
    ipAddress?: string | null;
  }
) {
  requireRole(ctx, ['ADMIN']);

  const normalizedEmail = input.directorEmail.trim().toLowerCase();
  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (existingUser) {
    throw Errors.conflict('A user with this email already exists');
  }

  const passwordHash = await hashPassword(input.directorPassword);
  const orgCode = generateReferenceCode(input.type === 'BOUTIQUE' ? 'SK' : 'TRD');
  const userRole = input.type === 'BOUTIQUE' ? 'SHOPKEEPER' : 'TRADER';
  const accountType =
    input.type === 'BOUTIQUE' ? 'BOUTIQUE_LIQUIDITY' : 'TRADER_SETTLEMENT';
  const initialCents = input.initialEscrowCents ?? 5_000_000_00n;

  return prisma.$transaction(async (tx) => {
    const defaultVault = await tx.vaultDepository.findFirst({
      where: { isActive: true },
      select: { id: true },
    });

    const org = await tx.organization.create({
      data: {
        code: orgCode,
        name: input.organizationName.trim(),
        type: input.type,
        location: input.location.trim(),
        badge:
          input.badge?.trim() ||
          (input.type === 'BOUTIQUE'
            ? 'Authorized Haute Joaillerie Maison'
            : 'Verified Bourse Trading House'),
        kycStatus: 'VERIFIED',
        defaultVaultId: defaultVault?.id,
        escrowAccount: {
          create: {
            accountType,
            availableCents: initialCents,
            lockedCents: 0n,
          },
        },
      },
    });

    const user = await tx.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        fullName: input.directorFullName.trim(),
        role: userRole,
        kycStatus: 'VERIFIED',
        organizationId: org.id,
        title: input.type === 'BOUTIQUE' ? 'Maison Director' : 'Principal Bourse Trader',
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        kycStatus: true,
      },
    });

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'PARTNER_ORG_ONBOARDED',
      entityType: 'Organization',
      entityId: org.id,
      metadata: {
        code: org.code,
        type: org.type,
        directorEmail: user.email,
      },
      ipAddress: input.ipAddress,
    });

    return {
      organization: {
        id: org.id,
        code: org.code,
        name: org.name,
        type: org.type,
        location: org.location,
      },
      user,
    };
  });
}
