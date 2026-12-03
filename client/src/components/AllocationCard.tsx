import { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { CashBalance, Holding } from '../lib/types';
import { formatKrw } from '../lib/format';

interface Props {
  holdings: Holding[];
  cashBalances: CashBalance[];
}

const COLORS = ['#3182F6', '#00A870', '#F04452', '#FF9500', '#8B5CF6', '#6B7684'];

export function AllocationCard({ holdings, cashBalances }: Props) {
  const [mode, setMode] = useState<'broker' | 'market' | 'stock'>('market');

  const items = useMemo(() => {
    const totalCash = cashBalances.reduce((s, c) => s + c.totalCashKrw, 0);

    if (mode === 'broker') {
      const map = new Map<string, { name: string; value: number; color: string }>();
      const add = (key: string, name: string, val: number, color: string) => {
        const cur = map.get(key) || { name, value: 0, color };
        cur.value += val;
        map.set(key, cur);
      };
      for (const h of holdings) {
        add(h.broker, h.broker === 'namuh' ? '나무증권' : '메리츠증권', h.evalKrw, h.broker === 'namuh' ? '#00A870' : '#E11D48');
      }
      for (const c of cashBalances) {
        add(c.broker, c.broker === 'namuh' ? '나무증권' : '메리츠증권', c.totalCashKrw, c.broker === 'namuh' ? '#00A870' : '#E11D48');
      }
      return Array.from(map.values()).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
    }

    if (mode === 'market') {
      const kr = holdings.filter((h) => h.market === 'KR').reduce((s, h) => s + h.evalKrw, 0);
      const us = holdings.filter((h) => h.market !== 'KR').reduce((s, h) => s + h.evalKrw, 0);
      return [
        { name: '국내주식', value: kr, color: '#3182F6' },
        { name: '해외주식', value: us, color: '#F04452' },
        { name: '예수금', value: totalCash, color: '#8B95A1' },
      ].filter((x) => x.value > 0);
    }

    // Top 5 stocks + 기타
    const sorted = [...holdings].sort((a, b) => b.evalKrw - a.evalKrw);
    const top = sorted.slice(0, 5).map((h, i) => ({
      name: h.name,
      value: h.evalKrw,
      color: COLORS[i % COLORS.length],
    }));
    const rest = sorted.slice(5).reduce((s, h) => s + h.evalKrw, 0);
    if (rest > 0) top.push({ name: '기타 종목', value: rest, color: '#B0B8C1' });
    return top;
  }, [holdings, cashBalances, mode]);

  const total = items.reduce((s, x) => s + x.value, 0);

  return (
    <div className="toss-card p-6 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2 mb-4">
        <p className="text-[15px] font-bold text-[#191F28]">자산 구성</p>
        <div className="flex items-center bg-[#F2F4F6] p-1 rounded-xl">
          {([
            ['market', '자산군'],
            ['broker', '증권사'],
            ['stock', '종목'],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setMode(k)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-all cursor-pointer ${
                mode === k ? 'bg-white text-[#191F28] shadow-xs' : 'text-[#6B7684]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {total === 0 ? (
        <div className="h-[180px] flex items-center justify-center text-[13px] text-[#8B95A1]">
          표시할 자산이 없습니다.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-5 items-center gap-4">
          <div className="sm:col-span-2 h-[165px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={items}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={72}
                  paddingAngle={2.5}
                  strokeWidth={0}
                >
                  {items.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v: any) => formatKrw(Number(v))}
                  contentStyle={{
                    backgroundColor: '#191F28',
                    border: 'none',
                    borderRadius: 12,
                    color: '#fff',
                    fontSize: 12,
                  }}
                  itemStyle={{ color: '#fff' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="sm:col-span-3 space-y-2.5">
            {items.map((item) => {
              const pct = total > 0 ? (item.value / total) * 100 : 0;
              return (
                <div key={item.name} className="space-y-1">
                  <div className="flex items-center justify-between text-[13px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="font-medium text-[#333D4B] truncate">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="text-[12px] text-[#8B95A1]">{pct.toFixed(1)}%</span>
                      <span className="font-semibold text-[#191F28]">{formatKrw(item.value)}</span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full bg-[#F2F4F6] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(pct, 2)}%`, backgroundColor: item.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
