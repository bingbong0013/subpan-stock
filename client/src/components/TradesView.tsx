import { useMemo, useState } from 'react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import type { TradeRecord } from '../lib/types';
import { formatKrw, formatPrice, formatQty } from '../lib/format';
import { api } from '../lib/api';

interface Props {
  trades: TradeRecord[];
  brokerFilter: 'all' | 'namuh' | 'meritz';
  isDemo: boolean;
  onRefresh: () => void;
}

const TYPE_META: Record<TradeRecord['type'], { label: string; badge: string }> = {
  BUY: { label: '매수', badge: 'bg-[#FFF0F1] text-[#F04452]' },
  SELL: { label: '매도', badge: 'bg-[#EBF3FE] text-[#3182F6]' },
  DIVIDEND: { label: '배당', badge: 'bg-[#E6F7F1] text-[#00A870]' },
  DEPOSIT: { label: '입금', badge: 'bg-[#F2F4F6] text-[#333D4B]' },
  WITHDRAW: { label: '출금', badge: 'bg-[#F2F4F6] text-[#6B7684]' },
  OTHER: { label: '기타', badge: 'bg-[#F2F4F6] text-[#6B7684]' },
};

export function TradesView({ trades, brokerFilter, isDemo, onRefresh }: Props) {
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'BUY' | 'SELL' | 'DIVIDEND' | 'CASH'>('ALL');
  const [query, setQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const [form, setForm] = useState({
    broker: 'namuh' as 'namuh' | 'meritz',
    market: 'KR' as 'KR' | 'US',
    type: 'BUY' as TradeRecord['type'],
    symbol: '',
    name: '',
    quantity: '',
    price: '',
    amountKrw: '',
    executedAt: new Date().toISOString().slice(0, 10),
    note: '',
  });
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    return trades.filter((t) => {
      if (brokerFilter !== 'all' && t.broker !== brokerFilter) return false;
      if (typeFilter === 'CASH' && t.type !== 'DEPOSIT' && t.type !== 'WITHDRAW') return false;
      if (typeFilter !== 'ALL' && typeFilter !== 'CASH' && t.type !== typeFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        if (!t.name.toLowerCase().includes(q) && !t.symbol.toLowerCase().includes(q) && !(t.note || '').toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [trades, brokerFilter, typeFilter, query]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const qty = Number(form.quantity || 0);
      const prc = Number(form.price || 0);
      const amt = Number(form.amountKrw) || Math.round(qty * prc * (form.market === 'US' ? 1385 : 1));
      await api.addTrade({
        broker: form.broker,
        market: form.market,
        type: form.type,
        symbol: form.symbol || '-',
        name: form.name || form.symbol || '매매 기록',
        quantity: qty,
        price: prc,
        currency: form.market === 'US' ? 'USD' : 'KRW',
        amountKrw: amt,
        executedAt: form.executedAt,
        note: form.note,
      });
      setShowAdd(false);
      setForm({ ...form, symbol: '', name: '', quantity: '', price: '', amountKrw: '', note: '' });
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="toss-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-[19px] font-bold text-[#191F28]">매매 · 입출금 기록</h2>
            <p className="text-[13px] text-[#6B7684] mt-0.5">
              메리츠 API 체결·입출금 내역 자동 수집 및 나무증권 잔고 변동/수동 기록
            </p>
          </div>
          {!isDemo && (
            <button
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#3182F6] hover:bg-[#1B64DA] text-white text-[13px] font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              직접 기록 추가
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {([
              ['ALL', '전체'],
              ['BUY', '매수'],
              ['SELL', '매도'],
              ['DIVIDEND', '배당'],
              ['CASH', '입출금'],
            ] as const).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTypeFilter(k)}
                className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-colors cursor-pointer shrink-0 ${
                  typeFilter === k
                    ? 'bg-[#191F28] text-white'
                    : 'bg-[#F2F4F6] text-[#4E5968] hover:bg-[#E5E8EB]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-[230px]">
            <Search className="w-4 h-4 text-[#8B95A1] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="종목명, 티커 검색"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F2F4F6] text-[13px] text-[#191F28] placeholder-[#8B95A1] focus:outline-none focus:ring-2 focus:ring-[#3182F6]/30"
            />
          </div>
        </div>
      </div>

      <div className="toss-card divide-y divide-[#F2F4F6] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-[15px] font-semibold text-[#4E5968]">표시할 매매 기록이 없습니다</p>
            <p className="text-[13px] text-[#8B95A1] mt-1">증권사를 동기화하거나 직접 매매 내역을 추가해 보세요.</p>
          </div>
        ) : (
          filtered.map((t) => {
            const meta = TYPE_META[t.type] || TYPE_META.OTHER;
            return (
              <div key={t.id} className="px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#F9FAFB] transition-colors">
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className={`w-11 h-11 rounded-2xl flex items-center justify-center text-[12px] font-bold shrink-0 ${meta.badge}`}>
                    {meta.label}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-[15px] font-bold text-[#191F28] truncate">{t.name}</p>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                          t.broker === 'namuh' ? 'bg-[#E6F7F1] text-[#00A870]' : 'bg-[#FFF1F2] text-[#E11D48]'
                        }`}
                      >
                        {t.broker === 'namuh' ? '나무' : '메리츠'}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#8B95A1] mt-0.5 tabular-nums truncate">
                      {t.executedAt}
                      {t.quantity > 0 ? ` · ${formatQty(t.quantity)} @ ${formatPrice(t.price, t.currency)}` : ''}
                      {t.note ? ` · ${t.note}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right tabular-nums">
                    <p className="text-[15px] font-bold text-[#191F28]">{formatKrw(t.amountKrw)}</p>
                    {(t.feeKrw > 0 || t.taxKrw > 0) && (
                      <p className="text-[11px] text-[#8B95A1]">수수료/세금 {formatKrw(t.feeKrw + t.taxKrw)}</p>
                    )}
                  </div>
                  {t.source === 'manual' && !isDemo && (
                    <button
                      onClick={async () => {
                        await api.deleteTrade(t.id);
                        onRefresh();
                      }}
                      className="p-1.5 rounded-lg text-[#B0B8C1] hover:text-[#F04452] hover:bg-[#FFF0F1] cursor-pointer"
                      title="기록 삭제"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowAdd(false)}>
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] bg-white rounded-[28px] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-bold text-[#191F28]">매매 · 입출금 직접 기록</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="p-1.5 rounded-full hover:bg-[#F2F4F6] text-[#8B95A1] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={form.broker}
                onChange={(e) => setForm({ ...form, broker: e.target.value as any })}
                className="px-3 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px] font-semibold"
              >
                <option value="namuh">나무증권</option>
                <option value="meritz">메리츠증권</option>
              </select>
              <select
                value={form.market}
                onChange={(e) => setForm({ ...form, market: e.target.value as any })}
                className="px-3 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px] font-semibold"
              >
                <option value="KR">국내 (KRW)</option>
                <option value="US">미국 (USD)</option>
              </select>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as any })}
                className="px-3 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px] font-semibold"
              >
                <option value="BUY">매수</option>
                <option value="SELL">매도</option>
                <option value="DIVIDEND">배당</option>
                <option value="DEPOSIT">입금</option>
                <option value="WITHDRAW">출금</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                placeholder="종목명 (예: 삼성전자)"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                className="px-3.5 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px]"
              />
              <input
                placeholder="티커 (예: 005930, NVDA)"
                value={form.symbol}
                onChange={(e) => setForm({ ...form, symbol: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="number"
                step="any"
                placeholder="수량"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px]"
              />
              <input
                type="number"
                step="any"
                placeholder={form.market === 'US' ? '단가 (USD)' : '단가 (KRW)'}
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="date"
                value={form.executedAt}
                onChange={(e) => setForm({ ...form, executedAt: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px]"
              />
              <input
                type="number"
                placeholder="원화 정산금액 (선택)"
                value={form.amountKrw}
                onChange={(e) => setForm({ ...form, amountKrw: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px]"
              />
            </div>

            <input
              placeholder="메모 (선택)"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px]"
            />

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-2xl bg-[#3182F6] hover:bg-[#1B64DA] text-white font-bold text-[14px] cursor-pointer disabled:opacity-60"
            >
              {saving ? '저장 중...' : '기록 저장하기'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
