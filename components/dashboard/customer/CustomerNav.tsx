'use client';

import React from 'react';
import { CustomerTabType } from '@/types/customer-dashboard';

interface CustomerNavProps {
  activeTab: CustomerTabType;
  onTabChange: (tab: CustomerTabType) => void;
  totalEarnings?: string;
  inTransitCount?: number;
  unreadNotificationsCount?: number;
  shopkeepersCount?: number;
}

export default function CustomerNav({
  activeTab,
  onTabChange,
  totalEarnings = '$0.00',
  inTransitCount = 0,
  unreadNotificationsCount = 0,
  shopkeepersCount = 0,
}: CustomerNavProps) {
  const TABS = [
    {
      id: 'bespoke' as CustomerTabType,
      label: '3D Atelier',
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.5 5.5 21l2-7.5L2 9h7z" />
        </svg>
      ),
      badge: '3D',
    },
    {
      id: 'marketplace' as CustomerTabType,
      label: 'Marketplace',
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M6 3h12l4 6-10 12L2 9z" />
          <path d="M2 9h20" />
        </svg>
      ),
      badge: 'Live',
    },
    {
      id: 'orders' as CustomerTabType,
      label: 'Orders',
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </svg>
      ),
      badge: `${inTransitCount} Transit`,
    },
    {
      id: 'earnings' as CustomerTabType,
      label: 'Earnings',
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 6v12M15 9.5c0-1.5-1.5-2-3-2s-3 .5-3 2 1.5 2 3 2.5 3 1 3 2.5-1.5 2-3 2-3-.5-3-2" />
        </svg>
      ),
      badge: totalEarnings,
    },
    {
      id: 'shopkeepers' as CustomerTabType,
      label: 'Boutiques',
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      ),
      badge: `${shopkeepersCount}`,
    },
    {
      id: 'notifications' as CustomerTabType,
      label: 'Alerts',
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      ),
      badge: unreadNotificationsCount > 0 ? `${unreadNotificationsCount}` : undefined,
    },
  ];

  return (
    <nav className="lumiere-subnav-bar" aria-label="Customer Navigation Options">
      {TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`lumiere-subnav-btn ${isActive ? 'active' : ''}`}
          >
            <span className="customer-subnav-icon">{tab.icon}</span>
            <span className="customer-subnav-label">{tab.label}</span>
            {tab.badge && <span className="lumiere-subnav-badge">{tab.badge}</span>}
          </button>
        );
      })}
    </nav>
  );
}
