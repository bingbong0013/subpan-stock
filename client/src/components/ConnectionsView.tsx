import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { BrokerId, BrokerPublicInfo } from '../lib/types';
import { api } from '../lib/api';
import { relativeTime } from '../lib/format';

interface Props {
  connections: BrokerPublicInfo[];
  onRefresh: () => void;
}

export function ConnectionsView({ connections, onRefresh }: Props) {
  const [selectedBroker, setSelectedBroker] = useState<BrokerId>('namuh');
  const [label, setLabel] = useState('');
  const [appKey, setAppKey] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [accountNo, setAccountNo] = useState('');
  const [env, setEnv] = useState<'live' | 'mock'>('live');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleTest = async () => {
    setFeedback(null);
    setTesting(true);
    try {
      const res = await api.testConnection({
        broker: selectedBroker,
        appKey,
        appSecret,
        env,
      });
      setFeedback({ type: 'ok', text: res.message });
    } catch (e: any) {
      setFeedback({ type: 'err', text: e.message || '연결 테스트 실패' });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const res = await api.saveConnection({
        broker: selectedBroker,
        label: label.trim() || (selectedBroker === 'namuh' ? '나무증권' : '메리츠증권'),
        env,
        appKey,
        appSecret,
        accountNo: selectedBroker === 'namuh' ? accountNo : undefined,
        syncNow: true,
      });
      if (res.syncResult && !res.syncResult.ok) {
        setFeedback({ type: 'err', text: `저장됨 (동기화 경고: ${res.syncResult.error})` });
      } else {
        setFeedback({ type: 'ok', text: '증권사 연동 및 최초 동기화가 완료되었습니다!' });
        setAppKey('');
        setAppSecret('');
        setAccountNo('');
        setLabel('');
      }
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || '저장 실패' });
    } finally {
      setSaving(false);
    }
  };

  const handleSyncOne = async (id: string) => {
    setSyncingId(id);
    try {
      await api.syncAll(id);
      onRefresh();
    } finally {
      setSyncingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('이 증권사 연동을 해제하시겠습니까?')) return;
    await api.deleteConnection(id);
    onRefresh();
  };

  return (
    <div className="space-y-5">
      {/* Mobile-first no-password API issuance guide */}
      <div className="toss-card p-6 bg-gradient-to-br from-[#F8FBFF] to-white border-[#3182F6]/15">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#EBF3FE] text-[#3182F6] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="space-y-3 flex-1">
            <div>
              <h3 className="text-[16px] font-bold text-[#191F28]">
                아이디·비밀번호를 몰라도 휴대폰 앱으로 API 키를 발급받을 수 있어요
              </h3>
              <p className="text-[13px] text-[#4E5968] mt-1">
                두 증권사 모두 휴대폰 본인인증 또는 모바일 앱(MTS) 로그인만으로 개인용 Open REST API 키를 무료 발급합니다.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="p-4 rounded-2xl bg-white border border-[#E5E8EB]">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-bold text-[#00A870]">1. 나무증권 (NHPLUG)</span>
                  <a
                    href="https://www.nhplug.com"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#3182F6] hover:underline"
                  >
                    nhplug.com <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <ol className="text-[12px] text-[#4E5968] mt-2.5 space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>휴대폰 <b>나무증권 앱</b> 실행 → 전체메뉴에서 <b>Open API / PLUG</b> 검색</li>
                  <li>또는 PC에서 <b>nhplug.com</b> 접속 → <b>나무앱 QR / 간편인증</b> 로그인</li>
                  <li>서비스 신청 후 발급된 <b>App Key</b>, <b>App Secret</b> 복사</li>
                  <li>계좌번호는 비워둬도 API가 자동으로 전체 계좌를 조회합니다.</li>
                </ol>
              </div>

              <div className="p-4 rounded-2xl bg-white border border-[#E5E8EB]">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-bold text-[#E11D48]">2. 메리츠증권 (Open API)</span>
                  <a
                    href="https://openapi.imeritz.com"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#3182F6] hover:underline"
                  >
                    openapi.imeritz.com <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <ol className="text-[12px] text-[#4E5968] mt-2.5 space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li><b>openapi.imeritz.com</b> 접속 → <b>휴대폰 본인인증</b>으로 로그인 (ID/PW 불필요)</li>
                  <li>상단 메뉴 <b>API 신청</b> → 연동할 계좌 선택 후 약정 동의</li>
                  <li>신청 현황에서 <b>App Key</b>, <b>App Secret</b> 복사</li>
                  <li>메리츠는 앱키에 계좌가 자동 연결되어 별도 계좌번호 입력이 필요 없습니다.</li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Connected Brokerages */}
      <div className="toss-card p-6">
        <h3 className="text-[16px] font-bold text-[#191F28] mb-4">연동된 증권사 ({connections.length})</h3>
        {connections.length === 0 ? (
          <div className="py-8 text-center rounded-2xl bg-[#F9FAFB]">
            <p className="text-[14px] font-semibold text-[#4E5968]">아직 연동된 증권사가 없습니다</p>
            <p className="text-[12px] text-[#8B95A1] mt-1">아래에서 나무증권 또는 메리츠증권 App Key를 등록하세요.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {connections.map((c) => (
              <div key={c.id} className="p-4 rounded-2xl border border-[#E5E8EB] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center text-[13px] font-extrabold ${
                      c.broker === 'namuh' ? 'bg-[#E6F7F1] text-[#00A870]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}
                  >
                    {c.broker === 'namuh' ? '나무' : '메리츠'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-[15px] font-bold text-[#191F28]">{c.label}</p>
                      {c.lastStatus === 'ok' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00A870] bg-[#E6F7F1] px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" /> 정상
                        </span>
                      ) : c.lastStatus === 'error' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F04452] bg-[#FFF0F1] px-2 py-0.5 rounded-full">
                          <AlertCircle className="w-3 h-3" /> 오류
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#8B95A1] bg-[#F2F4F6] px-2 py-0.5 rounded-full">
                          대기
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-[#8B95A1] mt-0.5 tabular-nums">
                      Key: {c.appKeyMasked} · 최근 동기화: {relativeTime(c.lastSyncedAt)}
                    </p>
                    {c.lastError && <p className="text-[12px] text-[#F04452] mt-1">{c.lastError}</p>}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleSyncOne(c.id)}
                    disabled={syncingId === c.id}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F2F4F6] hover:bg-[#E5E8EB] text-[13px] font-semibold text-[#333D4B] cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingId === c.id ? 'animate-spin' : ''}`} />
                    동기화
                  </button>
                  <button
                    onClick={() => handleDelete(c.id)}
                    className="p-2 rounded-xl text-[#8B95A1] hover:text-[#F04452] hover:bg-[#FFF0F1] cursor-pointer"
                    title="연동 삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Brokerage Form */}
      <form onSubmit={handleSave} className="toss-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#3182F6]" />
            <h3 className="text-[16px] font-bold text-[#191F28]">새 증권사 REST API 연동</h3>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7684]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00A870]" /> AES-256 암호화 저장
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSelectedBroker('namuh');
              setFeedback(null);
            }}
            className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
              selectedBroker === 'namuh'
                ? 'border-[#00A870] bg-[#E6F7F1]/50'
                : 'border-[#F2F4F6] hover:border-[#D1D6DB]'
            }`}
          >
            <p className="text-[14px] font-bold text-[#191F28]">나무증권 (NH투자증권)</p>
            <p className="text-[11px] text-[#6B7684] mt-0.5">Namuh PLUG REST API</p>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedBroker('meritz');
              setFeedback(null);
            }}
            className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
              selectedBroker === 'meritz'
                ? 'border-[#E11D48] bg-[#FFF1F2]/60'
                : 'border-[#F2F4F6] hover:border-[#D1D6DB]'
            }`}
          >
            <p className="text-[14px] font-bold text-[#191F28]">메리츠증권</p>
            <p className="text-[11px] text-[#6B7684] mt-0.5">Meritz Open API</p>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-semibold text-[#4E5968] mb-1.5">계좌 별칭 (선택)</label>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={selectedBroker === 'namuh' ? '예: 나무 국내/ISA 계좌' : '예: 메리츠 미국주식 계좌'}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px] focus:outline-none focus:ring-2 focus:ring-[#3182F6]/30"
            />
          </div>

          {selectedBroker === 'namuh' && (
            <div>
              <label className="block text-[12px] font-semibold text-[#4E5968] mb-1.5">
                계좌번호 (비워두면 자동 조회)
              </label>
              <input
                value={accountNo}
                onChange={(e) => setAccountNo(e.target.value)}
                placeholder="하이픈 없이 숫자만 (선택)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px] focus:outline-none focus:ring-2 focus:ring-[#3182F6]/30"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-semibold text-[#4E5968] mb-1.5">App Key *</label>
            <input
              value={appKey}
              onChange={(e) => setAppKey(e.target.value)}
              required
              placeholder="발급받은 App Key 입력"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px] font-mono focus:outline-none focus:ring-2 focus:ring-[#3182F6]/30"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#4E5968] mb-1.5">App Secret *</label>
            <input
              type="password"
              value={appSecret}
              onChange={(e) => setAppSecret(e.target.value)}
              required
              placeholder="발급받은 App Secret 입력"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F2F4F6] text-[13px] font-mono focus:outline-none focus:ring-2 focus:ring-[#3182F6]/30"
            />
          </div>
        </div>

        {selectedBroker === 'namuh' && (
          <div className="flex items-center gap-3 text-[12px]">
            <span className="font-semibold text-[#4E5968]">환경:</span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="radio" checked={env === 'live'} onChange={() => setEnv('live')} /> 실계좌 (운영)
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="radio" checked={env === 'mock'} onChange={() => setEnv('mock')} /> 모의투자
            </label>
          </div>
        )}

        {feedback && (
          <div
            className={`p-3.5 rounded-xl text-[13px] font-medium ${
              feedback.type === 'ok' ? 'bg-[#E6F7F1] text-[#007A52]' : 'bg-[#FFF0F1] text-[#D92D3A]'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleTest}
            disabled={testing || !appKey || !appSecret}
            className="px-4 py-3 rounded-2xl bg-[#F2F4F6] hover:bg-[#E5E8EB] text-[#333D4B] font-bold text-[14px] cursor-pointer disabled:opacity-50"
          >
            {testing ? '테스트 중...' : '연결 테스트'}
          </button>
          <button
            type="submit"
            disabled={saving || !appKey || !appSecret}
            className="flex-1 sm:flex-none px-6 py-3 rounded-2xl bg-[#3182F6] hover:bg-[#1B64DA] text-white font-bold text-[14px] cursor-pointer disabled:opacity-50"
          >
            {saving ? '연동 및 동기화 중...' : '저장하고 바로 동기화'}
          </button>
        </div>
      </form>
    </div>
  );
}
