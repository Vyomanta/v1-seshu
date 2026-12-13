'use client';

import React from 'react';
import { useAuthSession } from '@/lib/client/api';

interface ShopkeeperTopHeaderProps {
  onNavigateToNotifications: () => void;
  unreadCount?: number;
}

/**
 * Strictly Shopkeeper-scoped header — zero links to Customer storefront, Trader, or Admin portals.
 */
export default function ShopkeeperTopHeader({
  onNavigateToNotifications,
  unreadCount = 0,
}: ShopkeeperTopHeaderProps) {
  const { session, logout } = useAuthSession();
  const orgName = session?.user.organizationName ?? 'Authorized Boutique';
  const initials = orgName.charAt(0).toUpperCase();

  return (
    <header className="lumiere-top-header" role="banner">
      <div className="lumiere-header-left">
        <span className="lumiere-header-brand">LUMIÈRE</span>
        <span className="lumiere-header-sep">|</span>
        <span className="lumiere-header-terminal">{orgName.toUpperCase()}</span>
      </div>

      <div className="lumiere-header-right">
        <div className="lumiere-role-switcher" role="navigation" aria-label="Boutique Scope">
          <span className="lumiere-role-pill active">Boutique Salon Terminal</span>
        </div>

        {session?.escrow && (
          <span
            style={{
              fontSize: '11px',
              fontWeight: 600,
              color: '#1E4D3E',
              background: '#EEF5F1',
              border: '1px solid #CBE0D6',
              padding: '4px 10px',
              borderRadius: '999px',
            }}
            title="Boutique Liquidity Escrow Facility"
          >
            Liquidity: {session.escrow.availableFormatted}
          </span>
        )}

        <div className="lumiere-header-divider" />

        <button
          type="button"
          onClick={onNavigateToNotifications}
          className="lumiere-header-icon-btn"
          aria-label="View notifications"
          title={`${unreadCount} Unread Notifications`}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#22312A" strokeWidth="1.8">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
          {unreadCount > 0 && <span className="lumiere-header-dot" />}
        </button>

        <div
          className="lumiere-user-avatar"
          title={`${session?.user.fullName ?? 'Maison Director'} • ${orgName}`}
        >
          <span>{initials}</span>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="lumiere-signout-btn"
        >
          Sign Out
        </button>
      </div>
    </header>
  );
}
