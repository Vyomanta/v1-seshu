'use client';

import { useCallback, useEffect, useState } from 'react';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiEnvelope<T, M = Record<string, unknown>> {
  data: T;
  meta?: M;
}

export async function apiRequest<T, M = Record<string, unknown>>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    idempotencyKey?: string;
  } = {}
): Promise<ApiEnvelope<T, M>> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    credentials: 'same-origin',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });

  const payload = await res.json().catch(() => ({}));

  if (!res.ok) {
    const errObj = payload?.error ?? {};
    throw new ApiClientError(
      res.status,
      errObj.code ?? 'REQUEST_FAILED',
      errObj.message ?? `Request failed with status ${res.status}`,
      errObj.details
    );
  }

  return payload as ApiEnvelope<T, M>;
}

export interface SessionMeData {
  user: {
    id: string;
    email: string;
    fullName: string;
    collectorAlias: string | null;
    role: 'CUSTOMER' | 'SHOPKEEPER' | 'TRADER' | 'ADMIN';
    kycStatus: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'SUSPENDED';
    organizationId: string | null;
    organizationName: string | null;
    organizationCode: string | null;
    organizationType: 'BOUTIQUE' | 'TRADING_HOUSE' | 'CUSTODIAN' | null;
  };
  escrow: {
    availableCents: string;
    lockedCents: string;
    availableFormatted: string;
    lockedFormatted: string;
  } | null;
  unreadNotifications: number;
  dashboardPath: string;
}

export function useAuthSession() {
  const [session, setSession] = useState<SessionMeData | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await apiRequest<SessionMeData>('/api/v1/auth/me');
      setSession(res.data);
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/v1/auth/logout', { method: 'POST' });
    } finally {
      window.location.href = '/';
    }
  }, []);

  return { session, loading, refresh, logout };
}

export function createIdempotencyKey(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
