export type BrokerId = 'namuh' | 'meritz';
export type MarketType = 'KR' | 'US' | 'GLOBAL';

export interface BrokerPublicInfo {
  id: string;
  broker: BrokerId;
  label: string;
  env: 'live' | 'mock';
  appKeyMasked: string;
  accountNo?: string;
  macAddress?: string;
  enabled: boolean;
  lastSyncedAt?: string;
  lastStatus?: 'ok' | 'error' | 'never';
  lastError?: string;
  accounts?: Array<{ acctNo: string; acctType: string; env: string; desc: string }>;
}

export interface Holding {
  id: string;
  connectionId: string;
  broker: BrokerId;
  brokerLabel: string;
  market: MarketType;
  currency: string;
  symbol: string;
  name: string;
  quantity: number;
  avgPrice: number;
  currentPrice: number;
  fxRate: number;
  investedKrw: number;
  evalKrw: number;
  profitKrw: number;
  profitRate: number;
  dailyChangeKrw?: number;
  dailyChangeRate?: number;
  updatedAt: string;
}

export interface CashBalance {
  connectionId: string;
  broker: BrokerId;
  brokerLabel: string;
  krwDeposit: number;
  d2Deposit: number;
  fxDepositKrw: number;
  fxBreakdown: Array<{ currency: string; amount: number; krwValue: number; fxRate: number }>;
  totalCashKrw: number;
  updatedAt: string;
}

export interface TradeRecord {
  id: string;
  connectionId: string;
  broker: BrokerId;
  brokerLabel: string;
  market: MarketType;
  type: 'BUY' | 'SELL' | 'DEPOSIT' | 'WITHDRAW' | 'DIVIDEND' | 'OTHER';
  symbol: string;
  name: string;
  quantity: number;
  price: number;
  currency: string;
  amountKrw: number;
  feeKrw: number;
  taxKrw: number;
  executedAt: string;
  note?: string;
  source: 'api' | 'manual';
}

export interface BalanceSnapshot {
  date: string;
  timestamp: string;
  totalAssetKrw: number;
  totalInvestedKrw: number;
  totalEvalKrw: number;
  totalCashKrw: number;
  totalProfitKrw: number;
  profitRate: number;
  byBroker: Record<string, { assetKrw: number; investedKrw: number; evalKrw: number; cashKrw: number }>;
}

export interface PortfolioPayload {
  isDemo: boolean;
  summary: {
    totalAssetKrw: number;
    totalEvalKrw: number;
    totalInvestedKrw: number;
    totalCashKrw: number;
    totalProfitKrw: number;
    profitRate: number;
    dailyChangeKrw: number;
    dailyChangeRate: number;
  };
  holdings: Holding[];
  cashBalances: CashBalance[];
  trades: TradeRecord[];
  snapshots: BalanceSnapshot[];
  connections: BrokerPublicInfo[];
  settings: {
    autoSyncMinutes: number;
    liveSyncSeconds: number;
    usdKrwFallback: number;
    hideZeroHoldings: boolean;
    demoMode: boolean;
  };
}
