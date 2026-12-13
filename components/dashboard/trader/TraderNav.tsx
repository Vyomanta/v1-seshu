'use client';

import React from 'react';
import { TraderTabType } from '@/types/trader-dashboard';

interface TraderNavProps {
  activeTab: TraderTabType;
  onTabChange: (tab: TraderTabType) => void;
  inventoryCount?: number;
  marketplaceCount?: number;
  ordersCount?: number;
  tradeRequestsCount?: number;
  bidsCount?: number;
  shopkeepersCount?: number;
  escrowPoolCount?: number;
}

export default function TraderNav({
  activeTab,
  onTabChange,
  inventoryCount = 36,
  marketplaceCount = 24,
  ordersCount = 18,
  tradeRequestsCount = 5,
  bidsCount = 12,
  shopkeepersCount = 42,
  escrowPoolCount = 8,
}: TraderNavProps) {
  const TABS: {
    id: TraderTabType;
    label: string;
    count: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'inventory',
      label: 'Diamond Inventory',
      count: inventoryCount,
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </svg>
      ),
    },
    {
      id: 'marketplace',
      label: 'Marketplace',
      count: marketplaceCount,
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      ),
    },
    {
      id: 'orders',
      label: 'Buy & Sell Orders',
      count: ordersCount,
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <line x1="17" y1="7" x2="3" y2="7" />
          <polyline points="7 3 3 7 7 11" />
          <line x1="7" y1="17" x2="21" y2="17" />
          <polyline points="17 13 21 17 17 21" />
        </svg>
      ),
    },
    {
      id: 'trade-requests',
      label: 'Trade Requests',
      count: tradeRequestsCount,
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
        </svg>
      ),
    },
    {
      id: 'bids',
      label: 'Bids & Negotiations',
      count: bidsCount,
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="9" y1="15" x2="15" y2="15" />
        </svg>
      ),
    },
    {
      id: 'shopkeepers',
      label: 'My Shopkeepers',
      count: shopkeepersCount,
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
    {
      id: 'escrow',
      label: 'Escrow & Settlements',
      count: escrowPoolCount,
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <polyline points="9 12 11 14 15 10" />
        </svg>
      ),
    },
  ];

  return (
    <nav className="lumiere-subnav-bar" aria-label="Trader Navigation Tabs">
      {TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`lumiere-subnav-tab ${isActive ? 'active' : ''}`}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
            <span className="lumiere-subnav-badge">{tab.count}</span>
          </button>
        );
      })}
    </nav>
  );
}
