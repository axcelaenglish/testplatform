import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { CheckCircle2, Headphones, Mic } from 'lucide-react';
import axcelaLogo from '../assets/axcela-logo.png';
import { verifyCandidatePin } from '../services/storageService';
import { ExamFormId, TestMode, TestScope } from '../types';
import { AudioMicCheckModal, HardwareCheckStatus } from './AudioMicCheckModal';
import { getSavedComprehensiveSession } from './ComprehensiveTestView';

interface LearnerLandingProps {
  user: User | null;
  questionCount: number;
  demoMode: boolean;
  requirePin?: boolean;
  isAdminMode?: boolean;
  onToggleDemoMode: (next: boolean) => void;
  onSignIn: () => void;
  onStartExam: (profile: {
    learnerName: string;
    learnerEmail: string;
    organization: string;
    assignedExamForm?: ExamFormId;
    inviteId?: string;
    testMode: TestMode;
    testScope: TestScope;
  }) => void;
}

export function LearnerLanding({
  user,
  questionCount,
  demoMode,
  requirePin = false,
  isAdminMode = false,
  onToggleDemoMode,
  onStartExam,
}: LearnerLandingProps) {
  const [checkInMode, setCheckInMode] = useState<'pin' | 'open'>('pin');
  const [guestTestMode, setGuestTestMode] = useState<TestMode>('standard');
  const [learnerName, setLearnerName] = useState(user?.displayName || '');
  const [learnerEmail, setLearnerEmail] = useState(user?.email || '');
  const [pinCode, setPinCode] = useState('');
  const [organization, setOrganization] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [hwModalOpen, setHwModalOpen] = useState(false);
  const [hwStatus, setHwStatus] = useState<HardwareCheckStatus>({
    speakerOk: false,
    micOk: false,
  });

  const savedSession = learnerEmail.trim()
    ? getSavedComprehensiveSession(learnerEmail.trim())
    : null;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const urlEmail = params.get('email');
    const urlPin = params.get('pin');
    if (urlEmail) {
      setLearnerEmail(urlEmail.trim());
      setCheckInMode('pin');
    }
    if (urlPin) {
      setPinCode(urlPin.trim());
      setCheckInMode('pin');
    }
  }, []);

  useEffect(() => {
    if (requirePin) {
      setCheckInMode('pin');
    }
  }, [requirePin]);

  useEffect(() => {
    if (user) {
      setLearnerName((prev) => prev || user.displayName || '');
      setLearnerEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (checkInMode === 'pin' || requirePin) {
      if (!learnerEmail.trim() || !pinCode.trim()) {
        setError('Vui lòng nhập đầy đủ Email và mã PIN 6 chữ số được Axcela cấp.');
        return;
      }
      setVerifying(true);
      try {
        const result = await verifyCandidatePin(learnerEmail, pinCode);
        if (!result.valid || !result.invite) {
          setError(
            result.error ||
              'Email hoặc mã PIN không đúng. Vui lòng kiểm tra lại tin nhắn/email từ Axcela.'
          );
          return;
        }
        const resolvedName =
          learnerName.trim() || result.invite.fullName.trim() || learnerEmail.split('@')[0];
        onStartExam({
          learnerName: resolvedName,
          learnerEmail: result.invite.email.trim(),
          organization: result.invite.organization || organization.trim(),
          assignedExamForm:
            result.invite.examForm && result.invite.examForm !== 'AUTO'
              ? result.invite.examForm
              : undefined,
          inviteId: result.invite.id,
          testMode: result.invite.testMode || 'standard',
          testScope: result.invite.testScope || 'full',
        });
      } finally {
        setVerifying(false);
      }
      return;
    }

    if (!learnerName.trim() || !learnerEmail.trim()) {
      setError('Vui lòng nhập họ tên và địa chỉ email để bắt đầu.');
      return;
    }
    onStartExam({
      learnerName: learnerName.trim(),
      learnerEmail: learnerEmail.trim(),
      organization: organization.trim(),
      testMode: guestTestMode,
      testScope: 'full',
    });
  };

  return (
    <main className="max-w-[1120px] mx-auto px-6 py-8 lg:py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Column: Clean, Distraction-Free Exam Brief */}
        <section className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-7 lg:p-9">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <img
                src={axcelaLogo}
                alt="Axcela — Confidence for Life"
                className="h-10 w-auto object-contain"
              />
              <span className="px-3 py-1 rounded-full text-xs font-medium bg-[#E6F5EE] text-[#0E7C4B]">
                CEFR Pre-A1 – C1
              </span>
            </div>

            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#13294B] leading-tight mb-3">
              Axcela English Placement Test
            </h1>

            <p className="text-sm text-slate-600 leading-relaxed max-w-2xl mb-6">
              Bài đánh giá trình độ Tiếng Anh chuẩn quốc tế giúp xác định chính xác năng lực hiện
              tại của bạn (Pre-A1 đến C1) để xếp lớp phù hợp nhất.
            </p>

            {/* Structure Overview */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 border-t border-slate-100">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <p className="text-xs font-semibold text-[#0E7C4B] mb-1">Phần 1</p>
                <p className="text-sm font-semibold text-[#13294B] mb-1">
                  Nghe, Đọc &amp; Ngữ pháp – Từ vựng
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Độ khó tự động điều chỉnh theo câu trả lời. Mỗi đoạn âm thanh được nghe tối đa 2
                  lần.
                </p>
              </div>

              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80">
                <p className="text-xs font-semibold text-[#0E7C4B] mb-1">Phần 2</p>
                <p className="text-sm font-semibold text-[#13294B] mb-1">
                  Đánh giá Kỹ năng Nói (Speaking)
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Trả lời phỏng vấn ngắn, tin nhắn thoại, mô tả ảnh và trao đổi mở rộng theo trình
                  độ.
                </p>
              </div>
            </div>

            {/* Exam Notes */}
            <div className="mt-5 pt-4 border-t border-slate-100 text-xs text-slate-600 space-y-1.5">
              <p className="font-semibold text-[#13294B]">Lưu ý nhanh trước khi làm bài:</p>
              <ul className="list-disc pl-4 space-y-1 leading-relaxed">
                <li>Dùng Chrome, Edge hoặc Safari ở nơi yên tĩnh (hỗ trợ máy tính &amp; điện thoại).</li>
                <li>Nên bấm <strong>Kiểm tra Loa &amp; Micro</strong> ở cột bên phải trước khi vào thi.</li>
                <li>Hạn chế chuyển tab trình duyệt trong quá trình làm bài.</li>
              </ul>
            </div>
          </div>

          {/* Bottom Metric Strip */}
          <div className="grid grid-cols-3 gap-5 pt-6 mt-6 border-t border-slate-100">
            <div>
              <p className="font-mono-tabular text-lg font-bold text-[#13294B]">15–60 phút</p>
              <p className="text-xs text-slate-500 mt-0.5">Tùy phần thi được giao</p>
            </div>
            <div>
              <p className="font-mono-tabular text-lg font-bold text-[#13294B]">4 kỹ năng</p>
              <p className="text-xs text-slate-500 mt-0.5">Nghe · Đọc · Ngữ pháp · Nói</p>
            </div>
            <div>
              <p className="font-mono-tabular text-lg font-bold text-[#0E7C4B]">
                {isAdminMode ? `${questionCount} câu` : 'Pre-A1 – C1'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAdminMode ? 'Ngân hàng chuẩn CEFR' : 'Thang chuẩn CEFR'}
              </p>
            </div>
          </div>
        </section>

        {/* Right Column: Candidate Check-In */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-7 flex flex-col justify-between">
          <div>
            <h2 className="text-xl font-bold text-[#13294B] mb-1">Đăng nhập làm bài</h2>
            <p className="text-xs text-slate-500 mb-5">
              Kiểm tra Loa &amp; Micro, sau đó nhập Email + Mã PIN 6 số do Axcela gửi.
            </p>

            {/* Unified Audio & Mic Hardware Check Card */}
            <div className="mb-5 p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#13294B]">
                    Kiểm tra Loa &amp; Micro (Bắt buộc với phần Nghe / Nói)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Hỗ trợ loa ngoài, điện thoại, tai nghe Bluetooth &amp; có dây
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHwModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0E7C4B] rounded-lg hover:bg-[#0A663D] transition-colors whitespace-nowrap shrink-0"
                >
                  {hwStatus.speakerOk && hwStatus.micOk ? 'Kiểm tra lại' : 'Kiểm tra ngay'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
                    hwStatus.speakerOk
                      ? 'bg-[#ECFDF5] text-[#0A663D]'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {hwStatus.speakerOk ? (
                    <CheckCircle2 className="w-3 h-3 text-[#0E7C4B]" />
                  ) : (
                    <Headphones className="w-3 h-3 text-slate-400" />
                  )}
                  <span>{hwStatus.speakerOk ? 'Loa / Tai nghe: OK' : 'Loa: Chưa thử'}</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
                    hwStatus.micOk
                      ? 'bg-[#ECFDF5] text-[#0A663D]'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {hwStatus.micOk ? (
                    <CheckCircle2 className="w-3 h-3 text-[#0E7C4B]" />
                  ) : (
                    <Mic className="w-3 h-3 text-slate-400" />
                  )}
                  <span>{hwStatus.micOk ? 'Micro thu âm: OK' : 'Micro: Chưa thử'}</span>
                </span>
              </div>
            </div>

            {/* Mode Switcher (Hidden if Admin enforces PIN-only) */}
            {!requirePin && (
              <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg mb-5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setCheckInMode('pin');
                    setError('');
                  }}
                  className={`py-1.5 rounded-md font-semibold transition-colors ${
                    checkInMode === 'pin'
                      ? 'bg-white text-[#13294B] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Email + Mã PIN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCheckInMode('open');
                    setError('');
                  }}
                  className={`py-1.5 rounded-md font-semibold transition-colors ${
                    checkInMode === 'open'
                      ? 'bg-white text-[#13294B] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Thi tự do
                </button>
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="learnerEmail"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Email đăng nhập <span className="text-red-500">*</span>
                </label>
                <input
                  id="learnerEmail"
                  type="email"
                  required
                  value={learnerEmail}
                  onChange={(e) => setLearnerEmail(e.target.value)}
                  placeholder="minhanh@company.com"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
                />
              </div>

              {checkInMode === 'pin' || requirePin ? (
                <>
                  <div>
                    <label
                      htmlFor="pinCode"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Mã PIN (6 chữ số) <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="pinCode"
                      type="text"
                      inputMode="numeric"
                      required
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                      placeholder="Nhập 6 chữ số"
                      className="w-full px-3.5 py-2.5 text-base font-mono-tabular font-bold tracking-[0.25em] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-sm text-[#13294B] bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C4B]/25 focus:border-[#0E7C4B]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="learnerNamePin"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Họ và tên (tùy chọn)
                    </label>
                    <input
                      id="learnerNamePin"
                      type="text"
                      value={learnerName}
                      onChange={(e) => setLearnerName(e.target.value)}
                      placeholder="Tự động lấy theo thông tin đã đăng ký"
                      className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="learnerName"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Họ và tên <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="learnerName"
                      type="text"
                      required
                      value={learnerName}
                      onChange={(e) => setLearnerName(e.target.value)}
                      placeholder="Nguyễn Minh Anh"
                      className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="organization"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Công ty / Mã lớp (tùy chọn)
                    </label>
                    <input
                      id="organization"
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="VD: Cohort Q1-2027"
                      className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Chọn chế độ bài thi
                    </label>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setGuestTestMode('standard')}
                        className={`p-2.5 rounded-lg border text-left transition-colors ${
                          guestTestMode === 'standard'
                            ? 'border-[#13294B] bg-[#13294B]/5 text-[#13294B] font-semibold'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <p className="font-semibold">Chuẩn nhanh</p>
                        <p className="text-[11px] font-normal text-slate-500">25–35 phút</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setGuestTestMode('comprehensive')}
                        className={`p-2.5 rounded-lg border text-left transition-colors ${
                          guestTestMode === 'comprehensive'
                            ? 'border-[#0E7C4B] bg-[#ECFDF5] text-[#0A663D] font-semibold'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <p className="font-semibold">Toàn diện</p>
                        <p className="text-[11px] font-normal text-slate-500">50–60 phút</p>
                      </button>
                    </div>
                  </div>
                </>
              )}

              {savedSession && (
                <div className="p-3 bg-[#ECFDF5] border border-[#0E7C4B]/30 rounded-lg text-xs text-[#0A663D]">
                  <strong>Phát hiện phiên thi đang làm dở trong ngày:</strong> Hệ thống sẽ tự động
                  tiếp tục từ vị trí bạn đã lưu.
                </div>
              )}

              {error && (
                <p className="text-xs text-red-700 font-medium bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={verifying}
                className="w-full mt-2 px-5 py-3 text-sm font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors disabled:opacity-60"
              >
                {verifying
                  ? 'Đang xác thực mã PIN...'
                  : checkInMode === 'pin' || requirePin
                  ? 'Xác thực & Bắt đầu làm bài'
                  : 'Bắt đầu làm bài'}
              </button>
            </form>
          </div>

          {/* Demo Mode Switch — ONLY shown in Admin preview mode, never shown to real test-takers */}
          {isAdminMode && (
            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-700">Chế độ Demo (Admin)</p>
                <p className="text-[11px] text-slate-500">
                  Dùng giọng trình duyệt khi kiểm tra nhanh không gọi API
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={demoMode}
                onClick={() => onToggleDemoMode(!demoMode)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  demoMode ? 'bg-[#0E7C4B]' : 'bg-slate-200'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    demoMode ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          )}
        </section>
      </div>

      <AudioMicCheckModal
        open={hwModalOpen}
        demoMode={demoMode}
        initialStatus={hwStatus}
        onClose={(status) => {
          setHwStatus(status);
          setHwModalOpen(false);
        }}
      />
    </main>
  );
}
