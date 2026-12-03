import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { decryptText } from './crypto.js';
import {
  applySyncResult,
  deleteConnection,
  loadStore,
  saveStore,
  toPublicConnection,
  upsertConnection,
} from './store.js';
import { listNamuhAccounts, syncNamuhAccount } from './brokers/namuh.js';
import { syncMeritzAccount, testMeritzConnection } from './brokers/meritz.js';
import { buildDemoPortfolio } from './demoData.js';
import type { BrokerCredentialRecord, TradeRecord } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const APP_PASSCODE = (process.env.APP_PASSCODE || '').trim();

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Health check (always public for Coolify)
app.get('/api/health', (_req, res) => {
  const store = loadStore();
  res.json({
    ok: true,
    service: 'subpan-stock',
    connections: store.connections.length,
    timestamp: new Date().toISOString(),
  });
});

// Optional passcode middleware
app.get('/api/auth/status', (_req, res) => {
  res.json({ required: Boolean(APP_PASSCODE) });
});

app.use('/api', (req, res, next) => {
  if (!APP_PASSCODE || req.path === '/health' || req.path === '/auth/status') return next();
  const provided = String(req.headers['x-app-passcode'] || '').trim();
  if (provided !== APP_PASSCODE) {
    res.status(401).json({ error: 'PASSCODE_REQUIRED', message: '접근 비밀번호가 필요합니다.' });
    return;
  }
  next();
});

async function runSyncForConnection(conn: BrokerCredentialRecord) {
  const store = loadStore();
  const appKey = decryptText(conn.appKeyEnc);
  const appSecret = decryptText(conn.appSecretEnc);

  try {
    if (conn.broker === 'namuh') {
      const result = await syncNamuhAccount({
        connectionId: conn.id,
        label: conn.label,
        appKey,
        appSecret,
        env: conn.env,
        accountNo: conn.accountNo,
        usdKrwFallback: store.settings.usdKrwFallback,
      });
      applySyncResult(conn.id, result);
      return { id: conn.id, ok: true, holdingsCount: result.holdings.length };
    } else {
      const result = await syncMeritzAccount({
        connectionId: conn.id,
        label: conn.label,
        appKey,
        appSecret,
        macAddress: conn.macAddress,
        usdKrwFallback: store.settings.usdKrwFallback,
      });
      applySyncResult(conn.id, result);
      return { id: conn.id, ok: true, holdingsCount: result.holdings.length };
    }
  } catch (err: any) {
    const s = loadStore();
    const target = s.connections.find((c) => c.id === conn.id);
    if (target) {
      target.lastStatus = 'error';
      target.lastError = err?.message || String(err);
      saveStore(s);
    }
    return { id: conn.id, ok: false, error: err?.message || String(err) };
  }
}

// Portfolio Overview & Unified Data
app.get('/api/portfolio', (req, res) => {
  const store = loadStore();
  const forceDemo = req.query.demo === 'true';
  const useDemo = forceDemo || (store.connections.length === 0 && store.settings.demoMode);

  if (useDemo) {
    const demo = buildDemoPortfolio();
    const totalEvalKrw = demo.holdings.reduce((s, h) => s + h.evalKrw, 0);
    const totalInvestedKrw = demo.holdings.reduce((s, h) => s + h.investedKrw, 0);
    const totalCashKrw = demo.cashBalances.reduce((s, c) => s + c.totalCashKrw, 0);
    const totalAssetKrw = totalEvalKrw + totalCashKrw;
    const totalProfitKrw = totalEvalKrw - totalInvestedKrw;
    const profitRate = totalInvestedKrw > 0 ? (totalProfitKrw / totalInvestedKrw) * 100 : 0;
    const dailyChangeKrw = demo.holdings.reduce((s, h) => s + (h.dailyChangeKrw || 0), 0);

    res.json({
      isDemo: true,
      summary: {
        totalAssetKrw,
        totalEvalKrw,
        totalInvestedKrw,
        totalCashKrw,
        totalProfitKrw,
        profitRate: Number(profitRate.toFixed(2)),
        dailyChangeKrw,
        dailyChangeRate: totalEvalKrw > 0 ? Number(((dailyChangeKrw / totalEvalKrw) * 100).toFixed(2)) : 0,
      },
      holdings: demo.holdings,
      cashBalances: demo.cashBalances,
      trades: demo.trades,
      snapshots: demo.snapshots,
      connections: store.connections.map(toPublicConnection),
      settings: store.settings,
    });
    return;
  }

  const holdings = store.settings.hideZeroHoldings
    ? store.holdings.filter((h) => h.quantity > 0)
    : store.holdings;
  const totalEvalKrw = holdings.reduce((s, h) => s + h.evalKrw, 0);
  const totalInvestedKrw = holdings.reduce((s, h) => s + h.investedKrw, 0);
  const totalCashKrw = store.cashBalances.reduce((s, c) => s + c.totalCashKrw, 0);
  const totalAssetKrw = totalEvalKrw + totalCashKrw;
  const totalProfitKrw = totalEvalKrw - totalInvestedKrw;
  const profitRate = totalInvestedKrw > 0 ? (totalProfitKrw / totalInvestedKrw) * 100 : 0;
  const dailyChangeKrw = holdings.reduce((s, h) => s + (h.dailyChangeKrw || 0), 0);

  res.json({
    isDemo: false,
    summary: {
      totalAssetKrw,
      totalEvalKrw,
      totalInvestedKrw,
      totalCashKrw,
      totalProfitKrw,
      profitRate: Number(profitRate.toFixed(2)),
      dailyChangeKrw,
      dailyChangeRate: totalEvalKrw > 0 ? Number(((dailyChangeKrw / totalEvalKrw) * 100).toFixed(2)) : 0,
    },
    holdings,
    cashBalances: store.cashBalances,
    trades: store.trades,
    snapshots: store.snapshots,
    connections: store.connections.map(toPublicConnection),
    settings: store.settings,
  });
});

// Brokerage Connections CRUD
app.get('/api/connections', (_req, res) => {
  const store = loadStore();
  res.json({ connections: store.connections.map(toPublicConnection) });
});

app.post('/api/connections/test', async (req, res) => {
  const { broker, appKey, appSecret, env = 'live', macAddress } = req.body || {};
  if (!broker || !appKey || !appSecret) {
    res.status(400).json({ ok: false, error: '증권사, App Key, App Secret을 모두 입력하세요.' });
    return;
  }
  try {
    if (broker === 'namuh') {
      const accounts = await listNamuhAccounts(appKey.trim(), appSecret.trim(), env === 'mock' ? 'mock' : 'live');
      res.json({ ok: true, message: `나무증권 연결 성공! 조회된 계좌 ${accounts.length}건`, accounts });
    } else if (broker === 'meritz') {
      const info = await testMeritzConnection(appKey.trim(), appSecret.trim(), macAddress);
      res.json({
        ok: true,
        message: `메리츠증권 연결 성공! 총자산 평가액 ₩${info.totalAssetKrw.toLocaleString('ko-KR')}`,
        info,
      });
    } else {
      res.status(400).json({ ok: false, error: '지원하지 않는 증권사입니다.' });
    }
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err?.message || '연결 테스트 실패' });
  }
});

app.post('/api/connections', async (req, res) => {
  const { id, broker, label, env, appKey, appSecret, accountNo, macAddress, syncNow = true } = req.body || {};
  if (!broker || (!id && (!appKey || !appSecret))) {
    res.status(400).json({ error: '필수 입력값(증권사, App Key, App Secret)이 누락되었습니다.' });
    return;
  }
  const conn = upsertConnection({
    id,
    broker,
    label,
    env,
    appKey: appKey || '',
    appSecret: appSecret || '',
    accountNo,
    macAddress,
  });

  let syncResult = null;
  if (syncNow) {
    syncResult = await runSyncForConnection(conn);
  }
  const refreshed = loadStore().connections.find((c) => c.id === conn.id) || conn;
  res.json({ ok: true, connection: toPublicConnection(refreshed), syncResult });
});

app.delete('/api/connections/:id', (req, res) => {
  deleteConnection(req.params.id);
  res.json({ ok: true });
});

// Trigger manual sync
app.post('/api/sync', async (req, res) => {
  const store = loadStore();
  const targetId = req.body?.connectionId as string | undefined;
  const targets = targetId
    ? store.connections.filter((c) => c.id === targetId)
    : store.connections.filter((c) => c.enabled);

  if (targets.length === 0) {
    res.json({ ok: true, results: [], message: '연동된 증권사가 없습니다.' });
    return;
  }

  const results = [];
  for (const conn of targets) {
    results.push(await runSyncForConnection(conn));
  }
  res.json({ ok: true, results });
});

// Manual trade logging (for brokers with partial history or custom notes)
app.post('/api/trades', (req, res) => {
  const store = loadStore();
  const b = req.body || {};
  const record: TradeRecord = {
    id: `manual:${crypto.randomBytes(6).toString('hex')}`,
    connectionId: b.connectionId || 'manual',
    broker: b.broker === 'meritz' ? 'meritz' : 'namuh',
    brokerLabel: b.brokerLabel || (b.broker === 'meritz' ? '메리츠증권' : '나무증권'),
    market: b.market || 'KR',
    type: b.type || 'BUY',
    symbol: String(b.symbol || '-').trim().toUpperCase(),
    name: String(b.name || '').trim(),
    quantity: Number(b.quantity || 0),
    price: Number(b.price || 0),
    currency: b.currency || (b.market === 'US' ? 'USD' : 'KRW'),
    amountKrw: Number(b.amountKrw || 0),
    feeKrw: Number(b.feeKrw || 0),
    taxKrw: Number(b.taxKrw || 0),
    executedAt: b.executedAt || new Date().toISOString().slice(0, 16).replace('T', ' '),
    note: b.note || '',
    source: 'manual',
  };
  store.trades.unshift(record);
  saveStore(store);
  res.json({ ok: true, trade: record });
});

app.delete('/api/trades/:id', (req, res) => {
  const store = loadStore();
  store.trades = store.trades.filter((t) => t.id !== req.params.id);
  saveStore(store);
  res.json({ ok: true });
});

// Settings
app.patch('/api/settings', (req, res) => {
  const store = loadStore();
  store.settings = { ...store.settings, ...(req.body || {}) };
  saveStore(store);
  res.json({ ok: true, settings: store.settings });
});

// Serve built frontend in production
const publicDir = path.resolve(__dirname, 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });
}

// Background auto-sync interval
setInterval(async () => {
  const store = loadStore();
  if (store.settings.autoSyncMinutes <= 0 || store.connections.length === 0) return;
  const thresholdMs = store.settings.autoSyncMinutes * 60_000;
  const now = Date.now();
  for (const conn of store.connections) {
    if (!conn.enabled) continue;
    const last = conn.lastSyncedAt ? new Date(conn.lastSyncedAt).getTime() : 0;
    if (now - last >= thresholdMs) {
      console.log(`[AutoSync] Syncing ${conn.label} (${conn.broker})...`);
      await runSyncForConnection(conn);
    }
  }
}, 60_000);

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Subpan Stock server listening on http://0.0.0.0:${PORT}`);
});
