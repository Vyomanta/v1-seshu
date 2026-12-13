import { Prisma, UserRole } from '@prisma/client';
import { DbClient } from './db';

export async function writeAuditLog(
  db: DbClient,
  params: {
    actorUserId: string;
    actorRole: UserRole;
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown>;
    ipAddress?: string | null;
  }
): Promise<void> {
  await db.auditLog.create({
    data: {
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadataJson: params.metadata
        ? (params.metadata as Prisma.InputJsonValue)
        : undefined,
      ipAddress: params.ipAddress ?? undefined,
    },
  });
}

export async function notifyUser(
  db: DbClient,
  params: {
    userId: string;
    category: 'MESSAGE' | 'ORDER' | 'VAULT' | 'CURATION' | 'BID';
    title: string;
    description: string;
    actionPath?: string;
  }
): Promise<void> {
  await db.notification.create({
    data: {
      userId: params.userId,
      category: params.category,
      title: params.title,
      description: params.description,
      actionPath: params.actionPath,
    },
  });
}

export async function notifyOrganization(
  db: DbClient,
  organizationId: string,
  params: {
    category: 'MESSAGE' | 'ORDER' | 'VAULT' | 'CURATION' | 'BID';
    title: string;
    description: string;
    actionPath?: string;
  }
): Promise<void> {
  const members = await db.user.findMany({
    where: { organizationId, isActive: true },
    select: { id: true },
  });
  if (members.length === 0) return;

  await db.notification.createMany({
    data: members.map((m) => ({
      userId: m.id,
      category: params.category,
      title: params.title,
      description: params.description,
      actionPath: params.actionPath,
    })),
  });
}

export async function notifyAdmins(
  db: DbClient,
  params: {
    category: 'MESSAGE' | 'ORDER' | 'VAULT' | 'CURATION' | 'BID';
    title: string;
    description: string;
    actionPath?: string;
  }
): Promise<void> {
  const admins = await db.user.findMany({
    where: { role: 'ADMIN', isActive: true },
    select: { id: true },
  });
  if (admins.length === 0) return;

  await db.notification.createMany({
    data: admins.map((a) => ({
      userId: a.id,
      category: params.category,
      title: params.title,
      description: params.description,
      actionPath: params.actionPath,
    })),
  });
}
