import crypto from 'node:crypto';
import { BespokeDesignStatus } from '@prisma/client';
import { prisma } from '@/lib/server/db';
import { AuthContext, requireOrg, requireRole } from '@/lib/server/auth';
import { Errors } from '@/lib/server/errors';
import { notifyOrganization, notifyUser, writeAuditLog } from '@/lib/server/audit';
import { formatUsdFromCents } from '@/lib/server/format';

export interface SerializedBespokeDesign {
  id: string;
  referenceCode: string;
  title: string;
  status: BespokeDesignStatus;
  meshyTaskId: string | null;
  approvedImageBase64: string | null;
  thumbnailUrl: string | null;
  ringSize: string;
  ringDiameterMm: number;
  mainShape: string;
  mainSize: string;
  mainColor: string;
  sideShape: string;
  sideSize: string;
  sideColor: string;
  metalAlloy: string;
  customNote: string | null;
  estimatedMainCarats: number | null;
  estimatedGold14kG: number | null;
  estimatedGold18kG: number | null;
  quotePriceCents: string | null;
  quotePriceFormatted: string | null;
  estimatedLeadDays: number | null;
  shopkeeperNotes: string | null;
  chatThreadId: string | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  customer: {
    id: string;
    fullName: string;
    collectorAlias: string | null;
  };
  boutique: {
    id: string;
    name: string;
    location: string;
  } | null;
}

type DesignWithRelations = {
  id: string;
  referenceCode: string;
  title: string;
  status: BespokeDesignStatus;
  customerUserId: string;
  shopkeeperOrgId: string | null;
  chatThreadId: string | null;
  meshyTaskId: string | null;
  approvedImageBase64: string | null;
  thumbnailUrl: string | null;
  ringSize: string;
  ringDiameterMm: number;
  mainShape: string;
  mainSize: string;
  mainColor: string;
  sideShape: string;
  sideSize: string;
  sideColor: string;
  metalAlloy: string;
  customNote: string | null;
  estimatedMainCarats: number | null;
  estimatedGold14kG: number | null;
  estimatedGold18kG: number | null;
  quotePriceCents: bigint | null;
  estimatedLeadDays: number | null;
  shopkeeperNotes: string | null;
  submittedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  customerUser: { id: string; fullName: string; collectorAlias: string | null };
  shopkeeperOrg: { id: string; name: string; location: string } | null;
};

export function serializeBespokeDesign(d: DesignWithRelations): SerializedBespokeDesign {
  return {
    id: d.id,
    referenceCode: d.referenceCode,
    title: d.title,
    status: d.status,
    meshyTaskId: d.meshyTaskId,
    approvedImageBase64: d.approvedImageBase64,
    thumbnailUrl: d.thumbnailUrl,
    ringSize: d.ringSize,
    ringDiameterMm: d.ringDiameterMm,
    mainShape: d.mainShape,
    mainSize: d.mainSize,
    mainColor: d.mainColor,
    sideShape: d.sideShape,
    sideSize: d.sideSize,
    sideColor: d.sideColor,
    metalAlloy: d.metalAlloy,
    customNote: d.customNote,
    estimatedMainCarats: d.estimatedMainCarats,
    estimatedGold14kG: d.estimatedGold14kG,
    estimatedGold18kG: d.estimatedGold18kG,
    quotePriceCents: d.quotePriceCents !== null ? d.quotePriceCents.toString() : null,
    quotePriceFormatted: d.quotePriceCents !== null ? formatUsdFromCents(d.quotePriceCents) : null,
    estimatedLeadDays: d.estimatedLeadDays,
    shopkeeperNotes: d.shopkeeperNotes,
    chatThreadId: d.chatThreadId,
    submittedAt: d.submittedAt ? d.submittedAt.toISOString() : null,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
    customer: {
      id: d.customerUser.id,
      fullName: d.customerUser.fullName,
      collectorAlias: d.customerUser.collectorAlias,
    },
    boutique: d.shopkeeperOrg
      ? {
          id: d.shopkeeperOrg.id,
          name: d.shopkeeperOrg.name,
          location: d.shopkeeperOrg.location,
        }
      : null,
  };
}

const DESIGN_INCLUDE = {
  customerUser: { select: { id: true, fullName: true, collectorAlias: true } },
  shopkeeperOrg: { select: { id: true, name: true, location: true } },
} as const;

export function generateBespokeRef(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `BSP-${year}-${suffix}`;
}

export async function listCustomerBespokeDesigns(ctx: AuthContext): Promise<SerializedBespokeDesign[]> {
  requireRole(ctx, ['CUSTOMER']);
  const rows = await prisma.bespokeDesign.findMany({
    where: { customerUserId: ctx.userId },
    include: DESIGN_INCLUDE,
    orderBy: { createdAt: 'desc' },
    take: 30,
  });
  return rows.map(serializeBespokeDesign);
}

export async function createCustomerBespokeDesign(
  ctx: AuthContext,
  input: {
    title: string;
    meshyTaskId: string;
    approvedImageBase64?: string | null;
    ringSize: string;
    ringDiameterMm: number;
    mainShape: string;
    mainSize: string;
    mainColor: string;
    sideShape: string;
    sideSize: string;
    sideColor: string;
    metalAlloy: string;
    customNote?: string | null;
    estimatedMainCarats?: number | null;
    estimatedGold14kG?: number | null;
    estimatedGold18kG?: number | null;
  },
  ipAddress?: string | null,
): Promise<SerializedBespokeDesign> {
  requireRole(ctx, ['CUSTOMER']);
  const created = await prisma.bespokeDesign.create({
    data: {
      referenceCode: generateBespokeRef(),
      title: input.title.slice(0, 120),
      status: 'GENERATING_3D',
      customerUserId: ctx.userId,
      meshyTaskId: input.meshyTaskId,
      approvedImageBase64: input.approvedImageBase64 ?? null,
      ringSize: input.ringSize,
      ringDiameterMm: input.ringDiameterMm,
      mainShape: input.mainShape,
      mainSize: input.mainSize,
      mainColor: input.mainColor,
      sideShape: input.sideShape,
      sideSize: input.sideSize,
      sideColor: input.sideColor,
      metalAlloy: input.metalAlloy,
      customNote: input.customNote?.trim() || null,
      estimatedMainCarats: input.estimatedMainCarats ?? null,
      estimatedGold14kG: input.estimatedGold14kG ?? null,
      estimatedGold18kG: input.estimatedGold18kG ?? null,
    },
    include: DESIGN_INCLUDE,
  });

  await writeAuditLog(prisma, {
    actorUserId: ctx.userId,
    actorRole: ctx.role,
    action: 'BESPOKE_3D_CREATED',
    entityType: 'BespokeDesign',
    entityId: created.id,
    metadata: { referenceCode: created.referenceCode, meshyTaskId: input.meshyTaskId },
    ipAddress,
  });

  return serializeBespokeDesign(created);
}

/**
 * Enforces strict multi-tenant access:
 * - CUSTOMER: only their own designs
 * - SHOPKEEPER: only designs submitted to their own Boutique organizationId
 * - TRADER: strictly forbidden (Wall 1)
 * - ADMIN: read-only audit access
 */
export async function getAuthorizedBespokeDesign(
  ctx: AuthContext,
  designId: string,
): Promise<DesignWithRelations> {
  if (ctx.role === 'TRADER') {
    throw Errors.forbidden('Traders are excluded from B2C bespoke jewelry designs');
  }
  const design = await prisma.bespokeDesign.findUnique({
    where: { id: designId },
    include: DESIGN_INCLUDE,
  });
  if (!design) {
    throw Errors.notFound('Bespoke design not found');
  }
  if (ctx.role === 'CUSTOMER' && design.customerUserId !== ctx.userId) {
    throw Errors.forbidden('You do not have access to this bespoke design');
  }
  if (ctx.role === 'SHOPKEEPER') {
    const orgId = requireOrg(ctx);
    if (design.shopkeeperOrgId !== orgId) {
      throw Errors.forbidden('This bespoke request is not assigned to your boutique');
    }
  }
  return design;
}

export async function submitBespokeDesignToBoutique(
  ctx: AuthContext,
  designId: string,
  shopkeeperOrgId: string,
  ipAddress?: string | null,
): Promise<SerializedBespokeDesign> {
  requireRole(ctx, ['CUSTOMER']);
  const design = await getAuthorizedBespokeDesign(ctx, designId);

  const boutique = await prisma.organization.findFirst({
    where: { id: shopkeeperOrgId, type: 'BOUTIQUE', kycStatus: 'VERIFIED' },
    select: { id: true, name: true },
  });
  if (!boutique) {
    throw Errors.notFound('Selected verified boutique not found');
  }

  // Upsert CONCIERGE_B2C chat thread between this Customer and Boutique
  const thread = await prisma.chatThread.upsert({
    where: {
      customerUserId_shopkeeperOrgId: {
        customerUserId: ctx.userId,
        shopkeeperOrgId: boutique.id,
      },
    },
    update: { updatedAt: new Date() },
    create: {
      type: 'CONCIERGE_B2C',
      customerUserId: ctx.userId,
      shopkeeperOrgId: boutique.id,
    },
  });

  await prisma.chatMessage.create({
    data: {
      threadId: thread.id,
      senderUserId: ctx.userId,
      body:
        `[Bespoke 3D Request ${design.referenceCode}] Submitted "${design.title}" — ` +
        `Size: ${design.ringSize} | Metal: ${design.metalAlloy} | ` +
        `Center: ${design.mainShape} ${design.mainSize} ${design.mainColor} | ` +
        `Side Pavé: ${design.sideShape} ${design.sideColor}. ` +
        `Open the Bespoke 3D tab to inspect the 3D model and download the Rhino .3dm CAD Pack.`,
    },
  });

  const updated = await prisma.bespokeDesign.update({
    where: { id: design.id },
    data: {
      shopkeeperOrgId: boutique.id,
      chatThreadId: thread.id,
      status: 'SUBMITTED_TO_BOUTIQUE',
      submittedAt: new Date(),
    },
    include: DESIGN_INCLUDE,
  });

  await notifyOrganization(prisma, boutique.id, {
    category: 'ORDER',
    title: `New Bespoke 3D Request (${design.referenceCode})`,
    description: `${ctx.fullName} submitted "${design.title}" (${design.ringSize}) with ready-to-download Rhino .3dm CAD Pack.`,
    actionPath: '/dashboard/shopkeeper?tab=bespoke-requests',
  });

  await writeAuditLog(prisma, {
    actorUserId: ctx.userId,
    actorRole: ctx.role,
    action: 'BESPOKE_SUBMITTED_TO_BOUTIQUE',
    entityType: 'BespokeDesign',
    entityId: design.id,
    metadata: { shopkeeperOrgId: boutique.id, referenceCode: design.referenceCode },
    ipAddress,
  });

  return serializeBespokeDesign(updated);
}

export async function listBoutiqueBespokeRequests(ctx: AuthContext): Promise<SerializedBespokeDesign[]> {
  requireRole(ctx, ['SHOPKEEPER']);
  const orgId = requireOrg(ctx);
  const rows = await prisma.bespokeDesign.findMany({
    where: { shopkeeperOrgId: orgId },
    include: DESIGN_INCLUDE,
    orderBy: [{ submittedAt: 'desc' }, { createdAt: 'desc' }],
    take: 50,
  });
  return rows.map(serializeBespokeDesign);
}

const ALLOWED_SHOPKEEPER_STATUSES = new Set<BespokeDesignStatus>([
  'SUBMITTED_TO_BOUTIQUE',
  'QUOTED',
  'IN_CAD_PRODUCTION',
  'COMPLETED',
  'CANCELLED',
]);

export async function updateBoutiqueBespokeRequest(
  ctx: AuthContext,
  designId: string,
  patch: {
    status?: BespokeDesignStatus;
    quotePriceUsd?: number | null;
    estimatedLeadDays?: number | null;
    shopkeeperNotes?: string | null;
  },
  ipAddress?: string | null,
): Promise<SerializedBespokeDesign> {
  requireRole(ctx, ['SHOPKEEPER']);
  const design = await getAuthorizedBespokeDesign(ctx, designId);

  if (patch.status && !ALLOWED_SHOPKEEPER_STATUSES.has(patch.status)) {
    throw Errors.validation('Invalid boutique bespoke status transition');
  }

  const quotePriceCents =
    typeof patch.quotePriceUsd === 'number' && Number.isFinite(patch.quotePriceUsd) && patch.quotePriceUsd > 0
      ? BigInt(Math.round(patch.quotePriceUsd * 100))
      : undefined;

  const updated = await prisma.bespokeDesign.update({
    where: { id: design.id },
    data: {
      ...(patch.status ? { status: patch.status } : {}),
      ...(quotePriceCents !== undefined ? { quotePriceCents } : {}),
      ...(patch.estimatedLeadDays !== undefined ? { estimatedLeadDays: patch.estimatedLeadDays } : {}),
      ...(patch.shopkeeperNotes !== undefined ? { shopkeeperNotes: patch.shopkeeperNotes?.trim() || null } : {}),
    },
    include: DESIGN_INCLUDE,
  });

  if (design.chatThreadId && (quotePriceCents !== undefined || patch.status)) {
    const quoteStr = quotePriceCents !== undefined ? ` — Quote: ${formatUsdFromCents(quotePriceCents)}` : '';
    const leadStr = updated.estimatedLeadDays ? ` (${updated.estimatedLeadDays} days)` : '';
    await prisma.chatMessage.create({
      data: {
        threadId: design.chatThreadId,
        senderUserId: ctx.userId,
        body:
          `[Boutique Update · ${design.referenceCode}] Status: ${updated.status.replace(/_/g, ' ')}${quoteStr}${leadStr}` +
          (updated.shopkeeperNotes ? ` — "${updated.shopkeeperNotes}"` : ''),
      },
    });
  }

  await notifyUser(prisma, {
    userId: design.customerUserId,
    category: 'ORDER',
    title: `Boutique Update on ${design.referenceCode}`,
    description:
      quotePriceCents !== undefined
        ? `${ctx.organizationName ?? 'Your boutique'} quoted ${formatUsdFromCents(quotePriceCents)} for "${design.title}".`
        : `${ctx.organizationName ?? 'Your boutique'} updated "${design.title}" to ${updated.status.replace(/_/g, ' ')}.`,
    actionPath: '/dashboard/customer?tab=bespoke',
  });

  await writeAuditLog(prisma, {
    actorUserId: ctx.userId,
    actorRole: ctx.role,
    action: 'BESPOKE_BOUTIQUE_UPDATED',
    entityType: 'BespokeDesign',
    entityId: design.id,
    metadata: { status: updated.status, quotePriceCents: quotePriceCents?.toString() ?? null },
    ipAddress,
  });

  return serializeBespokeDesign(updated);
}
