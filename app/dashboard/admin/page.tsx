'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { AdminTabType } from '@/types/admin-dashboard';
import { apiRequest, ApiClientError } from '@/lib/client/api';

import AdminSidebar from '@/components/dashboard/admin/AdminSidebar';
import AdminTopHeader from '@/components/dashboard/admin/AdminTopHeader';
import AdminHeroBanner from '@/components/dashboard/admin/AdminHeroBanner';
import AdminMetricCards from '@/components/dashboard/admin/AdminMetricCards';
import AdminNav from '@/components/dashboard/admin/AdminNav';
import AdminOverviewWidgets from '@/components/dashboard/admin/AdminOverviewWidgets';
import RoleChatInbox from '@/components/dashboard/shared/RoleChatInbox';
import NotificationsTab from '@/components/dashboard/customer/NotificationsTab';

interface AdminOverviewData {
  kpis: {
    totalPlatformVolume: string;
    retailVolume: string;
    wholesaleVolume: string;
    pendingApprovalsCount: number;
    approvedListingsCount: number;
    retailOrdersCount: number;
    wholesaleOrdersCount: number;
    customersCount: number;
    shopkeepersCount: number;
    tradersCount: number;
    disputedThreadsCount: number;
    escrowPoolLocked: string;
    platformCommissionRevenue: string;
    totalAuditedReserves: string;
    unreadNotifications: number;
  };
  monthlyVolume: Array<{
    month: string;
    amount: number;
    formatted: string;
    heightPct: number;
    isCurrent: boolean;
  }>;
  inventoryBreakdown: Array<{ category: string; count: number }>;
  disputedThreads: Array<{
    id: string;
    type: string;
    shopkeeperName: string;
    counterpartyName: string;
    messageCount: number;
    disputeOpenedAt: string;
  }>;
  pendingSubmissions: Array<{
    id: string;
    referenceCode: string;
    name: string;
    carats: string;
    shape: string;
    colorClarity: string;
    cert: string;
    price: string;
    location: string;
    isCollectorResale: boolean;
    offeredByLabel: string;
    provenanceSalon: string;
  }>;
  approvedListings: Array<{
    id: string;
    referenceCode: string;
    name: string;
    carats: string;
    shape: string;
    colorClarity: string;
    cert: string;
    price: string;
    location: string;
    isCollectorResale: boolean;
    offeredByLabel: string;
  }>;
  retailOrders: Array<{
    id: string;
    orderNumber: string;
    buyerName: string;
    shopkeeperName: string;
    itemName: string;
    price: string;
    location: string;
    status: string;
    vaultReceipt: string | null;
  }>;
  wholesaleOrders: Array<{
    id: string;
    orderNumber: string;
    sellerOrg: { name: string };
    buyerOrg: { name: string };
    details: string;
    amount: string;
    status: string;
  }>;
  depositories: Array<{
    id: string;
    code: string;
    name: string;
    city: string;
    country: string;
    insuredCap: string;
    assetsCount: number;
  }>;
  vaultAudits: Array<{
    id: string;
    depositoryId: string;
    depository: string;
    auditor: string;
    assuranceStandard: string;
    stones: string;
    carats: string;
    reserveVal: string;
    certificateRef: string;
    status: string;
    auditDate: string;
  }>;
  users: Array<{
    id: string;
    email: string;
    fullName: string;
    role: string;
    kycStatus: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'SUSPENDED';
    isActive: boolean;
    organizationName: string | null;
    escrowAvailable: string;
  }>;
  organizations: Array<{
    id: string;
    code: string;
    name: string;
    type: string;
    badge: string | null;
    location: string;
    kycStatus: string;
    usersCount: number;
    assetsCount: number;
    escrowAvailable: string;
  }>;
  auditLogs: Array<{
    id: string;
    actorName: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
  }>;
}

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<AdminTabType>('overview');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [approvalAlert, setApprovalAlert] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modal 1: Reject Listing Reason
  const [rejectTarget, setRejectTarget] = useState<{ id: string; name: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('GIA certificate re-inspection required');

  // Modal 2: Onboard Partner Organization (Boutique / Trading House)
  const [isOnboardOpen, setIsOnboardOpen] = useState(false);
  const [partnerType, setPartnerType] = useState<'BOUTIQUE' | 'TRADING_HOUSE'>('BOUTIQUE');
  const [partnerOrgName, setPartnerOrgName] = useState('');
  const [partnerLocation, setPartnerLocation] = useState('');
  const [partnerBadge, setPartnerBadge] = useState('');
  const [directorName, setDirectorName] = useState('');
  const [directorEmail, setDirectorEmail] = useState('');
  const [directorPassword, setDirectorPassword] = useState('');
  const [initialEscrowUsd, setInitialEscrowUsd] = useState('2500000');

  // Modal 3: Record Big 4 Vault Audit
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [auditDepositoryId, setAuditDepositoryId] = useState('');
  const [auditFirm, setAuditFirm] = useState('Deloitte Switzerland LLP');
  const [auditStones, setAuditStones] = useState('148');
  const [auditCarats, setAuditCarats] = useState('512.40');
  const [auditReserveUsd, setAuditReserveUsd] = useState('46500000');
  const [auditStandard, setAuditStandard] = useState('ISAE 3000 Type II');

  const flash = (msg: string) => {
    setApprovalAlert(msg);
    setTimeout(() => setApprovalAlert(null), 7000);
  };

  const loadData = useCallback(async () => {
    try {
      const res = await apiRequest<AdminOverviewData>('/api/v1/admin/overview');
      setOverview(res.data);
      setUnreadCount(res.data.kpis.unreadNotifications ?? 0);
      if (res.data.depositories.length > 0) {
        setAuditDepositoryId((prev) => prev || res.data.depositories[0].id);
      }
    } catch (err) {
      setApprovalAlert(
        err instanceof ApiClientError ? `✕ ${err.message}` : '✕ Failed to load governance telemetry.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleApprove = async (id: string, name: string) => {
    setBusyId(id);
    try {
      await apiRequest(`/api/v1/admin/curation/${id}/approve`, { method: 'POST' });
      await loadData();
      flash(`✓ "${name}" approved and published live to the Customer Retail Marketplace!`);
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Approval failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    try {
      await apiRequest(`/api/v1/admin/curation/${rejectTarget.id}/reject`, {
        method: 'POST',
        body: { reason: rejectReason.trim() || 'Re-certification required' },
      });
      const targetName = rejectTarget.name;
      setRejectTarget(null);
      setRejectReason('GIA certificate re-inspection required');
      await loadData();
      flash(`✕ "${targetName}" rejected and returned to seller.`);
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Rejection failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmHandover = async (orderId: string, orderNumber: string) => {
    setBusyId(orderId);
    try {
      await apiRequest(`/api/v1/admin/orders/${orderId}/confirm-handover`, { method: 'POST' });
      await loadData();
      flash(`✓ Vault custody handover confirmed for ${orderNumber}. Escrow settled to seller.`);
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Handover confirmation failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleKyc = async (
    userId: string,
    nextStatus: 'VERIFIED' | 'SUSPENDED',
    isActive: boolean
  ) => {
    setBusyId(userId);
    try {
      await apiRequest(`/api/v1/admin/users/${userId}/kyc`, {
        method: 'PATCH',
        body: { kycStatus: nextStatus, isActive },
      });
      await loadData();
      flash(`✓ User compliance status updated to ${nextStatus}.`);
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'KYC update failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const openOnboardModal = (defaultType: 'BOUTIQUE' | 'TRADING_HOUSE') => {
    setPartnerType(defaultType);
    setPartnerOrgName('');
    setPartnerLocation('');
    setPartnerBadge('');
    setDirectorName('');
    setDirectorEmail('');
    setDirectorPassword('');
    setInitialEscrowUsd('2500000');
    setIsOnboardOpen(true);
  };

  const handleOnboardPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerOrgName || !partnerLocation || !directorName || !directorEmail || !directorPassword) {
      return;
    }
    setBusyId('onboard-partner');
    try {
      await apiRequest('/api/v1/admin/organizations', {
        method: 'POST',
        body: {
          type: partnerType,
          organizationName: partnerOrgName,
          location: partnerLocation,
          badge: partnerBadge || undefined,
          directorFullName: directorName,
          directorEmail,
          directorPassword,
          initialEscrow: initialEscrowUsd || undefined,
        },
      });
      const createdName = partnerOrgName;
      const createdEmail = directorEmail;
      setIsOnboardOpen(false);
      await loadData();
      flash(
        `✓ Onboarded ${createdName} (${
          partnerType === 'BOUTIQUE' ? 'Shopkeeper Boutique' : 'Trading House'
        }). Director "${createdEmail}" can sign in immediately.`
      );
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Partner onboarding failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleRecordAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auditDepositoryId || !auditFirm) return;
    setBusyId('record-audit');
    try {
      await apiRequest(`/api/v1/admin/vaults/${auditDepositoryId}/audits`, {
        method: 'POST',
        body: {
          auditorFirm: auditFirm,
          verifiedStones: Number(auditStones) || 1,
          verifiedCarats: Number(auditCarats) || 1,
          reserveValue: auditReserveUsd,
          assuranceStandard: auditStandard || undefined,
        },
      });
      setIsAuditModalOpen(false);
      await loadData();
      flash(`✓ Big 4 vault audit recorded by ${auditFirm}. Reserve totals updated.`);
    } catch (err) {
      flash(`✕ ${err instanceof ApiClientError ? err.message : 'Vault audit submission failed'}`);
    } finally {
      setBusyId(null);
    }
  };

  const pendingSubmissions = overview?.pendingSubmissions ?? [];
  const approvedProducts = overview?.approvedListings ?? [];
  const vaultAudits = overview?.vaultAudits ?? [];
  const depositories = overview?.depositories ?? [];
  const users = overview?.users ?? [];
  const retailOrders = overview?.retailOrders ?? [];
  const wholesaleOrders = overview?.wholesaleOrders ?? [];
  const boutiques = (overview?.organizations ?? []).filter((o) => o.type === 'BOUTIQUE');
  const traders = (overview?.organizations ?? []).filter((o) => o.type === 'TRADING_HOUSE');

  return (
    <div className="lumiere-customer-root">
      <AdminSidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        unreadCount={unreadCount}
        pendingApprovalsCount={pendingSubmissions.length}
        disputedThreadsCount={overview?.kpis.disputedThreadsCount ?? 0}
      />

      <main className="lumiere-main-area" role="main">
        <AdminTopHeader
          onNavigateToNotifications={() => setActiveTab('notifications')}
          unreadCount={unreadCount}
        />

        <AdminHeroBanner
          onNavigateTab={setActiveTab}
          onInitiateAudit={() => {
            setActiveTab('audits');
            setIsAuditModalOpen(true);
          }}
          onOpenOnboardPartner={() => openOnboardModal('BOUTIQUE')}
        />

        <AdminMetricCards
          onSelectTab={setActiveTab}
          pendingCount={pendingSubmissions.length}
          approvedCount={approvedProducts.length}
          totalAuditedReserves={overview?.kpis.totalAuditedReserves}
          totalPlatformVolume={overview?.kpis.totalPlatformVolume}
          platformCommissionRevenue={overview?.kpis.platformCommissionRevenue}
          escrowPoolLocked={overview?.kpis.escrowPoolLocked}
        />

        <AdminNav
          activeTab={activeTab}
          onTabChange={setActiveTab}
          pendingCount={pendingSubmissions.length}
          ordersCount={
            (overview?.kpis.retailOrdersCount ?? 0) + (overview?.kpis.wholesaleOrdersCount ?? 0)
          }
          boutiquesCount={boutiques.length}
          tradersCount={traders.length}
          customersCount={users.length}
          disputesCount={overview?.kpis.disputedThreadsCount ?? 0}
        />

        {approvalAlert && (
          <div className="lumiere-gov-alert">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ color: '#C5A880', fontSize: '18px' }}>✦</span>
              <span style={{ fontSize: '12px', fontWeight: 500, letterSpacing: '0.02em' }}>
                {approvalAlert}
              </span>
            </div>
            <button
              type="button"
              className="lumiere-gov-alert-close"
              onClick={() => setApprovalAlert(null)}
              aria-label="Dismiss alert"
            >
              ✕
            </button>
          </div>
        )}

        {loading && !overview ? (
          <div className="lumiere-shopkeeper-content-section">
            <div className="lumiere-section-card" style={{ textAlign: 'center', padding: '48px' }}>
              <p style={{ fontSize: '13px', color: '#4A5650' }}>
                Loading live Master Vault telemetry...
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="lumiere-shopkeeper-content-section">
                <AdminOverviewWidgets
                  onSelectTab={setActiveTab}
                  monthlyVolume={overview?.monthlyVolume ?? []}
                  inventoryBreakdown={overview?.inventoryBreakdown ?? []}
                  recentOrders={retailOrders}
                />

                {/* Curation Approval Queue */}
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        MARKETPLACE CURATION DESK • SUBMISSION APPROVALS
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Approve or reject diamond listings submitted by authorized boutiques or customer peer resales before they go live in the Customer Retail Marketplace.
                      </p>
                    </div>
                    <span className="lumiere-status-chip pending">
                      ⏳ {pendingSubmissions.length} Submissions Awaiting Approval
                    </span>
                  </div>

                  {pendingSubmissions.length === 0 ? (
                    <div
                      style={{
                        textAlign: 'center',
                        padding: '40px 24px',
                        background: '#FAF8F5',
                        borderRadius: '12px',
                        border: '1px dashed #DDD5C7',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '28px',
                          display: 'block',
                          marginBottom: '8px',
                          color: '#1E4D3E',
                        }}
                      >
                        ✓
                      </span>
                      <strong
                        style={{
                          fontFamily: 'Cinzel, serif',
                          color: '#0B1B17',
                          fontSize: '15px',
                          display: 'block',
                          marginBottom: '4px',
                        }}
                      >
                        All Submissions Have Been Audited
                      </strong>
                      <p style={{ fontSize: '12px', color: '#6B7280', margin: 0 }}>
                        No pending submissions in the curation queue.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="lumiere-luxury-table">
                        <thead>
                          <tr>
                            <th>Reference ID</th>
                            <th>Solitaire Spec</th>
                            <th>Cut / Shape</th>
                            <th>Color &amp; Clarity</th>
                            <th>GIA / IGI Cert</th>
                            <th>Seller / Channel</th>
                            <th>Asking Price</th>
                            <th style={{ textAlign: 'right' }}>Governance Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pendingSubmissions.map((item) => (
                            <tr key={item.id}>
                              <td>
                                <span className="lumiere-mono-ref">{item.referenceCode}</span>
                              </td>
                              <td>
                                <div className="lumiere-cell-col">
                                  <strong
                                    style={{
                                      color: '#111A16',
                                      fontSize: '12px',
                                      fontWeight: 600,
                                    }}
                                  >
                                    {item.name}
                                  </strong>
                                  <span style={{ fontSize: '11px', color: '#6B7280' }}>
                                    {item.carats} • {item.location}
                                  </span>
                                </div>
                              </td>
                              <td>
                                <span style={{ fontSize: '12px', color: '#4A5650' }}>
                                  {item.shape}
                                </span>
                              </td>
                              <td>
                                <span
                                  style={{ fontSize: '12px', color: '#4A5650', fontWeight: 500 }}
                                >
                                  {item.colorClarity}
                                </span>
                              </td>
                              <td>
                                <span className="lumiere-cert-pill">{item.cert}</span>
                              </td>
                              <td>
                                <div>
                                  <span
                                    className={`lumiere-status-chip ${
                                      item.isCollectorResale ? 'pending' : 'approved'
                                    }`}
                                    style={{
                                      fontSize: '10px',
                                      padding: '2px 8px',
                                      marginBottom: '4px',
                                      display: 'inline-block',
                                    }}
                                  >
                                    {item.isCollectorResale
                                      ? '✦ Customer Resale'
                                      : '🏪 Boutique Salon'}
                                  </span>
                                  <strong
                                    style={{
                                      display: 'block',
                                      fontSize: '12px',
                                      color: '#111A16',
                                    }}
                                  >
                                    {item.offeredByLabel}
                                  </strong>
                                </div>
                              </td>
                              <td>
                                <strong
                                  style={{
                                    fontFamily: 'Cinzel, serif',
                                    color: '#111A16',
                                    fontSize: '14px',
                                  }}
                                >
                                  {item.price}
                                </strong>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <div className="lumiere-action-group">
                                  <button
                                    type="button"
                                    className="lumiere-btn-approve"
                                    disabled={busyId === item.id}
                                    onClick={() => void handleApprove(item.id, item.name)}
                                  >
                                    <span>✓ Approve &amp; Publish</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="lumiere-btn-reject"
                                    disabled={busyId === item.id}
                                    onClick={() => {
                                      setRejectTarget({ id: item.id, name: item.name });
                                      setRejectReason('GIA certificate re-inspection required');
                                    }}
                                  >
                                    <span>✕ Reject</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Approved Retail Marketplace Catalog (Inspected in-console) */}
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        APPROVED RETAIL MARKETPLACE CATALOG ({approvedProducts.length} STONES)
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Live solitaires currently visible inside the Customer Retail Marketplace.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="lumiere-section-header-link"
                      onClick={() => setActiveTab('inventory')}
                    >
                      Inspect Full Catalog ➔
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Ref</th>
                          <th>Solitaire Spec</th>
                          <th>Shape</th>
                          <th>Cert</th>
                          <th>Offered By</th>
                          <th>Depository</th>
                          <th>Price</th>
                        </tr>
                      </thead>
                      <tbody>
                        {approvedProducts.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <span className="lumiere-mono-ref">{p.referenceCode}</span>
                            </td>
                            <td>
                              <div className="lumiere-cell-col">
                                <strong style={{ color: '#111A16', fontSize: '12px' }}>
                                  {p.name}
                                </strong>
                                <span style={{ fontSize: '11px', color: '#6B7280' }}>
                                  {p.carats} • {p.colorClarity}
                                </span>
                              </div>
                            </td>
                            <td>{p.shape}</td>
                            <td>
                              <span className="lumiere-cert-pill">{p.cert}</span>
                            </td>
                            <td>{p.offeredByLabel}</td>
                            <td>{p.location}</td>
                            <td>
                              <strong
                                style={{
                                  fontFamily: 'Cinzel, serif',
                                  color: '#111A16',
                                  fontSize: '14px',
                                }}
                              >
                                {p.price}
                              </strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* CURATION QUEUE */}
            {activeTab === 'curation' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        Marketplace Submission Approvals Queue
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Verify GIA certificates and provenance before publishing live to collectors.
                      </p>
                    </div>
                    <span className="lumiere-status-chip pending">
                      {pendingSubmissions.length} Pending
                    </span>
                  </div>
                  {pendingSubmissions.length === 0 ? (
                    <p style={{ fontSize: '12px', color: '#6B7280', padding: '24px 0' }}>
                      Queue is empty.
                    </p>
                  ) : (
                    <div className="lumiere-space-y">
                      {pendingSubmissions.map((item) => (
                        <div key={item.id} className="lumiere-list-card">
                          <div>
                            <span className="lumiere-mono-ref">{item.referenceCode}</span>
                            <h4
                              style={{
                                fontSize: '14px',
                                fontWeight: 600,
                                color: '#111A16',
                                margin: '4px 0',
                              }}
                            >
                              {item.name}
                            </h4>
                            <p style={{ fontSize: '12px', color: '#4A5650', margin: 0 }}>
                              {item.carats} • {item.shape} • {item.colorClarity} • {item.cert} •
                              Seller: {item.offeredByLabel}
                            </p>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <strong style={{ fontFamily: 'Cinzel, serif', fontSize: '16px' }}>
                              {item.price}
                            </strong>
                            <button
                              type="button"
                              className="lumiere-btn-approve"
                              disabled={busyId === item.id}
                              onClick={() => void handleApprove(item.id, item.name)}
                            >
                              ✓ Approve
                            </button>
                            <button
                              type="button"
                              className="lumiere-btn-reject"
                              disabled={busyId === item.id}
                              onClick={() => {
                                setRejectTarget({ id: item.id, name: item.name });
                                setRejectReason('GIA certificate re-inspection required');
                              }}
                            >
                              ✕ Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* APPROVED LISTINGS CATALOG */}
            {(activeTab === 'inventory' || activeTab === 'resale') && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        APPROVED RETAIL MARKETPLACE LISTINGS ({approvedProducts.length})
                      </h2>
                      <p className="lumiere-section-subtitle">
                        All verified boutique and peer-resale diamonds currently live for Customer acquisition.
                      </p>
                    </div>
                    <span className="lumiere-status-chip approved">
                      {approvedProducts.filter((p) => p.isCollectorResale).length} Peer Resales
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Ref</th>
                          <th>Solitaire</th>
                          <th>Channel</th>
                          <th>Cert</th>
                          <th>Seller</th>
                          <th>Vault</th>
                          <th>Asking Price</th>
                        </tr>
                      </thead>
                      <tbody>
                        {approvedProducts.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <span className="lumiere-mono-ref">{p.referenceCode}</span>
                            </td>
                            <td>
                              <strong>{p.name}</strong> ({p.carats} • {p.shape})
                            </td>
                            <td>
                              <span
                                className={`lumiere-status-chip ${
                                  p.isCollectorResale ? 'pending' : 'approved'
                                }`}
                              >
                                {p.isCollectorResale ? 'Collector Resale' : 'Boutique Primary'}
                              </span>
                            </td>
                            <td>
                              <span className="lumiere-cert-pill">{p.cert}</span>
                            </td>
                            <td>{p.offeredByLabel}</td>
                            <td>{p.location}</td>
                            <td>
                              <strong>{p.price}</strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ORDERS & CUSTODY HANDOVER */}
            {activeTab === 'orders' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        Retail Orders &amp; Swiss Vault Custody Handover
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Confirm physical vault check-ins to release escrow funds and transfer ownership to the Collector.
                      </p>
                    </div>
                    <span className="lumiere-status-chip approved">
                      {retailOrders.length} Retail Orders
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Collector</th>
                          <th>Seller</th>
                          <th>Solitaire</th>
                          <th>Escrow Value</th>
                          <th>Status</th>
                          <th style={{ textAlign: 'right' }}>Custodian Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {retailOrders.map((o) => (
                          <tr key={o.id}>
                            <td>
                              <span className="lumiere-mono-ref">{o.orderNumber}</span>
                            </td>
                            <td>{o.buyerName}</td>
                            <td>{o.shopkeeperName}</td>
                            <td>{o.itemName}</td>
                            <td>
                              <strong>{o.price}</strong>
                            </td>
                            <td>
                              <span
                                className={`lumiere-status-chip ${
                                  o.status === 'DELIVERED_CUSTODY' ? 'approved' : 'pending'
                                }`}
                              >
                                {o.status}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              {o.status !== 'DELIVERED_CUSTODY' && o.status !== 'CANCELLED' ? (
                                <button
                                  type="button"
                                  className="lumiere-btn-approve"
                                  disabled={busyId === o.id}
                                  onClick={() => void handleConfirmHandover(o.id, o.orderNumber)}
                                >
                                  ✓ Confirm Vault Handover
                                </button>
                              ) : (
                                <span style={{ fontSize: '11px', color: '#6B7280' }}>
                                  {o.vaultReceipt ?? 'Settled'}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        Tier-1 B2B Wholesale Orders Oversight
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Read-only clearing supervision across Trading Houses and Authorized Boutiques.
                      </p>
                    </div>
                    <span className="lumiere-status-chip showcase">
                      {wholesaleOrders.length} B2B Orders
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Trader (Seller)</th>
                          <th>Boutique (Buyer)</th>
                          <th>Lot</th>
                          <th>Amount</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {wholesaleOrders.map((w) => (
                          <tr key={w.id}>
                            <td>
                              <span className="lumiere-mono-ref">{w.orderNumber}</span>
                            </td>
                            <td>{w.sellerOrg.name}</td>
                            <td>{w.buyerOrg.name}</td>
                            <td>{w.details}</td>
                            <td>
                              <strong>{w.amount}</strong>
                            </td>
                            <td>
                              <span className="lumiere-status-chip approved">{w.status}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* AUDITS */}
            {activeTab === 'audits' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        Physical Vault Depositories &amp; Big 4 Audits
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Verified physical custody reserves ({overview?.kpis.totalAuditedReserves}).
                      </p>
                    </div>
                    <button
                      type="button"
                      className="lumiere-hero-btn"
                      onClick={() => setIsAuditModalOpen(true)}
                    >
                      + Record Vault Audit
                    </button>
                  </div>
                  <div className="lumiere-space-y">
                    {vaultAudits.map((v) => (
                      <div key={v.id} className="lumiere-list-card">
                        <div>
                          <strong style={{ fontSize: '14px', color: '#111A16' }}>
                            {v.depository}
                          </strong>
                          <p style={{ fontSize: '12px', color: '#4A5650', margin: '4px 0' }}>
                            {v.stones} ({v.carats}) • Auditor: {v.auditor} • Cert: {v.certificateRef}
                          </p>
                          <span style={{ fontSize: '11px', color: '#6B7280' }}>
                            Audited {v.auditDate} • {v.assuranceStandard}
                          </span>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <strong style={{ fontFamily: 'Cinzel, serif', fontSize: '18px' }}>
                            {v.reserveVal}
                          </strong>
                          <span
                            className="lumiere-status-chip approved"
                            style={{ display: 'block', marginTop: '4px' }}
                          >
                            ✓ {v.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* BOUTIQUES (SHOPKEEPERS) & ONBOARDING */}
            {activeTab === 'boutiques' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        Authorized Haute Joaillerie Boutiques ({boutiques.length})
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Tier-2 salons authorized to source from Bourse Traders and submit solitaires to the Retail Marketplace.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="lumiere-hero-btn"
                      onClick={() => openOnboardModal('BOUTIQUE')}
                    >
                      + Onboard Boutique
                    </button>
                  </div>
                  <div className="lumiere-space-y">
                    {boutiques.map((b) => (
                      <div key={b.id} className="lumiere-list-card">
                        <div>
                          <h4 style={{ margin: '0 0 4px', fontSize: '14px' }}>{b.name}</h4>
                          <p style={{ margin: 0, fontSize: '12px', color: '#4A5650' }}>
                            {b.code} • {b.location} • {b.badge ?? 'Authorized Salon'} •{' '}
                            {b.assetsCount} Vaulted Stones • Liquidity: {b.escrowAvailable}
                          </p>
                        </div>
                        <span className="lumiere-status-chip approved">{b.kycStatus}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TRADING HOUSES & ONBOARDING */}
            {activeTab === 'traders' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        Verified Bourse Trading Houses ({traders.length})
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Tier-1 wholesale suppliers operating strictly in the B2B Exchange (isolated from Customers).
                      </p>
                    </div>
                    <button
                      type="button"
                      className="lumiere-hero-btn"
                      onClick={() => openOnboardModal('TRADING_HOUSE')}
                    >
                      + Onboard Trading House
                    </button>
                  </div>
                  <div className="lumiere-space-y">
                    {traders.map((t) => (
                      <div key={t.id} className="lumiere-list-card">
                        <div>
                          <h4 style={{ margin: '0 0 4px', fontSize: '14px' }}>{t.name}</h4>
                          <p style={{ margin: 0, fontSize: '12px', color: '#4A5650' }}>
                            {t.code} • {t.location} • {t.badge ?? 'Bourse Sightholder'} •{' '}
                            {t.assetsCount} Lots • Settlement Balance: {t.escrowAvailable}
                          </p>
                        </div>
                        <span className="lumiere-status-chip approved">{t.kycStatus}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* USERS & KYC */}
            {activeTab === 'customers' && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">Platform Users &amp; KYC Registry</h2>
                      <p className="lumiere-section-subtitle">
                        Manage KYC verification and suspend compromised accounts immediately.
                      </p>
                    </div>
                    <span className="lumiere-status-chip showcase">
                      {users.length} Registered Accounts
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>User</th>
                          <th>Role</th>
                          <th>Organization</th>
                          <th>KYC Status</th>
                          <th>Escrow Cash</th>
                          <th style={{ textAlign: 'right' }}>Governance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {users.map((u) => (
                          <tr key={u.id}>
                            <td>
                              <div className="lumiere-cell-col">
                                <strong>{u.fullName}</strong>
                                <span style={{ fontSize: '11px', color: '#6B7280' }}>
                                  {u.email}
                                </span>
                              </div>
                            </td>
                            <td>
                              <span className="lumiere-status-chip showcase">{u.role}</span>
                            </td>
                            <td>{u.organizationName ?? 'Individual Collector'}</td>
                            <td>
                              <span
                                className={`lumiere-status-chip ${
                                  u.kycStatus === 'VERIFIED' ? 'approved' : 'pending'
                                }`}
                              >
                                {u.kycStatus}
                              </span>
                            </td>
                            <td>{u.escrowAvailable}</td>
                            <td style={{ textAlign: 'right' }}>
                              {u.role !== 'ADMIN' && (
                                <button
                                  type="button"
                                  className={
                                    u.isActive ? 'lumiere-btn-reject' : 'lumiere-btn-approve'
                                  }
                                  disabled={busyId === u.id}
                                  onClick={() =>
                                    void handleToggleKyc(
                                      u.id,
                                      u.isActive ? 'SUSPENDED' : 'VERIFIED',
                                      !u.isActive
                                    )
                                  }
                                >
                                  {u.isActive ? 'Suspend' : 'Re-Verify'}
                                </button>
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

            {/* ESCALATED DISPUTES (WALL 5 — READ-ONLY & AUDIT LOGGED) */}
            {activeTab === 'disputes' && (
              <div className="lumiere-shopkeeper-content-section">
                <RoleChatInbox
                  threadType="DISPUTED_ALL"
                  readOnly={true}
                  title="ESCALATED DISPUTE INSPECTION (AUDITED READ-ONLY)"
                  subtitle="Privacy Wall 5: Private B2C and B2B conversations remain invisible to Admin unless escalated by a participant. Opening any disputed thread writes an immutable audit log entry."
                />
              </div>
            )}

            {/* NOTIFICATIONS */}
            {activeTab === 'notifications' && (
              <div className="lumiere-shopkeeper-content-section">
                <NotificationsTab onUnreadCountChange={setUnreadCount} />
              </div>
            )}

            {/* COMMISSIONS, REPORTS, SETTINGS -> REAL ESCROW & IMMUTABLE AUDIT LOG */}
            {(activeTab === 'commissions' ||
              activeTab === 'reports' ||
              activeTab === 'settings') && (
              <div className="lumiere-shopkeeper-content-section">
                <div className="lumiere-section-card">
                  <div className="lumiere-section-card-header">
                    <div>
                      <h2 className="lumiere-section-title">
                        Platform Escrow &amp; Immutable Audit Log
                      </h2>
                      <p className="lumiere-section-subtitle">
                        Locked Pool: {overview?.kpis.escrowPoolLocked} • Platform Revenue:{' '}
                        {overview?.kpis.platformCommissionRevenue}
                      </p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="lumiere-luxury-table">
                      <thead>
                        <tr>
                          <th>Timestamp</th>
                          <th>Actor</th>
                          <th>Role</th>
                          <th>Action</th>
                          <th>Entity</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(overview?.auditLogs ?? []).map((log) => (
                          <tr key={log.id}>
                            <td>
                              <span className="lumiere-mono-ref">
                                {new Date(log.createdAt).toLocaleString()}
                              </span>
                            </td>
                            <td>{log.actorName}</td>
                            <td>
                              <span className="lumiere-status-chip showcase">{log.actorRole}</span>
                            </td>
                            <td>
                              <strong>{log.action}</strong>
                            </td>
                            <td>
                              <span className="lumiere-mono-ref">
                                {log.entityType}:{log.entityId.slice(0, 8)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* MODAL 1: REJECT SUBMISSION */}
      {rejectTarget && (
        <div className="lumiere-modal-overlay" onClick={() => setRejectTarget(null)}>
          <div className="lumiere-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="lumiere-modal-header">
              <h3 className="lumiere-modal-title">REJECT MARKETPLACE SUBMISSION</h3>
              <button
                type="button"
                className="lumiere-modal-close-btn"
                onClick={() => setRejectTarget(null)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={(e) => void handleConfirmReject(e)} style={{ padding: '24px 28px' }}>
              <p className="text-xs text-neutral-600 mb-4">
                Provide a compliance reason for rejecting <strong>{rejectTarget.name}</strong>. The seller will be notified immediately.
              </p>
              <div className="lumiere-form-field">
                <label htmlFor="reject-reason">REJECTION REASON *</label>
                <textarea
                  id="reject-reason"
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="lumiere-form-input"
                  style={{ width: '100%' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '20px' }}>
                <button
                  type="button"
                  className="lumiere-btn-secondary"
                  onClick={() => setRejectTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === rejectTarget.id}
                  className="lumiere-btn-reject"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ONBOARD PARTNER ORGANIZATION (BOUTIQUE OR TRADING HOUSE) */}
      {isOnboardOpen && (
        <div className="lumiere-modal-overlay" onClick={() => setIsOnboardOpen(false)}>
          <div className="lumiere-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="lumiere-modal-header">
              <div className="flex items-center gap-3">
                <h3 className="lumiere-modal-title">ONBOARD VERIFIED PARTNER ORGANIZATION</h3>
                <span className="lumiere-status-chip approved text-[10.5px]">
                  Instant Credentials
                </span>
              </div>
              <button
                type="button"
                className="lumiere-modal-close-btn"
                onClick={() => setIsOnboardOpen(false)}
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={(e) => void handleOnboardPartner(e)}
              style={{ padding: '24px 28px', maxHeight: 'calc(85vh - 100px)', overflowY: 'auto' }}
            >
              <div className="lumiere-form-grid-2col">
                <div className="lumiere-form-field">
                  <label htmlFor="partner-type">ORGANIZATION ROLE *</label>
                  <select
                    id="partner-type"
                    value={partnerType}
                    onChange={(e) =>
                      setPartnerType(e.target.value as 'BOUTIQUE' | 'TRADING_HOUSE')
                    }
                    className="lumiere-form-input"
                  >
                    <option value="BOUTIQUE">Shopkeeper Boutique (Tier-2 Salon)</option>
                    <option value="TRADING_HOUSE">Bourse Trading House (Tier-1 Wholesale)</option>
                  </select>
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="partner-org-name">ORGANIZATION NAME *</label>
                  <input
                    id="partner-org-name"
                    type="text"
                    required
                    value={partnerOrgName}
                    onChange={(e) => setPartnerOrgName(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="e.g. Maison Boucheron Geneva"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="partner-loc">LOCATION *</label>
                  <input
                    id="partner-loc"
                    type="text"
                    required
                    value={partnerLocation}
                    onChange={(e) => setPartnerLocation(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="e.g. Place Vendôme, Paris"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="partner-badge">TIER BADGE</label>
                  <input
                    id="partner-badge"
                    type="text"
                    value={partnerBadge}
                    onChange={(e) => setPartnerBadge(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="e.g. Authorized Haute Joaillerie Maison"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="dir-name">DIRECTOR FULL NAME *</label>
                  <input
                    id="dir-name"
                    type="text"
                    required
                    value={directorName}
                    onChange={(e) => setDirectorName(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="e.g. Camille Laurent"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="dir-email">DIRECTOR LOGIN EMAIL *</label>
                  <input
                    id="dir-email"
                    type="email"
                    required
                    value={directorEmail}
                    onChange={(e) => setDirectorEmail(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="e.g. director@boucheron.ch"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="dir-pass">INITIAL PASSKEY (MIN 8 CHARS) *</label>
                  <input
                    id="dir-pass"
                    type="password"
                    required
                    minLength={8}
                    value={directorPassword}
                    onChange={(e) => setDirectorPassword(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="Set initial secure passkey"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="dir-escrow">INITIAL ESCROW LIQUIDITY (USD $)</label>
                  <input
                    id="dir-escrow"
                    type="text"
                    value={initialEscrowUsd}
                    onChange={(e) => setInitialEscrowUsd(e.target.value)}
                    className="lumiere-form-input"
                    placeholder="2500000"
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '24px' }}>
                <button
                  type="button"
                  className="lumiere-btn-secondary"
                  onClick={() => setIsOnboardOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'onboard-partner'}
                  className="lumiere-btn-primary"
                >
                  {busyId === 'onboard-partner' ? 'Provisioning...' : 'Provision Partner Account ➔'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: RECORD BIG 4 VAULT AUDIT */}
      {isAuditModalOpen && (
        <div className="lumiere-modal-overlay" onClick={() => setIsAuditModalOpen(false)}>
          <div className="lumiere-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="lumiere-modal-header">
              <h3 className="lumiere-modal-title">RECORD PHYSICAL VAULT AUDIT</h3>
              <button
                type="button"
                className="lumiere-modal-close-btn"
                onClick={() => setIsAuditModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={(e) => void handleRecordAudit(e)} style={{ padding: '24px 28px' }}>
              <div className="lumiere-form-grid-2col">
                <div className="lumiere-form-field">
                  <label htmlFor="audit-dep">SWISS VAULT DEPOSITORY *</label>
                  <select
                    id="audit-dep"
                    value={auditDepositoryId}
                    onChange={(e) => setAuditDepositoryId(e.target.value)}
                    className="lumiere-form-input"
                  >
                    {depositories.map((dep) => (
                      <option key={dep.id} value={dep.id}>
                        {dep.name} ({dep.city})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="audit-firm">AUDITOR FIRM *</label>
                  <input
                    id="audit-firm"
                    type="text"
                    required
                    value={auditFirm}
                    onChange={(e) => setAuditFirm(e.target.value)}
                    className="lumiere-form-input"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="audit-stones">VERIFIED STONES COUNT *</label>
                  <input
                    id="audit-stones"
                    type="number"
                    min={1}
                    required
                    value={auditStones}
                    onChange={(e) => setAuditStones(e.target.value)}
                    className="lumiere-form-input"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="audit-carats">TOTAL VERIFIED CARATS *</label>
                  <input
                    id="audit-carats"
                    type="number"
                    step="0.01"
                    min={0.01}
                    required
                    value={auditCarats}
                    onChange={(e) => setAuditCarats(e.target.value)}
                    className="lumiere-form-input"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="audit-val">AUDITED RESERVE VALUE (USD $) *</label>
                  <input
                    id="audit-val"
                    type="text"
                    required
                    value={auditReserveUsd}
                    onChange={(e) => setAuditReserveUsd(e.target.value)}
                    className="lumiere-form-input"
                  />
                </div>
                <div className="lumiere-form-field">
                  <label htmlFor="audit-std">ASSURANCE STANDARD</label>
                  <input
                    id="audit-std"
                    type="text"
                    value={auditStandard}
                    onChange={(e) => setAuditStandard(e.target.value)}
                    className="lumiere-form-input"
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '24px' }}>
                <button
                  type="button"
                  className="lumiere-btn-secondary"
                  onClick={() => setIsAuditModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'record-audit'}
                  className="lumiere-btn-primary"
                >
                  {busyId === 'record-audit' ? 'Recording...' : 'Record Certified Audit ➔'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
