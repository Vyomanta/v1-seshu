'use client';

import React, { useState } from 'react';
import { AdminTabType } from '@/types/admin-dashboard';

interface AdminSidebarProps {
  activeTab: AdminTabType;
  onTabChange: (tab: AdminTabType) => void;
  unreadCount?: number;
  pendingApprovalsCount?: number;
  disputedThreadsCount?: number;
}

export default function AdminSidebar({
  activeTab,
  onTabChange,
  unreadCount = 0,
  pendingApprovalsCount = 0,
  disputedThreadsCount = 0,
}: AdminSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const NAV_ITEMS: {
    id: AdminTabType;
    label: string;
    sub: string;
    hasDot?: boolean;
    badge?: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'overview',
      label: 'Overview',
      sub: 'Master vault metrics and queues',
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
      id: 'curation',
      label: 'Curation Approvals',
      sub: 'GIA spectroscopic verification',
      badge: pendingApprovalsCount,
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 11l3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      ),
    },
    {
      id: 'orders',
      label: 'Orders & Handover',
      sub: 'Custody release & clearing ledger',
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
      id: 'boutiques',
      label: 'Boutiques',
      sub: 'Shopkeeper salons & onboarding',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      ),
    },
    {
      id: 'traders',
      label: 'Trading Houses',
      sub: 'Tier-1 bourse desks & onboarding',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <polyline points="16 11 18 13 22 9" />
        </svg>
      ),
    },
    {
      id: 'customers',
      label: 'Users & KYC',
      sub: 'Identity verification & compliance',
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
      id: 'inventory',
      label: 'Approved Listings',
      sub: 'Live retail marketplace catalog',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 3h12l4 6-10 12L2 9z" />
          <path d="M2 9h20M10 3l-2 6 4 12 4-12-2-6" />
        </svg>
      ),
    },
    {
      id: 'disputes',
      label: 'Escalated Disputes',
      sub: 'Audited read-only chat review',
      badge: disputedThreadsCount,
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      ),
    },
    {
      id: 'audits',
      label: 'Vault Audits',
      sub: 'Big 4 custodial reconciliations',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      ),
    },
    {
      id: 'commissions',
      label: 'Escrow & Audit Log',
      sub: 'Fee pools & immutable audit trail',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 6v12M15 9.5c0-1.5-1.5-2-3-2s-3 .5-3 2 1.5 2 3 2.5 3 1 3 2.5-1.5 2-3 2-3-.5-3-2" />
        </svg>
      ),
    },
    {
      id: 'notifications',
      label: 'Notifications',
      sub: 'Curation & custody alerts',
      hasDot: unreadCount > 0,
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      ),
    },
  ];

  return (
    <aside
      className={`lumiere-sidebar ${collapsed ? 'collapsed' : ''}`}
      aria-label="Master Vault Navigation"
    >
      {/* Brand Header */}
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
              <p className="lumiere-sidebar-brand-sub">Governance Console</p>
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

        {/* Navigation List */}
        <nav className="lumiere-sidebar-nav" style={{ gap: '4px' }}>
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`lumiere-sidebar-link ${isActive ? 'active' : ''}`}
                onClick={() => onTabChange(item.id)}
                style={{ padding: '8px 12px', alignItems: 'flex-start' }}
                title={collapsed ? `${item.label}${item.badge ? ` (${item.badge})` : ''}` : undefined}
              >
                <span className="lumiere-sidebar-icon" style={{ marginTop: '2px', marginRight: '10px' }}>
                  {item.icon}
                </span>
                {!collapsed && (
                  <>
                    <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'left', flex: 1 }}>
                      <span style={{ fontSize: '12px', fontWeight: 600, color: isActive ? '#FFFFFF' : 'rgba(255, 255, 255, 0.88)', lineHeight: 1.25 }}>
                        {item.label}
                      </span>
                      <span style={{ fontSize: '9.5px', color: isActive ? 'rgba(212, 196, 168, 0.85)' : 'rgba(255, 255, 255, 0.42)', lineHeight: 1.25, marginTop: '2px' }}>
                        {item.sub}
                      </span>
                    </div>
                    {item.badge && item.badge > 0 ? (
                      <span className="lumiere-sidebar-badge">
                        {item.badge}
                      </span>
                    ) : null}
                  </>
                )}
                {(item.hasDot || (collapsed && item.badge && item.badge > 0)) && (
                  <span className="lumiere-sidebar-dot" style={{ marginTop: '5px' }} />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Luxury Footer Tagline & Watermark Lines */}
      {!collapsed && (
        <div className="lumiere-sidebar-footer">
          <div className="lumiere-sidebar-divider" />
          <p className="lumiere-sidebar-motto">TIMELESS DIAMONDS.</p>
          <p className="lumiere-sidebar-motto">TRUSTED PEOPLE.</p>
          <p className="lumiere-sidebar-motto">A BRIGHTER MARKETPLACE.</p>
        </div>
      )}
    </aside>
  );
}
