import { redirect } from 'next/navigation';
import { getSessionContext, roleDashboardPath } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

/**
 * The Retail Marketplace now lives strictly inside the Customer Portal.
 * Any visit to /dashboard/marketplace is routed strictly by verified session role.
 */
export default async function MarketplaceRedirectPage() {
  const ctx = await getSessionContext();
  if (!ctx) {
    redirect('/?auth=login');
  }
  if (ctx.role === 'CUSTOMER') {
    redirect('/dashboard/customer?tab=marketplace');
  }
  redirect(roleDashboardPath(ctx.role));
}
