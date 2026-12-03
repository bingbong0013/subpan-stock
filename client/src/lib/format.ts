export function formatKrw(value: number, showSign = false): string {
  const rounded = Math.round(value || 0);
  const abs = Math.abs(rounded).toLocaleString('ko-KR');
  if (rounded > 0) return `${showSign ? '+' : ''}${abs}원`;
  if (rounded < 0) return `-${abs}원`;
  return '0원';
}

export function formatShortKrw(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 100_000_000) return `${sign}${(abs / 100_000_000).toFixed(2)}억`;
  if (abs >= 10_000) return `${sign}${Math.round(abs / 10_000).toLocaleString('ko-KR')}만`;
  return `${sign}${Math.round(abs).toLocaleString('ko-KR')}`;
}

export function formatPrice(value: number, currency: string): string {
  if (currency === 'USD') {
    return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `${Math.round(value).toLocaleString('ko-KR')}원`;
}

export function formatQty(qty: number): string {
  if (Number.isInteger(qty)) return `${qty.toLocaleString('ko-KR')}주`;
  return `${Number(qty.toFixed(4)).toLocaleString('ko-KR')}주`;
}

export function formatPercent(rate: number, showSign = true): string {
  const fixed = Math.abs(rate || 0).toFixed(2);
  if (rate > 0) return `${showSign ? '+' : ''}${fixed}%`;
  if (rate < 0) return `-${fixed}%`;
  return '0.00%';
}

// Toss Securities / Korean stock market convention: Red = Gain, Blue = Loss
export function trendColorClass(value: number): string {
  if (value > 0) return 'text-[#F04452]';
  if (value < 0) return 'text-[#3182F6]';
  return 'text-[#6B7684]';
}

export function trendBgClass(value: number): string {
  if (value > 0) return 'bg-[#FFF0F1] text-[#F04452]';
  if (value < 0) return 'bg-[#EBF3FE] text-[#3182F6]';
  return 'bg-[#F2F4F6] text-[#6B7684]';
}

export function relativeTime(iso?: string): string {
  if (!iso) return '동기화 이력 없음';
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return '방금 전';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}분 전`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}시간 전`;
  return `${Math.floor(diffSec / 86400)}일 전`;
}
