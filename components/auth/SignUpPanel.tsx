'use client';

import React, { useState } from 'react';
import FormInput from './FormInput';
import { apiRequest, ApiClientError } from '@/lib/client/api';

interface SignUpPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onSwitchToLogin: () => void;
}

export default function SignUpPanel({
  isOpen,
  onClose,
  onSwitchToLogin,
}: SignUpPanelProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await apiRequest<{ redirectTo: string }>('/api/v1/auth/register', {
        method: 'POST',
        body: { fullName, email, password },
      });

      setSuccess(true);
      window.location.href = res.data.redirectTo;
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Registration failed. Please check your details and try again.');
      }
      setSubmitting(false);
    }
  };

  return (
    <aside
      id="auth-panel-signup"
      className={`side-auth-panel side-panel-right ${isOpen ? 'open' : ''}`}
      aria-label="Sign Up Form"
    >
      <div className="side-panel-inner">
        <button
          className="side-close-btn"
          type="button"
          aria-label="Close"
          onClick={onClose}
        >
          &times;
        </button>
        <div className="side-panel-emblem">✦</div>
        <div className="side-panel-eyebrow">DIGITAL ATELIER • NEW COLLECTOR</div>
        <h3 className="side-panel-title">CREATE VAULT ACCESS</h3>
        <p className="side-panel-subtitle">
          Register as a private solitaire collector backed by Swiss GIA vault custody.
        </p>

        {errorMsg && (
          <div
            role="alert"
            style={{
              padding: '10px 12px',
              marginBottom: '12px',
              borderRadius: '8px',
              background: 'rgba(220, 38, 38, 0.16)',
              border: '1px solid rgba(248, 113, 113, 0.45)',
              color: '#fecaca',
              fontSize: '12px',
            }}
          >
            {errorMsg}
          </div>
        )}

        <form id="signup-form" className="auth-form" onSubmit={handleSubmit}>
          <FormInput
            id="signup-name"
            label="Full Legal Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Lord / Lady Sterling"
            autoComplete="name"
          />
          <FormInput
            id="signup-email"
            label="Private Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="collector@lumiere.ch"
            autoComplete="email"
          />
          <FormInput
            id="signup-password"
            label="Vault Passcode (Min 8 Characters)"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••••"
            autoComplete="new-password"
          />

          <button
            type="submit"
            id="signup-submit-btn"
            className="btn btn-primary btn-block"
            disabled={submitting}
          >
            <span>
              {success ? '✓ Vault Created • Redirecting...' : submitting ? 'Provisioning Vault...' : 'Create Collector Account'}
            </span>
            {!submitting && !success && (
              <svg className="btn-arrow" viewBox="0 0 16 16" fill="none">
                <path
                  d="M3.333 8h9.334M8.667 4l4 4-4 4"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        </form>

        <div className="side-panel-switch">
          <span>Already an investor?</span>
          <button type="button" className="switch-link" onClick={onSwitchToLogin}>
            Log In to Vault
          </button>
        </div>

        <div className="side-panel-footer">
          <span>✦ Swiss Insured Custody • Zurich • Geneva ✦</span>
        </div>
      </div>
    </aside>
  );
}
