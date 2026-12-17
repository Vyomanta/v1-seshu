import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import {
  MARKETPLACE_PLANS,
  verifyRazorpaySignature,
} from '@/lib/server/services/subscription.service';

describe('Marketplace Subscription — Razorpay HMAC-SHA256 & Plan Integrity', () => {
  const testSecret = 'rzp_test_secret_9a8b7c6d5e4f';
  const testOrderId = 'order_Q9xYzAbCdEf123';
  const testPaymentId = 'pay_Q9xYzAbCdEf999';

  const makeValidSignature = (orderId: string, paymentId: string, secret: string) =>
    crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');

  it('accepts a cryptographically valid Razorpay HMAC-SHA256 signature', () => {
    const sig = makeValidSignature(testOrderId, testPaymentId, testSecret);
    expect(verifyRazorpaySignature(testOrderId, testPaymentId, sig, testSecret)).toBe(true);
  });

  it('rejects a tampered payment ID or order ID', () => {
    const sig = makeValidSignature(testOrderId, testPaymentId, testSecret);
    expect(verifyRazorpaySignature(testOrderId, 'pay_tampered_000', sig, testSecret)).toBe(false);
    expect(verifyRazorpaySignature('order_tampered_000', testPaymentId, sig, testSecret)).toBe(false);
  });

  it('rejects a signature computed with the wrong secret', () => {
    const sig = makeValidSignature(testOrderId, testPaymentId, 'wrong_secret');
    expect(verifyRazorpaySignature(testOrderId, testPaymentId, sig, testSecret)).toBe(false);
  });

  it('rejects empty or wrong-length signatures without throwing', () => {
    expect(verifyRazorpaySignature(testOrderId, testPaymentId, '', testSecret)).toBe(false);
    expect(verifyRazorpaySignature(testOrderId, testPaymentId, 'deadbeef', testSecret)).toBe(false);
  });

  it('defines accurate Monthly ($49/mo · ₹4,199 · 30d) and Annual ($490/yr · ₹41,990 · 365d) plans', () => {
    expect(MARKETPLACE_PLANS.MONTHLY.priceUsd).toBe(49);
    expect(MARKETPLACE_PLANS.MONTHLY.amountInrPaise).toBe(419900);
    expect(MARKETPLACE_PLANS.MONTHLY.durationDays).toBe(30);

    expect(MARKETPLACE_PLANS.ANNUAL.priceUsd).toBe(490);
    expect(MARKETPLACE_PLANS.ANNUAL.amountInrPaise).toBe(4199000);
    expect(MARKETPLACE_PLANS.ANNUAL.durationDays).toBe(365);
  });
});
