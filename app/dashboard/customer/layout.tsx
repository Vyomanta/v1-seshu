import React from 'react';
import { enforcePortalRole } from '@/lib/server/portal-guard';

export const dynamic = 'force-dynamic';

export default async function CustomerPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await enforcePortalRole('CUSTOMER');
  return <>{children}</>;
}
