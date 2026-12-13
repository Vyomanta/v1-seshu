import React from 'react';
import { enforcePortalRole } from '@/lib/server/portal-guard';

export const dynamic = 'force-dynamic';

export default async function TraderPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await enforcePortalRole('TRADER');
  return <>{children}</>;
}
