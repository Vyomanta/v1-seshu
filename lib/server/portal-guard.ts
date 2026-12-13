import { redirect } from 'next/navigation';
import { UserRole } from '@prisma/client';
import { getSessionContext, roleDashboardPath } from './auth';

/**
 * Authoritative Server Component guard for role-isolated portal layouts.
 * Verifies the real PostgreSQL session BEFORE rendering any UI shell.
 */
export async function enforcePortalRole(expectedRole: UserRole) {
  const ctx = await getSessionContext();
  if (!ctx) {
    redirect('/?auth=login');
  }
  if (ctx.role !== expectedRole) {
    redirect(roleDashboardPath(ctx.role));
  }
  return ctx;
}
