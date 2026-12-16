'use client';

import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { CustomerTabType } from '@/types/customer-dashboard';
import { apiRequest } from '@/lib/client/api';
import CustomerSidebar from '@/components/dashboard/customer/CustomerSidebar';
import CustomerTopHeader from '@/components/dashboard/customer/CustomerTopHeader';
import HeroBanner from '@/components/dashboard/customer/HeroBanner';
import MetricCardsRow from '@/components/dashboard/customer/MetricCardsRow';
import CustomerNav from '@/components/dashboard/customer/CustomerNav';
import OverviewTab, {
  CustomerMonthlyPoint,
  CustomerRecentOrderRow,
} from '@/components/dashboard/customer/OverviewTab';
import MarketplaceTab from '@/components/dashboard/customer/MarketplaceTab';
import EarningsTab from '@/components/dashboard/customer/EarningsTab';
import OrdersTab from '@/components/dashboard/customer/OrdersTab';
import NotificationsTab from '@/components/dashboard/customer/NotificationsTab';
import ShopkeepersTab from '@/components/dashboard/customer/ShopkeepersTab';

const BespokeAtelierTab = dynamic(
  () => import('@/components/dashboard/customer/BespokeAtelierTab'),
  { ssr: false }
);

interface CustomerOverviewPayload {
  kpis: {
    totalEarnings: string;
    portfolioValuation: string;
    vaultStonesCount: number;
    inTransitCount: number;
    activeResalesCount: number;
    connectedShopkeepersCount: number;
    totalBoutiquesCount?: number;
    cashVaultAvailable: string;
    cashVaultLocked: string;
    unreadNotifications: number;
  };
  monthlyEarnings: CustomerMonthlyPoint[];
  yieldBreakdown: {
    appreciation: number;
    vaultYield: number;
    consignment: number;
    spreadRebates: number;
  };
  recentOrders: CustomerRecentOrderRow[];
}

export default function CustomerDashboard() {
  const [activeTab, setActiveTab] = useState<CustomerTabType>('overview');
  const [unreadCount, setUnreadCount] = useState(0);
  const [overview, setOverview] = useState<CustomerOverviewPayload | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab') as CustomerTabType | null;
    if (
      tabParam &&
      ['overview', 'bespoke', 'marketplace', 'portfolio', 'orders', 'earnings', 'shopkeepers', 'notifications', 'reports', 'settings'].includes(
        tabParam
      )
    ) {
      setActiveTab(tabParam);
    }
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiRequest<CustomerOverviewPayload>('/api/v1/customer/overview');
      setOverview(res.data);
      setUnreadCount(res.data.kpis.unreadNotifications);
    } catch {
      // Server layout guard & middleware handle unauthenticated sessions
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const inTransitCount = overview?.kpis.inTransitCount ?? 0;
  const shopkeepersCount =
    overview?.kpis.totalBoutiquesCount ?? overview?.kpis.connectedShopkeepersCount ?? 0;

  return (
    <div className="lumiere-customer-root">
      <CustomerSidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        unreadCount={unreadCount}
        ordersBadge={`${inTransitCount} In Transit`}
        shopkeepersCount={shopkeepersCount}
        totalEarnings={overview?.kpis.totalEarnings}
      />

      <div className="lumiere-main-area">
        <CustomerTopHeader
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onNavigateToNotifications={() => setActiveTab('notifications')}
          unreadCount={unreadCount}
        />

        <HeroBanner onOpenMarketplace={() => setActiveTab('marketplace')} />

        <MetricCardsRow
          onSelectTab={setActiveTab}
          totalEarnings={overview?.kpis.totalEarnings}
          vaultStonesCount={overview?.kpis.vaultStonesCount}
          portfolioValuation={overview?.kpis.portfolioValuation}
          inTransitCount={inTransitCount}
          cashVaultAvailable={overview?.kpis.cashVaultAvailable}
          cashVaultLocked={overview?.kpis.cashVaultLocked}
        />

        <CustomerNav
          activeTab={activeTab}
          onTabChange={setActiveTab}
          totalEarnings={overview?.kpis.totalEarnings}
          inTransitCount={inTransitCount}
          unreadNotificationsCount={unreadCount}
          shopkeepersCount={shopkeepersCount}
        />

        <main className="lumiere-subtab-wrapper">
          {activeTab === 'overview' && (
            <OverviewTab
              onSelectTab={setActiveTab}
              totalEarnings={overview?.kpis.totalEarnings}
              monthlyEarnings={overview?.monthlyEarnings}
              yieldBreakdown={overview?.yieldBreakdown}
              recentOrders={overview?.recentOrders}
            />
          )}

          {activeTab === 'bespoke' && (
            <BespokeAtelierTab onOpenBoutiques={() => setActiveTab('shopkeepers')} />
          )}

          {activeTab === 'marketplace' && (
            <MarketplaceTab
              cashVaultAvailable={overview?.kpis.cashVaultAvailable}
              onOrderAcquired={() => void loadOverview()}
              onViewOrders={() => setActiveTab('orders')}
            />
          )}

          {activeTab === 'earnings' && <EarningsTab />}

          {activeTab === 'portfolio' && (
            <OrdersTab
              key="portfolio"
              defaultFilter="received"
              onDataMutated={() => void loadOverview()}
              onOpenMarketplace={() => setActiveTab('marketplace')}
            />
          )}

          {activeTab === 'orders' && (
            <OrdersTab
              key="orders"
              defaultFilter="placed"
              onDataMutated={() => void loadOverview()}
              onOpenMarketplace={() => setActiveTab('marketplace')}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsTab
              onNavigateToTab={(tab) => setActiveTab(tab)}
              onUnreadCountChange={setUnreadCount}
            />
          )}

          {activeTab === 'shopkeepers' && (
            <ShopkeepersTab onOrderMutated={() => void loadOverview()} />
          )}

          {activeTab === 'reports' && (
            <section className="lumiere-card">
              <div className="lumiere-card-header">
                <h3 className="lumiere-card-title">Swiss Freeport Vault Audit &amp; GIA Ledger Reports</h3>
              </div>
              <div className="lumiere-report-box">
                <p>✦ Verified Vault Stones: {overview?.kpis.vaultStonesCount ?? 0} Solitaires in Swiss Custody.</p>
                <p>✦ Verified Portfolio Valuation: {overview?.kpis.portfolioValuation ?? '$0'}.</p>
                <p>✦ Swiss Cash Vault Available: {overview?.kpis.cashVaultAvailable ?? '$0'} (Locked in Escrow: {overview?.kpis.cashVaultLocked ?? '$0'}).</p>
              </div>
            </section>
          )}

          {activeTab === 'settings' && (
            <section className="lumiere-card">
              <div className="lumiere-card-header">
                <h3 className="lumiere-card-title">Collector Preferences &amp; Privacy Boundaries</h3>
              </div>
              <div className="lumiere-settings-list">
                <div className="lumiere-settings-row">
                  <span className="lumiere-settings-label">Peer Resale Identity Masking</span>
                  <span className="lumiere-settings-val green">Active (Collector Alias Enforced)</span>
                </div>
                <div className="lumiere-settings-row">
                  <span className="lumiere-settings-label">B2C Concierge Chat Isolation</span>
                  <span className="lumiere-settings-val green">Private to Connected Maisons (Dispute-Gated Admin)</span>
                </div>
                <div className="lumiere-settings-row">
                  <span className="lumiere-settings-label">Session Security</span>
                  <span className="lumiere-settings-val green">Server-Verified HTTP-Only Session Cookie</span>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
