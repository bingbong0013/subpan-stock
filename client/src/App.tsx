import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Briefcase,
  ChevronRight,
  History,
  LayoutGrid,
  Link2,
  Lock,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { api, setPasscode, subscribePortfolioStream } from './lib/api';
import type { Holding, PortfolioPayload } from './lib/types';
import {
  formatKrw,
  formatPercent,
  formatPrice,
  formatQty,
  relativeTime,
  trendBgClass,
  trendColorClass,
} from './lib/format';
import { AssetChart } from './components/AssetChart';
import { AllocationCard } from './components/AllocationCard';
import { HoldingDetailModal } from './components/HoldingDetailModal';
import { TradesView } from './components/TradesView';
import { ConnectionsView } from './components/ConnectionsView';

type TabKey = 'home' | 'holdings' | 'trades' | 'connections';
type BrokerFilter = 'all' | 'namuh' | 'meritz';
type SortKey = 'eval' | 'profitRate' | 'profitKrw';

const LIVE_INTERVAL_OPTIONS = [
  { value: 15, label: '15초' },
  { value: 30, label: '30초' },
  { value: 60, label: '1분' },
  { value: 300, label: '5분' },
  { value: 0, label: '수동' },
];

export default function App() {
  const [tab, setTab] = useState<TabKey>('home');
  const [brokerFilter, setBrokerFilter] = useState<BrokerFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('eval');
  const [search, setSearch] = useState('');
  const [selectedHolding, setSelectedHolding] = useState<Holding | null>(null);

  const [data, setData] = useState<PortfolioPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [streamConnected, setStreamConnected] = useState(false);
  const [locked, setLocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const fetchPortfolio = useCallback(async () => {
    try {
      const payload = await api.getPortfolio();
      setData(payload);
      setLocked(false);
    } catch (err: any) {
      if (err?.status === 401 || err?.code === 'PASSCODE_REQUIRED') {
        setLocked(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPortfolio();
  }, [fetchPortfolio]);

  // Real-time SSE live portfolio subscription
  useEffect(() => {
    if (locked) return;
    return subscribePortfolioStream(
      (incoming) => {
        setData(incoming);
      },
      (connected) => {
        setStreamConnected(connected);
      },
    );
  }, [locked]);

  const handleSyncAll = async () => {
    if (!data || data.isDemo) {
      setTab('connections');
      return;
    }
    setSyncing(true);
    try {
      await api.syncAll();
      await fetchPortfolio();
    } finally {
      setSyncing(false);
    }
  };

  const handleLiveIntervalChange = async (seconds: number) => {
    try {
      const res = await api.updateSettings({ liveSyncSeconds: seconds });
      setData((prev) => (prev ? { ...prev, settings: res.settings } : prev));
    } catch {
      // ignore
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    setPasscode(pinInput);
    try {
      const payload = await api.getPortfolio();
      setData(payload);
      setLocked(false);
    } catch {
      setPasscode('');
      setPinError('비밀번호가 올바르지 않습니다.');
    }
  };

  // Filtered holdings & summary by selected brokerage pill
  const filteredHoldings = useMemo(() => {
    if (!data) return [];
    let list = data.holdings.filter((h) => (brokerFilter === 'all' ? true : h.broker === brokerFilter));
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((h) => h.name.toLowerCase().includes(q) || h.symbol.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) => {
      if (sortBy === 'profitRate') return b.profitRate - a.profitRate;
      if (sortBy === 'profitKrw') return b.profitKrw - a.profitKrw;
      return b.evalKrw - a.evalKrw;
    });
  }, [data, brokerFilter, search, sortBy]);

  const filteredCash = useMemo(() => {
    if (!data) return [];
    return data.cashBalances.filter((c) => (brokerFilter === 'all' ? true : c.broker === brokerFilter));
  }, [data, brokerFilter]);

  const viewSummary = useMemo(() => {
    if (!data) return null;
    if (brokerFilter === 'all') return data.summary;
    const holdings = data.holdings.filter((h) => h.broker === brokerFilter);
    const cash = data.cashBalances.filter((c) => c.broker === brokerFilter);
    const totalEvalKrw = holdings.reduce((s, h) => s + h.evalKrw, 0);
    const totalInvestedKrw = holdings.reduce((s, h) => s + h.investedKrw, 0);
    const totalCashKrw = cash.reduce((s, c) => s + c.totalCashKrw, 0);
    const totalAssetKrw = totalEvalKrw + totalCashKrw;
    const totalProfitKrw = totalEvalKrw - totalInvestedKrw;
    const profitRate = totalInvestedKrw > 0 ? (totalProfitKrw / totalInvestedKrw) * 100 : 0;
    const dailyChangeKrw = holdings.reduce((s, h) => s + (h.dailyChangeKrw || 0), 0);
    return {
      totalAssetKrw,
      totalEvalKrw,
      totalInvestedKrw,
      totalCashKrw,
      totalProfitKrw,
      profitRate: Number(profitRate.toFixed(2)),
      dailyChangeKrw,
      dailyChangeRate: totalEvalKrw > 0 ? Number(((dailyChangeKrw / totalEvalKrw) * 100).toFixed(2)) : 0,
    };
  }, [data, brokerFilter]);

  const lastSynced = useMemo(() => {
    if (!data?.connections.length) return undefined;
    const times = data.connections.map((c) => c.lastSyncedAt).filter(Boolean) as string[];
    return times.sort().pop();
  }, [data]);

  const liveSeconds = data?.settings?.liveSyncSeconds ?? 30;
  const isLiveActive = !data?.isDemo && streamConnected && liveSeconds > 0;

  if (locked) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-[#F2F4F6]">
        <form onSubmit={handleUnlock} className="toss-card p-8 w-full max-w-[360px] text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#EBF3FE] text-[#3182F6] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-[20px] font-bold text-[#191F28]">Subpan Stock</h1>
            <p className="text-[13px] text-[#6B7684] mt-1">접근 비밀번호를 입력하세요</p>
          </div>
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="비밀번호"
            autoFocus
            className="w-full px-4 py-3 rounded-2xl bg-[#F2F4F6] text-center text-[15px] font-semibold focus:outline-none focus:ring-2 focus:ring-[#3182F6]"
          />
          {pinError && <p className="text-[12px] text-[#F04452] font-medium">{pinError}</p>}
          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl bg-[#3182F6] hover:bg-[#1B64DA] text-white font-bold text-[15px] cursor-pointer"
          >
            잠금 해제
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-12">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-[#191F28]/5 pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 h-15 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <button
            onClick={() => setTab('home')}
            className="flex items-center gap-2 sm:gap-2.5 cursor-pointer group min-w-0"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#3182F6] text-white flex items-center justify-center shadow-sm shadow-[#3182F6]/25 shrink-0">
              <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="text-left truncate">
              <span className="text-[16px] sm:text-[17px] font-extrabold tracking-tight text-[#191F28]">Subpan Stock</span>
              <span className="hidden lg:inline-block ml-2 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F2F4F6] text-[#6B7684]">
                나무 · 메리츠
              </span>
            </div>
          </button>

          {/* Desktop / Tablet Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-[#F2F4F6] p-1 rounded-2xl shrink-0">
            {([
              ['home', '홈', LayoutGrid],
              ['holdings', '보유 종목', Briefcase],
              ['trades', '매매 기록', History],
              ['connections', '증권사 연동', Link2],
            ] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-1.5 px-3.5 lg:px-4 py-2 rounded-xl text-[13px] font-bold transition-all cursor-pointer ${
                  tab === key
                    ? 'bg-white text-[#191F28] shadow-xs'
                    : 'text-[#6B7684] hover:text-[#191F28]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!data?.isDemo && (
              <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F2F4F6] text-[12px] font-semibold text-[#4E5968]">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isLiveActive ? 'bg-[#00A870] animate-pulse' : 'bg-[#B0B8C1]'
                  }`}
                />
                <span className="hidden sm:inline">{isLiveActive ? '실시간' : '자동'}</span>
                <select
                  aria-label="실시간 자동 동기화 주기"
                  value={liveSeconds}
                  onChange={(e) => handleLiveIntervalChange(Number(e.target.value))}
                  className="bg-transparent text-[#191F28] font-bold focus:outline-none cursor-pointer text-[12px]"
                >
                  {LIVE_INTERVAL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              onClick={handleSyncAll}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-[#EBF3FE] hover:bg-[#DCEBFF] text-[#3182F6] text-[12px] sm:text-[13px] font-bold transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{data?.isDemo ? '계좌 연동' : syncing ? '동기화 중' : '동기화'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1040px] mx-auto px-4 sm:px-6 pt-4 sm:pt-5 space-y-4 sm:space-y-5">
        {/* Demo Mode Banner */}
        {data?.isDemo && tab !== 'connections' && (
          <div className="rounded-2xl bg-[#191F28] text-white px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2.5 text-[12px] sm:text-[13px]">
              <Sparkles className="w-4 h-4 text-[#60A5FA] shrink-0" />
              <span>
                현재 <b>샘플 포트폴리오</b>를 보고 있어요. 나무증권 · 메리츠증권 API 키를 등록하면 실시간 자동 동기화가 시작됩니다.
              </span>
            </div>
            <button
              onClick={() => setTab('connections')}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#3182F6] hover:bg-[#1B64DA] text-white text-[12px] font-bold cursor-pointer shrink-0"
            >
              API 연동하기 <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Brokerage Filter Pills (for Home / Holdings / Trades) */}
        {tab !== 'connections' && (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
              {([
                ['all', '전체 계좌'],
                ['namuh', '나무증권'],
                ['meritz', '메리츠증권'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setBrokerFilter(key)}
                  className={`toss-pill px-4 py-2 text-[13px] font-bold cursor-pointer shrink-0 ${
                    brokerFilter === key
                      ? 'bg-[#191F28] text-white'
                      : 'bg-white text-[#4E5968] hover:bg-[#E5E8EB]/60 border border-[#191F28]/5'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {!data?.isDemo && (
              <div className="inline-flex items-center gap-1.5 text-[12px] text-[#8B95A1] tabular-nums">
                {isLiveActive && <Radio className="w-3.5 h-3.5 text-[#00A870]" />}
                <span>최근 동기화: {relativeTime(lastSynced)}</span>
              </div>
            )}
          </div>
        )}

        {loading || !data || !viewSummary ? (
          <div className="toss-card p-16 text-center text-[#8B95A1] text-[14px]">자산 정보를 불러오는 중...</div>
        ) : (
          <>
            {/* HOME TAB */}
            {tab === 'home' && (
              <div className="space-y-4 sm:space-y-5">
                {/* Hero Net Worth Card */}
                <div className="toss-card p-5 sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#6B7684]">
                        {brokerFilter === 'all' ? '총 자산' : brokerFilter === 'namuh' ? '나무증권 총 자산' : '메리츠증권 총 자산'}
                      </p>
                      <h1 className="text-[30px] sm:text-[38px] font-extrabold tracking-tight text-[#191F28] tabular-nums mt-1 break-all">
                        {formatKrw(viewSummary.totalAssetKrw)}
                      </h1>
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <span className={`text-[14px] sm:text-[15px] font-bold tabular-nums ${trendColorClass(viewSummary.totalProfitKrw)}`}>
                          {formatKrw(viewSummary.totalProfitKrw, true)}
                        </span>
                        <span className={`text-[12px] font-bold px-2 py-0.5 rounded-lg tabular-nums ${trendBgClass(viewSummary.profitRate)}`}>
                          {formatPercent(viewSummary.profitRate)}
                        </span>
                        <span className="text-[12px] text-[#8B95A1]">총 수익</span>
                      </div>
                    </div>

                    {viewSummary.dailyChangeKrw !== 0 && (
                      <div className="px-4 py-3 rounded-2xl bg-[#F9FAFB] border border-[#F2F4F6] text-right shrink-0">
                        <p className="text-[11px] font-semibold text-[#8B95A1]">오늘 변동</p>
                        <p className={`text-[15px] sm:text-[16px] font-bold tabular-nums mt-0.5 ${trendColorClass(viewSummary.dailyChangeKrw)}`}>
                          {formatKrw(viewSummary.dailyChangeKrw, true)}
                        </p>
                        <p className={`text-[12px] font-semibold tabular-nums ${trendColorClass(viewSummary.dailyChangeRate)}`}>
                          {formatPercent(viewSummary.dailyChangeRate)}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Sub metrics — 3-col on tablet/desktop, clean responsive wrap on narrow phones */}
                  <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-5 sm:mt-6 pt-4 sm:pt-5 border-t border-[#F2F4F6]">
                    <div className="min-w-0">
                      <p className="text-[11px] sm:text-[12px] text-[#8B95A1]">투자 원금</p>
                      <p className="text-[13px] sm:text-[16px] font-bold text-[#191F28] tabular-nums mt-0.5 truncate">
                        {formatKrw(viewSummary.totalInvestedKrw)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] sm:text-[12px] text-[#8B95A1]">주식 평가액</p>
                      <p className="text-[13px] sm:text-[16px] font-bold text-[#191F28] tabular-nums mt-0.5 truncate">
                        {formatKrw(viewSummary.totalEvalKrw)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] sm:text-[12px] text-[#8B95A1]">예수금 (현금)</p>
                      <p className="text-[13px] sm:text-[16px] font-bold text-[#191F28] tabular-nums mt-0.5 truncate">
                        {formatKrw(viewSummary.totalCashKrw)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Equal-Height Chart + Allocation Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
                  <div className="lg:col-span-7 flex flex-col">
                    <AssetChart snapshots={data.snapshots} brokerFilter={brokerFilter} />
                  </div>
                  <div className="lg:col-span-5 flex flex-col">
                    <AllocationCard holdings={filteredHoldings} cashBalances={filteredCash} />
                  </div>
                </div>

                {/* Top Holdings Preview Card */}
                <div className="toss-card p-5 sm:p-6">
                  <div className="flex items-center justify-between mb-3 sm:mb-4">
                    <h2 className="text-[16px] sm:text-[17px] font-bold text-[#191F28]">
                      내 보유 종목 <span className="text-[#3182F6] ml-1">{filteredHoldings.length}</span>
                    </h2>
                    <button
                      onClick={() => setTab('holdings')}
                      className="inline-flex items-center gap-0.5 text-[13px] font-semibold text-[#6B7684] hover:text-[#191F28] cursor-pointer"
                    >
                      전체 보기 <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {filteredHoldings.length === 0 ? (
                    <div className="py-10 text-center text-[13px] text-[#8B95A1]">
                      보유 중인 종목이 없거나 아직 동기화되지 않았습니다.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F2F4F6]">
                      {filteredHoldings.slice(0, 6).map((h) => (
                        <HoldingRow key={h.id} holding={h} onClick={() => setSelectedHolding(h)} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* HOLDINGS TAB */}
            {tab === 'holdings' && (
              <div className="space-y-4">
                <div className="toss-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-[#8B95A1] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="보유 종목명 또는 티커 검색"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px] focus:outline-none focus:ring-2 focus:ring-[#3182F6]/30"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#8B95A1] mr-1 shrink-0" />
                    {([
                      ['eval', '평가금액순'],
                      ['profitRate', '수익률순'],
                      ['profitKrw', '수익금순'],
                    ] as [SortKey, string][]).map(([k, label]) => (
                      <button
                        key={k}
                        onClick={() => setSortBy(k)}
                        className={`px-3 py-1.5 rounded-xl text-[12px] font-semibold cursor-pointer shrink-0 ${
                          sortBy === k ? 'bg-[#191F28] text-white' : 'bg-[#F2F4F6] text-[#4E5968]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="toss-card px-4 sm:px-5 py-2 divide-y divide-[#F2F4F6]">
                  {filteredHoldings.length === 0 ? (
                    <div className="py-16 text-center text-[14px] text-[#8B95A1]">조건에 맞는 보유 종목이 없습니다.</div>
                  ) : (
                    filteredHoldings.map((h) => (
                      <HoldingRow key={h.id} holding={h} onClick={() => setSelectedHolding(h)} showDetail />
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TRADES TAB */}
            {tab === 'trades' && (
              <TradesView
                trades={data.trades}
                brokerFilter={brokerFilter}
                isDemo={data.isDemo}
                onRefresh={fetchPortfolio}
              />
            )}

            {/* CONNECTIONS TAB */}
            {tab === 'connections' && (
              <ConnectionsView connections={data.connections} onRefresh={fetchPortfolio} />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Toss Securities Style + Safe Area) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#191F28]/8 px-2 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-4 h-16">
          {([
            ['home', '홈', LayoutGrid],
            ['holdings', '종목', Briefcase],
            ['trades', '기록', History],
            ['connections', '연동', Link2],
          ] as const).map(([key, label, Icon]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer min-h-[44px] ${
                  active ? 'text-[#191F28]' : 'text-[#8B95A1]'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'text-[#3182F6]' : ''}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Stock Detail Modal */}
      <HoldingDetailModal
        holding={selectedHolding}
        trades={data?.trades || []}
        totalEvalKrw={viewSummary?.totalEvalKrw || 0}
        onClose={() => setSelectedHolding(null)}
      />
    </div>
  );
}

function HoldingRow({
  holding: h,
  onClick,
  showDetail = false,
}: {
  holding: Holding;
  onClick: () => void;
  showDetail?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className="w-full py-3.5 flex items-center justify-between gap-2.5 sm:gap-3 text-left hover:bg-[#F9FAFB] -mx-2 px-2 rounded-2xl transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <div
          className={`w-10 h-10 rounded-2xl flex items-center justify-center font-extrabold text-[11px] sm:text-[12px] shrink-0 ${
            h.market === 'KR' ? 'bg-[#EBF3FE] text-[#3182F6]' : 'bg-[#FFF0F1] text-[#F04452]'
          }`}
        >
          {h.market === 'KR' ? h.name.slice(0, 2) : h.symbol.slice(0, 4)}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-[14px] sm:text-[15px] font-bold text-[#191F28] truncate">{h.name}</p>
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                h.broker === 'namuh' ? 'bg-[#E6F7F1] text-[#00A870]' : 'bg-[#FFF1F2] text-[#E11D48]'
              }`}
            >
              {h.broker === 'namuh' ? '나무' : '메리츠'}
            </span>
          </div>
          <p className="text-[11px] sm:text-[12px] text-[#8B95A1] mt-0.5 tabular-nums truncate">
            {formatQty(h.quantity)}
            {showDetail
              ? ` · 평단 ${formatPrice(h.avgPrice, h.currency)} → ${formatPrice(h.currentPrice, h.currency)}`
              : ` · ${formatPrice(h.currentPrice, h.currency)}`}
          </p>
        </div>
      </div>

      <div className="text-right shrink-0 tabular-nums">
        <p className="text-[14px] sm:text-[15px] font-bold text-[#191F28]">{formatKrw(h.evalKrw)}</p>
        <p className={`text-[11px] sm:text-[12px] font-bold mt-0.5 ${trendColorClass(h.profitKrw)}`}>
          {formatKrw(h.profitKrw, true)} ({formatPercent(h.profitRate)})
        </p>
      </div>
    </button>
  );
}
