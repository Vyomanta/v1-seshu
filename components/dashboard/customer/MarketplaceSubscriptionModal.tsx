'use client';

import React, { useState } from 'react';
import { apiRequest, ApiClientError } from '@/lib/client/api';

export interface MarketplaceSubscriptionState {
  active: boolean;
  razorpayConfigured: boolean;
  subscription: {
    id: string;
    plan: 'MONTHLY' | 'ANNUAL';
    status: string;
    displayUsd: number;
    currency: string;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
  } | null;
}

interface OrderResponse {
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  plan: 'MONTHLY' | 'ANNUAL';
  planName: string;
  customerName: string;
  customerEmail: string;
}

interface RazorpayPaymentResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (resp: { error?: { description?: string } }) => void) => void;
}

interface RazorpayConstructor {
  new (options: Record<string, unknown>): RazorpayInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let razorpayScriptPromise: Promise<boolean> | null = null;

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

interface MarketplaceSubscriptionModalProps {
  open: boolean;
  reason?: string | null;
  onClose: () => void;
  onActivated: (subscription: MarketplaceSubscriptionState) => void;
}

export default function MarketplaceSubscriptionModal({
  open,
  reason,
  onClose,
  onActivated,
}: MarketplaceSubscriptionModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<'MONTHLY' | 'ANNUAL'>('ANNUAL');
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleCheckout = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusNote('Preparing secure Razorpay checkout...');

    try {
      const sdkLoaded = await loadRazorpayCheckoutScript();
      if (!sdkLoaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout script. Check your internet connection.');
      }

      const orderRes = await apiRequest<OrderResponse>('/api/v1/customer/subscription/order', {
        method: 'POST',
        body: { plan: selectedPlan },
      });

      const order = orderRes.data;
      setStatusNote('Waiting for Razorpay payment confirmation...');

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'Lumière Haute Joaillerie',
        description: order.planName,
        order_id: order.orderId,
        prefill: {
          name: order.customerName,
          email: order.customerEmail,
        },
        theme: {
          color: '#0B1B17',
        },
        modal: {
          ondismiss: () => {
            setBusy(false);
            setStatusNote(null);
          },
        },
        handler: async (payment: RazorpayPaymentResponse) => {
          try {
            setStatusNote('Verifying cryptographic payment signature...');
            const verifyRes = await apiRequest<MarketplaceSubscriptionState>(
              '/api/v1/customer/subscription/verify',
              {
                method: 'POST',
                body: {
                  razorpayOrderId: payment.razorpay_order_id,
                  razorpayPaymentId: payment.razorpay_payment_id,
                  razorpaySignature: payment.razorpay_signature,
                },
              }
            );
            setBusy(false);
            setStatusNote(null);
            onActivated(verifyRes.data);
          } catch (verifyErr) {
            setBusy(false);
            setStatusNote(null);
            setErrorMsg(
              verifyErr instanceof ApiClientError
                ? verifyErr.message
                : 'Payment verification failed. Contact concierge with your payment ID.'
            );
          }
        },
      });

      rzp.on('payment.failed', (resp) => {
        setBusy(false);
        setStatusNote(null);
        setErrorMsg(resp?.error?.description || 'Razorpay payment was declined or failed.');
      });

      rzp.open();
    } catch (err) {
      setBusy(false);
      setStatusNote(null);
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to initiate Razorpay checkout.'
      );
    }
  };

  return (
    <div
      className="shopkeeper-modal-overlay"
      onClick={() => !busy && onClose()}
      style={{ zIndex: 1200 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '640px',
          background: '#FAF8F5',
          borderRadius: '18px',
          border: '1px solid #E2DBD0',
          boxShadow: '0 28px 80px rgba(11, 27, 23, 0.38)',
          overflow: 'hidden',
          color: '#0B1B17',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '22px 26px',
            background: '#0B1B17',
            color: '#FAF8F5',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '16px',
          }}
        >
          <div>
            <span
              style={{
                display: 'inline-block',
                fontSize: '10px',
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: '#D4B475',
                fontWeight: 700,
                marginBottom: '6px',
              }}
            >
              LUMIÈRE COLLECTOR MEMBERSHIP
            </span>
            <h3
              style={{
                fontFamily: 'Cinzel, serif',
                fontSize: '20px',
                margin: 0,
                color: '#FFFFFF',
                letterSpacing: '0.03em',
              }}
            >
              Retail Marketplace Pass
            </h3>
            <p
              style={{
                margin: '6px 0 0',
                fontSize: '12.5px',
                color: 'rgba(250,248,245,0.75)',
                lineHeight: 1.45,
              }}
            >
              Unlock instant escrow acquisitions of GIA-certified solitaires and peer-to-peer secondary resale listings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => !busy && onClose()}
            aria-label="Close subscription modal"
            style={{
              background: 'rgba(255,255,255,0.1)',
              border: '1px solid rgba(255,255,255,0.18)',
              color: '#FFFFFF',
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              cursor: busy ? 'not-allowed' : 'pointer',
              flexShrink: 0,
            }}
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '24px 26px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {reason && (
            <div
              style={{
                padding: '11px 14px',
                borderRadius: '10px',
                background: '#FEF7E7',
                border: '1px solid #E8D2A2',
                color: '#7A5917',
                fontSize: '12.5px',
                lineHeight: 1.45,
              }}
            >
              <strong>Marketplace Pass Required:</strong> {reason}
            </div>
          )}

          {errorMsg && (
            <div
              style={{
                padding: '11px 14px',
                borderRadius: '10px',
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#991B1B',
                fontSize: '12.5px',
                lineHeight: 1.45,
              }}
            >
              {errorMsg}
            </div>
          )}

          {/* Two Plan Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '14px',
            }}
          >
            {/* Monthly Plan */}
            <button
              type="button"
              onClick={() => setSelectedPlan('MONTHLY')}
              disabled={busy}
              style={{
                textAlign: 'left',
                padding: '18px',
                borderRadius: '14px',
                background: selectedPlan === 'MONTHLY' ? '#FFFFFF' : '#F4F0E8',
                border:
                  selectedPlan === 'MONTHLY' ? '2px solid #0B1B17' : '1px solid #DDD5C7',
                cursor: busy ? 'not-allowed' : 'pointer',
                transition: 'all 0.15s ease',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: '#57655E',
                  }}
                >
                  Monthly Pass
                </span>
                <span
                  style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    border: selectedPlan === 'MONTHLY' ? '5px solid #0B1B17' : '2px solid #A8A095',
                    background: '#FFFFFF',
                  }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                <strong style={{ fontFamily: 'Cinzel, serif', fontSize: '26px', color: '#0B1B17' }}>
                  $49
                </strong>
                <span style={{ fontSize: '12px', color: '#57655E' }}>/ month</span>
              </div>
              <span style={{ fontSize: '11.5px', color: '#9E8047', fontWeight: 600 }}>
                Billed ₹4,199 INR via Razorpay · 30 days
              </span>
              <span style={{ fontSize: '11.5px', color: '#4A5650', lineHeight: 1.45 }}>
                Flexible monthly access to buy curated solitaires and list vault stones for peer resale.
              </span>
            </button>

            {/* Annual Plan */}
            <button
              type="button"
              onClick={() => setSelectedPlan('ANNUAL')}
              disabled={busy}
              style={{
                textAlign: 'left',
                padding: '18px',
                borderRadius: '14px',
                background: selectedPlan === 'ANNUAL' ? '#FFFFFF' : '#F4F0E8',
                border:
                  selectedPlan === 'ANNUAL' ? '2px solid #0B1B17' : '1px solid #DDD5C7',
                cursor: busy ? 'not-allowed' : 'pointer',
                transition: 'all 0.15s ease',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                position: 'relative',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      letterSpacing: '0.1em',
                      textTransform: 'uppercase',
                      color: '#57655E',
                    }}
                  >
                    Annual Pass
                  </span>
                  <span
                    style={{
                      fontSize: '9.5px',
                      fontWeight: 700,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      background: '#0B1B17',
                      color: '#E6C88B',
                      padding: '2px 7px',
                      borderRadius: '999px',
                    }}
                  >
                    Save 2 Months
                  </span>
                </div>
                <span
                  style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    border: selectedPlan === 'ANNUAL' ? '5px solid #0B1B17' : '2px solid #A8A095',
                    background: '#FFFFFF',
                    flexShrink: 0,
                  }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                <strong style={{ fontFamily: 'Cinzel, serif', fontSize: '26px', color: '#0B1B17' }}>
                  $490
                </strong>
                <span style={{ fontSize: '12px', color: '#57655E' }}>/ year</span>
              </div>
              <span style={{ fontSize: '11.5px', color: '#9E8047', fontWeight: 600 }}>
                Billed ₹41,990 INR via Razorpay · 365 days
              </span>
              <span style={{ fontSize: '11.5px', color: '#4A5650', lineHeight: 1.45 }}>
                Full-year collector pass with priority escrow settlement &amp; unlimited peer resale listings.
              </span>
            </button>
          </div>

          {/* Benefits Strip */}
          <div
            style={{
              padding: '12px 16px',
              borderRadius: '12px',
              background: '#FFFFFF',
              border: '1px solid #E6DFD3',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: '8px',
              fontSize: '11.5px',
              color: '#34403A',
            }}
          >
            <div>✓ Buy GIA-certified solitaires</div>
            <div>✓ List stones for peer resale</div>
            <div>✓ Swiss Freeport &amp; Armored Courier</div>
            <div>✓ UPI, Cards &amp; Netbanking via Razorpay</div>
          </div>

          {/* Footer CTA */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              paddingTop: '6px',
            }}
          >
            <span style={{ fontSize: '11.5px', color: '#5F6D66' }}>
              {statusNote || 'Secured by Razorpay · Cryptographic HMAC verification'}
            </span>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                style={{
                  padding: '10px 16px',
                  borderRadius: '10px',
                  border: '1px solid #D4CCC0',
                  background: '#FFFFFF',
                  color: '#2B3731',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: busy ? 'not-allowed' : 'pointer',
                }}
              >
                Not Now
              </button>
              <button
                type="button"
                onClick={() => void handleCheckout()}
                disabled={busy}
                style={{
                  padding: '10px 20px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#0B1B17',
                  color: '#FAF8F5',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  letterSpacing: '0.03em',
                  cursor: busy ? 'wait' : 'pointer',
                }}
              >
                {busy
                  ? 'Processing...'
                  : selectedPlan === 'ANNUAL'
                    ? 'Pay ₹41,990 ($490/yr) via Razorpay ➔'
                    : 'Pay ₹4,199 ($49/mo) via Razorpay ➔'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
