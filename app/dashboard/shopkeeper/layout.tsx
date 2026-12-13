import React from 'react';
import { enforcePortalRole } from '@/lib/server/portal-guard';

export const dynamic = 'force-dynamic';

export default async function ShopkeeperPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await enforcePortalRole('SHOPKEEPER');
  return <>{children}</>;
}
