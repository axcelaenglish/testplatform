import { User } from 'firebase/auth';
import axcelaLogo from '../assets/axcela-logo.png';

export type ActiveNavView = 'learner' | 'rubric' | 'admin';

interface HeaderProps {
  activeView: ActiveNavView;
  onNavigate: (view: ActiveNavView) => void;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  examInProgress: boolean;
  showAdminNav: boolean;
  candidateName?: string;
}

export function Header({
  activeView,
  onNavigate,
  user,
  onSignIn,
  onSignOut,
  examInProgress,
  showAdminNav,
  candidateName,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 no-print">
      <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Axcela Logo + Test Title */}
        <button
          type="button"
          onClick={() => !examInProgress && showAdminNav && onNavigate('learner')}
          disabled={examInProgress || !showAdminNav}
          className="flex items-center gap-3 shrink-0 disabled:cursor-default text-left"
        >
          <img
            src={axcelaLogo}
            alt="Axcela — Confidence for Life"
            className="h-9 w-auto object-contain select-none"
          />
          <span className="hidden sm:inline-block h-6 w-px bg-slate-200" aria-hidden="true" />
          <div className="hidden sm:flex flex-col leading-tight">
            <span className="text-sm font-semibold tracking-tight text-[#13294B]">
              English Placement Test
            </span>
            <span className="text-[11px] font-medium text-[#0E7C4B]">
              CEFR Pre-A1 – C1
            </span>
          </div>
        </button>

        {/* Zone 2: Navigation — ONLY visible in Admin mode; real test-takers see a clean exam header */}
        {showAdminNav ? (
          <>
            <nav className="flex items-center gap-6 sm:gap-7 text-sm font-medium">
              <button
                type="button"
                disabled={examInProgress}
                onClick={() => onNavigate('learner')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors disabled:opacity-50 ${
                  activeView === 'learner'
                    ? 'border-[#0E7C4B] text-[#13294B] font-semibold'
                    : 'border-transparent text-slate-600 hover:text-[#13294B]'
                }`}
              >
                Giao diện thí sinh
              </button>
              <button
                type="button"
                disabled={examInProgress}
                onClick={() => onNavigate('rubric')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors disabled:opacity-50 ${
                  activeView === 'rubric'
                    ? 'border-[#0E7C4B] text-[#13294B] font-semibold'
                    : 'border-transparent text-slate-600 hover:text-[#13294B]'
                }`}
              >
                CEFR Rubric
              </button>
              <button
                type="button"
                disabled={examInProgress}
                onClick={() => onNavigate('admin')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors disabled:opacity-50 ${
                  activeView === 'admin'
                    ? 'border-[#0E7C4B] text-[#13294B] font-semibold'
                    : 'border-transparent text-slate-600 hover:text-[#13294B]'
                }`}
              >
                Admin Portal
              </button>
            </nav>

            <div className="flex items-center shrink-0">
              {user ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  disabled={examInProgress}
                  title={user.email || 'Signed in'}
                  className="px-3.5 py-2 text-xs font-medium text-[#13294B] bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <span className="max-w-[150px] truncate block">
                    {user.displayName || user.email} · Đăng xuất
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={examInProgress}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  Admin Sign In
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="flex items-center gap-3 text-xs text-slate-500">
            {candidateName && examInProgress ? (
              <span className="font-medium text-[#13294B]">
                Thí sinh: <strong>{candidateName}</strong>
              </span>
            ) : (
              <span className="hidden sm:inline text-slate-500">
                Bài đánh giá năng lực Tiếng Anh chuẩn CEFR
              </span>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
