import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { KycStatus, OrganizationType, UserRole } from '@prisma/client';
import { prisma } from './db';
import { Errors } from './errors';

export const SESSION_COOKIE_NAME = 'lumiere_session';
export const ROLE_COOKIE_NAME = 'lumiere_role_hint'; // Non-authoritative UI routing hint only; NEVER used for authz
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const BCRYPT_ROUNDS = 12;

export interface AuthContext {
  sessionId: string;
  userId: string;
  email: string;
  fullName: string;
  collectorAlias: string | null;
  role: UserRole;
  kycStatus: KycStatus;
  organizationId: string | null;
  organizationName: string | null;
  organizationCode: string | null;
  organizationType: OrganizationType | null;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function createUserSession(
  userId: string,
  meta: { ipAddress: string | null; userAgent: string | null }
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      expiresAt,
    },
  });

  return { rawToken, expiresAt };
}

export function attachSessionCookies(
  res: NextResponse,
  rawToken: string,
  role: UserRole,
  expiresAt: Date
): void {
  const isProd = process.env.NODE_ENV === 'production';

  res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    expires: expiresAt,
  });

  // Hint cookie used only by Edge middleware for fast wrong-dashboard redirects;
  // every API & server action validates the real DB session strictly.
  res.cookies.set(ROLE_COOKIE_NAME, role.toLowerCase(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    expires: expiresAt,
  });
}

export function clearSessionCookies(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  res.cookies.set(ROLE_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export async function revokeSessionByRawToken(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const tokenHash = hashSessionToken(rawToken);
  await prisma.session.deleteMany({ where: { tokenHash } });
}

export async function getSessionContext(req?: NextRequest): Promise<AuthContext | null> {
  let rawToken: string | undefined;
  if (req) {
    rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  } else {
    const store = await cookies();
    rawToken = store.get(SESSION_COOKIE_NAME)?.value;
  }

  if (!rawToken || rawToken.length < 32) return null;

  const tokenHash = hashSessionToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      expiresAt: true,
      user: {
        select: {
          id: true,
          email: true,
          fullName: true,
          collectorAlias: true,
          role: true,
          kycStatus: true,
          isActive: true,
          organizationId: true,
          organization: {
            select: {
              id: true,
              code: true,
              name: true,
              type: true,
              kycStatus: true,
            },
          },
        },
      },
    },
  });

  if (!session) return null;
  if (session.expiresAt <= new Date() || !session.user.isActive) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  return {
    sessionId: session.id,
    userId: session.user.id,
    email: session.user.email,
    fullName: session.user.fullName,
    collectorAlias: session.user.collectorAlias,
    role: session.user.role,
    kycStatus: session.user.kycStatus,
    organizationId: session.user.organizationId,
    organizationName: session.user.organization?.name ?? null,
    organizationCode: session.user.organization?.code ?? null,
    organizationType: session.user.organization?.type ?? null,
  };
}

export async function requireAuth(req?: NextRequest): Promise<AuthContext> {
  const ctx = await getSessionContext(req);
  if (!ctx) throw Errors.unauthorized('Please sign in to continue');
  return ctx;
}

export function requireRole(ctx: AuthContext, allowedRoles: readonly UserRole[]): AuthContext {
  if (!allowedRoles.includes(ctx.role)) {
    throw Errors.forbidden(
      `Role ${ctx.role} is not permitted to perform this operation`
    );
  }
  return ctx;
}

export function requireOrg(ctx: AuthContext): string {
  if (!ctx.organizationId) {
    throw Errors.forbidden('An active organization affiliation is required');
  }
  return ctx.organizationId;
}

export function requireVerifiedKyc(ctx: AuthContext): void {
  if (ctx.kycStatus !== 'VERIFIED') {
    throw Errors.forbidden('KYC verification is required before transacting');
  }
}

export function roleDashboardPath(role: UserRole): string {
  switch (role) {
    case 'CUSTOMER':
      return '/dashboard/customer';
    case 'SHOPKEEPER':
      return '/dashboard/shopkeeper';
    case 'TRADER':
      return '/dashboard/trader';
    case 'ADMIN':
      return '/dashboard/admin';
  }
}
