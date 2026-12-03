import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BalanceSnapshot } from '../lib/types';
import { formatKrw, formatPercent, formatShortKrw, trendColorClass } from '../lib/format';

type RangeKey = '1W' | '1M' | '3M' | 'ALL';

interface Props {
  snapshots: BalanceSnapshot[];
  brokerFilter: 'all' | 'namuh' | 'meritz';
}

export function AssetChart({ snapshots, brokerFilter }: Props) {
  const [range, setRange] = useState<RangeKey>('3M');

  const chartData = useMemo(() => {
    const sliceCount = range === '1W' ? 7 : range === '1M' ? 30 : range === '3M' ? 90 : snapshots.length;
    const subset = snapshots.slice(-sliceCount);
    return subset.map((s) => {
      if (brokerFilter === 'all') {
        return {
          date: s.date,
          label: s.date.slice(5).replace('-', '.'),
          asset: s.totalAssetKrw,
          invested: s.totalInvestedKrw + s.totalCashKrw,
          profitRate: s.profitRate,
        };
      }
      const b = s.byBroker[brokerFilter];
      const asset = b?.assetKrw ?? 0;
      const invested = (b?.investedKrw ?? 0) + (b?.cashKrw ?? 0);
      const profitRate = b && b.investedKrw > 0 ? ((b.evalKrw - b.investedKrw) / b.investedKrw) * 100 : 0;
      return {
        date: s.date,
        label: s.date.slice(5).replace('-', '.'),
        asset,
        invested,
        profitRate: Number(profitRate.toFixed(2)),
      };
    });
  }, [snapshots, range, brokerFilter]);

  const periodDelta = useMemo(() => {
    if (chartData.length < 2) return { diff: 0, rate: 0 };
    const first = chartData[0].asset;
    const last = chartData[chartData.length - 1].asset;
    const diff = last - first;
    const rate = first > 0 ? (diff / first) * 100 : 0;
    return { diff, rate };
  }, [chartData]);

  const isUp = periodDelta.diff >= 0;
  const strokeColor = isUp ? '#F04452' : '#3182F6';
  const gradId = isUp ? 'tossRedGrad' : 'tossBlueGrad';

  if (chartData.length === 0) {
    return (
      <div className="toss-card p-5 sm:p-6 h-full flex flex-col items-center justify-center min-h-[320px] text-center">
        <p className="text-[15px] font-semibold text-[#4E5968]">잔고 추이 데이터가 아직 없어요</p>
        <p className="text-[13px] text-[#8B95A1] mt-1">증권사를 연동하고 동기화하면 자산 변화가 자동으로 기록됩니다.</p>
      </div>
    );
  }

  return (
    <div className="toss-card p-5 sm:p-6 h-full flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-[#6B7684]">자산 추이</p>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mt-1">
            <span className={`text-[18px] sm:text-[20px] font-bold tabular-nums ${trendColorClass(periodDelta.diff)}`}>
              {formatKrw(periodDelta.diff, true)}
            </span>
            <span className={`text-[13px] font-semibold tabular-nums ${trendColorClass(periodDelta.rate)}`}>
              ({formatPercent(periodDelta.rate)})
            </span>
            <span className="text-[12px] text-[#8B95A1]">기간 변동</span>
          </div>
        </div>

        <div className="flex items-center bg-[#F2F4F6] p-1 rounded-xl shrink-0">
          {([
            ['1W', '1주'],
            ['1M', '1개월'],
            ['3M', '3개월'],
            ['ALL', '전체'],
          ] as [RangeKey, string][]).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setRange(key)}
              className={`px-2.5 sm:px-3 py-1.5 text-[12px] font-semibold rounded-lg transition-all cursor-pointer ${
                range === key
                  ? 'bg-white text-[#191F28] shadow-xs'
                  : 'text-[#6B7684] hover:text-[#191F28]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity={0.22} />
                <stop offset="100%" stopColor={strokeColor} stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              minTickGap={28}
              tick={{ fill: '#8B95A1', fontSize: 11 }}
            />
            <YAxis
              domain={['auto', 'auto']}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatShortKrw(v)}
              tick={{ fill: '#8B95A1', fontSize: 11 }}
              width={56}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload;
                return (
                  <div className="bg-[#191F28] text-white px-3.5 py-2.5 rounded-2xl shadow-lg text-[12px]">
                    <p className="text-[#8B95A1] text-[11px] mb-1">{d.date}</p>
                    <p className="font-bold text-[14px] tabular-nums">{formatKrw(d.asset)}</p>
                    <div className="flex items-center justify-between gap-4 mt-1 text-[11px] text-[#B0B8C1]">
                      <span>원금+현금</span>
                      <span className="tabular-nums">{formatKrw(d.invested)}</span>
                    </div>
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="invested"
              stroke="#D1D6DB"
              strokeWidth={1.5}
              strokeDasharray="4 4"
              fill="none"
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="asset"
              stroke={strokeColor}
              strokeWidth={2.4}
              fill={`url(#${gradId})`}
              activeDot={{ r: 5, fill: strokeColor, stroke: '#fff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
