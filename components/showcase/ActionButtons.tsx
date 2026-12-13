'use client';

import React from 'react';

interface ActionButtonsProps {
  onOpenAuth: (mode: 'signup' | 'login') => void;
}

export default function ActionButtons({ onOpenAuth }: ActionButtonsProps) {
  return (
    <div className="app-actions">
      <button
        id="btn-signin"
        className="btn btn-primary"
        type="button"
        onClick={() => onOpenAuth('signup')}
      >
        <span>Sign Up</span>
        <svg className="btn-arrow" viewBox="0 0 16 16" fill="none">
          <path
            d="M3.333 8h9.334M8.667 4l4 4-4 4"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <button
        id="btn-login"
        className="btn btn-secondary"
        type="button"
        onClick={() => onOpenAuth('login')}
      >
        <span>Login</span>
      </button>
    </div>
  );
}

