'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { DiamondShape } from '@/types/marketplace';
import { ShopkeeperTabType } from '@/types/shopkeeper-dashboard';
import { apiRequest, ApiClientError } from '@/lib/client/api';

import ShopkeeperSidebar from '@/components/dashboard/shopkeeper/ShopkeeperSidebar';
import ShopkeeperTopHeader from '@/components/dashboard/shopkeeper/ShopkeeperTopHeader';
import ShopkeeperHeroBanner from '@/components/dashboard/shopkeeper/ShopkeeperHeroBanner';
import ShopkeeperMetricCards from '@/components/dashboard/shopkeeper/ShopkeeperMetricCards';
import ShopkeeperNav from '@/components/dashboard/shopkeeper/ShopkeeperNav';
import ShopkeeperOverviewTab from '@/components/dashboard/shopkeeper/ShopkeeperOverviewTab';
import RoleChatInbox from '@/components/dashboard/shared/RoleChatInbox';
import NotificationsTab from '@/components/dashboard/customer/NotificationsTab';

const ShopkeeperBespokeTab = dynamic(
  () => import('@/components/dashboard/shopkeeper/ShopkeeperBespokeTab'),
  { ssr: false }
);

interface ShopkeeperOverviewData {
  kpis: {
    totalSales: string;
    netSettlement: string;
    pendingOrdersCount: number;
    activeListingsCount: number;
    pendingApprovalsCount: number;
    showroomCount: number;
    buybacksCount: number;
    connectedTradersCount: number;
    clientsCount: number;
    liquidityAvailable: string;
    liquidityLocked: string;
    unreadNotifications: number;
  };
  monthlySales: Array<{
    month: string;
    amount: number;
    formatted: string;
    heightPct: number;
    isCurrent: boolean;
  }>;
  inventoryBreakdown: Array<{
    category: string;
    count: number;
  }>;
  listings: Array<{
    id: string;
    referenceCode: string;
    name: string;
    carats: string;
    shape: string;
    colorClarity: string;
    cert: string;
    price: string;
    location: string;
    status: string;
    rejectionReason?: string;
  }>;
  showroomInventory: Array<{
    id: string;
    sku: string;
    name: string;
    category: string;
    carats: string;
    cut: string;
    cost: string;
    retail: string;
    retailCents: string;
    margin: string;
    custodyStatus: string;
    sourceChannel: 'TRADER_WHOLESALE' | 'CLIENT_BUYBACK' | 'SALON_DIRECT';
    activeListingId: string | null;
    activeListingStatus: string | null;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    buyerName: string;
    itemName: string;
    carats: string;
    price: string;
    date: string;
    status: string;
  }>;
  buybacks: Array<{
    id: string;
    referenceCode: string;
    orderId: string;
    solitaireName: string;
    shape: string;
    cert: string;
    originalAcquisitionPrice: string;
    buybackPrice: string;
    status: string;
  }>;
  outgoingBids: Array<{
    id: string;
    referenceCode: string;
    lotReference: string;
    lotName: string;
    carats: string;
    traderName: string;
    offeredPrice: string;
    askingPrice: string;
    counterPrice: string | null;
    status: string;
    createdAt: string;
  }>;
  traders: Array<{
    id: string;
    traderOrgId: string;
    name: string;
    location: string;
    badge: string;
    memoLimit: string;
    memoAvailable: string;
    rating: string;
  }>;
  clients: Array<{
    userId: string;
    name: string;
    tier: string;
    ordersCount: number;
    totalAcquisitions: string;
    lastPurchase: string;
    preferredCut: string;
    status: string;
  }>;
}

interface WholesaleLot {
  id: string;
  referenceCode: string;
  name: string;
  carats: string;
  shape: string;
  color: string;
  clarity: string;
  cert: string;
  askingPrice: string;
  traderOrg: { id: string; name: string; location: string };
}

interface WholesaleOrderRow {
  id: string;
  orderNumber: string;
  counterpartyName: string;
  details: string;
  amount: string;
  status: string;
}

interface TradeRequestRow {
  id: string;
  referenceCode: string;
  targetTraderName: string;
  specification: string;
  budget: string;
  status: string;
  date: string;
}

const SHAPE_OPTIONS: DiamondShape[] = [
  'Round Brilliant',
  'Cushion',
  'Emerald',
  'Radiant',
  'Oval',
  'Pear',
  'Marquise',
  'Asscher',
];

const SOURCE_LABELS: Record<'TRADER_WHOLESALE' | 'CLIENT_BUYBACK' | 'SALON_DIRECT', string> = {
  TRADER_WHOLESALE: 'Trader Sourced (B2B)',
  CLIENT_BUYBACK: 'Client Buyback (96%)',
  SALON_DIRECT: 'Direct Salon Piece',
};

export default function ShopkeeperDashboard() {
  const [activeTab, setActiveTab] = useState<ShopkeeperTabType>('overview');
  const [overview, setOverview] = useState<ShopkeeperOverviewData | null>(null);
  const [wholesaleLots, setWholesaleLots] = useState<WholesaleLot[]>([]);
  const [wholesaleOrders, setWholesaleOrders] = useState<WholesaleOrderRow[]>([]);
  const [tradeRequests, setTradeRequests] = useState<TradeRequestRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitAlert, setSubmitAlert] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modal 1: Post brand-new Solitaire / Jewelry piece to Customer Retail Marketplace
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'SOLITAIRE' | 'RING' | 'EARRINGS' | 'BRACELET' | 'OTHER'>('SOLITAIRE');
  const [shape, setShape] = useState<DiamondShape>('Round Brilliant');
  const [carats, setCarats] = useState('');
  const [colorClarity, setColorClarity] = useState('D / Flawless (Type IIa)');
  const [cert, setCert] = useState('');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [symmetry, setSymmetry] = useState('Triple Excellent');

  // Modal 2: Promote existing Showroom / Trader-sourced stone to Customer Storefront
  const [listAssetTarget, setListAssetTarget] = useState<
    ShopkeeperOverviewData['showroomInventory'][number] | null
  >(null);
  const [listAssetPrice, setListAssetPrice] = useState('');
  const [listAssetNote, setListAssetNote] = useState('');

  // Modal 3: Place B2B Wholesale Bid
  const [bidLotTarget, setBidLotTarget] = useState<WholesaleLot | null>(null);
  const [bidAmount, setBidAmount] = useState('');
  const [bidNote, setBidNote] = useState('');

  // Modal 4: Send OTC Trade Request (RFQ) to Traders
  const [isRfqModalOpen, setIsRfqModalOpen] = useState(false);
  const [rfqSpec, setRfqSpec] = useState('');
  const [rfqBudget, setRfqBudget] = useState('');
  const [rfqTargetTraderId, setRfqTargetTraderId] = useState('');

  const flash = (msg: string) => {
    setSubmitAlert(msg);
    setTimeout(() => setSubmitAlert(null), 7000);
  };

  const loadData = useCallback(async () => {
    try {
      const [ovRes, lotsRes, woRes, rfqRes] = await Promise.all([
        apiRequest<ShopkeeperOverviewData>('/api/v1/shopkeeper/overview'),
        apiRequest<WholesaleLot[]>('/api/v1/wholesale/listings'),
        apiRequest<WholesaleOrderRow[]>('/api/v1/wholesale/orders'),
        apiRequest<TradeRequestRow[]>('/api/v1/wholesale/trade-requests'),
      ]);
      setOverview(ovRes.data);
      setUnreadCount(ovRes.data.kpis.unreadNotifications ?? 0);
      setWholesaleLots(lotsRes.data);
      setWholesaleOrders(woRes.data);
      setTradeRequests(rfqRes.data);
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Unable to load boutique dashboard.'}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Deduplicated B2B Trader partners for OTC Chat & targeted RFQ
  const traderPartners = useMemo(() => {
    const map = new Map<string, { id: string; name: string; role: 'TRADER' }>();
    for (const t of overview?.traders ?? []) {
      map.set(t.traderOrgId, { id: t.traderOrgId, name: t.name, role: 'TRADER' });
    }
    for (const lot of wholesaleLots) {
      if (lot.traderOrg?.id) {
        map.set(lot.traderOrg.id, { id: lot.traderOrg.id, name: lot.traderOrg.name, role: 'TRADER' });
      }
    }
    return Array.from(map.values());
  }, [overview?.traders, wholesaleLots]);

  const handleSubmitNewProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !carats || !price || !cert) return;
    setBusyId('submit-listing');
    try {
      await apiRequest('/api/v1/shopkeeper/listings', {
        method: 'POST',
        body: {
          name,
          category,
          shape,
          carats,
          colorClarity,
          cert,
          askingPrice: price,
          symmetry,
          description: description || undefined,
        },
      });
      setIsAddModalOpen(false);
      setName('');
      setCategory('SOLITAIRE');
      setCarats('');
      setPrice('');
      setCert('');
      setDescription('');
      await loadData();
      flash(`⏳ "${name}" submitted to Master Admin Curation Desk for GIA verification.`);
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Listing submission failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const openListExistingAssetModal = (
    item: ShopkeeperOverviewData['showroomInventory'][number]
  ) => {
    const suggested = Math.round(Number(item.retailCents) / 100);
    setListAssetTarget(item);
    setListAssetPrice(suggested > 0 ? String(suggested) : '');
    setListAssetNote('');
  };

  const handleListExistingAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listAssetTarget || !listAssetPrice) return;
    setBusyId(listAssetTarget.id);
    try {
      await apiRequest('/api/v1/shopkeeper/listings', {
        method: 'POST',
        body: {
          assetId: listAssetTarget.id,
          askingPrice: listAssetPrice,
          description: listAssetNote || undefined,
        },
      });
      const assetName = listAssetTarget.name;
      setListAssetTarget(null);
      setListAssetPrice('');
      setListAssetNote('');
      await loadData();
      flash(`⏳ "${assetName}" promoted to Customer Inventory & sent to Admin Curation Queue.`);
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Could not list showroom stone'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceTracking = async (
    orderId: string,
    nextStage: 'VAULT_VERIFICATION' | 'SHIPPED_ARMORED' | 'OUT_FOR_DELIVERY'
  ) => {
    setBusyId(orderId);
    try {
      await apiRequest(`/api/v1/shopkeeper/orders/${orderId}/tracking`, {
        method: 'PATCH',
        body: { stage: nextStage },
      });
      await loadData();
      flash(`✓ Order tracking advanced to ${nextStage}.`);
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Tracking update failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const openBidModal = (lot: WholesaleLot) => {
    setBidLotTarget(lot);
    setBidAmount(lot.askingPrice.replace(/[^0-9]/g, ''));
    setBidNote('');
  };

  const handlePlaceWholesaleBid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bidLotTarget || !bidAmount) return;
    setBusyId(bidLotTarget.id);
    try {
      await apiRequest(`/api/v1/wholesale/listings/${bidLotTarget.id}/bids`, {
        method: 'POST',
        body: {
          offeredPrice: bidAmount,
          note: bidNote || undefined,
        },
      });
      const refCode = bidLotTarget.referenceCode;
      const traderName = bidLotTarget.traderOrg.name;
      setBidLotTarget(null);
      setBidAmount('');
      setBidNote('');
      await loadData();
      flash(`✓ Wholesale bid submitted to ${traderName} for ${refCode}.`);
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Bid failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleBidAction = async (bidId: string, action: 'ACCEPT_COUNTER' | 'WITHDRAW') => {
    setBusyId(bidId);
    try {
      await apiRequest(`/api/v1/wholesale/bids/${bidId}`, {
        method: 'PATCH',
        body: { action },
      });
      await loadData();
      flash(
        action === 'ACCEPT_COUNTER'
          ? '✓ Counteroffer accepted — B2B wholesale order locked in escrow.'
          : '✓ Wholesale bid withdrawn.'
      );
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Bid update failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitRfq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rfqSpec.trim() || !rfqBudget) return;
    setBusyId('rfq-submit');
    try {
      await apiRequest('/api/v1/wholesale/trade-requests', {
        method: 'POST',
        body: {
          specification: rfqSpec.trim(),
          budgetCap: rfqBudget,
          targetTraderOrgId: rfqTargetTraderId || undefined,
        },
      });
      setIsRfqModalOpen(false);
      setRfqSpec('');
      setRfqBudget('');
      setRfqTargetTraderId('');
      await loadData();
      flash('✓ OTC Trade Request (RFQ) dispatched to Tier-1 Bourse Traders.');
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'RFQ submission failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmWholesaleReceipt = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await apiRequest(`/api/v1/wholesale/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status: 'FULFILLED' },
      });
      await loadData();
      flash(
        '✓ Wholesale receipt confirmed! Diamond moved into your Trader Inventory vault — ready to promote to Customer Storefront.'
      );
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Confirmation failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const listings = overview?.listings ?? [];
  const showroom = overview?.showroomInventory ?? [];
  const traderSourcedStock = showroom.filter((s) => s.sourceChannel === 'TRADER_WHOLESALE');
  const retailShowroomStock = showroom.filter((s) => s.sourceChannel !== 'TRADER_WHOLESALE');
  const orders = overview?.orders ?? [];
  const buybacks = overview?.buybacks ?? [];
  const outgoingBids = overview?.outgoingBids ?? [];
  const traders = overview?.traders ?? [];
  const clients = overview?.clients ?? [];

  return (
    <div className="lumiere-customer-root">
      <ShopkeeperSidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        unreadCount={unreadCount}
      />

      <main className="lumiere-main-area" role="main">
        <ShopkeeperTopHeader
          onNavigateToNotifications={() => setActiveTab('notifications')}
          unreadCount={unreadCount}
        />

        <ShopkeeperHeroBanner
          onNavigateTab={setActiveTab}
          onOpenSubmitListing={() => setIsAddModalOpen(true)}
        />

        <ShopkeeperMetricCards
          onSelectTab={setActiveTab}
          totalSales={overview?.kpis.totalSales}
          netSettlement={overview?.kpis.netSettlement}
          pendingOrdersCount={overview?.kpis.pendingOrdersCount ?? 0}
          activeListingsCount={overview?.kpis.activeListingsCount ?? 0}
          pendingApprovalsCount={overview?.kpis.pendingApprovalsCount ?? 0}
          liquidityAvailable={overview?.kpis.liquidityAvailable}
        />

        <ShopkeeperNav
          activeTab={activeTab}
          onTabChange={setActiveTab}
          customerInventoryCount={listings.length}
          traderInventoryCount={traderSourcedStock.length + wholesaleLots.length}
          ordersCount={orders.length}
          resaleCount={buybacks.length}
          tradersCount={traders.length}
          customersCount={clients.length}
        />

        {submitAlert && (
          <div className="lumiere-alert-banner amber">
            <span>{submitAlert}</span>
            <button
              type="button"
              className="lumiere-alert-banner-close"
              onClick={() => setSubmitAlert(null)}
              aria-label="Dismiss alert"
            >
              ✕
            </button>
          </div>
        )}

        {loading && !overview ? (
          <div className="lumiere-shopkeeper-content-section">
            <div className="lumiere-section-card" style={{ textAlign: 'center', padding: '48px' }}>
              <p className="lumiere-empty-cell">
                Loading your salon&apos;s tenant-isolated dashboard...
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* OVERVIEW */}
            {activeTab === 'bespoke-requests' && (
              <ShopkeeperBespokeTab onOpenCustomerChat={() => setActiveTab('customers')} />
            )}

            {activeTab === 'overview' && (
              <>
                <ShopkeeperOverviewTab
                  onSelectTab={setActiveTab}
                  monthlySales={overview?.monthlySales ?? []}
                  inventoryBreakdown={overview?.inventoryBreakdown ?? []}
                  recentOrders={orders}
                />

                <div className="lumiere-shopkeeper-content-section">
                  {/* Customer Inventory Quick Tracker */}
                  <div className="lumiere-section-card">
                    <div className="lumiere-section-card-header">
                      <div>
                        <h2 className="lumiere-section-title">
                          CUSTOMER INVENTORY • ADMIN APPROVAL TRACKER
                        </h2>
                        <p className="lumiere-section-subtitle">
                          Items uploaded for Customers. Once Master Admin approves a submission, it appears live in the Customer Retail Marketplace and your Boutique Store Collection.
                        </p>
                      </div>
                      <div className="lumiere-inline-row">
                        <button
                          type="button"
                          className="lumiere-btn-secondary"
                          onClick={() => setActiveTab('trader-inventory')}
                        >
                          Trader Inventory ({traderSourcedStock.length + wholesaleLots.length}) ➔
                        </button>
                        <button
                          type="button"
                          className="lumiere-btn-primary"
                          onClick={() => setIsAddModalOpen(true)}
                        >
                          + Add Item for Customers
                        </button>
                      </div>
                    </div>

                    <div className="lumiere-table-scroll">
                      <table className="lumiere-luxury-table">
                        <thead>
                          <tr>
                            <th>Ref</th>
                            <th>Jewelry / Solitaire</th>
                            <th>Shape</th>
                            <th>Color &amp; Clarity</th>
                            <th>Cert</th>
                            <th>Customer Ask</th>
                            <th>Admin Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {listings.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="lumiere-empty-cell">
                                No customer storefront listings submitted yet. Click &ldquo;+ Add Item for Customers&rdquo; to publish a piece.
                              </td>
                            </tr>
                          ) : (
                            listings.map((item) => (
                              <tr key={item.id}>
                                <td className="lumiere-mono-ref">{item.referenceCode}</td>
                                <td>
                                  <div className="lumiere-cell-col">
                                    <strong>{item.name}</strong>
                                    <span style={{ fontSize: '11px', color: '#6B7280' }}>
                                      {item.carats} • {item.location}
                                    </span>
                                  </div>
                                </td>
                                <td>{item.shape}</td>
                                <td>{item.colorClarity}</td>
                                <td>
                                  <span className="lumiere-cert-pill">{item.cert}</span>
                                </td>
                                <td>
                                  <strong>{item.price}</strong>
                                </td>
                                <td>
                                  <span
                                    className={`lumiere-status-chip ${
                                      item.status === 'APPROVED' || item.status === 'SOLD'
                                        ? 'approved'
                                        : 'pending'
                                    }`}
                                  >
                                    {item.status}
                                    {item.rejectionReason ? `: ${item.rejectionReason}` : ''}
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

            {/* TAB 1: CUSTOMER INVENTORY (RETAIL STOREFRONT FOR CUSTOMERS) */}
            {activeTab === 'inventory' && (
              <div className="lumiere-shopkeeper-content-section">
                {/* 1A. Customer Storefront Listings & Admin Approval Status */}
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        CUSTOMER INVENTORY • LIVE STOREFRONT &amp; ADMIN APPROVALS
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Dedicated retail inventory published to Customers (strictly hides your private wholesale cost &amp; Trader origin).
                      </p>
                    </div>
                    <button
                      type="button"
                      className="lumiere-btn-primary"
                      onClick={() => setIsAddModalOpen(true)}
                    >
                      + Add New Item for Customers
                    </button>
                  </div>

                  <div className="lumiere-table-scroll">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Ref</th>
                          <th>Jewelry / Solitaire</th>
                          <th>Shape</th>
                          <th>Color &amp; Clarity</th>
                          <th>Cert</th>
                          <th>Retail Price</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {listings.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="lumiere-empty-cell">
                              No customer listings yet. Add a new piece or promote a stone from your showroom below.
                            </td>
                          </tr>
                        ) : (
                          listings.map((item) => (
                            <tr key={item.id}>
                              <td className="lumiere-mono-ref">{item.referenceCode}</td>
                              <td>
                                <div className="lumiere-cell-col">
                                  <strong>{item.name}</strong>
                                  <span style={{ fontSize: '11px', color: '#6B7280' }}>
                                    {item.carats} • {item.location}
                                  </span>
                                </div>
                              </td>
                              <td>{item.shape}</td>
                              <td>{item.colorClarity}</td>
                              <td>
                                <span className="lumiere-cert-pill">{item.cert}</span>
                              </td>
                              <td>
                                <strong>{item.price}</strong>
                              </td>
                              <td>
                                <span
                                  className={`lumiere-status-chip ${
                                    item.status === 'APPROVED' || item.status === 'SOLD'
                                      ? 'approved'
                                      : 'pending'
                                  }`}
                                >
                                  {item.status}
                                  {item.rejectionReason ? `: ${item.rejectionReason}` : ''}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 1B. Direct Salon & Buyback Showroom Stock ready for Customer Storefront */}
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        SHOWROOM STOCK READY FOR CUSTOMERS ({retailShowroomStock.length})
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Direct boutique pieces and 96% client buybacks held in your private showroom. Promote any unlisted piece to your Customer Storefront.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="lumiere-btn-secondary"
                      onClick={() => setActiveTab('trader-inventory')}
                    >
                      View Trader-Sourced Stock ({traderSourcedStock.length}) ➔
                    </button>
                  </div>

                  <div className="lumiere-table-scroll">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>SKU / Piece</th>
                          <th>Source</th>
                          <th>Spec</th>
                          <th>Private Cost</th>
                          <th>Target Retail</th>
                          <th>Margin</th>
                          <th>Customer Storefront Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {retailShowroomStock.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="lumiere-empty-cell">
                              No direct salon or buyback stock held right now.
                            </td>
                          </tr>
                        ) : (
                          retailShowroomStock.map((item) => (
                            <tr key={item.id}>
                              <td>
                                <div className="lumiere-cell-col">
                                  <strong>{item.name}</strong>
                                  <span className="lumiere-mono-ref">{item.sku}</span>
                                </div>
                              </td>
                              <td>
                                <span className="lumiere-status-chip showcase">
                                  {SOURCE_LABELS[item.sourceChannel]}
                                </span>
                              </td>
                              <td>
                                {item.cut} ({item.carats})
                              </td>
                              <td>{item.cost}</td>
                              <td>
                                <strong>{item.retail}</strong>
                              </td>
                              <td>
                                <span className="lumiere-status-chip showcase">{item.margin}</span>
                              </td>
                              <td>
                                {item.activeListingStatus ? (
                                  <span
                                    className={`lumiere-status-chip ${
                                      item.activeListingStatus === 'APPROVED'
                                        ? 'approved'
                                        : 'pending'
                                    }`}
                                  >
                                    {item.activeListingStatus}
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyId === item.id}
                                    onClick={() => openListExistingAssetModal(item)}
                                    className="lumiere-btn-primary sm"
                                  >
                                    Submit to Customers ➔
                                  </button>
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

            {/* TAB 2: TRADER INVENTORY (WHOLESALE B2B STOCK SOURCED FROM & LISTED BY TRADERS) */}
            {activeTab === 'trader-inventory' && (
              <div className="lumiere-shopkeeper-content-section">
                {/* 2A. Acquired Wholesale Stock from Traders */}
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        TRADER INVENTORY • WHOLESALE B2B STOCK IN VAULT ({traderSourcedStock.length})
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Diamonds acquired wholesale from Tier-1 Bourse Traders. Private cost basis &amp; margins remain completely hidden from Customers even after promotion.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="lumiere-btn-secondary"
                      onClick={() => setIsRfqModalOpen(true)}
                    >
                      + Send OTC Trade Request (RFQ)
                    </button>
                  </div>

                  <div className="lumiere-table-scroll">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>SKU / Diamond</th>
                          <th>Spec</th>
                          <th>Wholesale Cost (Private)</th>
                          <th>Suggested Retail</th>
                          <th>Est. Margin</th>
                          <th>Promote to Customer Inventory</th>
                        </tr>
                      </thead>
                      <tbody>
                        {traderSourcedStock.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="lumiere-empty-cell">
                              No fulfilled Trader-sourced diamonds in your vault yet. Place a bid on a Trader lot below and confirm receipt to move it here.
                            </td>
                          </tr>
                        ) : (
                          traderSourcedStock.map((item) => (
                            <tr key={item.id}>
                              <td>
                                <div className="lumiere-cell-col">
                                  <strong>{item.name}</strong>
                                  <span className="lumiere-mono-ref">{item.sku}</span>
                                </div>
                              </td>
                              <td>
                                {item.cut} ({item.carats})
                              </td>
                              <td>
                                <strong>{item.cost}</strong>
                              </td>
                              <td>{item.retail}</td>
                              <td>
                                <span className="lumiere-status-chip showcase">{item.margin}</span>
                              </td>
                              <td>
                                {item.activeListingStatus ? (
                                  <span
                                    className={`lumiere-status-chip ${
                                      item.activeListingStatus === 'APPROVED'
                                        ? 'approved'
                                        : 'pending'
                                    }`}
                                  >
                                    In Customer Queue: {item.activeListingStatus}
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyId === item.id}
                                    onClick={() => openListExistingAssetModal(item)}
                                    className="lumiere-btn-primary sm"
                                  >
                                    Promote to Customer Inventory ➔
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 2B. Incoming Wholesale Shipments from Traders */}
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        INCOMING TRADER SHIPMENTS &amp; B2B ACQUISITIONS ({wholesaleOrders.length})
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Confirm physical receipt of wholesale orders from Traders to transfer them into your Trader Inventory vault above.
                      </p>
                    </div>
                  </div>
                  <div className="lumiere-table-scroll">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Trader Supplier</th>
                          <th>Details</th>
                          <th>Wholesale Cost</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {wholesaleOrders.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="lumiere-empty-cell">
                              No B2B wholesale orders placed yet.
                            </td>
                          </tr>
                        ) : (
                          wholesaleOrders.map((wo) => (
                            <tr key={wo.id}>
                              <td className="lumiere-mono-ref">{wo.orderNumber}</td>
                              <td>{wo.counterpartyName}</td>
                              <td>{wo.details}</td>
                              <td>
                                <strong>{wo.amount}</strong>
                              </td>
                              <td>
                                <span className="lumiere-status-chip approved">{wo.status}</span>
                              </td>
                              <td>
                                {wo.status === 'DISPATCHED' || wo.status === 'IN_ESCROW' ? (
                                  <button
                                    type="button"
                                    disabled={busyId === wo.id}
                                    onClick={() => void handleConfirmWholesaleReceipt(wo.id)}
                                    className="lumiere-btn-primary sm"
                                  >
                                    Confirm Receipt
                                  </button>
                                ) : (
                                  <span style={{ fontSize: '11.5px', color: '#6B7280' }}>
                                    Received in Vault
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

                {/* 2C. Live Tier-1 Bourse Lots Published by Traders */}
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        LIVE TRADER EXCHANGE LOTS • SOURCE NEW WHOLESALE STOCK
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Private B2B diamond lots published by verified Trading Houses. End customers never see wholesale listings or cost basis.
                      </p>
                    </div>
                    <span className="lumiere-status-chip approved">
                      {wholesaleLots.length} Live B2B Lots
                    </span>
                  </div>
                  <div className="lumiere-table-scroll">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Lot Ref</th>
                          <th>Diamond / Parcel</th>
                          <th>Spec</th>
                          <th>Trading House</th>
                          <th>Wholesale Ask</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {wholesaleLots.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="lumiere-empty-cell">
                              No published wholesale lots available right now.
                            </td>
                          </tr>
                        ) : (
                          wholesaleLots.map((lot) => (
                            <tr key={lot.id}>
                              <td className="lumiere-mono-ref">{lot.referenceCode}</td>
                              <td>
                                <strong>{lot.name}</strong> ({lot.carats})
                              </td>
                              <td>
                                {lot.shape} • {lot.color}/{lot.clarity} • {lot.cert}
                              </td>
                              <td>{lot.traderOrg.name}</td>
                              <td>
                                <strong>{lot.askingPrice}</strong>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  disabled={busyId === lot.id}
                                  onClick={() => openBidModal(lot)}
                                  className="lumiere-btn-primary sm"
                                >
                                  Place B2B Bid
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 2D. Outgoing B2B Bids & Counteroffers */}
                {outgoingBids.length > 0 && (
                  <div className="lumiere-section-card">
                    <div className="lumiere-section-card-header">
                      <div>
                        <h2 className="lumiere-section-title">
                          MY OUTGOING B2B BIDS &amp; COUNTEROFFERS
                        </h2>
                        <p className="lumiere-section-subtitle">
                          Track bids submitted to Trading Houses. Accept counteroffers to lock escrow instantly.
                        </p>
                      </div>
                      <span className="lumiere-status-chip showcase">
                        {outgoingBids.length} Bids
                      </span>
                    </div>
                    <div className="lumiere-table-scroll">
                      <table className="lumiere-luxury-table">
                        <thead>
                          <tr>
                            <th>Bid Ref</th>
                            <th>Lot</th>
                            <th>Trading House</th>
                            <th>Your Offer</th>
                            <th>Counteroffer</th>
                            <th>Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {outgoingBids.map((b) => (
                            <tr key={b.id}>
                              <td className="lumiere-mono-ref">{b.referenceCode}</td>
                              <td>
                                <strong>{b.lotName}</strong> ({b.lotReference})
                              </td>
                              <td>{b.traderName}</td>
                              <td>{b.offeredPrice}</td>
                              <td>
                                <strong>{b.counterPrice ?? '—'}</strong>
                              </td>
                              <td>
                                <span
                                  className={`lumiere-status-chip ${
                                    b.status === 'ACCEPTED' ? 'approved' : 'pending'
                                  }`}
                                >
                                  {b.status}
                                </span>
                              </td>
                              <td>
                                <div className="lumiere-inline-row">
                                  {b.status === 'COUNTERED' && (
                                    <button
                                      type="button"
                                      disabled={busyId === b.id}
                                      onClick={() => void handleBidAction(b.id, 'ACCEPT_COUNTER')}
                                      className="lumiere-btn-primary sm"
                                    >
                                      Accept Counter
                                    </button>
                                  )}
                                  {(b.status === 'PENDING' || b.status === 'COUNTERED') && (
                                    <button
                                      type="button"
                                      disabled={busyId === b.id}
                                      onClick={() => void handleBidAction(b.id, 'WITHDRAW')}
                                      className="lumiere-btn-secondary sm"
                                    >
                                      Withdraw
                                    </button>
                                  )}
                                  {b.status !== 'PENDING' && b.status !== 'COUNTERED' && (
                                    <span style={{ fontSize: '11.5px', color: '#6B7280' }}>
                                      Closed
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* CLIENT BUYBACKS */}
            {activeTab === 'resale' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        CLIENT BUYBACKS &amp; REPURCHASED INVENTORY
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Guaranteed 96% buybacks executed exclusively for solitaires originated by your salon. Repurchased stones return automatically to your Customer Inventory showroom.
                      </p>
                    </div>
                    <span className="lumiere-status-chip approved">
                      {buybacks.length} Repurchases
                    </span>
                  </div>
                  {buybacks.length === 0 ? (
                    <p className="lumiere-empty-cell">
                      No client buybacks recorded for your salon yet.
                    </p>
                  ) : (
                    <div className="lumiere-table-scroll">
                      <table className="lumiere-luxury-table">
                        <thead>
                          <tr>
                            <th>Ref</th>
                            <th>Solitaire</th>
                            <th>Cert</th>
                            <th>Original Price</th>
                            <th>96% Payout</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {buybacks.map((bb) => (
                            <tr key={bb.id}>
                              <td className="lumiere-mono-ref">{bb.referenceCode}</td>
                              <td>
                                <strong>{bb.solitaireName}</strong> ({bb.orderId})
                              </td>
                              <td>
                                <span className="lumiere-cert-pill">{bb.cert}</span>
                              </td>
                              <td>{bb.originalAcquisitionPrice}</td>
                              <td>
                                <strong>{bb.buybackPrice}</strong>
                              </td>
                              <td>
                                <span className="lumiere-status-chip approved">{bb.status}</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* B2C ORDERS */}
            {activeTab === 'orders' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        SALON B2C ORDERS &amp; TRANSIT DISPATCH
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Orders placed by collectors with your salon. Advance transit milestones prior to Admin Vault Handover.
                      </p>
                    </div>
                    <span className="lumiere-status-chip approved">
                      {orders.length} Salon Orders
                    </span>
                  </div>
                  <div className="lumiere-table-scroll">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Client</th>
                          <th>Solitaire</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Dispatch Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="lumiere-empty-cell">
                              No B2C retail orders placed with your salon yet.
                            </td>
                          </tr>
                        ) : (
                          orders.map((ord) => (
                            <tr key={ord.id}>
                              <td className="lumiere-mono-ref">{ord.orderNumber}</td>
                              <td>{ord.buyerName}</td>
                              <td>
                                {ord.itemName} ({ord.carats})
                              </td>
                              <td>
                                <strong>{ord.price}</strong>
                              </td>
                              <td>
                                <span className="lumiere-status-chip approved">{ord.status}</span>
                              </td>
                              <td>
                                {ord.status === 'ORDER_PLACED' && (
                                  <button
                                    type="button"
                                    disabled={busyId === ord.id}
                                    onClick={() =>
                                      void handleAdvanceTracking(ord.id, 'VAULT_VERIFICATION')
                                    }
                                    className="lumiere-btn-primary sm"
                                  >
                                    Verify GIA
                                  </button>
                                )}
                                {ord.status === 'VAULT_VERIFICATION' && (
                                  <button
                                    type="button"
                                    disabled={busyId === ord.id}
                                    onClick={() =>
                                      void handleAdvanceTracking(ord.id, 'SHIPPED_ARMORED')
                                    }
                                    className="lumiere-btn-primary sm"
                                  >
                                    Dispatch Armored
                                  </button>
                                )}
                                {ord.status === 'SHIPPED_ARMORED' && (
                                  <button
                                    type="button"
                                    disabled={busyId === ord.id}
                                    onClick={() =>
                                      void handleAdvanceTracking(ord.id, 'OUT_FOR_DELIVERY')
                                    }
                                    className="lumiere-btn-primary sm"
                                  >
                                    Mark Out for Delivery
                                  </button>
                                )}
                                {(ord.status === 'OUT_FOR_DELIVERY' ||
                                  ord.status === 'DELIVERED_CUSTODY' ||
                                  ord.status === 'CANCELLED') && (
                                  <span style={{ fontSize: '11.5px', color: '#6B7280' }}>
                                    {ord.status === 'OUT_FOR_DELIVERY'
                                      ? 'Awaiting Admin Vault Handover'
                                      : 'Complete'}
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

            {/* MY TRADERS & OTC RELATIONS */}
            {activeTab === 'traders' && (
              <div className="lumiere-shopkeeper-content-section">
                {/* Active Memo Credit Lines */}
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        CONNECTED BOURSE TRADERS &amp; MEMO CREDIT LINES
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Approved wholesale credit facilities extended to your boutique. Browse live lots inside Trader Inventory.
                      </p>
                    </div>
                    <div className="lumiere-inline-row">
                      <button
                        type="button"
                        className="lumiere-btn-secondary"
                        onClick={() => setActiveTab('trader-inventory')}
                      >
                        Browse Trader Inventory ➔
                      </button>
                      <button
                        type="button"
                        className="lumiere-btn-primary"
                        onClick={() => setIsRfqModalOpen(true)}
                      >
                        + Send OTC Trade Request (RFQ)
                      </button>
                    </div>
                  </div>
                  <div className="lumiere-card-grid-3">
                    {traders.map((t) => (
                      <div key={t.id} className="lumiere-item-tile">
                        <div>
                          <h4 style={{ fontFamily: 'Cinzel, serif', fontSize: '14px', margin: '0 0 4px', color: '#0B1B17' }}>
                            {t.name}
                          </h4>
                          <p style={{ fontSize: '11.5px', color: '#6B7280', margin: 0 }}>
                            {t.location} • {t.badge}
                          </p>
                        </div>
                        <div style={{ paddingTop: '10px', borderTop: '1px solid #ECE7DD', display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                          <span style={{ fontWeight: 600, color: '#146C43' }}>Limit: {t.memoLimit}</span>
                          <span>Avail: {t.memoAvailable}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Outgoing OTC Trade Requests (RFQs) */}
                {tradeRequests.length > 0 && (
                  <div className="lumiere-section-card">
                    <div className="lumiere-section-card-header">
                      <div>
                        <h2 className="lumiere-section-title">MY OTC TRADE REQUESTS (RFQs)</h2>
                        <p className="lumiere-section-subtitle">
                          Custom sourcing requests broadcast to Trading Houses on the Tier-1 Bourse.
                        </p>
                      </div>
                    </div>
                    <div className="lumiere-table-scroll">
                      <table className="lumiere-luxury-table">
                        <thead>
                          <tr>
                            <th>Ref</th>
                            <th>Target House</th>
                            <th>Specification</th>
                            <th>Budget Cap</th>
                            <th>Status</th>
                            <th>Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tradeRequests.map((req) => (
                            <tr key={req.id}>
                              <td className="lumiere-mono-ref">{req.referenceCode}</td>
                              <td>{req.targetTraderName}</td>
                              <td>{req.specification}</td>
                              <td>
                                <strong>{req.budget}</strong>
                              </td>
                              <td>
                                <span className="lumiere-status-chip approved">{req.status}</span>
                              </td>
                              <td>{req.date}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* B2B OTC Messaging with Traders */}
                <RoleChatInbox
                  threadType="OTC_B2B"
                  title="B2B OTC DEAL DESK • LIVE TRADER MESSAGING"
                  subtitle="Strictly private B2B negotiations between your boutique and Trading Houses. End customers can never see these threads."
                  quickPartners={traderPartners}
                />
              </div>
            )}

            {/* MY CLIENTS & B2C CONCIERGE INBOX */}
            {activeTab === 'customers' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        PRIVATE CLIENT DOSSIERS (THIS SALON ONLY)
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Totals reflect only acquisitions made at your boutique — rival salon activity is strictly isolated.
                      </p>
                    </div>
                    <span className="lumiere-status-chip approved">
                      {clients.length} Active Clients
                    </span>
                  </div>
                  <div className="lumiere-table-scroll">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Client Name</th>
                          <th>Tier</th>
                          <th>Salon Spend</th>
                          <th>Orders</th>
                          <th>Last Purchase</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clients.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="lumiere-empty-cell">
                              No clients have acquired stones from your salon yet.
                            </td>
                          </tr>
                        ) : (
                          clients.map((c) => (
                            <tr key={c.userId}>
                              <td>
                                <strong>{c.name}</strong>
                              </td>
                              <td>{c.tier}</td>
                              <td>
                                <strong>{c.totalAcquisitions}</strong>
                              </td>
                              <td>{c.ordersCount}</td>
                              <td>{c.lastPurchase}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Live B2C Concierge Chat Inbox */}
                <RoleChatInbox
                  threadType="CONCIERGE_B2C"
                  title="PRIVATE CLIENT CONCIERGE INBOX (LIVE B2C)"
                  subtitle="Live two-way messaging with collectors contacting your boutique (syncs every 3s). Traders can never access B2C concierge threads."
                />
              </div>
            )}

            {/* NOTIFICATIONS */}
            {activeTab === 'notifications' && (
              <div className="lumiere-shopkeeper-content-section">
                <NotificationsTab onUnreadCountChange={setUnreadCount} />
              </div>
            )}

            {/* COMMISSIONS / REPORTS / SETTINGS */}
            {(activeTab === 'commissions' ||
              activeTab === 'reports' ||
              activeTab === 'settings') && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        BOUTIQUE ESCROW LIQUIDITY &amp; SETTLEMENTS
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Authoritative balances backing instant 96% client buybacks and B2B wholesale settlements.
                      </p>
                    </div>
                  </div>
                  <div className="lumiere-grid-3">
                    <div className="lumiere-stat-box">
                      <span style={{ fontSize: '11px', color: '#6B7280', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                        Gross Salon Sales
                      </span>
                      <strong style={{ fontSize: '22px', fontFamily: 'Cinzel, serif', color: '#0B1B17' }}>
                        {overview?.kpis.totalSales}
                      </strong>
                    </div>
                    <div className="lumiere-stat-box">
                      <span style={{ fontSize: '11px', color: '#6B7280', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                        Available Buyback Liquidity
                      </span>
                      <strong style={{ fontSize: '22px', fontFamily: 'Cinzel, serif', color: '#0B1B17' }}>
                        {overview?.kpis.liquidityAvailable}
                      </strong>
                    </div>
                    <div className="lumiere-stat-box">
                      <span style={{ fontSize: '11px', color: '#6B7280', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>
                        Locked In B2B Escrow
                      </span>
                      <strong style={{ fontSize: '22px', fontFamily: 'Cinzel, serif', color: '#0B1B17' }}>
                        {overview?.kpis.liquidityLocked}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* MODAL 1: POST NEW SOLITAIRE / JEWELRY TO CUSTOMER INVENTORY */}
      {isAddModalOpen && (
        <div className="lumiere-modal-overlay" onClick={() => setIsAddModalOpen(false)}>
          <div className="lumiere-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="lumiere-modal-header">
              <div className="lumiere-inline-row">
                <h3 className="lumiere-modal-title">POST ITEM TO CUSTOMER INVENTORY</h3>
                <span className="lumiere-status-chip pending">Requires Admin Approval</span>
              </div>
              <button
                type="button"
                className="lumiere-modal-close-btn"
                onClick={() => setIsAddModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmitNewProduct(e)}
              className="lumiere-modal-form-compact"
              style={{ padding: '16px 24px 18px' }}
            >
              <div className="lumiere-form-grid-2col">
                <div className="lumiere-form-field">
                  <label htmlFor="stone-name">JEWELRY / SOLITAIRE NAME *</label>
                  <input
                    id="stone-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="e.g. The Royal Antwerp Solitaire"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="stone-category">JEWELRY CATEGORY *</label>
                  <select
                    id="stone-category"
                    value={category}
                    onChange={(e) =>
                      setCategory(
                        e.target.value as 'SOLITAIRE' | 'RING' | 'EARRINGS' | 'BRACELET' | 'OTHER'
                      )
                    }
                    className="lumiere-form-input"
                  >
                    <option value="SOLITAIRE">Solitaire Diamond</option>
                    <option value="RING">Diamond Ring</option>
                    <option value="EARRINGS">Diamond Earrings</option>
                    <option value="BRACELET">Tennis Bracelet</option>
                    <option value="OTHER">High Jewelry / Other</option>
                  </select>
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="stone-shape">DIAMOND SHAPE / CUT *</label>
                  <select
                    id="stone-shape"
                    value={shape}
                    onChange={(e) => setShape(e.target.value as DiamondShape)}
                    className="lumiere-form-input"
                  >
                    {SHAPE_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="stone-carats">CARAT WEIGHT *</label>
                  <input
                    id="stone-carats"
                    type="text"
                    required
                    value={carats}
                    onChange={(e) => setCarats(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="e.g. 3.50"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="stone-color">COLOR &amp; CLARITY *</label>
                  <input
                    id="stone-color"
                    type="text"
                    required
                    value={colorClarity}
                    onChange={(e) => setColorClarity(e.target.value)}
                    className="lumiere-form-input"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="stone-cert">GIA / IGI CERT NUMBER *</label>
                  <input
                    id="stone-cert"
                    type="text"
                    required
                    value={cert}
                    onChange={(e) => setCert(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="e.g. GIA #8192049102"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="stone-price">ASKING PRICE (USD $) *</label>
                  <input
                    id="stone-price"
                    type="text"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="e.g. 385000"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="stone-sym">OPTICAL SYMMETRY</label>
                  <input
                    id="stone-sym"
                    type="text"
                    value={symmetry}
                    onChange={(e) => setSymmetry(e.target.value)}
                    className="lumiere-form-input"
                  />
                </div>
              </div>

              <div className="lumiere-form-field" style={{ marginTop: '16px' }}>
                <label htmlFor="stone-desc">PROVENANCE NOTES</label>
                <textarea
                  id="stone-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="lumiere-form-input"
                  style={{ width: '100%' }}
                />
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
                  onClick={() => setIsAddModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'submit-listing'}
                  className="lumiere-btn-primary"
                >
                  {busyId === 'submit-listing' ? 'Submitting...' : 'Submit for Admin Curation ➔'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: PROMOTE EXISTING SHOWROOM / TRADER-SOURCED STONE TO CUSTOMER STOREFRONT */}
      {listAssetTarget && (
        <div className="lumiere-modal-overlay" onClick={() => setListAssetTarget(null)}>
          <div className="lumiere-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="lumiere-modal-header">
              <div className="lumiere-inline-row">
                <h3 className="lumiere-modal-title">PROMOTE TO CUSTOMER INVENTORY</h3>
                <span className="lumiere-status-chip pending">Requires Admin Approval</span>
              </div>
              <button
                type="button"
                className="lumiere-modal-close-btn"
                onClick={() => setListAssetTarget(null)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={(e) => void handleListExistingAsset(e)} style={{ padding: '24px 28px' }}>
              <p style={{ fontSize: '12.5px', color: '#4A5650', marginBottom: '16px' }}>
                Promoting <strong>{listAssetTarget.name}</strong> ({listAssetTarget.cut},{' '}
                {listAssetTarget.carats}) • Private Cost: <strong>{listAssetTarget.cost}</strong>{' '}
                (strictly hidden from Customers).
              </p>
              <div className="lumiere-form-field">
                <label htmlFor="list-existing-price">CUSTOMER ASKING PRICE (USD $) *</label>
                <input
                  id="list-existing-price"
                  type="text"
                  required
                  value={listAssetPrice}
                  onChange={(e) => setListAssetPrice(e.target.value)}
                  className="lumiere-form-input"
                  placeholder="e.g. 520000"
                />
              </div>
              <div className="lumiere-form-field" style={{ marginTop: '14px' }}>
                <label htmlFor="list-existing-note">CURATION / PROVENANCE NOTE</label>
                <textarea
                  id="list-existing-note"
                  rows={2}
                  value={listAssetNote}
                  onChange={(e) => setListAssetNote(e.target.value)}
                  className="lumiere-form-input"
                  style={{ width: '100%' }}
                  placeholder="Optional salon presentation note for collectors..."
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '20px' }}>
                <button
                  type="button"
                  className="lumiere-btn-secondary"
                  onClick={() => setListAssetTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === listAssetTarget.id}
                  className="lumiere-btn-primary"
                >
                  {busyId === listAssetTarget.id ? 'Submitting...' : 'Submit for Admin Approval ➔'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: PLACE B2B WHOLESALE BID */}
      {bidLotTarget && (
        <div className="lumiere-modal-overlay" onClick={() => setBidLotTarget(null)}>
          <div className="lumiere-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="lumiere-modal-header">
              <h3 className="lumiere-modal-title">PLACE B2B WHOLESALE BID</h3>
              <button
                type="button"
                className="lumiere-modal-close-btn"
                onClick={() => setBidLotTarget(null)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={(e) => void handlePlaceWholesaleBid(e)} style={{ padding: '24px 28px' }}>
              <p style={{ fontSize: '12.5px', color: '#4A5650', marginBottom: '16px' }}>
                Bidding on <strong>{bidLotTarget.name}</strong> ({bidLotTarget.referenceCode}) from{' '}
                <strong>{bidLotTarget.traderOrg.name}</strong> • Ask:{' '}
                <strong>{bidLotTarget.askingPrice}</strong>
              </p>
              <div className="lumiere-form-field">
                <label htmlFor="bid-usd">YOUR TOTAL BID (USD $) *</label>
                <input
                  id="bid-usd"
                  type="text"
                  required
                  value={bidAmount}
                  onChange={(e) => setBidAmount(e.target.value)}
                  className="lumiere-form-input"
                  placeholder="e.g. 295000"
                />
              </div>
              <div className="lumiere-form-field" style={{ marginTop: '14px' }}>
                <label htmlFor="bid-note">OTC DEAL NOTE</label>
                <input
                  id="bid-note"
                  type="text"
                  value={bidNote}
                  onChange={(e) => setBidNote(e.target.value)}
                  className="lumiere-form-input"
                  placeholder="e.g. Ready for immediate escrow settlement"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '20px' }}>
                <button
                  type="button"
                  className="lumiere-btn-secondary"
                  onClick={() => setBidLotTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === bidLotTarget.id}
                  className="lumiere-btn-primary"
                >
                  {busyId === bidLotTarget.id ? 'Submitting...' : 'Submit B2B Bid ➔'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: SEND OTC TRADE REQUEST (RFQ) */}
      {isRfqModalOpen && (
        <div className="lumiere-modal-overlay" onClick={() => setIsRfqModalOpen(false)}>
          <div className="lumiere-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="lumiere-modal-header">
              <h3 className="lumiere-modal-title">SEND OTC TRADE REQUEST (RFQ)</h3>
              <button
                type="button"
                className="lumiere-modal-close-btn"
                onClick={() => setIsRfqModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={(e) => void handleSubmitRfq(e)} style={{ padding: '24px 28px' }}>
              <div className="lumiere-form-field">
                <label htmlFor="rfq-target">TARGET TRADING HOUSE (OPTIONAL)</label>
                <select
                  id="rfq-target"
                  value={rfqTargetTraderId}
                  onChange={(e) => setRfqTargetTraderId(e.target.value)}
                  className="lumiere-form-input"
                >
                  <option value="">Open Bourse RFQ (All Verified Traders)</option>
                  {traderPartners.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lumiere-form-field" style={{ marginTop: '14px' }}>
                <label htmlFor="rfq-spec">DIAMOND SPECIFICATION *</label>
                <textarea
                  id="rfq-spec"
                  rows={3}
                  required
                  value={rfqSpec}
                  onChange={(e) => setRfqSpec(e.target.value)}
                  className="lumiere-form-input"
                  style={{ width: '100%' }}
                  placeholder="e.g. Seeking 4.00ct+ Emerald Cut, D-E / VVS1-IF, GIA certified, no fluorescence"
                />
              </div>
              <div className="lumiere-form-field" style={{ marginTop: '14px' }}>
                <label htmlFor="rfq-budget">MAXIMUM BUDGET CAP (USD $) *</label>
                <input
                  id="rfq-budget"
                  type="text"
                  required
                  value={rfqBudget}
                  onChange={(e) => setRfqBudget(e.target.value)}
                  className="lumiere-form-input"
                  placeholder="e.g. 420000"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '20px' }}>
                <button
                  type="button"
                  className="lumiere-btn-secondary"
                  onClick={() => setIsRfqModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'rfq-submit'}
                  className="lumiere-btn-primary"
                >
                  {busyId === 'rfq-submit' ? 'Sending...' : 'Dispatch RFQ to Traders ➔'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
