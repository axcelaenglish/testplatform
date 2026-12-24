import { User } from 'firebase/auth';
import { LogIn, LogOut } from 'lucide-react';
import axcelaLogo from '../assets/axcela-logo.png';

export type ActiveNavView = 'learner' | 'rubric' | 'admin';

interface HeaderProps {
  activeView: ActiveNavView;
  onNavigate: (view: ActiveNavView) => void;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  examInProgress: boolean;
}

export function Header({
  activeView,
  onNavigate,
  user,
  onSignIn,
  onSignOut,
  examInProgress,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 no-print">
      <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Axcela Logo + Test Name */}
        <button
          type="button"
          onClick={() => !examInProgress && onNavigate('learner')}
          disabled={examInProgress}
          className="flex items-center gap-3 shrink-0 group disabled:cursor-default text-left"
        >
          <img
            src={axcelaLogo}
            alt="Axcela — Confidence for Life"
            className="h-9 w-auto object-contain select-none"
          />
          <span className="hidden sm:inline-block h-6 w-px bg-slate-200" aria-hidden="true" />
          <div className="hidden sm:flex flex-col leading-tight">
            <span className="font-display text-sm font-bold tracking-tight text-[#13294B] group-hover:text-[#0E7C4B] transition-colors">
              English Placement Test
            </span>
            <span className="text-[11px] font-medium text-[#0E7C4B]">
              CEFR Adaptive · Pre-A1 to C1
            </span>
          </div>
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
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
            Assessment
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

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={examInProgress}
              title={user.email || 'Signed in'}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#13294B] bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="max-w-[140px] truncate">{user.displayName || user.email}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={examInProgress}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>Admin Sign In</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
