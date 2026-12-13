'use client';

import React from 'react';
import { ShopkeeperTabType } from '@/types/shopkeeper-dashboard';

interface ShopkeeperNavProps {
  activeTab: ShopkeeperTabType;
  onTabChange: (tab: ShopkeeperTabType) => void;
  ordersCount?: number;
  customerInventoryCount?: number;
  traderInventoryCount?: number;
  resaleCount?: number;
  tradersCount?: number;
  customersCount?: number;
  bespokeCount?: number;
}

export default function ShopkeeperNav({
  activeTab,
  onTabChange,
  ordersCount = 0,
  customerInventoryCount = 0,
  traderInventoryCount = 0,
  resaleCount = 0,
  tradersCount = 0,
  customersCount = 0,
  bespokeCount = 0,
}: ShopkeeperNavProps) {
  const TABS: {
    id: ShopkeeperTabType;
    label: string;
    count: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'bespoke-requests',
      label: 'Bespoke 3D',
      count: bespokeCount,
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.5 5.5 21l2-7.5L2 9h7z" />
        </svg>
      ),
    },
    {
      id: 'inventory',
      label: 'Customer Inventory',
      count: customerInventoryCount,
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M6 3h12l4 6-10 12L2 9z" />
          <path d="M2 9h20M10 3l-2 6 4 12 4-12-2-6" />
        </svg>
      ),
    },
    {
      id: 'trader-inventory',
      label: 'Trader Inventory',
      count: traderInventoryCount,
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </svg>
      ),
    },
    {
      id: 'orders',
      label: 'Orders',
      count: ordersCount,
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
      ),
    },
    {
      id: 'resale',
      label: 'Buybacks',
      count: resaleCount,
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <polyline points="23 4 23 10 17 10" />
          <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
        </svg>
      ),
    },
    {
      id: 'traders',
      label: 'Traders',
      count: tradersCount,
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="7" r="4" />
          <path d="M5.5 21a8.5 8.5 0 0 1 13 0" />
        </svg>
      ),
    },
    {
      id: 'customers',
      label: 'Customers',
      count: customersCount,
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
        </svg>
      ),
    },
  ];

  return (
    <nav className="lumiere-subnav-bar" aria-label="Shopkeeper Navigation Tabs">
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
            <span className="lumiere-subnav-badge">{tab.count}</span>
          </button>
        );
      })}
    </nav>
  );
}

