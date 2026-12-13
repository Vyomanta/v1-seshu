'use client';

import React from 'react';
import { useAuthSession } from '@/lib/client/api';

interface AdminTopHeaderProps {
  onNavigateToNotifications: () => void;
  unreadCount?: number;
}

export default function AdminTopHeader({
  onNavigateToNotifications,
  unreadCount = 0,
}: AdminTopHeaderProps) {
  const { session, logout } = useAuthSession();

  return (
    <header className="lumiere-top-header" role="banner">
      <div className="lumiere-header-left">
        <span className="lumiere-header-brand">LUMIÈRE</span>
        <span className="lumiere-header-sep">|</span>
        <span className="lumiere-header-terminal">MASTER VAULT GOVERNANCE CONSOLE</span>
      </div>

      <div className="lumiere-header-right">
        <div className="lumiere-role-switcher" role="navigation" aria-label="Governance Role">
          <span className="lumiere-role-pill active">Admin Custodian</span>
        </div>

        <div className="lumiere-header-divider" />

        <button
          type="button"
          onClick={onNavigateToNotifications}
          className="lumiere-header-icon-btn"
          aria-label="View notifications"
          title={`${unreadCount} Unread Governance Alerts`}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#22312A" strokeWidth="1.8">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
          {unreadCount > 0 && <span className="lumiere-header-dot" />}
        </button>

        <div
          className="lumiere-user-avatar"
          title={`${session?.user.fullName ?? 'Superadmin'} • Zurich Vault Master Custodian`}
        >
          <span>A</span>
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
