'use client';

import React from 'react';
import SignUpPanel from './SignUpPanel';
import LoginPanel from './LoginPanel';

interface AuthPanelsProps {
  activeAuthMode: 'signup' | 'login' | null;
  onClose: () => void;
  onSwitch: (mode: 'signup' | 'login') => void;
}

export default function AuthPanels({
  activeAuthMode,
  onClose,
  onSwitch,
}: AuthPanelsProps) {
  return (
    <>
      <SignUpPanel
        isOpen={activeAuthMode === 'signup'}
        onClose={onClose}
        onSwitchToLogin={() => onSwitch('login')}
      />
      <LoginPanel
        isOpen={activeAuthMode === 'login'}
        onClose={onClose}
        onSwitchToSignUp={() => onSwitch('signup')}
      />
    </>
  );
}

