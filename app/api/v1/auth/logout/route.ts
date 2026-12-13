import { NextRequest } from 'next/server';
import {
  clearSessionCookies,
  revokeSessionByRawToken,
  SESSION_COOKIE_NAME,
} from '@/lib/server/auth';
import { ok } from '@/lib/server/errors';
import { withRouteHandler } from '@/lib/server/http';

export const POST = withRouteHandler(async (req: NextRequest) => {
  const rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  await revokeSessionByRawToken(rawToken);
  const res = ok({ loggedOut: true });
  clearSessionCookies(res);
  return res;
});
