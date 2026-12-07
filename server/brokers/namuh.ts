import type { CashBalance, Holding, TradeRecord } from '../types.js';

interface NamuhTokenEntry {
  token: string;
  expiresAt: number;
}

const tokenCache = new Map<string, NamuhTokenEntry>();
let lastCallAt = 0;

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function throttle() {
  const now = Date.now();
  const wait = 260 - (now - lastCallAt); // <= ~3.8 req/sec (limit is 5/sec)
  if (wait > 0) await sleep(wait);
  lastCallAt = Date.now();
}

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

function getBaseUrl(env: 'live' | 'mock'): string {
  return env === 'mock' ? 'https://moapi.nhplug.com:8443' : 'https://api.nhplug.com:8443';
}

// NHPLUG tokens are ALWAYS issued from the production auth host (api.nhplug.com:8443)
const AUTH_BASE_URL = 'https://api.nhplug.com:8443';

async function getAccessToken(appKey: string, appSecret: string, force = false): Promise<string> {
  const cacheKey = `${appKey.slice(0, 12)}`;
  const cached = tokenCache.get(cacheKey);
  if (!force && cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }

  const params = new URLSearchParams({
    appkey: appKey,
    appsecretkey: appSecret,
    grant_type: 'client_credentials',
    scope: 'oob',
  });

  const res = await fetch(`${AUTH_BASE_URL}/oauth2/token?${params.toString()}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }

  if (!res.ok || !data?.access_token) {
    const msg = data?.error_description || data?.rsp_msg || data?.error || text.slice(0, 200);
    throw new Error(`나무증권(NHPLUG) 토큰 발급 실패 (HTTP ${res.status}): ${msg}`);
  }

  const expiresIn = Number(data.expires_in || 86400);
  tokenCache.set(cacheKey, {
    token: data.access_token,
    expiresAt: Date.now() + expiresIn * 1000,
  });
  return data.access_token;
}

async function nhCall(
  appKey: string,
  appSecret: string,
  env: 'live' | 'mock',
  apiPath: string,
  input0: Record<string, unknown> = {},
  cts?: string,
  ctsFlag?: string,
): Promise<{ data: any; cts?: string; ctsFlag?: string }> {
  const url = `${getBaseUrl(env)}${apiPath}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getAccessToken(appKey, appSecret, attempt === 1);
    const headers: Record<string, string> = {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json; charset=UTF-8',
    };
    if (cts) headers.cts = cts;
    if (ctsFlag) headers.cts_flag = ctsFlag;

    await throttle();
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ Input_0: input0 }),
    });

    const text = await res.text();
    let data: any = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }

    if (res.status === 401 || text.includes('IGW40043')) {
      if (attempt === 0) {
        tokenCache.delete(appKey.slice(0, 12));
        continue;
      }
    }

    if (!res.ok) {
      const msg = data?.rsp_msg || data?.error_description || text.slice(0, 200);
      throw new Error(`나무증권 API 오류 (${apiPath}, HTTP ${res.status}): ${msg}`);
    }

    return {
      data,
      cts: res.headers.get('cts')?.trim() || undefined,
      ctsFlag: res.headers.get('cts_flag')?.trim() || undefined,
    };
  }

  throw new Error(`나무증권 API 인증 재시도 실패 (${apiPath})`);
}

const ACCT_TYPE_MAP: Record<string, { env: string; desc: string }> = {
  '01': { env: 'live', desc: '운영 (일반)' },
  '02': { env: 'live', desc: '운영 (주문대리인)' },
  '03': { env: 'mock', desc: '모의투자' },
};

export async function listNamuhAccounts(
  appKey: string,
  appSecret: string,
  env: 'live' | 'mock',
): Promise<Array<{ acctNo: string; acctType: string; env: string; desc: string }>> {
  const { data } = await nhCall(appKey, appSecret, env, '/n2/acctinfo', {});
  const rows = Array.isArray(data?.Output_0) ? data.Output_0 : [];
  return rows.map((r: any) => {
    const acctType = str(r.acct_type);
    const meta = ACCT_TYPE_MAP[acctType] || { env: 'unknown', desc: `코드(${acctType})` };
    return {
      acctNo: str(r.acct_no),
      acctType,
      env: meta.env,
      desc: meta.desc,
    };
  });
}

export async function syncNamuhAccount(params: {
  connectionId: string;
  label: string;
  appKey: string;
  appSecret: string;
  env: 'live' | 'mock';
  accountNo?: string;
  usdKrwFallback: number;
}): Promise<{
  accounts: Array<{ acctNo: string; acctType: string; env: string; desc: string }>;
  holdings: Holding[];
  cash: CashBalance;
  trades: TradeRecord[];
}> {
  const nowIso = new Date().toISOString();
  const accounts = await listNamuhAccounts(params.appKey, params.appSecret, params.env);
  const usable = accounts.filter((a) => a.env === params.env || a.env === 'unknown');
  const targetAccount = params.accountNo?.trim() || usable[0]?.acctNo || accounts[0]?.acctNo;

  if (!targetAccount) {
    throw new Error('나무증권에서 조회 가능한 계좌를 찾지 못했습니다. 계좌번호를 직접 입력하거나 앱키 권한을 확인하세요.');
  }

  const holdings: Holding[] = [];
  let krwDeposit = 0;
  let d2Deposit = 0;
  let fxDepositKrw = 0;
  const fxBreakdown: CashBalance['fxBreakdown'] = [];

  // 1) Domestic stock balance (POST /krstock/inquiry/v1/balance)
  try {
    const { data: krData } = await nhCall(
      params.appKey,
      params.appSecret,
      params.env,
      '/krstock/inquiry/v1/balance',
      {
        act_no: targetAccount,
        bnc_bse_cd: '5',
        ltg_aot_dit_cd: '9',
        aet_bse: '2',
        qut_dit_cd: 'UNT',
        aly_qut_cd: '1', // Required since KRX extended hours spec
      },
    );

    const o0 = krData?.Output_0 && !Array.isArray(krData.Output_0) ? krData.Output_0 : (krData?.Output_0?.[0] || {});
    krwDeposit = num(o0.dca ?? o0.dnca_tot_amt ?? o0.deposit ?? 0);
    d2Deposit = num(o0.nxt2_dd_dca ?? o0.d2_dca ?? o0.prvs_rcdl_excc_amt ?? krwDeposit);

    const rows = Array.isArray(krData?.Output_1) ? krData.Output_1 : [];
    if (rows.length === 0 && krData?.rsp_msg) {
      console.log(`[Namuh] KR balance empty (${targetAccount}): [${krData.rsp_cd}] ${krData.rsp_msg}`);
    }
    for (const r of rows) {
      const qty = num(r.itg_bnc_qty ?? r.rsdl_qty ?? r.bnc_qty ?? r.hldg_qty ?? r.rmnd_qty ?? r.qty);
      if (qty <= 0) continue;
      const symbol = str(r.iem_cd ?? r.pdno ?? r.iscd).replace(/^A/i, '');
      const name = str(r.iem_nm ?? r.prdt_name ?? r.isnm) || symbol;
      const avgPrice = num(r.phs_pr ?? r.bnc_avg_p ?? r.pchs_avg_pric ?? r.avg_prc ?? r.byng_unpr);
      const currentPrice = num(r.now_pr ?? r.cur_p ?? r.prpr ?? r.now_prc ?? r.psnt_prc);
      const evalKrw = num(r.eal_amt ?? r.evl_amt ?? r.evlu_amt ?? r.vltn_amt) || Math.round(currentPrice * qty);
      const rawProfit = r.eal_pls_amt ?? r.evl_ls_amt ?? r.evlu_pfls_amt ?? r.vltn_prls_amt;
      const investedKrw =
        num(r.pchs_amt ?? r.byng_amt) ||
        (avgPrice > 0 ? Math.round(avgPrice * qty) : rawProfit !== undefined ? evalKrw - num(rawProfit) : evalKrw);
      const profitKrw = rawProfit !== undefined ? num(rawProfit) : evalKrw - investedKrw;
      const rawRate = r.pft_rt ?? r.evl_ls_rt ?? r.evlu_pfls_rt ?? r.ert;
      const profitRate =
        rawRate !== undefined && str(rawRate) !== ''
          ? num(rawRate)
          : investedKrw > 0
            ? (profitKrw / investedKrw) * 100
            : 0;

      holdings.push({
        id: `${params.connectionId}:KR:${symbol}`,
        connectionId: params.connectionId,
        broker: 'namuh',
        brokerLabel: params.label,
        market: 'KR',
        currency: 'KRW',
        symbol,
        name,
        quantity: qty,
        avgPrice,
        currentPrice,
        fxRate: 1,
        investedKrw,
        evalKrw,
        profitKrw,
        profitRate,
        updatedAt: nowIso,
      });
    }
  } catch (err: any) {
    console.warn('[Namuh] Domestic balance warning:', err?.message);
  }

  // 2) Overseas stock balance (POST /gbstock/inquiry/v1/balance — US / USD)
  try {
    const { data: gbData } = await nhCall(
      params.appKey,
      params.appSecret,
      params.env,
      '/gbstock/inquiry/v1/balance',
      {
        act_no: targetAccount,
        qut_iqr_dit_cd: '9',
        fc_sec_trd_nat_cd: '200', // 200: US
        cur_cd: 'USD',
        xns_dit_cd: '1',
      },
    );

    const o0 = gbData?.Output_0 && !Array.isArray(gbData.Output_0) ? gbData.Output_0 : (gbData?.Output_0?.[0] || {});
    const rows = Array.isArray(gbData?.Output_1) ? gbData.Output_1 : [];
    if (rows.length === 0 && gbData?.rsp_msg) {
      console.log(`[Namuh] US balance empty (${targetAccount}): [${gbData.rsp_cd}] ${gbData.rsp_msg}`);
    }

    // Fallback KRW deposit from overseas response if domestic deposit was 0
    if (krwDeposit === 0 && num(o0.krw_dca) > 0) {
      krwDeposit = num(o0.krw_dca);
      if (d2Deposit === 0) d2Deposit = krwDeposit;
    }

    const firstRowFx = rows.length > 0 ? num(rows[0].tdt_sby_bse_xcg_rt ?? rows[0].phs_xcg_rt) : 0;
    const fxRate = num(o0.tdt_sby_bse_xcg_rt ?? o0.bas_exrt ?? o0.exrt) || firstRowFx || params.usdKrwFallback;
    const usdCash = num(o0.fc_dca ?? o0.frcr_dncl_amt ?? o0.usd_dca ?? 0);
    if (usdCash > 0) {
      const krwVal = Math.round(usdCash * fxRate);
      fxDepositKrw += krwVal;
      fxBreakdown.push({ currency: 'USD', amount: usdCash, krwValue: krwVal, fxRate });
    }

    for (const r of rows) {
      const qty = num(r.cns_bse_bnc_qty ?? r.sll_pbl_qty1 ?? r.bnc_qty ?? r.ovrs_cblc_qty ?? r.rmnd_qty ?? r.qty);
      if (qty <= 0) continue;
      const symbol = str(r.iem_cd ?? r.ovrs_pdno ?? r.symb);
      const name = str(r.iem_nm ?? r.ovrs_item_name ?? r.isnm) || symbol;
      const rowFx = num(r.tdt_sby_bse_xcg_rt ?? r.phs_xcg_rt ?? r.bas_exrt ?? r.exrt) || fxRate;
      const avgPrice = num(r.fc_avg_phs_pr ?? r.fc_phs_uit_pr ?? r.fc_avg_p ?? r.pchs_avg_pric ?? r.avg_prc);
      const currentPrice = num(r.fc_sec_end_pr ?? r.fc_cur_p ?? r.now_pric2 ?? r.cur_p);
      const investedUsd = num(r.fc_abk_amt ?? r.fc_pchs_amt ?? r.frcr_pchs_amt1) || avgPrice * qty;
      const evalUsd = num(r.fc_eal_amt ?? r.fc_evl_amt ?? r.ovrs_stck_evlu_amt) || currentPrice * qty;
      const investedKrw = num(r.krw_abk_amt1 ?? r.won_pchs_amt) || Math.round(investedUsd * rowFx);
      const evalKrw = num(r.krw_eal_amt ?? r.won_evl_amt) || Math.round(evalUsd * rowFx);
      const rawProfitKrw = r.krw_eal_pls_amt;
      const profitKrw = rawProfitKrw !== undefined && str(rawProfitKrw) !== '' ? num(rawProfitKrw) : evalKrw - investedKrw;
      const rawRate = r.eal_pft_rt ?? r.eal_pft_rt1 ?? r.evl_ls_rt ?? r.evlu_pfls_rt;
      const profitRate =
        rawRate !== undefined && str(rawRate) !== ''
          ? num(rawRate)
          : investedUsd > 0
            ? ((evalUsd - investedUsd) / investedUsd) * 100
            : 0;

      holdings.push({
        id: `${params.connectionId}:US:${symbol}`,
        connectionId: params.connectionId,
        broker: 'namuh',
        brokerLabel: params.label,
        market: 'US',
        currency: 'USD',
        symbol,
        name,
        quantity: qty,
        avgPrice,
        currentPrice,
        fxRate: rowFx,
        investedKrw,
        evalKrw,
        profitKrw,
        profitRate,
        updatedAt: nowIso,
      });
    }
  } catch (err: any) {
    console.warn('[Namuh] Overseas balance warning:', err?.message);
  }

  return {
    accounts,
    holdings,
    cash: {
      connectionId: params.connectionId,
      broker: 'namuh',
      brokerLabel: params.label,
      krwDeposit,
      d2Deposit,
      fxDepositKrw,
      fxBreakdown,
      totalCashKrw: krwDeposit + fxDepositKrw,
      updatedAt: nowIso,
    },
    trades: [], // NHPLUG REST API focuses on balance/quotes/orders; position diffs & manual trades are tracked in store
  };
}
