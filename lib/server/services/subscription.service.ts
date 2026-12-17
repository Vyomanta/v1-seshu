import crypto from 'node:crypto';
import { SubscriptionPlan } from '@prisma/client';
import { AuthContext, requireRole } from '../auth';
import { notifyUser, writeAuditLog } from '../audit';
import { prisma } from '../db';
import { Errors } from '../errors';

export interface SubscriptionPlanConfig {
  id: SubscriptionPlan;
  name: string;
  priceUsd: number;
  amountInrPaise: number; // Razorpay INR minor units (100 paise = ₹1)
  displayInr: string;
  durationDays: number;
  badge: string;
  description: string;
}

export const MARKETPLACE_PLANS: Record<SubscriptionPlan, SubscriptionPlanConfig> = {
  MONTHLY: {
    id: 'MONTHLY',
    name: 'Monthly Marketplace Pass',
    priceUsd: 49,
    amountInrPaise: 419900, // ₹4,199 (~$49/mo)
    displayInr: '₹4,199',
    durationDays: 30,
    badge: 'Flexible Monthly',
    description: 'Full access to buy Admin-verified diamonds and list vault stones for peer resale.',
  },
  ANNUAL: {
    id: 'ANNUAL',
    name: 'Annual Marketplace Pass',
    priceUsd: 490,
    amountInrPaise: 4199000, // ₹41,990 (~$490/yr, save 2 months)
    displayInr: '₹41,990',
    durationDays: 365,
    badge: 'Save 2 Months',
    description: '12 months of unlimited Retail Marketplace buying & peer resale access.',
  },
};

function getRazorpayCredentials(): { keyId: string; keySecret: string } {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    throw Errors.badRequest(
      'Razorpay is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Vercel Environment Variables.'
    );
  }
  return { keyId, keySecret };
}

export function isRazorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim());
}

/**
 * Constant-time HMAC-SHA256 verification of Razorpay checkout signature.
 */
export function verifyRazorpaySignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string,
  keySecret: string
): boolean {
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !keySecret) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(razorpaySignature.trim(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export async function getCustomerSubscriptionStatus(userId: string) {
  const now = new Date();
  const activeSub = await prisma.marketplaceSubscription.findFirst({
    where: {
      userId,
      status: 'ACTIVE',
      currentPeriodEnd: { gt: now },
    },
    orderBy: { currentPeriodEnd: 'desc' },
  });

  return {
    active: Boolean(activeSub),
    razorpayConfigured: isRazorpayConfigured(),
    subscription: activeSub
      ? {
          id: activeSub.id,
          plan: activeSub.plan,
          status: activeSub.status,
          displayUsd: activeSub.displayUsd,
          currency: activeSub.currency,
          currentPeriodStart: activeSub.currentPeriodStart?.toISOString() ?? null,
          currentPeriodEnd: activeSub.currentPeriodEnd?.toISOString() ?? null,
        }
      : null,
    plans: [MARKETPLACE_PLANS.MONTHLY, MARKETPLACE_PLANS.ANNUAL],
  };
}

/**
 * Enforces an active Customer Marketplace Subscription before buying or selling on Retail Marketplace.
 */
export async function requireActiveMarketplaceSubscription(ctx: AuthContext): Promise<void> {
  if (ctx.role !== 'CUSTOMER') return;
  const { active } = await getCustomerSubscriptionStatus(ctx.userId);
  if (!active) {
    throw Errors.forbidden(
      'An active Marketplace Pass ($49/mo or $490/yr via Razorpay) is required to buy or sell diamonds on the Retail Marketplace.'
    );
  }
}

export async function createRazorpaySubscriptionOrder(
  ctx: AuthContext,
  plan: SubscriptionPlan,
  ipAddress?: string | null
) {
  requireRole(ctx, ['CUSTOMER']);
  const cfg = MARKETPLACE_PLANS[plan];
  const { keyId, keySecret } = getRazorpayCredentials();

  const receipt = `lum_sub_${ctx.userId.slice(-8)}_${Date.now().toString(36)}`;
  const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: cfg.amountInrPaise,
      currency: 'INR',
      receipt,
      notes: {
        userId: ctx.userId,
        email: ctx.email,
        plan: cfg.id,
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw Errors.badRequest(`Razorpay order creation failed (${res.status}): ${errText.slice(0, 180)}`);
  }

  const order = (await res.json()) as { id?: string; amount?: number; currency?: string };
  if (!order.id) {
    throw Errors.badRequest('Razorpay did not return a valid order ID.');
  }

  await prisma.marketplaceSubscription.create({
    data: {
      userId: ctx.userId,
      plan: cfg.id,
      status: 'PENDING',
      amountMinor: cfg.amountInrPaise,
      currency: 'INR',
      displayUsd: cfg.priceUsd,
      razorpayOrderId: order.id,
    },
  });

  await writeAuditLog(prisma, {
    actorUserId: ctx.userId,
    actorRole: ctx.role,
    action: 'MARKETPLACE_SUBSCRIPTION_ORDER_CREATED',
    entityType: 'MarketplaceSubscription',
    entityId: order.id,
    metadata: { plan: cfg.id, amountInrPaise: cfg.amountInrPaise },
    ipAddress,
  });

  return {
    keyId,
    orderId: order.id,
    amount: cfg.amountInrPaise,
    currency: 'INR',
    plan: cfg.id,
    planName: cfg.name,
    customerName: ctx.fullName,
    customerEmail: ctx.email,
  };
}

export async function verifyAndActivateSubscription(
  ctx: AuthContext,
  input: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  },
  ipAddress?: string | null
) {
  requireRole(ctx, ['CUSTOMER']);
  const { keySecret } = getRazorpayCredentials();

  const existing = await prisma.marketplaceSubscription.findUnique({
    where: { razorpayOrderId: input.razorpayOrderId },
  });
  if (!existing || existing.userId !== ctx.userId) {
    throw Errors.notFound('Subscription order not found for this account.');
  }

  const valid = verifyRazorpaySignature(
    input.razorpayOrderId,
    input.razorpayPaymentId,
    input.razorpaySignature,
    keySecret
  );
  if (!valid) {
    throw Errors.forbidden('Invalid Razorpay payment signature. Activation rejected.');
  }

  const cfg = MARKETPLACE_PLANS[existing.plan];
  const now = new Date();
  const periodEnd = new Date(now.getTime() + cfg.durationDays * 24 * 60 * 60 * 1000);

  const activated = await prisma.marketplaceSubscription.update({
    where: { id: existing.id },
    data: {
      status: 'ACTIVE',
      razorpayPaymentId: input.razorpayPaymentId,
      razorpaySignature: input.razorpaySignature,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
    },
  });

  await notifyUser(prisma, {
    userId: ctx.userId,
    category: 'ORDER',
    title: `${cfg.name} Activated`,
    description: `Your Marketplace buying & selling access is active until ${periodEnd.toLocaleDateString()}.`,
    actionPath: '/dashboard/customer?tab=marketplace',
  });

  await writeAuditLog(prisma, {
    actorUserId: ctx.userId,
    actorRole: ctx.role,
    action: 'MARKETPLACE_SUBSCRIPTION_ACTIVATED',
    entityType: 'MarketplaceSubscription',
    entityId: activated.id,
    metadata: {
      plan: activated.plan,
      razorpayOrderId: input.razorpayOrderId,
      razorpayPaymentId: input.razorpayPaymentId,
      currentPeriodEnd: periodEnd.toISOString(),
    },
    ipAddress,
  });

  return getCustomerSubscriptionStatus(ctx.userId);
}
