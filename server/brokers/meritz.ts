import { generateDefaultMac } from '../crypto.js';
import type { CashBalance, Holding, TradeRecord } from '../types.js';

const MERITZ_BASE_URL = 'https://openapi.imeritz.com:9443';
const OK_CODES = new Set(['0000', '0001', '5620', '5762', '5766', '5820', '5822']);
const NO_DATA_CODES = new Set(['5820', '5822']);
const TOKEN_DEAD = new Set(['EGW00121', 'EGW00123']);

interface MeritzTokenEntry {
  token: string;
  expiresAt: number;
}

const tokenCache = new Map<string, MeritzTokenEntry>();

function num(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const cleaned = val.replace(/,/g, '').trim();
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function str(val: unknown): string {
  return typeof val === 'string' ? val.trim() : val == null ? '' : String(val).trim();
}

function formatYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

async function getAccessToken(appKey: string, appSecret: string, force = false): Promise<string> {
  const key = appKey.slice(0, 12);
  const cached = tokenCache.get(key);
  if (!force && cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: appKey,
    client_secret: appSecret,
    scope: 'login',
  });

  const res = await fetch(`${MERITZ_BASE_URL}/oauth2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }

  if (!res.ok || !data?.access_token) {
    const msg = data?.rsp_msg || data?.error_description || data?.error || text.slice(0, 200);
    throw new Error(`메리츠증권 토큰 발급 실패 (HTTP ${res.status}): ${msg}`);
  }

  const ttl = Number(data.expires_in || 43200);
  tokenCache.set(key, {
    token: data.access_token,
    expiresAt: Date.now() + ttl * 1000,
  });
  return data.access_token;
}

async function meritzGet(
  appKey: string,
  appSecret: string,
  macAddress: string,
  apiPath: string,
  query: Record<string, string> = {},
): Promise<any> {
  const qs = new URLSearchParams(query).toString();
  const url = `${MERITZ_BASE_URL}${apiPath}${qs ? `?${qs}` : ''}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getAccessToken(appKey, appSecret, attempt === 1);
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        authorization: `Bearer ${token}`,
        mac_address: macAddress,
        'content-type': 'application/json',
      },
    });

    const text = await res.text();
    let body: any = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = { raw: text };
    }

    const code = str(body?.rsp_cd);
    if ((res.status === 401 || TOKEN_DEAD.has(code)) && attempt === 0) {
      tokenCache.delete(appKey.slice(0, 12));
      continue;
    }

    if (!res.ok) {
      const msg = [body?.rsp_msg, body?.rsp_sub_msg].filter(Boolean).join(' — ') || text.slice(0, 200);
      throw new Error(`메리츠 API 오류 (${apiPath}, HTTP ${res.status}): ${msg}`);
    }

    if (code && !OK_CODES.has(code)) {
      const msg = [body?.rsp_msg, body?.rsp_sub_msg].filter(Boolean).join(' — ');
      throw new Error(`메리츠 업무 오류 (${apiPath}, ${code}): ${msg}`);
    }

    if (NO_DATA_CODES.has(code) && (body?.data == null || (Array.isArray(body.data) && body.data.length === 0))) {
      return null;
    }

    return body?.data ?? null;
  }

  throw new Error(`메리츠 API 인증 재시도 실패 (${apiPath})`);
}

export async function testMeritzConnection(appKey: string, appSecret: string, macAddress?: string) {
  const mac = (macAddress || generateDefaultMac()).replace(/[^0-9A-Fa-f]/g, '').toUpperCase().slice(0, 12).padEnd(12, '0');
  const valuation = await meritzGet(appKey, appSecret, mac, '/accounts/v1/me/valuation');
  return {
    ok: true,
    totalAssetKrw: num(valuation?.aset_vltn_amt),
    krwDeposit: num(valuation?.tfam),
  };
}

export async function syncMeritzAccount(params: {
  connectionId: string;
  label: string;
  appKey: string;
  appSecret: string;
  macAddress?: string;
  usdKrwFallback: number;
  includeTrades?: boolean;
}): Promise<{
  holdings: Holding[];
  cash: CashBalance;
  trades: TradeRecord[];
}> {
  const nowIso = new Date().toISOString();
  const mac = (params.macAddress || generateDefaultMac())
    .replace(/[^0-9A-Fa-f]/g, '')
    .toUpperCase()
    .slice(0, 12)
    .padEnd(12, '0');

  // 1) Deposit & Valuation
  const [valuation, deposit, ovsCurrencies] = await Promise.all([
    meritzGet(params.appKey, params.appSecret, mac, '/accounts/v1/me/valuation').catch(() => null),
    meritzGet(params.appKey, params.appSecret, mac, '/accounts/v1/me/deposit').catch(() => null),
    meritzGet(params.appKey, params.appSecret, mac, '/accounts/v1/me/overseas/currencies').catch(() => null),
  ]);

  const krwDeposit = num(deposit?.tfam ?? valuation?.tfam ?? 0);
  const d2Deposit = num(deposit?.d2_aft_tfam ?? valuation?.d2_aft_tfam ?? krwDeposit);
  let fxDepositKrw = num(valuation?.frcr_tfam ?? 0);
  const fxBreakdown: CashBalance['fxBreakdown'] = [];

  if (Array.isArray(ovsCurrencies)) {
    let sumKrw = 0;
    for (const c of ovsCurrencies) {
      const currency = str(c.crcd || c.cur_cd || 'USD');
      const amount = num(c.frcr_tfam ?? c.frcr_dncl_amt ?? c.rmnd_amt ?? 0);
      const exrt = num(c.exrt ?? c.bas_exrt ?? params.usdKrwFallback) || params.usdKrwFallback;
      if (amount > 0) {
        const krwVal = Math.round(amount * exrt);
        sumKrw += krwVal;
        fxBreakdown.push({ currency, amount, krwValue: krwVal, fxRate: exrt });
      }
    }
    if (sumKrw > 0 && fxDepositKrw === 0) fxDepositKrw = sumKrw;
  }

  const holdings: Holding[] = [];
  const seenKeys = new Set<string>();

  // 2) Overseas detailed holdings first (has exact fractional quantity rmnd_dqty, symbol, currency, fx rate)
  const ovsHoldings = await meritzGet(params.appKey, params.appSecret, mac, '/accounts/v1/me/overseas/holdings').catch(() => null);
  if (Array.isArray(ovsHoldings)) {
    for (const r of ovsHoldings) {
      const qty = num(r.rmnd_dqty);
      if (qty <= 0) continue;
      const symbol = str(r.ovrs_stck_symb_iscd) || str(r.iscd).split('.')[0];
      const name = str(r.isnm) || symbol;
      const currency = str(r.crcd) || 'USD';
      const fxRate = num(r.exrt) || params.usdKrwFallback;
      const avgPrice = num(r.avrg_unpr);
      const currentPrice = num(r.psnt_prc);
      const investedNative = num(r.byov_camt) || avgPrice * qty;
      const evalNative = num(r.frcr_vltn_amt) || currentPrice * qty;
      const investedKrw = Math.round(investedNative * fxRate);
      const evalKrw = Math.round(evalNative * fxRate);
      const profitKrw = evalKrw - investedKrw;
      const profitRate = num(r.vltn_ert) || (investedNative > 0 ? ((evalNative - investedNative) / investedNative) * 100 : 0);
      const dailyChangeNative = num(r.prdy_vrss_rsfl_crnc_prc);

      const id = `${params.connectionId}:US:${symbol}`;
      seenKeys.add(symbol.toUpperCase());
      holdings.push({
        id,
        connectionId: params.connectionId,
        broker: 'meritz',
        brokerLabel: params.label,
        market: currency === 'USD' ? 'US' : 'GLOBAL',
        currency,
        symbol,
        name,
        quantity: qty,
        avgPrice,
        currentPrice,
        fxRate,
        investedKrw,
        evalKrw,
        profitKrw,
        profitRate,
        dailyChangeKrw: Math.round(dailyChangeNative * qty * fxRate),
        updatedAt: nowIso,
      });
    }
  }

  // 3) Domestic holdings (GET /accounts/v1/me/holdings — filter pros_trgt_cls_code === "1" or non-overseas)
  const domHoldings = await meritzGet(params.appKey, params.appSecret, mac, '/accounts/v1/me/holdings').catch(() => null);
  if (Array.isArray(domHoldings)) {
    for (const r of domHoldings) {
      const isOverseas = str(r.pros_trgt_cls_code) === 'J' || str(r.mksc_cls_name).includes('해외');
      const rawCode = str(r.iscd);
      const cleanSymbol = isOverseas ? rawCode.split('.')[0] : rawCode.replace(/^A/i, '');
      if (isOverseas && seenKeys.has(cleanSymbol.toUpperCase())) continue;

      const qty = num(r.rmnd_qty) || num(r.hldn_issu_rmnd_qty);
      if (qty <= 0) continue;

      const name = str(r.isnm) || cleanSymbol;
      const avgPrice = num(r.byng_unpr);
      const currentPrice = num(r.psnt_prc);
      const investedKrw = num(r.byng_amt) || Math.round(avgPrice * qty);
      const evalKrw = num(r.vltn_amt) || Math.round(currentPrice * qty);
      const profitKrw = num(r.vltn_prls_amt) || (evalKrw - investedKrw);
      const profitRate = num(r.ert) || (investedKrw > 0 ? (profitKrw / investedKrw) * 100 : 0);
      const dailyDiff = num(r.prdy_clpr_vrss);

      holdings.push({
        id: `${params.connectionId}:${isOverseas ? 'US' : 'KR'}:${cleanSymbol}`,
        connectionId: params.connectionId,
        broker: 'meritz',
        brokerLabel: params.label,
        market: isOverseas ? 'US' : 'KR',
        currency: isOverseas ? 'USD' : 'KRW',
        symbol: cleanSymbol,
        name,
        quantity: qty,
        avgPrice,
        currentPrice,
        fxRate: isOverseas ? params.usdKrwFallback : 1,
        investedKrw,
        evalKrw,
        profitKrw,
        profitRate,
        dailyChangeKrw: isOverseas ? undefined : Math.round(dailyDiff * qty),
        updatedAt: nowIso,
      });
    }
  }

  // 4) Trade & Transaction History (skipped on fast live-price ticks to save API quota)
  const trades: TradeRecord[] = [];
  if (params.includeTrades !== false) {
    const today = new Date();
    const ninetyDaysAgo = new Date(today.getTime() - 90 * 86400_000);

    // 4a) Overseas order executions (supports wide date range!)
    const ovsOrders = await meritzGet(params.appKey, params.appSecret, mac, '/trading/v1/overseas/orders/history', {
      oder_sta_date: formatYmd(ninetyDaysAgo),
      oder_fin_date: formatYmd(today),
      cntg_cls_code: '1', // Executed only
    }).catch(() => null);

    if (Array.isArray(ovsOrders)) {
      for (const o of ovsOrders) {
        const qty = num(o.cntg_dqty);
        if (qty <= 0) continue;
        const side = str(o.seln_byov_clcd) === '1' ? 'SELL' : 'BUY';
        const symbol = str(o.iscd).split('.')[0];
        const price = num(o.cntg_crnc_prc);
        const amtNative = num(o.cntg_camt) || price * qty;
        const currency = str(o.crcd) || 'USD';
        const executedAt = str(o.cntg_ymdh) || str(o.oder_exec_ymdh) || str(o.oder_date);

        trades.push({
          id: `meritz:ovs:${str(o.oder_date)}:${str(o.oder_no)}:${str(o.cntg_no)}`,
          connectionId: params.connectionId,
          broker: 'meritz',
          brokerLabel: params.label,
          market: currency === 'USD' ? 'US' : 'GLOBAL',
          type: side,
          symbol,
          name: str(o.kor_isnm) || symbol,
          quantity: qty,
          price,
          currency,
          amountKrw: Math.round(amtNative * params.usdKrwFallback),
          feeKrw: 0,
          taxKrw: 0,
          executedAt,
          source: 'api',
        });
      }
    }

    // 4b) Account transactions (includes domestic trades, dividends, deposits, withdrawals!)
    const txRows = await meritzGet(params.appKey, params.appSecret, mac, '/accounts/v1/me/transactions', {
      from: formatYmd(ninetyDaysAgo),
      to: formatYmd(today),
    }).catch(() => null);

    if (Array.isArray(txRows)) {
      for (const t of txRows) {
        if (str(t.cncl_yn) === 'Y') continue;
        const smcdName = str(t.smcd_name);
        const rawCode = str(t.iscd);
        const isOverseas = rawCode.includes('.');
        const symbol = isOverseas ? rawCode.split('.')[0] : rawCode.replace(/^A/i, '');
        const name = str(t.kor_isnm) || smcdName || '계좌 거래';

        let type: TradeRecord['type'] = 'OTHER';
        if (/매수/.test(smcdName)) type = 'BUY';
        else if (/매도/.test(smcdName)) type = 'SELL';
        else if (/배당/.test(smcdName)) type = 'DIVIDEND';
        else if (/입금|이체입/.test(smcdName)) type = 'DEPOSIT';
        else if (/출금|이체출/.test(smcdName)) type = 'WITHDRAW';

        // Avoid duplicating overseas BUY/SELL already captured by ovs_orders_history
        if (isOverseas && (type === 'BUY' || type === 'SELL') && trades.length > 0) continue;

        const qty = num(t.if_tr_qty ?? t.tr_qty ?? 0);
        const price = num(t.byng_unpr ?? 0);
        const amtKrw = Math.abs(num(t.if_fee_excl_amt ?? t.tr_amt ?? 0)) || Math.round(qty * price);
        const feeKrw = num(t.deal_fee) + num(t.fee);
        const taxKrw = num(t.trtx) + num(t.intx) + num(t.rstx) + num(t.srtx);
        const dateStr = str(t.tr_date ?? t.deal_date ?? '');
        const formattedDate =
          dateStr.length === 8
            ? `${dateStr.slice(0, 4)}-${dateStr.slice(4, 6)}-${dateStr.slice(6, 8)}`
            : nowIso.slice(0, 10);

        trades.push({
          id: `meritz:tx:${str(t.tran_srno)}:${dateStr}:${symbol}`,
          connectionId: params.connectionId,
          broker: 'meritz',
          brokerLabel: params.label,
          market: isOverseas ? 'US' : 'KR',
          type,
          symbol: symbol || '-',
          name,
          quantity: qty,
          price,
          currency: isOverseas ? 'USD' : 'KRW',
          amountKrw: amtKrw,
          feeKrw,
          taxKrw,
          executedAt: formattedDate,
          note: smcdName,
          source: 'api',
        });
      }
    }
  }

  return {
    holdings,
    cash: {
      connectionId: params.connectionId,
      broker: 'meritz',
      brokerLabel: params.label,
      krwDeposit,
      d2Deposit,
      fxDepositKrw,
      fxBreakdown,
      totalCashKrw: krwDeposit + fxDepositKrw,
      updatedAt: nowIso,
    },
    trades,
  };
}
