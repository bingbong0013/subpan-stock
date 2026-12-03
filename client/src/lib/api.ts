import type { PortfolioPayload } from './types';

let passcode = sessionStorage.getItem('subpan_passcode') || '';

export function setPasscode(code: string) {
  passcode = code;
  if (code) sessionStorage.setItem('subpan_passcode', code);
  else sessionStorage.removeItem('subpan_passcode');
}

export function getPasscode(): string {
  return passcode;
}

export function subscribePortfolioStream(
  onPortfolio: (data: PortfolioPayload) => void,
  onStatus?: (connected: boolean) => void,
): () => void {
  const qs = passcode ? `?passcode=${encodeURIComponent(passcode)}` : '';
  const es = new EventSource(`/api/stream${qs}`);

  es.addEventListener('connected', () => onStatus?.(true));
  es.addEventListener('portfolio', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as PortfolioPayload;
      onPortfolio(parsed);
      onStatus?.(true);
    } catch {
      // ignore malformed event
    }
  });
  es.onerror = () => {
    onStatus?.(false);
  };

  return () => {
    onStatus?.(false);
    es.close();
  };
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...(passcode ? { 'x-app-passcode': passcode } : {}),
  };
  const res = await fetch(url, { ...init, headers: { ...headers, ...(init?.headers as any) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data?.error || data?.message || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data?.error;
    throw err;
  }
  return data as T;
}

export const api = {
  authStatus: () => req<{ required: boolean }>('/api/auth/status'),
  getPortfolio: (demo = false) => req<PortfolioPayload>(`/api/portfolio${demo ? '?demo=true' : ''}`),
  syncAll: (connectionId?: string) =>
    req<{ ok: boolean; results: any[] }>('/api/sync', {
      method: 'POST',
      body: JSON.stringify(connectionId ? { connectionId } : {}),
    }),
  testConnection: (payload: {
    broker: 'namuh' | 'meritz';
    appKey: string;
    appSecret: string;
    env?: 'live' | 'mock';
    macAddress?: string;
  }) =>
    req<{ ok: boolean; message: string; accounts?: any[]; info?: any }>('/api/connections/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  saveConnection: (payload: {
    id?: string;
    broker: 'namuh' | 'meritz';
    label?: string;
    env?: 'live' | 'mock';
    appKey: string;
    appSecret: string;
    accountNo?: string;
    macAddress?: string;
    syncNow?: boolean;
  }) =>
    req<{ ok: boolean; connection: any; syncResult?: any }>('/api/connections', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteConnection: (id: string) =>
    req<{ ok: boolean }>(`/api/connections/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  addTrade: (payload: any) =>
    req<{ ok: boolean; trade: any }>('/api/trades', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteTrade: (id: string) =>
    req<{ ok: boolean }>(`/api/trades/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updateSettings: (payload: any) =>
    req<{ ok: boolean; settings: any }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
