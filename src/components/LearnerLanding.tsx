import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  Headphones,
  KeyRound,
  Loader2,
  Mic,
  Pause,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import axcelaLogo from '../assets/axcela-logo.png';
import { useSpeechAudio } from '../hooks/useSpeechAudio';
import { verifyCandidatePin } from '../services/storageService';
import { ExamFormId } from '../types';

interface LearnerLandingProps {
  user: User | null;
  questionCount: number;
  demoMode: boolean;
  requirePin?: boolean;
  onToggleDemoMode: (next: boolean) => void;
  onSignIn: () => void;
  onStartExam: (profile: {
    learnerName: string;
    learnerEmail: string;
    organization: string;
    assignedExamForm?: ExamFormId;
    inviteId?: string;
  }) => void;
}

export function LearnerLanding({
  user,
  questionCount,
  demoMode,
  requirePin = false,
  onToggleDemoMode,
  onStartExam,
}: LearnerLandingProps) {
  const [checkInMode, setCheckInMode] = useState<'pin' | 'open'>('pin');
  const [learnerName, setLearnerName] = useState(user?.displayName || '');
  const [learnerEmail, setLearnerEmail] = useState(user?.email || '');
  const [pinCode, setPinCode] = useState('');
  const [organization, setOrganization] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');

  // Auto-read ?email=... and ?pin=... from invite URL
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

  const soundCheck = useSpeechAudio(
    'Hello, and welcome to the Axcela English Placement Test. If you can hear this voice clearly, your speakers are ready to begin.',
    {
      voice: 'Kore',
      style: 'Warm, natural, clear international English exam narrator',
      rate: 1.0,
      maxPlays: 5,
      resetKey: 'sound-check',
      useBrowserOnly: demoMode,
    }
  );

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
        soundCheck.stop();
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
        });
      } finally {
        setVerifying(false);
      }
      return;
    }

    // Open / Guest mode
    if (!learnerName.trim() || !learnerEmail.trim()) {
      setError('Vui lòng nhập họ tên và địa chỉ email để bắt đầu.');
      return;
    }
    soundCheck.stop();
    onStartExam({
      learnerName: learnerName.trim(),
      learnerEmail: learnerEmail.trim(),
      organization: organization.trim(),
    });
  };

  return (
    <main className="max-w-[1280px] mx-auto px-6 py-10 lg:py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        {/* Left Column: Axcela Branded Assessment Overview */}
        <section className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-8 lg:p-10 shadow-xs">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <img
                src={axcelaLogo}
                alt="Axcela — Confidence for Life"
                className="h-10 w-auto object-contain"
              />
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#E6F5EE] text-[#0E7C4B]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>CEFR Pre-A1 to C1 · 5 Randomized Forms</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-3">
              <span className="font-semibold text-[#13294B]">Adult General &amp; Workplace English</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">10 CEFR Bands</span>
              <span aria-hidden="true">·</span>
              <span>Cambridge &amp; Oxford Calibrated</span>
            </div>

            <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-[#13294B] leading-tight max-w-2xl [text-wrap:balance] mb-4">
              Axcela English Placement Test (CEPT)
            </h1>

            <p className="text-base text-slate-600 leading-relaxed max-w-2xl mb-8">
              Bài đánh giá năng lực Tiếng Anh thích ứng theo chuẩn CEFR dành cho người đi làm &amp;
              doanh nghiệp. Hệ thống tự động điều chỉnh độ khó theo trình độ thực tế qua 2 phần thi
              chuẩn quốc tế.
            </p>

            {/* Two-Part Architecture Overview */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 border-t border-slate-100">
              <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#13294B] mb-2">
                  <Headphones className="w-4 h-4 text-[#0E7C4B] shrink-0" />
                  <span>Part 1. Adaptive Objective Test</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed mb-3">
                  Đánh giá thích ứng 3 kỹ năng: Listening (kèm nghe chọn ảnh thực tế), Reading, và
                  Use of English với giọng đọc tự nhiên chuẩn bản xứ.
                </p>
                <p className="text-[11px] font-medium text-slate-500">
                  50–95s / câu · Tối đa 25 phút · Nghe tối đa 2 lần
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#13294B] mb-2">
                  <Mic className="w-4 h-4 text-[#0E7C4B] shrink-0" />
                  <span>Part 2. Integrated Speaking</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed mb-3">
                  4 chặng chuẩn Oxford: Phỏng vấn khởi động, Tin nhắn thoại công sở, Thuyết trình so
                  sánh 2 bức ảnh, và Hỏi đáp phản biện thích ứng cùng AI.
                </p>
                <p className="text-[11px] font-medium text-slate-500">
                  Chuẩn bị &amp; Nói tự động (~10 phút) · Chấm Audio + Transcript
                </p>
              </div>
            </div>

            {/* Proctored Integrity Notice */}
            <div className="mt-6 pt-5 border-t border-slate-100 flex items-start gap-3 text-xs text-slate-600">
              <ShieldCheck className="w-4 h-4 text-[#0E7C4B] mt-0.5 shrink-0" />
              <p className="leading-relaxed">
                <strong className="text-[#13294B]">Lưu ý phòng thi trực tuyến:</strong> Dùng máy
                tính/laptop (Chrome/Edge), bật loa &amp; micro ở nơi yên tĩnh. Thao tác chuyển tab,
                copy/paste sẽ được hệ thống ghi nhận tự động trong báo cáo kết quả.
              </p>
            </div>
          </div>

          {/* Bottom Metric Strip */}
          <div className="grid grid-cols-3 gap-6 pt-7 mt-7 border-t border-slate-100">
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-[#13294B]">25–35 min</p>
              <p className="text-xs text-slate-500 mt-1">Tổng thời lượng dự kiến</p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-[#13294B]">
                {questionCount} items
              </p>
              <p className="text-xs text-slate-500 mt-1">Ngân hàng câu hỏi CEFR</p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-[#0E7C4B]">5 forms</p>
              <p className="text-xs text-slate-500 mt-1">Đề trộn ngẫu nhiên A–E</p>
            </div>
          </div>
        </section>

        {/* Right Column: Candidate Check-In (Email + PIN or Open Mode) */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <h2 className="font-display text-xl font-bold text-[#13294B]">
                Đăng nhập làm bài
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0E7C4B] bg-[#E6F5EE] px-2.5 py-0.5 rounded-full">
                <KeyRound className="w-3 h-3" />
                <span>Candidate Check-In</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 mb-5">
              Kiểm tra âm thanh và nhập Email + Mã PIN 6 số do Axcela gửi để bắt đầu.
            </p>

            {/* Quick Examiner Voice Sound Check */}
            <div className="mb-5 p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#13294B]">Kiểm tra Loa / Tai nghe</p>
                <p className="text-xs text-slate-500 truncate">
                  Nghe thử giọng đọc giám khảo trước khi thi
                </p>
              </div>
              <button
                type="button"
                onClick={soundCheck.play}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#13294B] bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                {soundCheck.isLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang tải...</span>
                  </>
                ) : soundCheck.isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 text-[#0E7C4B]" />
                    <span>Dừng</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#0E7C4B]" />
                    <span>Nghe thử</span>
                  </>
                )}
              </button>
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
                  Thi tự do / Guest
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
                      Mã PIN truy cập (6 chữ số) <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="pinCode"
                      type="text"
                      inputMode="numeric"
                      required
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                      placeholder="VD: 482915"
                      className="w-full px-3.5 py-2.5 text-base font-mono-tabular font-bold tracking-[0.25em] text-[#13294B] bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E7C4B]/25 focus:border-[#0E7C4B]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="learnerNamePin"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Họ và tên (nếu muốn cập nhật)
                    </label>
                    <input
                      id="learnerNamePin"
                      type="text"
                      value={learnerName}
                      onChange={(e) => setLearnerName(e.target.value)}
                      placeholder="Tự động điền theo tài khoản hoặc nhập tên bạn"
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
                      Công ty / Mã lớp (Tùy chọn)
                    </label>
                    <input
                      id="organization"
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="VD: Cohort Q1-2027 / Operations"
                      className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
                    />
                  </div>
                </>
              )}

              {error && (
                <p className="text-xs text-red-700 font-medium bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={verifying}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors disabled:opacity-60"
              >
                {verifying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang xác thực mã PIN...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {checkInMode === 'pin' || requirePin
                        ? 'Xác thực & Bắt đầu làm bài'
                        : 'Bắt đầu bài thi (CEPT)'}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Optional Demo Mode Switch */}
          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-700">Chế độ Demo Offline</p>
              <p className="text-[11px] text-slate-500">
                Dùng giọng trình duyệt &amp; chấm mẫu khi test nhanh không cần Gemini API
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
        </section>
      </div>
    </main>
  );
}
