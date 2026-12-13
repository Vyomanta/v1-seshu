'use client';

import React from 'react';
import { CustomerTabType } from '@/types/customer-dashboard';
import { useAuthSession } from '@/lib/client/api';

interface CustomerTopHeaderProps {
  activeTab: CustomerTabType;
  onSelectTab: (tab: CustomerTabType) => void;
  onNavigateToNotifications: () => void;
  unreadCount?: number;
}

export default function CustomerTopHeader({
  activeTab,
  onSelectTab,
  onNavigateToNotifications,
  unreadCount = 0,
}: CustomerTopHeaderProps) {
  const { session, logout } = useAuthSession();
  const displayName = session?.user.fullName ?? 'Private Collector';
  const initials = displayName.charAt(0).toUpperCase();

  return (
    <header className="lumiere-top-header" role="banner">
      <div className="lumiere-header-left">
        <span className="lumiere-header-brand">LUMIÈRE</span>
        <span className="lumiere-header-sep">|</span>
        <span className="lumiere-header-terminal">COLLECTOR VAULT TERMINAL</span>
      </div>

      <div className="lumiere-header-right">
        <div className="lumiere-role-switcher" role="navigation" aria-label="Collector Views">
          <button
            type="button"
            onClick={() => onSelectTab('overview')}
            className={`lumiere-role-pill ${activeTab !== 'marketplace' ? 'active' : ''}`}
            style={{ cursor: 'pointer' }}
          >
            Collector Vault
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('marketplace')}
            className={`lumiere-role-pill ${activeTab === 'marketplace' ? 'active' : ''}`}
            style={{ cursor: 'pointer' }}
          >
            ✦ Retail Marketplace
          </button>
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
            title="Available Swiss Cash Vault Balance"
          >
            Cash: {session.escrow.availableFormatted}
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
          title={`${displayName} • ${session?.user.collectorAlias ?? 'Verified Collector'}`}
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
