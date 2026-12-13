import { ChatThread, Prisma } from '@prisma/client';
import { AuthContext, requireOrg, requireRole } from '../auth';
import { notifyAdmins, notifyOrganization, notifyUser, writeAuditLog } from '../audit';
import { prisma } from '../db';
import { Errors } from '../errors';
import { formatDateShort } from '../format';

function assertCanAccessThread(
  ctx: AuthContext,
  thread: Pick<ChatThread, 'type' | 'customerUserId' | 'shopkeeperOrgId' | 'traderOrgId' | 'isDisputed'>,
  mode: 'read' | 'write'
): void {
  if (ctx.role === 'ADMIN') {
    if (mode === 'write') {
      throw Errors.forbidden('Admin Custodians have read-only access to escalated disputes');
    }
    if (!thread.isDisputed) {
      throw Errors.forbidden(
        'Private conversations are protected and cannot be inspected unless escalated as a dispute'
      );
    }
    return;
  }

  if (thread.type === 'CONCIERGE_B2C') {
    // Wall 1: Traders can NEVER access B2C concierge threads
    if (ctx.role === 'TRADER') {
      throw Errors.forbidden('Traders cannot access Boutique-Customer conversations');
    }
    if (ctx.role === 'CUSTOMER' && thread.customerUserId === ctx.userId) return;
    if (ctx.role === 'SHOPKEEPER' && thread.shopkeeperOrgId === ctx.organizationId) return;
    throw Errors.forbidden('You are not a participant in this concierge conversation');
  }

  if (thread.type === 'OTC_B2B') {
    // Wall 2: Customers can NEVER access B2B OTC wholesale threads
    if (ctx.role === 'CUSTOMER') {
      throw Errors.forbidden('Customers cannot access B2B wholesale negotiations');
    }
    if (ctx.role === 'TRADER' && thread.traderOrgId === ctx.organizationId) return;
    if (ctx.role === 'SHOPKEEPER' && thread.shopkeeperOrgId === ctx.organizationId) return;
    throw Errors.forbidden('You are not a participant in this wholesale conversation');
  }

  throw Errors.forbidden('Access denied');
}

export async function listChatThreads(ctx: AuthContext) {
  let where: Prisma.ChatThreadWhereInput;

  if (ctx.role === 'CUSTOMER') {
    where = { type: 'CONCIERGE_B2C', customerUserId: ctx.userId };
  } else if (ctx.role === 'TRADER') {
    where = { type: 'OTC_B2B', traderOrgId: requireOrg(ctx) };
  } else if (ctx.role === 'SHOPKEEPER') {
    where = { shopkeeperOrgId: requireOrg(ctx) };
  } else {
    // Wall 5: Admin sees ONLY threads formally escalated as disputes
    where = { isDisputed: true };
  }

  const threads = await prisma.chatThread.findMany({
    where,
    include: {
      customerUser: { select: { id: true, fullName: true, collectorAlias: true } },
      shopkeeperOrg: { select: { id: true, code: true, name: true, location: true } },
      traderOrg: { select: { id: true, code: true, name: true, location: true } },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { id: true, body: true, createdAt: true, senderUserId: true },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  return threads.map((t) => ({
    id: t.id,
    type: t.type,
    isDisputed: t.isDisputed,
    shopkeeperOrg: t.shopkeeperOrg,
    // Strictly never attach customer info to OTC_B2B or trader info to CONCIERGE_B2C
    customer: t.type === 'CONCIERGE_B2C' && t.customerUser
      ? { id: t.customerUser.id, name: t.customerUser.fullName }
      : null,
    traderOrg: t.type === 'OTC_B2B' ? t.traderOrg : null,
    lastMessage: t.messages[0]
      ? {
          id: t.messages[0].id,
          body: t.messages[0].body,
          timestamp: formatDateShort(t.messages[0].createdAt),
        }
      : null,
  }));
}

/**
 * Opens or fetches an existing strictly-typed conversation thread.
 */
export async function openOrGetChatThread(
  ctx: AuthContext,
  input: {
    type: 'CONCIERGE_B2C' | 'OTC_B2B';
    shopkeeperOrgId?: string;
    customerUserId?: string;
    traderOrgId?: string;
  }
) {
  requireRole(ctx, ['CUSTOMER', 'SHOPKEEPER', 'TRADER']);

  if (input.type === 'CONCIERGE_B2C') {
    if (ctx.role === 'TRADER') {
      throw Errors.forbidden('Traders cannot open Customer concierge threads');
    }

    const customerUserId = ctx.role === 'CUSTOMER' ? ctx.userId : input.customerUserId;
    const shopkeeperOrgId = ctx.role === 'SHOPKEEPER' ? requireOrg(ctx) : input.shopkeeperOrgId;

    if (!customerUserId || !shopkeeperOrgId) {
      throw Errors.validation('Both customer and boutique organization are required');
    }

    const boutique = await prisma.organization.findFirst({
      where: { id: shopkeeperOrgId, type: 'BOUTIQUE' },
      select: { id: true },
    });
    if (!boutique) throw Errors.notFound('Boutique organization not found');

    // If Shopkeeper initiates, ensure they have an actual customer relationship (order)
    if (ctx.role === 'SHOPKEEPER') {
      const hasRel = await prisma.retailOrder.findFirst({
        where: { sellerOrgId: shopkeeperOrgId, buyerUserId: customerUserId },
        select: { id: true },
      });
      if (!hasRel) {
        throw Errors.forbidden('You can only message customers who have placed an order with your salon');
      }
    }

    const thread = await prisma.chatThread.upsert({
      where: {
        customerUserId_shopkeeperOrgId: { customerUserId, shopkeeperOrgId },
      },
      update: {},
      create: {
        type: 'CONCIERGE_B2C',
        customerUserId,
        shopkeeperOrgId,
      },
    });
    return { id: thread.id, type: thread.type };
  }

  // OTC_B2B
  if (ctx.role === 'CUSTOMER') {
    throw Errors.forbidden('Customers cannot open wholesale B2B negotiation threads');
  }

  const traderOrgId = ctx.role === 'TRADER' ? requireOrg(ctx) : input.traderOrgId;
  const shopkeeperOrgId = ctx.role === 'SHOPKEEPER' ? requireOrg(ctx) : input.shopkeeperOrgId;

  if (!traderOrgId || !shopkeeperOrgId) {
    throw Errors.validation('Both trading house and boutique organization are required');
  }

  const [trader, boutique] = await Promise.all([
    prisma.organization.findFirst({ where: { id: traderOrgId, type: 'TRADING_HOUSE' }, select: { id: true } }),
    prisma.organization.findFirst({ where: { id: shopkeeperOrgId, type: 'BOUTIQUE' }, select: { id: true } }),
  ]);
  if (!trader || !boutique) throw Errors.notFound('Counterparty organization not found');

  const thread = await prisma.chatThread.upsert({
    where: {
      traderOrgId_shopkeeperOrgId: { traderOrgId, shopkeeperOrgId },
    },
    update: {},
    create: {
      type: 'OTC_B2B',
      traderOrgId,
      shopkeeperOrgId,
    },
  });
  return { id: thread.id, type: thread.type };
}

export async function getChatThreadMessages(
  ctx: AuthContext,
  threadId: string,
  ipAddress?: string | null
) {
  const thread = await prisma.chatThread.findUnique({
    where: { id: threadId },
    include: {
      shopkeeperOrg: { select: { id: true, name: true } },
      traderOrg: { select: { id: true, name: true } },
      customerUser: { select: { id: true, fullName: true } },
    },
  });
  if (!thread) throw Errors.notFound('Conversation thread not found');

  assertCanAccessThread(ctx, thread, 'read');

  // Mandatory audit log whenever Admin inspects a disputed thread
  if (ctx.role === 'ADMIN') {
    await writeAuditLog(prisma, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'ADMIN_INSPECTED_DISPUTED_CHAT',
      entityType: 'ChatThread',
      entityId: thread.id,
      metadata: { threadType: thread.type },
      ipAddress,
    });
  }

  const messages = await prisma.chatMessage.findMany({
    where: { threadId: thread.id },
    include: {
      senderUser: {
        select: { id: true, fullName: true, role: true, organizationId: true },
      },
    },
    orderBy: { createdAt: 'asc' },
    take: 200,
  });

  return {
    thread: {
      id: thread.id,
      type: thread.type,
      isDisputed: thread.isDisputed,
      shopkeeperOrg: thread.shopkeeperOrg,
      traderOrg: thread.type === 'OTC_B2B' ? thread.traderOrg : null,
      customer: thread.type === 'CONCIERGE_B2C' ? thread.customerUser : null,
    },
    messages: messages.map((m) => ({
      id: m.id,
      senderUserId: m.senderUserId,
      senderName: m.senderUser.fullName,
      senderRole: m.senderUser.role,
      sender:
        m.senderUserId === ctx.userId ||
        (ctx.organizationId && m.senderUser.organizationId === ctx.organizationId)
          ? 'self'
          : 'counterparty',
      text: m.body,
      timestamp: formatDateShort(m.createdAt),
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

export async function sendChatMessage(
  ctx: AuthContext,
  params: { threadId: string; body: string }
) {
  const thread = await prisma.chatThread.findUnique({
    where: { id: params.threadId },
    include: {
      shopkeeperOrg: { select: { id: true, name: true } },
      traderOrg: { select: { id: true, name: true } },
    },
  });
  if (!thread) throw Errors.notFound('Conversation thread not found');

  assertCanAccessThread(ctx, thread, 'write');

  const trimmed = params.body.trim();
  if (!trimmed) throw Errors.validation('Message cannot be empty');

  const msg = await prisma.$transaction(async (tx) => {
    const created = await tx.chatMessage.create({
      data: {
        threadId: thread.id,
        senderUserId: ctx.userId,
        body: trimmed,
      },
      include: {
        senderUser: { select: { id: true, fullName: true, role: true } },
      },
    });

    await tx.chatThread.update({
      where: { id: thread.id },
      data: { updatedAt: new Date() },
    });

    // Notify the other party strictly within the same tier boundary
    if (thread.type === 'CONCIERGE_B2C') {
      if (ctx.role === 'CUSTOMER') {
        await notifyOrganization(tx, thread.shopkeeperOrgId, {
          category: 'MESSAGE',
          title: `Concierge Message from ${ctx.fullName}`,
          description: trimmed.slice(0, 140),
          actionPath: '/dashboard/shopkeeper',
        });
      } else if (thread.customerUserId) {
        await notifyUser(tx, {
          userId: thread.customerUserId,
          category: 'MESSAGE',
          title: `New Message from ${thread.shopkeeperOrg.name}`,
          description: trimmed.slice(0, 140),
          actionPath: '/dashboard/customer',
        });
      }
    } else if (thread.type === 'OTC_B2B') {
      if (ctx.role === 'TRADER') {
        await notifyOrganization(tx, thread.shopkeeperOrgId, {
          category: 'MESSAGE',
          title: `OTC Desk Message from ${thread.traderOrg?.name ?? 'Trader'}`,
          description: trimmed.slice(0, 140),
          actionPath: '/dashboard/shopkeeper',
        });
      } else if (thread.traderOrgId) {
        await notifyOrganization(tx, thread.traderOrgId, {
          category: 'MESSAGE',
          title: `OTC Desk Message from ${thread.shopkeeperOrg.name}`,
          description: trimmed.slice(0, 140),
          actionPath: '/dashboard/trader',
        });
      }
    }

    return created;
  });

  return {
    id: msg.id,
    senderUserId: msg.senderUserId,
    senderName: msg.senderUser.fullName,
    senderRole: msg.senderUser.role,
    sender: 'self' as const,
    text: msg.body,
    timestamp: 'Just now',
    createdAt: msg.createdAt.toISOString(),
  };
}

export async function escalateChatThreadDispute(
  ctx: AuthContext,
  params: { threadId: string; ipAddress?: string | null }
) {
  const thread = await prisma.chatThread.findUnique({ where: { id: params.threadId } });
  if (!thread) throw Errors.notFound('Conversation thread not found');

  assertCanAccessThread(ctx, thread, 'write');

  if (thread.isDisputed) {
    return { id: thread.id, isDisputed: true };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const t = await tx.chatThread.update({
      where: { id: thread.id },
      data: { isDisputed: true, disputeOpenedAt: new Date() },
    });

    await notifyAdmins(tx, {
      category: 'MESSAGE',
      title: `Dispute Escalated (${thread.type})`,
      description: `${ctx.fullName} escalated conversation ${thread.id} for Master Custodian inspection.`,
      actionPath: '/dashboard/admin',
    });

    await writeAuditLog(tx, {
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: 'CHAT_DISPUTE_ESCALATED',
      entityType: 'ChatThread',
      entityId: thread.id,
      metadata: { threadType: thread.type },
      ipAddress: params.ipAddress,
    });

    return t;
  });

  return { id: updated.id, isDisputed: updated.isDisputed };
}
