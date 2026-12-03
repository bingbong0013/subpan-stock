import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { decryptText, encryptText, generateDefaultMac, maskSecret } from './crypto.js';
import type {
  AppSettings,
  BalanceSnapshot,
  BrokerCredentialRecord,
  BrokerId,
  BrokerPublicInfo,
  CashBalance,
  Holding,
  StoreData,
  TradeRecord,
} from './types.js';

const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

const DEFAULT_SETTINGS: AppSettings = {
  autoSyncMinutes: 30,
  liveSyncSeconds: 30,
  usdKrwFallback: 1385,
  hideZeroHoldings: true,
  demoMode: true,
};

function defaultStore(): StoreData {
  return {
    connections: [],
    holdings: [],
    cashBalances: [],
    trades: [],
    snapshots: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

let memoryStore: StoreData | null = null;

export function loadStore(): StoreData {
  if (memoryStore) return memoryStore;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  let loaded: StoreData;
  if (fs.existsSync(STORE_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
      loaded = {
        ...defaultStore(),
        ...parsed,
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      };
    } catch {
      loaded = defaultStore();
    }
  } else {
    loaded = defaultStore();
  }

  memoryStore = loaded;
  // Bootstrap from env vars if no connections exist yet
  bootstrapFromEnv(loaded);
  return loaded;
}

function bootstrapFromEnv(store: StoreData) {
  let changed = false;
  const nhKey = (process.env.NHPLUG_APP_KEY || '').trim();
  const nhSec = (process.env.NHPLUG_APP_SECRET || '').trim();
  if (nhKey && nhSec && !store.connections.some((c) => c.broker === 'namuh')) {
    store.connections.push({
      id: 'env-namuh',
      broker: 'namuh',
      label: '나무증권',
      env: process.env.NHPLUG_ENV === 'mock' ? 'mock' : 'live',
      appKeyEnc: encryptText(nhKey),
      appSecretEnc: encryptText(nhSec),
      accountNo: (process.env.NHPLUG_ACCOUNT_NO || '').trim() || undefined,
      enabled: true,
      lastStatus: 'never',
    });
    store.settings.demoMode = false;
    changed = true;
  }

  const mzKey = (process.env.MERITZ_APP_KEY || '').trim();
  const mzSec = (process.env.MERITZ_APP_SECRET || '').trim();
  if (mzKey && mzSec && !store.connections.some((c) => c.broker === 'meritz')) {
    store.connections.push({
      id: 'env-meritz',
      broker: 'meritz',
      label: '메리츠증권',
      env: 'live',
      appKeyEnc: encryptText(mzKey),
      appSecretEnc: encryptText(mzSec),
      macAddress: (process.env.MERITZ_MAC_ADDRESS || '').trim() || generateDefaultMac(),
      enabled: true,
      lastStatus: 'never',
    });
    store.settings.demoMode = false;
    changed = true;
  }

  if (changed) saveStore(store);
}

export function saveStore(store: StoreData) {
  memoryStore = store;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, STORE_FILE);
}

export function toPublicConnection(c: BrokerCredentialRecord): BrokerPublicInfo {
  let masked = '••••';
  try {
    masked = maskSecret(decryptText(c.appKeyEnc));
  } catch {
    masked = '••••';
  }
  return {
    id: c.id,
    broker: c.broker,
    label: c.label,
    env: c.env,
    appKeyMasked: masked,
    accountNo: c.accountNo,
    macAddress: c.macAddress,
    enabled: c.enabled,
    lastSyncedAt: c.lastSyncedAt,
    lastStatus: c.lastStatus,
    lastError: c.lastError,
    accounts: c.accounts,
  };
}

export function upsertConnection(input: {
  id?: string;
  broker: BrokerId;
  label?: string;
  env?: 'live' | 'mock';
  appKey: string;
  appSecret: string;
  accountNo?: string;
  macAddress?: string;
}): BrokerCredentialRecord {
  const store = loadStore();
  let existing = input.id ? store.connections.find((c) => c.id === input.id) : undefined;
  if (!existing && input.appKey.trim()) {
    // Prevent duplicate entries for the same broker + appKey
    const trimmedKey = input.appKey.trim();
    existing = store.connections.find((c) => {
      if (c.broker !== input.broker) return false;
      try {
        return decryptText(c.appKeyEnc) === trimmedKey;
      } catch {
        return false;
      }
    });
  }

  if (existing) {
    existing.label = input.label?.trim() || existing.label;
    existing.env = input.env || existing.env;
    if (input.appKey.trim()) existing.appKeyEnc = encryptText(input.appKey.trim());
    if (input.appSecret.trim()) existing.appSecretEnc = encryptText(input.appSecret.trim());
    if (input.accountNo !== undefined) existing.accountNo = input.accountNo.trim() || undefined;
    if (input.macAddress !== undefined) existing.macAddress = input.macAddress.trim() || generateDefaultMac();
    saveStore(store);
    return existing;
  }

  const record: BrokerCredentialRecord = {
    id: `${input.broker}-${crypto.randomBytes(4).toString('hex')}`,
    broker: input.broker,
    label: input.label?.trim() || (input.broker === 'namuh' ? '나무증권' : '메리츠증권'),
    env: input.env || 'live',
    appKeyEnc: encryptText(input.appKey.trim()),
    appSecretEnc: encryptText(input.appSecret.trim()),
    accountNo: input.accountNo?.trim() || undefined,
    macAddress: input.broker === 'meritz' ? (input.macAddress?.trim() || generateDefaultMac()) : undefined,
    enabled: true,
    lastStatus: 'never',
  };
  store.connections.push(record);
  store.settings.demoMode = false;
  saveStore(store);
  return record;
}

export function deleteConnection(id: string) {
  const store = loadStore();
  store.connections = store.connections.filter((c) => c.id !== id);
  store.holdings = store.holdings.filter((h) => h.connectionId !== id);
  store.cashBalances = store.cashBalances.filter((c) => c.connectionId !== id);
  store.trades = store.trades.filter((t) => t.connectionId !== id || t.source === 'manual');
  saveStore(store);
}

export function applySyncResult(
  connectionId: string,
  result: {
    holdings: Holding[];
    cash: CashBalance;
    trades: TradeRecord[];
    accounts?: BrokerCredentialRecord['accounts'];
  },
) {
  const store = loadStore();
  const conn = store.connections.find((c) => c.id === connectionId);
  if (!conn) return;

  // Detect position diffs for brokers that don't return full trade history (e.g. Namuh)
  const prevHoldings = store.holdings.filter((h) => h.connectionId === connectionId);
  if (prevHoldings.length > 0 && result.trades.length === 0) {
    const prevMap = new Map(prevHoldings.map((h) => [h.symbol, h]));
    const nextMap = new Map(result.holdings.map((h) => [h.symbol, h]));
    const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');

    for (const [sym, nextH] of nextMap) {
      const prevH = prevMap.get(sym);
      const diff = nextH.quantity - (prevH?.quantity || 0);
      if (Math.abs(diff) > 1e-6) {
        store.trades.unshift({
          id: `diff:${connectionId}:${sym}:${Date.now()}`,
          connectionId,
          broker: conn.broker,
          brokerLabel: conn.label,
          market: nextH.market,
          type: diff > 0 ? 'BUY' : 'SELL',
          symbol: sym,
          name: nextH.name,
          quantity: Math.abs(diff),
          price: nextH.currentPrice,
          currency: nextH.currency,
          amountKrw: Math.round(Math.abs(diff) * nextH.currentPrice * nextH.fxRate),
          feeKrw: 0,
          taxKrw: 0,
          executedAt: nowStr,
          note: '잔고 변동 자동 감지',
          source: 'api',
        });
      }
    }
  }

  // Replace holdings & cash for this connection
  store.holdings = [
    ...store.holdings.filter((h) => h.connectionId !== connectionId),
    ...result.holdings,
  ];
  store.cashBalances = [
    ...store.cashBalances.filter((c) => c.connectionId !== connectionId),
    result.cash,
  ];

  // Merge API trades (deduplicate by id, keep manual trades)
  const existingIds = new Set(store.trades.map((t) => t.id));
  for (const t of result.trades) {
    if (!existingIds.has(t.id)) {
      store.trades.push(t);
      existingIds.add(t.id);
    }
  }
  store.trades.sort((a, b) => b.executedAt.localeCompare(a.executedAt));

  conn.lastSyncedAt = new Date().toISOString();
  conn.lastStatus = 'ok';
  conn.lastError = undefined;
  if (result.accounts) conn.accounts = result.accounts;

  recordDailySnapshot(store);
  saveStore(store);
}

export function recordDailySnapshot(store: StoreData) {
  const totalEvalKrw = store.holdings.reduce((s, h) => s + h.evalKrw, 0);
  const totalInvestedKrw = store.holdings.reduce((s, h) => s + h.investedKrw, 0);
  const totalCashKrw = store.cashBalances.reduce((s, c) => s + c.totalCashKrw, 0);
  const totalAssetKrw = totalEvalKrw + totalCashKrw;
  const totalProfitKrw = totalEvalKrw - totalInvestedKrw;
  const profitRate = totalInvestedKrw > 0 ? (totalProfitKrw / totalInvestedKrw) * 100 : 0;

  const byBroker: BalanceSnapshot['byBroker'] = {};
  for (const b of ['namuh', 'meritz'] as const) {
    const bh = store.holdings.filter((h) => h.broker === b);
    const bc = store.cashBalances.filter((c) => c.broker === b);
    const evalKrw = bh.reduce((s, h) => s + h.evalKrw, 0);
    const investedKrw = bh.reduce((s, h) => s + h.investedKrw, 0);
    const cashKrw = bc.reduce((s, c) => s + c.totalCashKrw, 0);
    if (evalKrw > 0 || cashKrw > 0) {
      byBroker[b] = { assetKrw: evalKrw + cashKrw, investedKrw, evalKrw, cashKrw };
    }
  }

  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const snap: BalanceSnapshot = {
    date: dateStr,
    timestamp: now.toISOString(),
    totalAssetKrw,
    totalInvestedKrw,
    totalEvalKrw,
    totalCashKrw,
    totalProfitKrw,
    profitRate: Number(profitRate.toFixed(2)),
    byBroker,
  };

  const idx = store.snapshots.findIndex((s) => s.date === dateStr);
  if (idx >= 0) store.snapshots[idx] = snap;
  else store.snapshots.push(snap);
  store.snapshots.sort((a, b) => a.date.localeCompare(b.date));
}
