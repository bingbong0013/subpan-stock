import { X } from 'lucide-react';
import type { Holding, TradeRecord } from '../lib/types';
import { formatKrw, formatPercent, formatPrice, formatQty, trendBgClass, trendColorClass } from '../lib/format';

interface Props {
  holding: Holding | null;
  trades: TradeRecord[];
  totalEvalKrw: number;
  onClose: () => void;
}

export function HoldingDetailModal({ holding, trades, totalEvalKrw, onClose }: Props) {
  if (!holding) return null;

  const weight = totalEvalKrw > 0 ? (holding.evalKrw / totalEvalKrw) * 100 : 0;
  const relatedTrades = trades.filter(
    (t) => t.symbol.toUpperCase() === holding.symbol.toUpperCase() || t.name === holding.name,
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[2px] p-0 sm:p-4" onClick={onClose}>
      <div
        className="w-full sm:max-w-[460px] bg-white rounded-t-[28px] sm:rounded-[28px] p-6 max-h-[85vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                  holding.broker === 'namuh' ? 'bg-[#E6F7F1] text-[#00A870]' : 'bg-[#FFF1F2] text-[#E11D48]'
                }`}
              >
                {holding.broker === 'namuh' ? '나무증권' : '메리츠증권'}
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#F2F4F6] text-[#4E5968]">
                {holding.market === 'KR' ? '국내' : '미국'} · {holding.symbol}
              </span>
            </div>
            <h3 className="text-[22px] font-bold text-[#191F28] mt-2">{holding.name}</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-[#F2F4F6] text-[#8B95A1] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 p-4 rounded-2xl bg-[#F9FAFB]">
          <p className="text-[12px] text-[#6B7684]">평가금액</p>
          <p className="text-[28px] font-bold text-[#191F28] tabular-nums mt-0.5">{formatKrw(holding.evalKrw)}</p>
          <div className="flex items-center gap-2 mt-1.5">
            <span className={`text-[14px] font-bold tabular-nums ${trendColorClass(holding.profitKrw)}`}>
              {formatKrw(holding.profitKrw, true)}
            </span>
            <span className={`text-[12px] font-bold px-2 py-0.5 rounded-lg tabular-nums ${trendBgClass(holding.profitRate)}`}>
              {formatPercent(holding.profitRate)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 mt-4 text-[13px]">
          <div className="p-3.5 rounded-2xl border border-[#F2F4F6]">
            <p className="text-[#8B95A1] text-[12px]">보유 수량</p>
            <p className="font-bold text-[#191F28] mt-1 tabular-nums">{formatQty(holding.quantity)}</p>
          </div>
          <div className="p-3.5 rounded-2xl border border-[#F2F4F6]">
            <p className="text-[#8B95A1] text-[12px]">포트폴리오 비중</p>
            <p className="font-bold text-[#191F28] mt-1 tabular-nums">{weight.toFixed(1)}%</p>
          </div>
          <div className="p-3.5 rounded-2xl border border-[#F2F4F6]">
            <p className="text-[#8B95A1] text-[12px]">평균 매입가</p>
            <p className="font-bold text-[#191F28] mt-1 tabular-nums">{formatPrice(holding.avgPrice, holding.currency)}</p>
          </div>
          <div className="p-3.5 rounded-2xl border border-[#F2F4F6]">
            <p className="text-[#8B95A1] text-[12px]">현재가</p>
            <p className="font-bold text-[#191F28] mt-1 tabular-nums">{formatPrice(holding.currentPrice, holding.currency)}</p>
          </div>
          <div className="p-3.5 rounded-2xl border border-[#F2F4F6] col-span-2 flex justify-between items-center">
            <span className="text-[#8B95A1] text-[12px]">총 매입금액</span>
            <span className="font-bold text-[#191F28] tabular-nums">{formatKrw(holding.investedKrw)}</span>
          </div>
        </div>

        <div className="mt-6">
          <p className="text-[14px] font-bold text-[#191F28] mb-3">관련 매매 내역 ({relatedTrades.length})</p>
          {relatedTrades.length === 0 ? (
            <p className="text-[13px] text-[#8B95A1] py-4 text-center bg-[#F9FAFB] rounded-2xl">
              연동된 매매 기록이 없습니다.
            </p>
          ) : (
            <div className="space-y-2">
              {relatedTrades.slice(0, 8).map((t) => (
                <div key={t.id} className="flex items-center justify-between p-3 rounded-xl bg-[#F9FAFB] text-[13px]">
                  <div>
                    <span
                      className={`inline-block text-[11px] font-bold px-1.5 py-0.5 rounded mr-2 ${
                        t.type === 'BUY'
                          ? 'bg-[#FFF0F1] text-[#F04452]'
                          : t.type === 'SELL'
                            ? 'bg-[#EBF3FE] text-[#3182F6]'
                            : 'bg-[#E6F7F1] text-[#00A870]'
                      }`}
                    >
                      {t.type === 'BUY' ? '매수' : t.type === 'SELL' ? '매도' : t.type === 'DIVIDEND' ? '배당' : t.type}
                    </span>
                    <span className="text-[#4E5968] tabular-nums">{t.executedAt}</span>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold text-[#191F28]">{formatKrw(t.amountKrw)}</p>
                    <p className="text-[11px] text-[#8B95A1]">
                      {formatQty(t.quantity)} · {formatPrice(t.price, t.currency)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
