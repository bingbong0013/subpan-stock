import type { BalanceSnapshot, CashBalance, Holding, TradeRecord } from './types.js';

export function buildDemoPortfolio() {
  const now = new Date();
  const iso = now.toISOString();

  const holdings: Holding[] = [
    {
      id: 'demo-namuh:KR:005930',
      connectionId: 'demo-namuh',
      broker: 'namuh',
      brokerLabel: '나무증권 (샘플)',
      market: 'KR',
      currency: 'KRW',
      symbol: '005930',
      name: '삼성전자',
      quantity: 120,
      avgPrice: 68500,
      currentPrice: 74200,
      fxRate: 1,
      investedKrw: 8_220_000,
      evalKrw: 8_904_000,
      profitKrw: 684_000,
      profitRate: 8.32,
      dailyChangeKrw: 144_000,
      dailyChangeRate: 1.64,
      updatedAt: iso,
    },
    {
      id: 'demo-namuh:KR:000660',
      connectionId: 'demo-namuh',
      broker: 'namuh',
      brokerLabel: '나무증권 (샘플)',
      market: 'KR',
      currency: 'KRW',
      symbol: '000660',
      name: 'SK하이닉스',
      quantity: 35,
      avgPrice: 178000,
      currentPrice: 204500,
      fxRate: 1,
      investedKrw: 6_230_000,
      evalKrw: 7_157_500,
      profitKrw: 927_500,
      profitRate: 14.89,
      dailyChangeKrw: 175_000,
      dailyChangeRate: 2.51,
      updatedAt: iso,
    },
    {
      id: 'demo-namuh:KR:360750',
      connectionId: 'demo-namuh',
      broker: 'namuh',
      brokerLabel: '나무증권 (샘플)',
      market: 'KR',
      currency: 'KRW',
      symbol: '360750',
      name: 'TIGER 미국S&P500',
      quantity: 450,
      avgPrice: 18400,
      currentPrice: 20650,
      fxRate: 1,
      investedKrw: 8_280_000,
      evalKrw: 9_292_500,
      profitKrw: 1_012_500,
      profitRate: 12.23,
      dailyChangeKrw: 67_500,
      dailyChangeRate: 0.73,
      updatedAt: iso,
    },
    {
      id: 'demo-meritz:US:NVDA',
      connectionId: 'demo-meritz',
      broker: 'meritz',
      brokerLabel: '메리츠증권 (샘플)',
      market: 'US',
      currency: 'USD',
      symbol: 'NVDA',
      name: '엔비디아',
      quantity: 65,
      avgPrice: 118.4,
      currentPrice: 142.8,
      fxRate: 1385,
      investedKrw: 10_658_960,
      evalKrw: 12_855_570,
      profitKrw: 2_196_610,
      profitRate: 20.61,
      dailyChangeKrw: 315_000,
      dailyChangeRate: 2.51,
      updatedAt: iso,
    },
    {
      id: 'demo-meritz:US:AAPL',
      connectionId: 'demo-meritz',
      broker: 'meritz',
      brokerLabel: '메리츠증권 (샘플)',
      market: 'US',
      currency: 'USD',
      symbol: 'AAPL',
      name: '애플',
      quantity: 32,
      avgPrice: 214.5,
      currentPrice: 232.1,
      fxRate: 1385,
      investedKrw: 9_506_640,
      evalKrw: 10_286_672,
      profitKrw: 780_032,
      profitRate: 8.21,
      dailyChangeKrw: -54_000,
      dailyChangeRate: -0.52,
      updatedAt: iso,
    },
    {
      id: 'demo-meritz:US:TSLA',
      connectionId: 'demo-meritz',
      broker: 'meritz',
      brokerLabel: '메리츠증권 (샘플)',
      market: 'US',
      currency: 'USD',
      symbol: 'TSLA',
      name: '테슬라',
      quantity: 18,
      avgPrice: 268.0,
      currentPrice: 251.4,
      fxRate: 1385,
      investedKrw: 6_681_240,
      evalKrw: 6_267_402,
      profitKrw: -413_838,
      profitRate: -6.19,
      dailyChangeKrw: -118_000,
      dailyChangeRate: -1.85,
      updatedAt: iso,
    },
  ];

  const cashBalances: CashBalance[] = [
    {
      connectionId: 'demo-namuh',
      broker: 'namuh',
      brokerLabel: '나무증권 (샘플)',
      krwDeposit: 2_840_000,
      d2Deposit: 2_840_000,
      fxDepositKrw: 0,
      fxBreakdown: [],
      totalCashKrw: 2_840_000,
      updatedAt: iso,
    },
    {
      connectionId: 'demo-meritz',
      broker: 'meritz',
      brokerLabel: '메리츠증권 (샘플)',
      krwDeposit: 1_120_000,
      d2Deposit: 1_120_000,
      fxDepositKrw: 1_966_700,
      fxBreakdown: [{ currency: 'USD', amount: 1420, krwValue: 1_966_700, fxRate: 1385 }],
      totalCashKrw: 3_086_700,
      updatedAt: iso,
    },
  ];

  const trades: TradeRecord[] = [
    {
      id: 'demo-t1',
      connectionId: 'demo-meritz',
      broker: 'meritz',
      brokerLabel: '메리츠증권 (샘플)',
      market: 'US',
      type: 'BUY',
      symbol: 'NVDA',
      name: '엔비디아',
      quantity: 15,
      price: 134.5,
      currency: 'USD',
      amountKrw: 2_794_238,
      feeKrw: 0,
      taxKrw: 0,
      executedAt: new Date(now.getTime() - 2 * 86400_000).toISOString().slice(0, 16).replace('T', ' '),
      source: 'api',
    },
    {
      id: 'demo-t2',
      connectionId: 'demo-namuh',
      broker: 'namuh',
      brokerLabel: '나무증권 (샘플)',
      market: 'KR',
      type: 'BUY',
      symbol: '005930',
      name: '삼성전자',
      quantity: 20,
      price: 71800,
      currency: 'KRW',
      amountKrw: 1_436_000,
      feeKrw: 140,
      taxKrw: 0,
      executedAt: new Date(now.getTime() - 5 * 86400_000).toISOString().slice(0, 16).replace('T', ' '),
      source: 'api',
    },
    {
      id: 'demo-t3',
      connectionId: 'demo-meritz',
      broker: 'meritz',
      brokerLabel: '메리츠증권 (샘플)',
      market: 'US',
      type: 'DIVIDEND',
      symbol: 'AAPL',
      name: '애플 배당금',
      quantity: 32,
      price: 0.25,
      currency: 'USD',
      amountKrw: 11_080,
      feeKrw: 0,
      taxKrw: 1_662,
      executedAt: new Date(now.getTime() - 9 * 86400_000).toISOString().slice(0, 16).replace('T', ' '),
      note: '외화 현금배당 입금',
      source: 'api',
    },
    {
      id: 'demo-t4',
      connectionId: 'demo-namuh',
      broker: 'namuh',
      brokerLabel: '나무증권 (샘플)',
      market: 'KR',
      type: 'SELL',
      symbol: '035420',
      name: 'NAVER',
      quantity: 12,
      price: 192500,
      currency: 'KRW',
      amountKrw: 2_310_000,
      feeKrw: 230,
      taxKrw: 4_158,
      executedAt: new Date(now.getTime() - 14 * 86400_000).toISOString().slice(0, 16).replace('T', ' '),
      source: 'api',
    },
    {
      id: 'demo-t5',
      connectionId: 'demo-meritz',
      broker: 'meritz',
      brokerLabel: '메리츠증권 (샘플)',
      market: 'KR',
      type: 'DEPOSIT',
      symbol: '-',
      name: '계좌 입금',
      quantity: 0,
      price: 0,
      currency: 'KRW',
      amountKrw: 3_000_000,
      feeKrw: 0,
      taxKrw: 0,
      executedAt: new Date(now.getTime() - 21 * 86400_000).toISOString().slice(0, 16).replace('T', ' '),
      note: '오픈뱅킹 이체입금',
      source: 'api',
    },
  ];

  // Generate 90 days of smooth realistic balance history snapshots
  const totalEvalNow = holdings.reduce((s, h) => s + h.evalKrw, 0);
  const totalInvestedNow = holdings.reduce((s, h) => s + h.investedKrw, 0);
  const totalCashNow = cashBalances.reduce((s, c) => s + c.totalCashKrw, 0);
  const totalAssetNow = totalEvalNow + totalCashNow;

  const snapshots: BalanceSnapshot[] = [];
  const days = 90;
  for (let i = days; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400_000);
    const dateStr = d.toISOString().slice(0, 10);
    const progress = (days - i) / days;
    // Smooth upward curve with realistic market noise
    const wave = Math.sin(i * 0.28) * 0.018 + Math.cos(i * 0.13) * 0.012;
    const factor = 0.86 + 0.14 * progress + (i === 0 ? 0 : wave);
    const investedFactor = 0.90 + 0.10 * progress;

    const evalKrw = i === 0 ? totalEvalNow : Math.round(totalEvalNow * factor);
    const investedKrw = i === 0 ? totalInvestedNow : Math.round(totalInvestedNow * investedFactor);
    const cashKrw = totalCashNow;
    const assetKrw = evalKrw + cashKrw;
    const profitKrw = evalKrw - investedKrw;
    const profitRate = investedKrw > 0 ? (profitKrw / investedKrw) * 100 : 0;

    snapshots.push({
      date: dateStr,
      timestamp: d.toISOString(),
      totalAssetKrw: assetKrw,
      totalInvestedKrw: investedKrw,
      totalEvalKrw: evalKrw,
      totalCashKrw: cashKrw,
      totalProfitKrw: profitKrw,
      profitRate: Number(profitRate.toFixed(2)),
      byBroker: {
        namuh: {
          assetKrw: Math.round(assetKrw * 0.46),
          investedKrw: Math.round(investedKrw * 0.46),
          evalKrw: Math.round(evalKrw * 0.46),
          cashKrw: 2_840_000,
        },
        meritz: {
          assetKrw: Math.round(assetKrw * 0.54),
          investedKrw: Math.round(investedKrw * 0.54),
          evalKrw: Math.round(evalKrw * 0.54),
          cashKrw: 3_086_700,
        },
      },
    });
  }

  return { holdings, cashBalances, trades, snapshots, totalAssetNow };
}
