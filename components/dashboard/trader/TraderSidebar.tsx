'use client';

import React, { useState } from 'react';
import { TraderTabType } from '@/types/trader-dashboard';

interface TraderSidebarProps {
  activeTab: TraderTabType;
  onTabChange: (tab: TraderTabType) => void;
  unreadCount?: number;
}

export default function TraderSidebar({
  activeTab,
  onTabChange,
  unreadCount = 0,
}: TraderSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const NAV_ITEMS: {
    id: TraderTabType;
    label: string;
    sub: string;
    hasDot?: boolean;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'overview',
      label: 'Overview',
      sub: 'Trading performance and activity',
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
      id: 'inventory',
      label: 'My Diamond Inventory',
      sub: 'Manage diamond stock and parcels',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </svg>
      ),
    },
    {
      id: 'marketplace',
      label: 'Wholesale Exchange',
      sub: 'Publish B2B lots for shopkeepers',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      ),
    },
    {
      id: 'orders',
      label: 'Buy & Sell Orders',
      sub: 'Manage incoming and outgoing orders',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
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
      sub: 'OTC deals and direct negotiations',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
        </svg>
      ),
    },
    {
      id: 'bids',
      label: 'Bids & Negotiations',
      sub: 'Review bids and counteroffers',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="9" y1="15" x2="15" y2="15" />
        </svg>
      ),
    },
    {
      id: 'shopkeepers',
      label: 'My Shopkeepers',
      sub: 'Manage connected retail partners',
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
      id: 'escrow',
      label: 'Escrow & Settlements',
      sub: 'Payments, escrow and payouts',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <polyline points="9 12 11 14 15 10" />
        </svg>
      ),
    },
    {
      id: 'market-insights',
      label: 'Market Insights',
      sub: 'Rapaport pricing and market trends',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
          <polyline points="17 6 23 6 23 12" />
        </svg>
      ),
    },
    {
      id: 'reports',
      label: 'Reports',
      sub: 'Trading and transaction reports',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
      ),
    },
    {
      id: 'notifications',
      label: 'Notifications',
      sub: 'Order and trade updates',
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
      sub: 'Profile, business and account settings',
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
      aria-label="Trader Vault Navigation"
    >
      <div>
        <div className="lumiere-sidebar-brand" style={{ gap: '10px', marginBottom: '24px' }}>
          <div className="lumiere-sidebar-logo-mark" style={{ width: '32px', height: '32px' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#D4AF37" strokeWidth="1.8">
              <path d="M6 3h12l4 6-10 12L2 9z" />
              <path d="M2 9h20M10 3l-2 6 4 12 4-12-2-6" />
            </svg>
          </div>
          {!collapsed && (
            <div>
              <div className="lumiere-sidebar-brand-name" style={{ fontSize: '13px', letterSpacing: '0.12em' }}>
                LUMIÈRE — TRADER VAULT
              </div>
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

        {/* Navigation Items with Subtitles */}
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
                aria-current={isActive ? 'page' : undefined}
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

      {/* Footer Motto */}
      {!collapsed && (
        <div className="lumiere-sidebar-footer" style={{ marginTop: '20px', paddingTop: '14px' }}>
          <div className="lumiere-sidebar-divider" />
          <div className="lumiere-sidebar-motto">
            TIMELESS DIAMONDS.<br />
            TRUSTED PEOPLE.<br />
            A BRIGHTER MARKETPLACE.
          </div>
        </div>
      )}
    </aside>
  );
}
