'use client';

import React from 'react';
import { AdminTabType } from '@/types/admin-dashboard';

interface AdminNavProps {
  activeTab: AdminTabType;
  onTabChange: (tab: AdminTabType) => void;
  ordersCount?: number;
  pendingCount?: number;
  boutiquesCount?: number;
  tradersCount?: number;
  customersCount?: number;
  disputesCount?: number;
}

export default function AdminNav({
  activeTab,
  onTabChange,
  ordersCount = 0,
  pendingCount = 0,
  boutiquesCount = 0,
  tradersCount = 0,
  customersCount = 0,
  disputesCount = 0,
}: AdminNavProps) {
  const TABS: {
    id: AdminTabType;
    label: string;
    count: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'curation',
      label: 'Curation Queue',
      count: pendingCount,
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M9 11l3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      ),
    },
    {
      id: 'orders',
      label: 'Orders & Handover',
      count: ordersCount,
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
      ),
    },
    {
      id: 'boutiques',
      label: 'Boutiques',
      count: boutiquesCount,
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      ),
    },
    {
      id: 'traders',
      label: 'Trading Houses',
      count: tradersCount,
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="7" r="4" />
          <path d="M5.5 21a8.5 8.5 0 0 1 13 0" />
        </svg>
      ),
    },
    {
      id: 'customers',
      label: 'Users & KYC',
      count: customersCount,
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
      id: 'disputes',
      label: 'Disputes',
      count: disputesCount,
      icon: (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      ),
    },
  ];

  return (
    <nav className="lumiere-subnav-bar" aria-label="Vault Overview Categories">
      {TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            className={`lumiere-subnav-btn ${isActive ? 'active' : ''}`}
            onClick={() => onTabChange(tab.id)}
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
