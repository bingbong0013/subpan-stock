export type BrokerId = 'namuh' | 'meritz';
export type MarketType = 'KR' | 'US' | 'GLOBAL';

export interface BrokerCredentialRecord {
  id: string;
  broker: BrokerId;
  label: string;
  env: 'live' | 'mock';
  appKeyEnc: string;
  appSecretEnc: string;
  accountNo?: string; // Namuh account number (auto-discovered if blank)
  macAddress?: string; // Meritz required 12-char hex MAC address
  enabled: boolean;
  lastSyncedAt?: string;
  lastStatus?: 'ok' | 'error' | 'never';
  lastError?: string;
  accounts?: Array<{ acctNo: string; acctType: string; env: string; desc: string }>;
}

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
  avgPrice: number;        // in native currency
  currentPrice: number;    // in native currency
  fxRate: number;          // 1 for KRW, ~1380 for USD
  investedKrw: number;     // 매입금액 (KRW)
  evalKrw: number;         // 평가금액 (KRW)
  profitKrw: number;       // 평가손익 (KRW)
  profitRate: number;      // 수익률 (%)
  dailyChangeKrw?: number;
  dailyChangeRate?: number;
  updatedAt: string;
}

export interface CashBalance {
  connectionId: string;
  broker: BrokerId;
  brokerLabel: string;
  krwDeposit: number;      // 원화 예수금
  d2Deposit: number;       // D+2 예수금
  fxDepositKrw: number;    // 외화 예수금 (원화 환산)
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
  price: number;           // native currency
  currency: string;
  amountKrw: number;
  feeKrw: number;
  taxKrw: number;
  executedAt: string;      // ISO or YYYY-MM-DD HH:mm:ss
  note?: string;
  source: 'api' | 'manual';
}

export interface BalanceSnapshot {
  date: string;            // YYYY-MM-DD
  timestamp: string;       // ISO
  totalAssetKrw: number;
  totalInvestedKrw: number;
  totalEvalKrw: number;
  totalCashKrw: number;
  totalProfitKrw: number;
  profitRate: number;
  byBroker: Record<string, { assetKrw: number; investedKrw: number; evalKrw: number; cashKrw: number }>;
}

export interface AppSettings {
  autoSyncMinutes: number;
  liveSyncSeconds: number; // Real-time sync interval when UI is open (0 = manual only)
  usdKrwFallback: number;
  hideZeroHoldings: boolean;
  demoMode: boolean;
}

export interface StoreData {
  connections: BrokerCredentialRecord[];
  holdings: Holding[];
  cashBalances: CashBalance[];
  trades: TradeRecord[];
  snapshots: BalanceSnapshot[];
  settings: AppSettings;
}
