import { NextRequest, NextResponse } from 'next/server';

const SESSION_COOKIE = 'lumiere_session';
const ROLE_HINT_COOKIE = 'lumiere_role_hint';

const ROLE_PREFIXES = ['customer', 'shopkeeper', 'trader', 'admin'] as const;
type RolePrefix = (typeof ROLE_PREFIXES)[number];

function isValidRolePrefix(val: string | undefined): val is RolePrefix {
  return Boolean(val && (ROLE_PREFIXES as readonly string[]).includes(val));
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (!pathname.startsWith('/dashboard')) {
    return NextResponse.next();
  }

  const sessionToken = req.cookies.get(SESSION_COOKIE)?.value;
  if (!sessionToken || sessionToken.length < 32) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = '/';
    loginUrl.searchParams.set('auth', 'login');
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const roleHint = req.cookies.get(ROLE_HINT_COOKIE)?.value;
  if (!isValidRolePrefix(roleHint)) {
    return NextResponse.next();
  }

  // Wall 1: Traders are strictly excluded from the Retail Marketplace terminal
  if (pathname.startsWith('/dashboard/marketplace') && roleHint === 'trader') {
    const redirectUrl = req.nextUrl.clone();
    redirectUrl.pathname = '/dashboard/trader';
    return NextResponse.redirect(redirectUrl);
  }

  // Prevent cross-role dashboard navigation (authoritative check still runs on every API call)
  for (const prefix of ROLE_PREFIXES) {
    if (pathname === `/dashboard/${prefix}` || pathname.startsWith(`/dashboard/${prefix}/`)) {
      if (roleHint !== prefix) {
        const redirectUrl = req.nextUrl.clone();
        redirectUrl.pathname = `/dashboard/${roleHint}`;
        return NextResponse.redirect(redirectUrl);
      }
      break;
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*'],
};
