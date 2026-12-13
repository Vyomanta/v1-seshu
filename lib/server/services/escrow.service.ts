import { EscrowAccount, Prisma } from '@prisma/client';
import { lockRowForUpdate } from '../db';
import { Errors } from '../errors';

export const PLATFORM_ESCROW_POOL_CODE = 'PLATFORM_ESCROW_POOL';
export const PLATFORM_REVENUE_CODE = 'PLATFORM_REVENUE';

export async function ensurePlatformEscrowAccounts(
  tx: Prisma.TransactionClient
): Promise<{ pool: EscrowAccount; revenue: EscrowAccount }> {
  const pool = await tx.escrowAccount.upsert({
    where: { code: PLATFORM_ESCROW_POOL_CODE },
    update: {},
    create: {
      code: PLATFORM_ESCROW_POOL_CODE,
      accountType: 'PLATFORM_ESCROW_POOL',
      availableCents: 0n,
      lockedCents: 0n,
    },
  });

  const revenue = await tx.escrowAccount.upsert({
    where: { code: PLATFORM_REVENUE_CODE },
    update: {},
    create: {
      code: PLATFORM_REVENUE_CODE,
      accountType: 'PLATFORM_REVENUE',
      availableCents: 0n,
      lockedCents: 0n,
    },
  });

  return { pool, revenue };
}

/**
 * Locks EscrowAccount rows in deterministic sorted-ID order to prevent PostgreSQL deadlocks.
 */
async function lockAccountsOrdered(tx: Prisma.TransactionClient, accountIds: string[]): Promise<void> {
  const uniqueSorted = [...new Set(accountIds)].sort();
  for (const id of uniqueSorted) {
    const exists = await lockRowForUpdate(tx, 'EscrowAccount', id);
    if (!exists) {
      throw Errors.notFound('Escrow account not found');
    }
  }
}

export async function lockEscrowFunds(
  tx: Prisma.TransactionClient,
  params: {
    accountId: string;
    amountCents: bigint;
    referenceType: string;
    referenceId: string;
    idempotencyKey: string;
    description: string;
  }
): Promise<void> {
  if (params.amountCents <= 0n) {
    throw Errors.badRequest('Escrow lock amount must be positive');
  }

  const { pool } = await ensurePlatformEscrowAccounts(tx);
  await lockAccountsOrdered(tx, [params.accountId, pool.id]);

  const account = await tx.escrowAccount.findUniqueOrThrow({
    where: { id: params.accountId },
  });

  if (account.availableCents < params.amountCents) {
    throw Errors.insufficientFunds(
      'Insufficient available balance in your Swiss Cash Vault for this acquisition'
    );
  }

  const updatedAccount = await tx.escrowAccount.update({
    where: { id: params.accountId },
    data: {
      availableCents: { decrement: params.amountCents },
      lockedCents: { increment: params.amountCents },
    },
  });

  const updatedPool = await tx.escrowAccount.update({
    where: { id: pool.id },
    data: {
      lockedCents: { increment: params.amountCents },
    },
  });

  await tx.escrowLedgerEntry.createMany({
    data: [
      {
        accountId: params.accountId,
        type: 'ESCROW_LOCK',
        deltaCents: -params.amountCents,
        balanceAfter: updatedAccount.availableCents,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        idempotencyKey: `${params.idempotencyKey}:lock`,
        description: params.description,
      },
      {
        accountId: pool.id,
        type: 'ESCROW_LOCK',
        deltaCents: params.amountCents,
        balanceAfter: updatedPool.lockedCents,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        idempotencyKey: `${params.idempotencyKey}:pool_lock`,
        description: params.description,
      },
    ],
  });
}

export async function refundLockedEscrow(
  tx: Prisma.TransactionClient,
  params: {
    accountId: string;
    amountCents: bigint;
    referenceType: string;
    referenceId: string;
    idempotencyKey: string;
    description: string;
  }
): Promise<void> {
  const { pool } = await ensurePlatformEscrowAccounts(tx);
  await lockAccountsOrdered(tx, [params.accountId, pool.id]);

  const account = await tx.escrowAccount.findUniqueOrThrow({
    where: { id: params.accountId },
  });

  const decrementAmount =
    account.lockedCents >= params.amountCents ? params.amountCents : account.lockedCents;

  const updatedAccount = await tx.escrowAccount.update({
    where: { id: params.accountId },
    data: {
      lockedCents: { decrement: decrementAmount },
      availableCents: { increment: params.amountCents },
    },
  });

  const currentPool = await tx.escrowAccount.findUniqueOrThrow({ where: { id: pool.id } });
  const poolDecrement =
    currentPool.lockedCents >= params.amountCents ? params.amountCents : currentPool.lockedCents;

  const updatedPool = await tx.escrowAccount.update({
    where: { id: pool.id },
    data: {
      lockedCents: { decrement: poolDecrement },
    },
  });

  await tx.escrowLedgerEntry.createMany({
    data: [
      {
        accountId: params.accountId,
        type: 'ORDER_REFUND',
        deltaCents: params.amountCents,
        balanceAfter: updatedAccount.availableCents,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        idempotencyKey: `${params.idempotencyKey}:refund`,
        description: params.description,
      },
      {
        accountId: pool.id,
        type: 'ORDER_REFUND',
        deltaCents: -params.amountCents,
        balanceAfter: updatedPool.lockedCents,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        idempotencyKey: `${params.idempotencyKey}:pool_refund`,
        description: params.description,
      },
    ],
  });
}

export async function releaseEscrowToSeller(
  tx: Prisma.TransactionClient,
  params: {
    buyerAccountId: string;
    sellerAccountId: string;
    totalCents: bigint;
    platformFeeCents: bigint;
    referenceType: string;
    referenceId: string;
    idempotencyKey: string;
    description: string;
  }
): Promise<void> {
  const { pool, revenue } = await ensurePlatformEscrowAccounts(tx);
  await lockAccountsOrdered(tx, [
    params.buyerAccountId,
    params.sellerAccountId,
    pool.id,
    revenue.id,
  ]);

  const sellerNetCents = params.totalCents - params.platformFeeCents;
  if (sellerNetCents < 0n) {
    throw Errors.badRequest('Platform fee exceeds total escrow amount');
  }

  const buyerAcc = await tx.escrowAccount.findUniqueOrThrow({
    where: { id: params.buyerAccountId },
  });
  const buyerDecrement =
    buyerAcc.lockedCents >= params.totalCents ? params.totalCents : buyerAcc.lockedCents;

  await tx.escrowAccount.update({
    where: { id: params.buyerAccountId },
    data: { lockedCents: { decrement: buyerDecrement } },
  });

  const currentPool = await tx.escrowAccount.findUniqueOrThrow({ where: { id: pool.id } });
  const poolDecrement =
    currentPool.lockedCents >= params.totalCents ? params.totalCents : currentPool.lockedCents;
  const updatedPool = await tx.escrowAccount.update({
    where: { id: pool.id },
    data: { lockedCents: { decrement: poolDecrement } },
  });

  const updatedSeller = await tx.escrowAccount.update({
    where: { id: params.sellerAccountId },
    data: { availableCents: { increment: sellerNetCents } },
  });

  const updatedRevenue = await tx.escrowAccount.update({
    where: { id: revenue.id },
    data: { availableCents: { increment: params.platformFeeCents } },
  });

  const entries: Prisma.EscrowLedgerEntryCreateManyInput[] = [
    {
      accountId: params.sellerAccountId,
      type: 'ESCROW_RELEASE',
      deltaCents: sellerNetCents,
      balanceAfter: updatedSeller.availableCents,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
      idempotencyKey: `${params.idempotencyKey}:seller_release`,
      description: params.description,
    },
    {
      accountId: pool.id,
      type: 'ESCROW_RELEASE',
      deltaCents: -params.totalCents,
      balanceAfter: updatedPool.lockedCents,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
      idempotencyKey: `${params.idempotencyKey}:pool_release`,
      description: params.description,
    },
  ];

  if (params.platformFeeCents > 0n) {
    entries.push({
      accountId: revenue.id,
      type: 'PLATFORM_COMMISSION',
      deltaCents: params.platformFeeCents,
      balanceAfter: updatedRevenue.availableCents,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
      idempotencyKey: `${params.idempotencyKey}:platform_fee`,
      description: `Commission: ${params.description}`,
    });
  }

  await tx.escrowLedgerEntry.createMany({ data: entries });
}

/**
 * Attempts instant settlement from Shopkeeper's BOUTIQUE_LIQUIDITY account to Customer's vault.
 * If liquidity is temporarily insufficient, returns PENDING_SETTLEMENT cleanly without throwing.
 */
export async function settleBuybackPayout(
  tx: Prisma.TransactionClient,
  params: {
    shopkeeperAccountId: string;
    customerAccountId: string;
    payoutCents: bigint;
    referenceId: string;
    idempotencyKey: string;
    description: string;
  }
): Promise<'SETTLED' | 'PENDING_SETTLEMENT'> {
  await lockAccountsOrdered(tx, [params.shopkeeperAccountId, params.customerAccountId]);

  const shopkeeperAcc = await tx.escrowAccount.findUniqueOrThrow({
    where: { id: params.shopkeeperAccountId },
  });

  if (shopkeeperAcc.availableCents < params.payoutCents) {
    return 'PENDING_SETTLEMENT';
  }

  const updatedShop = await tx.escrowAccount.update({
    where: { id: params.shopkeeperAccountId },
    data: { availableCents: { decrement: params.payoutCents } },
  });

  const updatedCustomer = await tx.escrowAccount.update({
    where: { id: params.customerAccountId },
    data: { availableCents: { increment: params.payoutCents } },
  });

  await tx.escrowLedgerEntry.createMany({
    data: [
      {
        accountId: params.shopkeeperAccountId,
        type: 'BUYBACK_PAYOUT',
        deltaCents: -params.payoutCents,
        balanceAfter: updatedShop.availableCents,
        referenceType: 'BUYBACK',
        referenceId: params.referenceId,
        idempotencyKey: `${params.idempotencyKey}:boutique_debit`,
        description: params.description,
      },
      {
        accountId: params.customerAccountId,
        type: 'BUYBACK_PAYOUT',
        deltaCents: params.payoutCents,
        balanceAfter: updatedCustomer.availableCents,
        referenceType: 'BUYBACK',
        referenceId: params.referenceId,
        idempotencyKey: `${params.idempotencyKey}:customer_credit`,
        description: params.description,
      },
    ],
  });

  return 'SETTLED';
}
