'use client';

import React, { useState } from 'react';
import {
  apiRequest,
  ApiClientError,
  createIdempotencyKey,
} from '@/lib/client/api';
import MarketplaceSubscriptionModal from './MarketplaceSubscriptionModal';

export interface ResaleItemTarget {
  id: string; // RetailOrder id
  orderNumber?: string;
  assetId: string; // Physical DiamondAsset id (required by server APIs)
  itemName: string;
  shape: string;
  carats: string;
  cert: string;
  price: string;
  buybackPayoutPreview?: string;
  shopkeeperName: string;
  location: string;
  colorClarity?: string;
}

interface SolitaireResaleModalProps {
  item: ResaleItemTarget | null;
  onClose: () => void;
  onResaleComplete: (result: {
    type: 'shopkeeper' | 'marketplace';
    orderId: string;
    payoutAmount?: string;
    shopkeeperName?: string;
    status?: string;
  }) => void;
}

export default function SolitaireResaleModal({
  item,
  onClose,
  onResaleComplete,
}: SolitaireResaleModalProps) {
  const [resaleMethod, setResaleMethod] = useState<'shopkeeper' | 'marketplace'>('shopkeeper');
  const [customPrice, setCustomPrice] = useState<string>('');
  const [sellerNote, setSellerNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSubModal, setShowSubModal] = useState<boolean>(false);
  const [subModalReason, setSubModalReason] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<{
    method: 'shopkeeper' | 'marketplace';
    amount: string;
    targetName: string;
    status?: string;
  } | null>(null);

  if (!item) return null;

  const rawPriceNum = parseInt(item.price.replace(/[^0-9]/g, ''), 10) || 300000;
  const buybackFormatted =
    item.buybackPayoutPreview ?? `$${Math.round(rawPriceNum * 0.96).toLocaleString()}`;
  const defaultMarketplaceNum = Math.round(rawPriceNum * 1.05);
  const currentAskingNum = customPrice
    ? parseInt(customPrice.replace(/[^0-9]/g, ''), 10) || defaultMarketplaceNum
    : defaultMarketplaceNum;
  const askingPriceFormatted = `$${currentAskingNum.toLocaleString()}`;

  const handleExecuteBuyback = async () => {
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{
        buybackPrice: string;
        shopkeeperName: string;
        status: string;
      }>(`/api/v1/customer/assets/${item.assetId}/buyback`, {
        method: 'POST',
        idempotencyKey: createIdempotencyKey(`bb-${item.assetId}`),
      });

      onResaleComplete({
        type: 'shopkeeper',
        orderId: item.id,
        payoutAmount: res.data.buybackPrice,
        shopkeeperName: res.data.shopkeeperName,
        status: res.data.status,
      });

      setSuccessResult({
        method: 'shopkeeper',
        amount: res.data.buybackPrice,
        targetName: res.data.shopkeeperName,
        status: res.data.status,
      });
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to execute boutique buyback.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePublishToMarketplace = async () => {
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ price: string; referenceCode: string }>(
        `/api/v1/customer/assets/${item.assetId}/resale`,
        {
          method: 'POST',
          body: {
            askingPrice: currentAskingNum,
            sellerNote: sellerNote.trim() || undefined,
          },
        }
      );

      onResaleComplete({
        type: 'marketplace',
        orderId: item.id,
        payoutAmount: res.data.price,
      });

      setSuccessResult({
        method: 'marketplace',
        amount: res.data.price,
        targetName: 'Lumière Retail Marketplace (Admin Curation Queue)',
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 403 && /marketplace pass/i.test(err.message)) {
        setSubModalReason(err.message);
        setShowSubModal(true);
      } else {
        setErrorMsg(
          err instanceof ApiClientError ? err.message : 'Unable to submit peer resale listing.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="shopkeeper-modal-overlay" onClick={() => !isSubmitting && onClose()}>
      <div
        className="shopkeeper-modal-dialog"
        style={{ maxWidth: '680px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shopkeeper-modal-header" style={{ flexShrink: 0 }}>
          <div className="shopkeeper-brand-info">
            <div className="shopkeeper-modal-avatar" style={{ background: 'rgba(255,255,255,0.14)', color: '#ffffff', fontFamily: 'Cinzel, serif' }}>
              ✦
            </div>
            <div>
              <div className="modal-title-row">
                <h3 className="shopkeeper-modal-name">RE-SELL CERTIFIED SOLITAIRE</h3>
                <span className="status-chip vault">Server-Verified Vault Asset</span>
              </div>
              <p className="shopkeeper-modal-subtitle">
                Choose Instant 96% Originating Boutique Buyback or Admin-Curated Peer Secondary Listing.
              </p>
            </div>
          </div>
          <button type="button" className="modal-close-btn" onClick={() => !isSubmitting && onClose()}>
            ✕
          </button>
        </div>

        {successResult ? (
          <div className="modal-scrollable-body" style={{ padding: '36px 24px', textAlign: 'center' }}>
            <div className="confirm-icon" style={{ margin: '0 auto 16px' }}>✓</div>
            <h4 className="confirm-title" style={{ fontSize: '20px', marginBottom: '8px' }}>
              {successResult.method === 'shopkeeper'
                ? 'BOUTIQUE BUYBACK EXECUTED'
                : 'SUBMITTED FOR ADMIN APPROVAL'}
            </h4>
            <p className="confirm-order-ref" style={{ marginBottom: '20px' }}>
              {item.orderNumber ?? item.id} • <strong>{item.itemName}</strong> ({item.carats})
            </p>
            <div className="confirm-refund-box" style={{ maxWidth: '440px', margin: '0 auto 24px' }}>
              <span className="refund-label">
                {successResult.method === 'shopkeeper'
                  ? `SERVER-COMPUTED 96% PAYOUT (${successResult.status ?? 'SETTLED'})`
                  : 'PROPOSED ASKING PRICE'}
              </span>
              <span className="refund-val">{successResult.amount}</span>
              <span className="refund-note">
                {successResult.method === 'shopkeeper'
                  ? `Credited to your Swiss Cash Vault from ${successResult.targetName}. Ownership transferred back to originating boutique.`
                  : 'Queued in Master Admin Curation Desk. Your identity stays anonymized behind your Collector Alias when live.'}
              </span>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={onClose} style={{ minWidth: '220px', padding: '12px 24px' }}>
              Close &amp; Return to Vault
            </button>
          </div>
        ) : (
          <>
            <div className="modal-scrollable-body" style={{ overflowY: 'auto', flex: 1, padding: '24px 28px' }}>
              {errorMsg && (
                <div style={{ padding: '10px 14px', marginBottom: '16px', borderRadius: '8px', background: 'rgba(220,38,38,0.2)', border: '1px solid rgba(248,113,113,0.5)', color: '#fecaca', fontSize: '12px' }}>
                  {errorMsg}
                </div>
              )}

              <div className="item-spec-summary-box" style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span className="stone-cert" style={{ display: 'block', marginBottom: '4px', color: '#c0c0c0' }}>
                      CERTIFIED VAULT ASSET • {item.orderNumber ?? item.id}
                    </span>
                    <h4 style={{ fontFamily: 'Cinzel, serif', fontSize: '18px', color: '#ffffff', margin: '0 0 6px' }}>
                      {item.itemName}
                    </h4>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <span className="spec-chip">{item.carats}</span>
                      <span className="spec-chip">{item.shape}</span>
                      <span className="cert-pill">{item.cert}</span>
                      <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.6)' }}>
                        Origin: <strong>{item.shopkeeperName}</strong>
                      </span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '9px', letterSpacing: '0.12em', color: 'rgba(255,255,255,0.5)', display: 'block' }}>
                      ORIGINAL VALUATION
                    </span>
                    <strong style={{ fontSize: '18px', color: '#ffffff', fontFamily: 'Cinzel, serif' }}>
                      {item.price}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="orders-toggle-pills" style={{ marginBottom: '20px' }}>
                <button
                  type="button"
                  className={`orders-pill-btn ${resaleMethod === 'shopkeeper' ? 'active' : ''}`}
                  onClick={() => setResaleMethod('shopkeeper')}
                  style={{ flex: 1, padding: '12px 14px', textAlign: 'left' }}
                >
                  <span>Option 1: 96% Buyback ({item.shopkeeperName})</span>
                </button>
                <button
                  type="button"
                  className={`orders-pill-btn ${resaleMethod === 'marketplace' ? 'active' : ''}`}
                  onClick={() => setResaleMethod('marketplace')}
                  style={{ flex: 1, padding: '12px 14px', textAlign: 'left' }}
                >
                  <span>Option 2: Put in Retail Marketplace</span>
                </button>
              </div>

              {resaleMethod === 'shopkeeper' ? (
                <div className="resale-method-card">
                  <div className="confirm-refund-box" style={{ margin: '0 0 16px' }}>
                    <span className="refund-label">GUARANTEED 96% BOUTIQUE BUYBACK (SERVER-AUTHORITATIVE)</span>
                    <span className="refund-val" style={{ fontSize: '26px' }}>{buybackFormatted}</span>
                    <span className="refund-note">
                      Calculated strictly on the server from your verified order ledger and settled directly from {item.shopkeeperName}&apos;s escrow liquidity reserve. No Admin approval required.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="resale-method-card">
                  <div className="form-group" style={{ marginBottom: '16px' }}>
                    <label className="form-label" htmlFor="asking-price-input">
                      DESIRED MARKETPLACE ASKING PRICE ($ USD)
                    </label>
                    <input
                      id="asking-price-input"
                      type="text"
                      className="form-input mono"
                      style={{ fontSize: '16px', fontWeight: 600, color: '#ffffff' }}
                      value={customPrice || askingPriceFormatted}
                      onChange={(e) => setCustomPrice(e.target.value)}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: '16px' }}>
                    <label className="form-label" htmlFor="seller-note-input">
                      COLLECTOR LISTING NOTE (OPTIONAL)
                    </label>
                    <input
                      id="seller-note-input"
                      type="text"
                      className="form-input"
                      value={sellerNote}
                      onChange={(e) => setSellerNote(e.target.value)}
                      placeholder="Stored continuously in Swiss Freeport Vault..."
                    />
                  </div>
                  <p style={{ fontSize: '11.5px', color: 'rgba(255,255,255,0.68)', lineHeight: 1.5 }}>
                    ✦ Peer Secondary Listings require Master Admin Curation approval before appearing on the Retail Marketplace. Your real identity is masked behind your Collector Alias.
                  </p>
                </div>
              )}
            </div>

            <div className="modal-sticky-footer" style={{ flexShrink: 0, padding: '16px 24px', background: '#090d14', borderTop: '1px solid rgba(255,255,255,0.12)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span style={{ fontSize: '9px', color: 'rgba(255,255,255,0.5)', display: 'block' }}>
                  {resaleMethod === 'shopkeeper' ? '96% INSTANT BUYBACK PAYOUT' : 'PROPOSED ASKING PRICE (ADMIN REVIEW)'}
                </span>
                <strong style={{ fontSize: '18px', color: '#ffffff', fontFamily: 'Cinzel, serif' }}>
                  {resaleMethod === 'shopkeeper' ? buybackFormatted : askingPriceFormatted}
                </strong>
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} disabled={isSubmitting}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={isSubmitting}
                  onClick={() =>
                    void (resaleMethod === 'shopkeeper'
                      ? handleExecuteBuyback()
                      : handlePublishToMarketplace())
                  }
                >
                  {isSubmitting
                    ? 'Processing...'
                    : resaleMethod === 'shopkeeper'
                    ? 'Execute 96% Buyback ➔'
                    : 'Submit for Admin Approval ➔'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <MarketplaceSubscriptionModal
        open={showSubModal}
        reason={subModalReason}
        onClose={() => setShowSubModal(false)}
        onActivated={() => {
          setShowSubModal(false);
          setSubModalReason(null);
          setErrorMsg(null);
          void handlePublishToMarketplace();
        }}
      />
    </div>
  );
}
