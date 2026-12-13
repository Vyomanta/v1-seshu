'use client';

import React, { useState } from 'react';
import FormInput from './FormInput';
import { apiRequest, ApiClientError } from '@/lib/client/api';

interface LoginPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onSwitchToSignUp: () => void;
}

/**
 * Clean Credential-Only Vault Login.
 * Zero demo role buttons or hardcoded passwords — the server verifies credentials
 * against PostgreSQL and routes strictly to the account's single authorized portal.
 */
export default function LoginPanel({
  isOpen,
  onClose,
  onSwitchToSignUp,
}: LoginPanelProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await apiRequest<{
        user: { fullName: string; role: string };
        redirectTo: string;
      }>('/api/v1/auth/login', {
        method: 'POST',
        body: { email, password },
      });

      setSuccessMsg('✓ Verified • Opening Your Authorized Terminal...');
      window.location.href = res.data.redirectTo;
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Unable to sign in right now. Please check your credentials.');
      }
      setSubmitting(false);
    }
  };

  return (
    <aside
      id="auth-panel-login"
      className={`side-auth-panel side-panel-left ${isOpen ? 'open' : ''}`}
      aria-label="Login Form"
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
        <div className="side-panel-eyebrow">HAUTE JOAILLERIE • ACCESS VAULT</div>
        <h3 className="side-panel-title">VAULT AUTHENTICATION</h3>
        <p className="side-panel-subtitle">
          Enter your registered credentials. You will be routed exclusively into your verified portal.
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

        <form id="login-form" className="auth-form" onSubmit={handleSubmit}>
          <FormInput
            id="login-email"
            label="Registered Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@lumiere.ch"
            autoComplete="email"
          />
          <FormInput
            id="login-password"
            label="Private Security Passkey"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••••"
            autoComplete="current-password"
          />

          <button
            type="submit"
            id="login-submit-btn"
            className="btn btn-primary btn-block"
            disabled={submitting}
          >
            <span>
              {successMsg
                ? successMsg
                : submitting
                ? 'Authenticating Security Passkey...'
                : 'Sign In to Vault'}
            </span>
            {!submitting && !successMsg && (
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
          <span>New private collector?</span>
          <button type="button" className="switch-link" onClick={onSwitchToSignUp}>
            Create Collector Account
          </button>
        </div>

        <div className="side-panel-footer">
          <span>✦ Server-Verified Sessions • Strictly Role-Isolated Access ✦</span>
        </div>
      </div>
    </aside>
  );
}
