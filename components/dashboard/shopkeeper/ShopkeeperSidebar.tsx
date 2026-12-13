'use client';

import React, { useState } from 'react';
import { ShopkeeperTabType } from '@/types/shopkeeper-dashboard';

interface ShopkeeperSidebarProps {
  activeTab: ShopkeeperTabType;
  onTabChange: (tab: ShopkeeperTabType) => void;
  unreadCount?: number;
}

export default function ShopkeeperSidebar({
  activeTab,
  onTabChange,
  unreadCount = 0,
}: ShopkeeperSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const NAV_ITEMS: {
    id: ShopkeeperTabType;
    label: string;
    sub: string;
    hasDot?: boolean;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'overview',
      label: 'Overview',
      sub: 'Salon inventory & client metrics',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
        </svg>
      ),
    },
    {
      id: 'bespoke-requests',
      label: 'Bespoke 3D Requests',
      sub: 'Client 3D designs & Rhino .3dm CAD',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.5 5.5 21l2-7.5L2 9h7z" />
        </svg>
      ),
    },
    {
      id: 'inventory',
      label: 'Customer Inventory',
      sub: 'Retail storefront & Admin curation',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 3h12l4 6-10 12L2 9z" />
          <path d="M2 9h20M10 3l-2 6 4 12 4-12-2-6" />
        </svg>
      ),
    },
    {
      id: 'trader-inventory',
      label: 'Trader Inventory',
      sub: 'Wholesale B2B stock & trader lots',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </svg>
      ),
    },
    {
      id: 'orders',
      label: 'Orders & Sales',
      sub: 'Client B2C orders and dispatch',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
      ),
    },
    {
      id: 'customers',
      label: 'My Customers & Chat',
      sub: 'Salon clients & live B2C concierge',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
    {
      id: 'traders',
      label: 'My Traders & OTC',
      sub: 'Memo lines, RFQs & B2B OTC chat',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="7" r="4" />
          <path d="M5.5 21a8.5 8.5 0 0 1 13 0" />
          <path d="M16 11l2 2 4-4" />
        </svg>
      ),
    },
    {
      id: 'resale',
      label: 'Client Buybacks',
      sub: 'Guaranteed 96% salon repurchases',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="23 4 23 10 17 10" />
          <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
        </svg>
      ),
    },
    {
      id: 'commissions',
      label: 'Escrow & Liquidity',
      sub: 'Boutique balance & settlements',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="6" />
          <path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11" />
        </svg>
      ),
    },
    {
      id: 'reports',
      label: 'Reports',
      sub: 'Sales ledgers and cert logs',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        </svg>
      ),
    },
    {
      id: 'notifications',
      label: 'Notifications',
      sub: 'Curation, order & bid alerts',
      hasDot: unreadCount > 0,
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      ),
    },
    {
      id: 'settings',
      label: 'Settings',
      sub: 'Maison profile and vault keys',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      ),
    },
  ];

  return (
    <aside
      className={`lumiere-sidebar ${collapsed ? 'collapsed' : ''}`}
      aria-label="Shopkeeper Vault Navigation"
    >
      <div>
        <div className="lumiere-sidebar-brand">
          <div className="lumiere-sidebar-logo-mark">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#D4AF37" strokeWidth="1.8">
              <path d="M6 3h12l4 6-10 12L2 9z" />
              <path d="M2 9h20M10 3l-2 6 4 12 4-12-2-6" />
            </svg>
          </div>
          {!collapsed && (
            <div>
              <h2 className="lumiere-sidebar-brand-name">LUMIÈRE</h2>
              <p className="lumiere-sidebar-brand-sub">Boutique Salon Vault</p>
            </div>
          )}
          <button
            type="button"
            className="lumiere-sidebar-toggle"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              {collapsed ? <polyline points="9 18 15 12 9 6" /> : <polyline points="15 18 9 12 15 6" />}
            </svg>
          </button>
        </div>

        <nav className="lumiere-sidebar-nav" style={{ gap: '4px' }}>
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`lumiere-sidebar-link ${isActive ? 'active' : ''}`}
                style={{ padding: '8px 12px', alignItems: 'flex-start' }}
                title={collapsed ? `${item.label} — ${item.sub}` : undefined}
              >
                <span className="lumiere-sidebar-icon" style={{ marginTop: '2px', marginRight: '10px' }}>
                  {item.icon}
                </span>
                {!collapsed && (
                  <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'left', flex: 1 }}>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: isActive ? '#FFFFFF' : 'rgba(255, 255, 255, 0.88)', lineHeight: 1.25 }}>
                      {item.label}
                    </span>
                    <span style={{ fontSize: '9.5px', color: isActive ? 'rgba(212, 196, 168, 0.85)' : 'rgba(255, 255, 255, 0.42)', lineHeight: 1.25, marginTop: '2px' }}>
                      {item.sub}
                    </span>
                  </div>
                )}
                {item.hasDot && <span className="lumiere-sidebar-dot" style={{ marginTop: '5px' }} />}
              </button>
            );
          })}
        </nav>
      </div>

      {!collapsed && (
        <div className="lumiere-sidebar-footer">
          <div className="lumiere-sidebar-divider" />
          <p className="lumiere-sidebar-motto">TIMELESS DIAMONDS.</p>
          <p className="lumiere-sidebar-motto">TRUSTED MAISONS.</p>
          <p className="lumiere-sidebar-motto">PRIVATE SALON CUSTODY.</p>
        </div>
      )}
    </aside>
  );
}
