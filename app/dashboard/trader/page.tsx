'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { TraderTabType } from '@/types/trader-dashboard';
import {
  apiRequest,
  ApiClientError,
  createIdempotencyKey,
} from '@/lib/client/api';

import TraderSidebar from '@/components/dashboard/trader/TraderSidebar';
import TraderTopHeader from '@/components/dashboard/trader/TraderTopHeader';
import TraderHeroBanner from '@/components/dashboard/trader/TraderHeroBanner';
import TraderMetricCards from '@/components/dashboard/trader/TraderMetricCards';
import TraderNav from '@/components/dashboard/trader/TraderNav';
import TraderOverviewTab from '@/components/dashboard/trader/TraderOverviewTab';
import RoleChatInbox from '@/components/dashboard/shared/RoleChatInbox';
import NotificationsTab from '@/components/dashboard/customer/NotificationsTab';

interface WholesaleOverviewData {
  kpis: {
    totalSales: string;
    pendingOrdersCount: number;
    activeListingsCount: number;
    totalInventoryCount: number;
    pendingBidsCount: number;
    tradeRequestsCount: number;
    connectedShopkeepersCount: number;
    escrowAvailable: string;
    escrowLocked: string;
    unreadNotifications: number;
  };
  monthlySales: Array<{
    month: string;
    amount: number;
    formatted: string;
    heightPct: number;
    isCurrent: boolean;
  }>;
  inventoryBreakdown: Array<{ category: string; count: number }>;
  listings: Array<{
    id: string;
    referenceCode: string;
    sku: string;
    name: string;
    carats: string;
    shape: string;
    color: string;
    clarity: string;
    cert: string;
    askingPrice: string;
    status: string;
    published: boolean;
  }>;
  bids: Array<{
    id: string;
    referenceCode: string;
    lotReference: string;
    lotName: string;
    carats: string;
    buyerOrgId: string;
    buyerName: string;
    buyerType: string;
    offeredPrice: string;
    askingPrice: string;
    counterPrice: string | null;
    status: string;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    direction: 'incoming' | 'outgoing';
    counterpartyName: string;
    details: string;
    amount: string;
    status: string;
    date: string;
  }>;
  tradeRequests: Array<{
    id: string;
    referenceCode: string;
    fromOrgId: string;
    fromName: string;
    fromLocation: string;
    specification: string;
    budget: string;
    date: string;
  }>;
  shopkeeperPartners: Array<{
    id: string;
    shopkeeperOrgId: string;
    name: string;
    city: string;
    tier: string;
    creditLimit: string;
    creditLimitCents: string;
    utilized: string;
    available: string;
  }>;
}

export default function TraderDashboard() {
  const [activeTab, setActiveTab] = useState<TraderTabType>('overview');
  const [overview, setOverview] = useState<WholesaleOverviewData | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isAddDiamondOpen, setIsAddDiamondOpen] = useState(false);
  const [alertNotice, setAlertNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add Diamond Form
  const [newDiamondName, setNewDiamondName] = useState('');
  const [newCarats, setNewCarats] = useState('');
  const [newCut, setNewCut] = useState('Round Brilliant');
  const [newColor, setNewColor] = useState('D');
  const [newClarity, setNewClarity] = useState('VVS1');
  const [newCert, setNewCert] = useState('');
  const [newPrice, setNewPrice] = useState('');

  // Counteroffer Modal
  const [counterBidTarget, setCounterBidTarget] = useState<
    WholesaleOverviewData['bids'][number] | null
  >(null);
  const [counterBidPrice, setCounterBidPrice] = useState('');

  // Memo Limit Modal
  const [memoTarget, setMemoTarget] = useState<
    WholesaleOverviewData['shopkeeperPartners'][number] | null
  >(null);
  const [memoLimitUsd, setMemoLimitUsd] = useState('');

  const flash = (msg: string) => {
    setAlertNotice(msg);
    setTimeout(() => setAlertNotice(null), 6000);
  };

  const loadData = useCallback(async () => {
    try {
      const res = await apiRequest<WholesaleOverviewData>('/api/v1/wholesale/overview');
      setOverview(res.data);
      setUnreadCount(res.data.kpis.unreadNotifications ?? 0);
    } catch (err) {
      flash(err instanceof ApiClientError ? err.message : 'Unable to load B2B trading desk.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Deduplicated B2B Shopkeeper partners for OTC Chat
  const boutiqueChatPartners = useMemo(() => {
    const map = new Map<string, { id: string; name: string; role: 'SHOPKEEPER' }>();
    for (const p of overview?.shopkeeperPartners ?? []) {
      map.set(p.shopkeeperOrgId, { id: p.shopkeeperOrgId, name: p.name, role: 'SHOPKEEPER' });
    }
    for (const req of overview?.tradeRequests ?? []) {
      if (req.fromOrgId) {
        map.set(req.fromOrgId, { id: req.fromOrgId, name: req.fromName, role: 'SHOPKEEPER' });
      }
    }
    for (const bid of overview?.bids ?? []) {
      if (bid.buyerOrgId) {
        map.set(bid.buyerOrgId, { id: bid.buyerOrgId, name: bid.buyerName, role: 'SHOPKEEPER' });
      }
    }
    return Array.from(map.values());
  }, [overview?.shopkeeperPartners, overview?.tradeRequests, overview?.bids]);

  const handleAddDiamond = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDiamondName || !newCarats || !newPrice) return;
    setBusyId('add-diamond');
    try {
      await apiRequest('/api/v1/wholesale/inventory', {
        method: 'POST',
        body: {
          name: newDiamondName,
          shape: newCut,
          carats: newCarats,
          colorGrade: newColor,
          clarityGrade: newClarity,
          cert: newCert || undefined,
          askingPrice: newPrice,
          published: true,
        },
      });
      setIsAddDiamondOpen(false);
      setNewDiamondName('');
      setNewCarats('');
      setNewCert('');
      setNewPrice('');
      await loadData();
      flash(`✓ Wholesale lot "${newDiamondName}" published to verified Shopkeepers.`);
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Failed to create wholesale lot'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePublish = async (id: string, currentlyPublished: boolean) => {
    setBusyId(id);
    try {
      await apiRequest(`/api/v1/wholesale/inventory/${id}`, {
        method: 'PATCH',
        body: { published: !currentlyPublished },
      });
      await loadData();
      flash(
        `✓ Lot ${
          !currentlyPublished
            ? 'published to verified Shopkeepers'
            : 'unpublished from B2B Exchange'
        }.`
      );
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Update failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveDiamond = async (id: string) => {
    setBusyId(id);
    try {
      await apiRequest(`/api/v1/wholesale/inventory/${id}`, { method: 'DELETE' });
      await loadData();
      flash('✓ Wholesale lot removed from active stock.');
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Delete failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleBidAction = async (
    bidId: string,
    action: 'ACCEPT' | 'COUNTER' | 'REJECT',
    counterPrice?: string
  ) => {
    setBusyId(bidId);
    try {
      await apiRequest(`/api/v1/wholesale/bids/${bidId}`, {
        method: 'PATCH',
        idempotencyKey: createIdempotencyKey(`bid-${bidId}-${action}`),
        body: { action, counterPrice },
      });
      setCounterBidTarget(null);
      setCounterBidPrice('');
      await loadData();
      flash(
        action === 'ACCEPT'
          ? '✓ Bid ACCEPTED. B2B escrow contract locked & wholesale order created.'
          : action === 'REJECT'
          ? 'Bid REJECTED.'
          : '✓ Counteroffer dispatched to Boutique buyer.'
      );
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Bid action failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitCounter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!counterBidTarget || !counterBidPrice) return;
    await handleBidAction(counterBidTarget.id, 'COUNTER', counterBidPrice);
  };

  const handleDispatchOrder = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await apiRequest(`/api/v1/wholesale/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status: 'DISPATCHED' },
      });
      await loadData();
      flash('✓ Wholesale shipment marked DISPATCHED via bonded B2B courier.');
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Dispatch update failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const openMemoModal = (partner: WholesaleOverviewData['shopkeeperPartners'][number]) => {
    setMemoTarget(partner);
    const currentUsd = Math.round(Number(partner.creditLimitCents) / 100);
    setMemoLimitUsd(currentUsd > 0 ? String(currentUsd) : '1500000');
  };

  const handleSaveMemoLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memoTarget || !memoLimitUsd) return;
    setBusyId(memoTarget.id);
    try {
      await apiRequest('/api/v1/wholesale/memo-lines', {
        method: 'POST',
        body: {
          shopkeeperOrgId: memoTarget.shopkeeperOrgId,
          creditLimit: memoLimitUsd,
          isActive: true,
        },
      });
      const partnerName = memoTarget.name;
      setMemoTarget(null);
      setMemoLimitUsd('');
      await loadData();
      flash(`✓ Memo credit limit updated for ${partnerName}.`);
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Memo update failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const inventory = overview?.listings ?? [];
  const bids = overview?.bids ?? [];
  const orders = overview?.orders ?? [];
  const tradeRequests = overview?.tradeRequests ?? [];
  const partners = overview?.shopkeeperPartners ?? [];
  const pendingBidsCount = bids.filter((b) => b.status === 'PENDING').length;

  return (
    <div className="lumiere-customer-root">
      <TraderSidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        unreadCount={unreadCount}
      />

      <main className="lumiere-main-area" role="main">
        <TraderTopHeader
          onNavigateToNotifications={() => setActiveTab('notifications')}
          unreadCount={unreadCount}
        />

        <TraderHeroBanner
          onNavigateTab={setActiveTab}
          onOpenListParcel={() => setIsAddDiamondOpen(true)}
        />

        <TraderMetricCards
          onSelectTab={setActiveTab}
          totalSales={overview?.kpis.totalSales}
          pendingOrdersCount={overview?.kpis.pendingOrdersCount ?? 0}
          activeListingsCount={overview?.kpis.activeListingsCount ?? 0}
          pendingBidsCount={pendingBidsCount}
          escrowAvailable={overview?.kpis.escrowAvailable}
          escrowLocked={overview?.kpis.escrowLocked}
        />

        <TraderNav
          activeTab={activeTab}
          onTabChange={setActiveTab}
          inventoryCount={overview?.kpis.totalInventoryCount ?? 0}
          marketplaceCount={overview?.kpis.activeListingsCount ?? 0}
          ordersCount={orders.length}
          tradeRequestsCount={tradeRequests.length}
          bidsCount={pendingBidsCount}
          shopkeepersCount={partners.length}
          escrowPoolCount={orders.filter((o) => o.status === 'IN_ESCROW').length}
        />

        {alertNotice && (
          <div className="lumiere-alert-banner emerald">
            <div className="lumiere-inline-row">
              <span style={{ fontSize: '16px' }}>✦</span>
              <span>{alertNotice}</span>
            </div>
            <button
              type="button"
              className="lumiere-alert-banner-close"
              onClick={() => setAlertNotice(null)}
              aria-label="Dismiss alert"
            >
              ✕
            </button>
          </div>
        )}

        {loading && !overview ? (
          <div className="lumiere-shopkeeper-content-section">
            <div className="lumiere-section-card" style={{ textAlign: 'center', padding: '48px' }}>
              <p className="lumiere-empty-cell">Loading Tier-1 B2B Bourse terminal...</p>
            </div>
          </div>
        ) : (
          <>
            {/* OVERVIEW */}
            {activeTab === 'overview' && (
              <>
                <TraderOverviewTab
                  onSelectTab={setActiveTab}
                  monthlySales={overview?.monthlySales ?? []}
                  orders={orders}
                  inventoryBreakdown={overview?.inventoryBreakdown ?? []}
                />

                <div className="lumiere-shopkeeper-content-section">
                  <div className="lumiere-section-card">
                    <div className="lumiere-section-card-header">
                      <div>
                        <h2 className="lumiere-section-title">
                          MY WHOLESALE INVENTORY • B2B STOCK
                        </h2>
                        <p className="lumiere-section-subtitle">
                          Diamond parcels and solitaire lots strictly published to verified Shopkeeper boutiques (isolated from end Customers).
                        </p>
                      </div>
                      <button
                        type="button"
                        className="lumiere-btn-primary"
                        onClick={() => setIsAddDiamondOpen(true)}
                      >
                        + Add New Diamond / Parcel
                      </button>
                    </div>

                    <div className="lumiere-table-scroll">
                      <table className="lumiere-luxury-table">
                        <thead>
                          <tr>
                            <th>Lot / Name</th>
                            <th>Carat</th>
                            <th>Cut</th>
                            <th>Color &amp; Clarity</th>
                            <th>Certificate</th>
                            <th>Wholesale Ask</th>
                            <th>B2B Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {inventory.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="lumiere-empty-cell">
                                No wholesale lots registered yet. Click &ldquo;+ Add New Diamond / Parcel&rdquo; to publish to verified Shopkeepers.
                              </td>
                            </tr>
                          ) : (
                            inventory.map((d) => (
                              <tr key={d.id}>
                                <td>
                                  <div className="lumiere-cell-col">
                                    <strong>{d.name}</strong>
                                    <span className="lumiere-mono-ref">{d.referenceCode}</span>
                                  </div>
                                </td>
                                <td>
                                  <strong>{d.carats}</strong>
                                </td>
                                <td>{d.shape}</td>
                                <td>
                                  {d.color} / {d.clarity}
                                </td>
                                <td>
                                  <span className="lumiere-cert-pill">{d.cert}</span>
                                </td>
                                <td>
                                  <strong style={{ fontFamily: 'Cinzel, serif', fontSize: '14px' }}>
                                    {d.askingPrice}
                                  </strong>
                                </td>
                                <td>
                                  <span
                                    className={`lumiere-status-chip ${
                                      d.published ? 'approved' : 'showcase'
                                    }`}
                                  >
                                    {d.status === 'SOLD'
                                      ? '✓ Sold B2B'
                                      : d.published
                                      ? '✓ Live for Shopkeepers'
                                      : 'Vault Only'}
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* INVENTORY */}
            {activeTab === 'inventory' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">MY DIAMOND INVENTORY</h2>
                      <p className="lumiere-section-subtitle">
                        Manage your organization&apos;s wholesale stock and publish state.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="lumiere-btn-primary"
                      onClick={() => setIsAddDiamondOpen(true)}
                    >
                      + Add New Diamond to Stock
                    </button>
                  </div>

                  <div className="lumiere-table-scroll">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Lot / Name</th>
                          <th>Carats</th>
                          <th>Cut</th>
                          <th>Color &amp; Clarity</th>
                          <th>Certificate</th>
                          <th>Wholesale Price</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inventory.map((d) => (
                          <tr key={d.id}>
                            <td>
                              <div className="lumiere-cell-col">
                                <strong>{d.name}</strong>
                                <span className="lumiere-mono-ref">{d.referenceCode}</span>
                              </div>
                            </td>
                            <td>{d.carats}</td>
                            <td>{d.shape}</td>
                            <td>
                              {d.color} • {d.clarity}
                            </td>
                            <td>
                              <span className="lumiere-cert-pill">{d.cert}</span>
                            </td>
                            <td>
                              <strong style={{ fontFamily: 'Cinzel, serif', fontSize: '14px' }}>
                                {d.askingPrice}
                              </strong>
                            </td>
                            <td>
                              <span
                                className={`lumiere-status-chip ${
                                  d.published ? 'approved' : 'showcase'
                                }`}
                              >
                                {d.status}
                              </span>
                            </td>
                            <td>
                              {d.status !== 'SOLD' && (
                                <div className="lumiere-inline-row">
                                  <button
                                    type="button"
                                    disabled={busyId === d.id}
                                    onClick={() => void handleTogglePublish(d.id, d.published)}
                                    className="lumiere-btn-secondary sm"
                                  >
                                    {d.published ? 'Unpublish' : 'Publish'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === d.id}
                                    onClick={() => void handleRemoveDiamond(d.id)}
                                    className="lumiere-btn-danger sm"
                                  >
                                    Remove
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* B2B WHOLESALE PUBLISHING DESK */}
            {activeTab === 'marketplace' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        B2B WHOLESALE EXCHANGE PUBLISHING DESK
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Live wholesale lots visible exclusively to verified Shopkeeper boutiques. End customers cannot view this exchange.
                      </p>
                    </div>
                    <span className="lumiere-status-chip approved">
                      {inventory.filter((i) => i.published).length} Live B2B Lots
                    </span>
                  </div>

                  <div className="lumiere-card-grid-3">
                    {inventory
                      .filter((i) => i.published)
                      .map((item) => (
                        <div key={item.id} className="lumiere-item-tile">
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
                              <span className="lumiere-status-chip approved">Live B2B Wholesale</span>
                              <span className="lumiere-cert-pill">{item.cert}</span>
                            </div>
                            <h4 style={{ fontFamily: 'Cinzel, serif', fontSize: '15px', color: '#0B1B17', margin: '0 0 4px' }}>
                              {item.name}
                            </h4>
                            <p style={{ fontSize: '12px', color: '#4A5650', margin: 0 }}>
                              {item.carats} • {item.shape} • {item.color}/{item.clarity}
                            </p>
                          </div>
                          <div style={{ paddingTop: '12px', borderTop: '1px solid #ECE7DD', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                              <span style={{ fontSize: '10px', color: '#6B7280', textTransform: 'uppercase', display: 'block' }}>
                                Wholesale Ask
                              </span>
                              <strong style={{ fontFamily: 'Cinzel, serif', fontSize: '15px', color: '#0B1B17' }}>
                                {item.askingPrice}
                              </strong>
                            </div>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => void handleTogglePublish(item.id, true)}
                              className="lumiere-btn-secondary sm"
                            >
                              Unpublish
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            )}

            {/* B2B ORDERS */}
            {activeTab === 'orders' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">B2B WHOLESALE ORDERS</h2>
                      <p className="lumiere-section-subtitle">
                        Settlement and dispatch tracking with authorized Boutique partners.
                      </p>
                    </div>
                    <span className="lumiere-status-chip approved">{orders.length} B2B Orders</span>
                  </div>
                  <div className="lumiere-table-scroll">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Direction</th>
                          <th>Boutique Counterparty</th>
                          <th>Lot Details</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="lumiere-empty-cell">
                              No B2B wholesale orders settled yet.
                            </td>
                          </tr>
                        ) : (
                          orders.map((ord) => (
                            <tr key={ord.id}>
                              <td className="lumiere-mono-ref">{ord.orderNumber}</td>
                              <td>
                                <span
                                  className={`lumiere-status-chip ${
                                    ord.direction === 'incoming' ? 'approved' : 'showcase'
                                  }`}
                                >
                                  {ord.direction === 'incoming' ? '↓ Sale to Boutique' : '↑ Purchase'}
                                </span>
                              </td>
                              <td>
                                <strong>{ord.counterpartyName}</strong>
                              </td>
                              <td>{ord.details}</td>
                              <td>
                                <strong style={{ fontFamily: 'Cinzel, serif', fontSize: '14px' }}>
                                  {ord.amount}
                                </strong>
                              </td>
                              <td>
                                <span className="lumiere-status-chip approved">{ord.status}</span>
                              </td>
                              <td>
                                {ord.status === 'IN_ESCROW' && ord.direction === 'incoming' ? (
                                  <button
                                    type="button"
                                    disabled={busyId === ord.id}
                                    onClick={() => void handleDispatchOrder(ord.id)}
                                    className="lumiere-btn-primary sm"
                                  >
                                    Dispatch Courier
                                  </button>
                                ) : (
                                  <span style={{ fontSize: '11.5px', color: '#6B7280' }}>
                                    {ord.status === 'DISPATCHED'
                                      ? 'Awaiting Boutique Receipt'
                                      : 'Settled'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* TRADE REQUESTS + OTC CHAT */}
            {activeTab === 'trade-requests' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        WHOLESALE TRADE REQUESTS (RFQ / OTC)
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Direct wholesale requisitions submitted by verified Shopkeeper salons.
                      </p>
                    </div>
                    <span className="lumiere-status-chip approved">
                      {tradeRequests.length} Active RFQs
                    </span>
                  </div>
                  {tradeRequests.length === 0 ? (
                    <p className="lumiere-empty-cell">No open B2B trade requests at this time.</p>
                  ) : (
                    <div className="lumiere-space-y">
                      {tradeRequests.map((req) => (
                        <div key={req.id} className="lumiere-list-card">
                          <div>
                            <div className="lumiere-inline-row" style={{ marginBottom: '4px' }}>
                              <span className="lumiere-mono-ref">{req.referenceCode}</span>
                              <strong style={{ fontSize: '13px' }}>{req.fromName}</strong>
                              <span style={{ fontSize: '11px', color: '#6B7280' }}>({req.date})</span>
                            </div>
                            <p style={{ fontSize: '12.5px', color: '#4A5650', margin: 0 }}>
                              {req.specification}
                            </p>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <span style={{ fontSize: '10px', color: '#6B7280', textTransform: 'uppercase', display: 'block' }}>
                              Budget Cap
                            </span>
                            <strong style={{ fontFamily: 'Cinzel, serif', fontSize: '15px' }}>
                              {req.budget}
                            </strong>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <RoleChatInbox
                  threadType="OTC_B2B"
                  title="B2B OTC DEAL DESK • BOUTIQUE NEGOTIATION CHAT"
                  subtitle="Private two-way wholesale threads strictly with authorized Shopkeepers (syncs every 3s). End customers are completely isolated."
                  quickPartners={boutiqueChatPartners}
                />
              </div>
            )}

            {/* BIDS & NEGOTIATIONS */}
            {activeTab === 'bids' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">BIDS &amp; NEGOTIATIONS DESK</h2>
                      <p className="lumiere-section-subtitle">
                        Accept, counteroffer, or decline wholesale bids from authorized Shopkeepers.
                      </p>
                    </div>
                    <span className="lumiere-status-chip pending">
                      {pendingBidsCount} Pending Review
                    </span>
                  </div>
                  <div className="lumiere-table-scroll">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Ref / Boutique Buyer</th>
                          <th>Lot</th>
                          <th>Carats</th>
                          <th>Offered Bid</th>
                          <th>Your Ask</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bids.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="lumiere-empty-cell">
                              No wholesale bids received yet.
                            </td>
                          </tr>
                        ) : (
                          bids.map((bid) => (
                            <tr key={bid.id}>
                              <td>
                                <div className="lumiere-cell-col">
                                  <strong>{bid.buyerName}</strong>
                                  <span style={{ fontSize: '11px', color: '#6B7280' }}>
                                    {bid.buyerType}
                                  </span>
                                  <span className="lumiere-mono-ref">{bid.referenceCode}</span>
                                </div>
                              </td>
                              <td>{bid.lotName}</td>
                              <td>
                                <strong>{bid.carats}</strong>
                              </td>
                              <td>
                                <strong style={{ fontFamily: 'monospace', color: '#146C43' }}>
                                  {bid.offeredPrice}
                                </strong>
                              </td>
                              <td style={{ fontFamily: 'monospace', color: '#6B7280' }}>
                                {bid.askingPrice}
                                {bid.counterPrice && (
                                  <span style={{ display: 'block', color: '#92400E', fontWeight: 600 }}>
                                    Counter: {bid.counterPrice}
                                  </span>
                                )}
                              </td>
                              <td>
                                <span
                                  className={`lumiere-status-chip ${
                                    bid.status === 'ACCEPTED' ? 'approved' : 'pending'
                                  }`}
                                >
                                  {bid.status}
                                </span>
                              </td>
                              <td>
                                {bid.status === 'PENDING' ? (
                                  <div className="lumiere-inline-row">
                                    <button
                                      type="button"
                                      disabled={busyId === bid.id}
                                      onClick={() => void handleBidAction(bid.id, 'ACCEPT')}
                                      className="lumiere-btn-primary sm"
                                    >
                                      Accept
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyId === bid.id}
                                      onClick={() => {
                                        setCounterBidTarget(bid);
                                        setCounterBidPrice('');
                                      }}
                                      className="lumiere-btn-secondary sm"
                                    >
                                      Counter
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyId === bid.id}
                                      onClick={() => void handleBidAction(bid.id, 'REJECT')}
                                      className="lumiere-btn-danger sm"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                ) : (
                                  <span style={{ fontSize: '11.5px', color: '#6B7280' }}>
                                    Recorded
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* MY SHOPKEEPERS (MEMO CREDIT PARTNERS + OTC CHAT) */}
            {activeTab === 'shopkeepers' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        MY SHOPKEEPERS • MEMO CREDIT PARTNERS
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Authorized retail boutiques with active B2B memo facilities. Adjust limits anytime.
                      </p>
                    </div>
                    <span className="lumiere-status-chip approved">
                      {partners.length} Connected Salons
                    </span>
                  </div>
                  <div className="lumiere-table-scroll">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Boutique Partner</th>
                          <th>Location</th>
                          <th>Memo Credit Limit</th>
                          <th>Utilized</th>
                          <th>Available Credit</th>
                          <th>Tier</th>
                          <th>Manage</th>
                        </tr>
                      </thead>
                      <tbody>
                        {partners.map((sk) => (
                          <tr key={sk.id}>
                            <td>
                              <strong>{sk.name}</strong>
                            </td>
                            <td>{sk.city}</td>
                            <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#146C43' }}>
                              {sk.creditLimit}
                            </td>
                            <td style={{ fontFamily: 'monospace' }}>{sk.utilized}</td>
                            <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                              {sk.available}
                            </td>
                            <td>
                              <span className="lumiere-status-chip showcase">{sk.tier}</span>
                            </td>
                            <td>
                              <button
                                type="button"
                                disabled={busyId === sk.id}
                                onClick={() => openMemoModal(sk)}
                                className="lumiere-btn-secondary sm"
                              >
                                Update Limit
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <RoleChatInbox
                  threadType="OTC_B2B"
                  title="DIRECT B2B OTC CHANNEL WITH SHOPKEEPERS"
                  subtitle="Coordinate memo shipments, parcel previews, and direct trade pricing with connected boutiques."
                  quickPartners={boutiqueChatPartners}
                />
              </div>
            )}

            {/* NOTIFICATIONS */}
            {activeTab === 'notifications' && (
              <div className="lumiere-shopkeeper-content-section">
                <NotificationsTab onUnreadCountChange={setUnreadCount} />
              </div>
            )}

            {/* ESCROW, INSIGHTS, REPORTS, SETTINGS */}
            {(activeTab === 'escrow' ||
              activeTab === 'market-insights' ||
              activeTab === 'reports' ||
              activeTab === 'settings') && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        B2B SETTLEMENT &amp; BOURSE CREDENTIALS
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Live settlement balances isolated strictly to your trading house.
                      </p>
                    </div>
                  </div>
                  <div className="lumiere-grid-3">
                    <div className="lumiere-stat-box">
                      <span style={{ fontSize: '11px', color: '#6B7280', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                        Available Settlement
                      </span>
                      <strong style={{ fontSize: '22px', fontFamily: 'Cinzel, serif', color: '#0B1B17' }}>
                        {overview?.kpis.escrowAvailable}
                      </strong>
                    </div>
                    <div className="lumiere-stat-box">
                      <span style={{ fontSize: '11px', color: '#6B7280', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                        Locked In Escrow
                      </span>
                      <strong style={{ fontSize: '22px', fontFamily: 'Cinzel, serif', color: '#0B1B17' }}>
                        {overview?.kpis.escrowLocked}
                      </strong>
                    </div>
                    <div className="lumiere-stat-box">
                      <span style={{ fontSize: '11px', color: '#6B7280', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                        Total B2B Sales
                      </span>
                      <strong style={{ fontSize: '22px', fontFamily: 'Cinzel, serif', color: '#0B1B17' }}>
                        {overview?.kpis.totalSales}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* MODAL 1: ADD DIAMOND / PARCEL */}
      {isAddDiamondOpen && (
        <div className="lumiere-modal-overlay" onClick={() => setIsAddDiamondOpen(false)}>
          <div className="lumiere-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="lumiere-modal-header">
              <div className="lumiere-inline-row">
                <h3 className="lumiere-modal-title">ADD WHOLESALE LOT TO B2B EXCHANGE</h3>
                <span className="lumiere-status-chip approved">Tier-1 Wholesale</span>
              </div>
              <button
                type="button"
                className="lumiere-modal-close-btn"
                onClick={() => setIsAddDiamondOpen(false)}
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => void handleAddDiamond(e)}
              style={{ padding: '24px 28px', maxHeight: 'calc(85vh - 100px)', overflowY: 'auto' }}
            >
              <div className="lumiere-form-grid-2col">
                <div className="lumiere-form-field">
                  <label htmlFor="dia-name">DIAMOND / PARCEL NAME *</label>
                  <input
                    id="dia-name"
                    type="text"
                    required
                    value={newDiamondName}
                    onChange={(e) => setNewDiamondName(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="e.g. Antwerp Brilliant Solitaire"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="dia-carats">CARAT WEIGHT *</label>
                  <input
                    id="dia-carats"
                    type="text"
                    required
                    value={newCarats}
                    onChange={(e) => setNewCarats(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="e.g. 3.50"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="dia-cut">CUT / SHAPE</label>
                  <select
                    id="dia-cut"
                    value={newCut}
                    onChange={(e) => setNewCut(e.target.value)}
                    className="lumiere-form-input"
                  >
                    <option value="Round Brilliant">Round Brilliant</option>
                    <option value="Cushion">Cushion</option>
                    <option value="Emerald">Emerald</option>
                    <option value="Asscher">Asscher</option>
                    <option value="Radiant">Radiant</option>
                    <option value="Pear">Pear</option>
                    <option value="Oval">Oval</option>
                  </select>
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="dia-color">COLOR GRADE</label>
                  <select
                    id="dia-color"
                    value={newColor}
                    onChange={(e) => setNewColor(e.target.value)}
                    className="lumiere-form-input"
                  >
                    <option value="D">D</option>
                    <option value="E">E</option>
                    <option value="F">F</option>
                    <option value="Fancy Vivid Yellow">Fancy Vivid Yellow</option>
                    <option value="Fancy Pink">Fancy Pink</option>
                  </select>
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="dia-clarity">CLARITY GRADE</label>
                  <select
                    id="dia-clarity"
                    value={newClarity}
                    onChange={(e) => setNewClarity(e.target.value)}
                    className="lumiere-form-input"
                  >
                    <option value="Flawless (Type IIa)">Flawless (Type IIa)</option>
                    <option value="Internally Flawless">Internally Flawless</option>
                    <option value="VVS1">VVS1</option>
                    <option value="VVS2">VVS2</option>
                    <option value="VS1">VS1</option>
                  </select>
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="dia-cert">GIA / IGI CERT NUMBER</label>
                  <input
                    id="dia-cert"
                    type="text"
                    value={newCert}
                    onChange={(e) => setNewCert(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="e.g. GIA #918237192"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="dia-price">WHOLESALE ASKING PRICE (USD $) *</label>
                  <input
                    id="dia-price"
                    type="text"
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="e.g. 345000"
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '12px',
                  marginTop: '24px',
                }}
              >
                <button
                  type="button"
                  className="lumiere-btn-secondary"
                  onClick={() => setIsAddDiamondOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'add-diamond'}
                  className="lumiere-btn-primary"
                >
                  {busyId === 'add-diamond' ? 'Saving...' : 'Save to B2B Inventory & Publish ➔'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: COUNTEROFFER B2B BID */}
      {counterBidTarget && (
        <div className="lumiere-modal-overlay" onClick={() => setCounterBidTarget(null)}>
          <div className="lumiere-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="lumiere-modal-header">
              <h3 className="lumiere-modal-title">SEND B2B COUNTEROFFER</h3>
              <button
                type="button"
                className="lumiere-modal-close-btn"
                onClick={() => setCounterBidTarget(null)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={(e) => void handleSubmitCounter(e)} style={{ padding: '24px 28px' }}>
              <p style={{ fontSize: '12.5px', color: '#4A5650', marginBottom: '16px' }}>
                Countering bid <strong>{counterBidTarget.referenceCode}</strong> from{' '}
                <strong>{counterBidTarget.buyerName}</strong> on{' '}
                <strong>{counterBidTarget.lotName}</strong> (Offered:{' '}
                {counterBidTarget.offeredPrice}).
              </p>
              <div className="lumiere-form-field">
                <label htmlFor="counter-usd">COUNTEROFFER TOTAL PRICE (USD $) *</label>
                <input
                  id="counter-usd"
                  type="text"
                  required
                  value={counterBidPrice}
                  onChange={(e) => setCounterBidPrice(e.target.value)}
                  className="lumiere-form-input"
                  placeholder="e.g. 340000"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '20px' }}>
                <button
                  type="button"
                  className="lumiere-btn-secondary"
                  onClick={() => setCounterBidTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === counterBidTarget.id}
                  className="lumiere-btn-primary"
                >
                  {busyId === counterBidTarget.id ? 'Sending...' : 'Send Counteroffer ➔'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: UPDATE MEMO CREDIT LIMIT */}
      {memoTarget && (
        <div className="lumiere-modal-overlay" onClick={() => setMemoTarget(null)}>
          <div className="lumiere-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="lumiere-modal-header">
              <h3 className="lumiere-modal-title">UPDATE MEMO CREDIT LINE</h3>
              <button
                type="button"
                className="lumiere-modal-close-btn"
                onClick={() => setMemoTarget(null)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveMemoLimit(e)} style={{ padding: '24px 28px' }}>
              <p style={{ fontSize: '12.5px', color: '#4A5650', marginBottom: '16px' }}>
                Adjust B2B memo credit limit for <strong>{memoTarget.name}</strong> ({memoTarget.city}).
                Current limit: <strong>{memoTarget.creditLimit}</strong>.
              </p>
              <div className="lumiere-form-field">
                <label htmlFor="memo-limit-usd">NEW CREDIT LIMIT (USD $) *</label>
                <input
                  id="memo-limit-usd"
                  type="text"
                  required
                  value={memoLimitUsd}
                  onChange={(e) => setMemoLimitUsd(e.target.value)}
                  className="lumiere-form-input"
                  placeholder="e.g. 2000000"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '20px' }}>
                <button
                  type="button"
                  className="lumiere-btn-secondary"
                  onClick={() => setMemoTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === memoTarget.id}
                  className="lumiere-btn-primary"
                >
                  {busyId === memoTarget.id ? 'Saving...' : 'Save Memo Limit ➔'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
