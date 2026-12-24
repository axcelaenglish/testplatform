import { User } from 'firebase/auth';
import { LogIn, LogOut } from 'lucide-react';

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
      <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => !examInProgress && onNavigate('learner')}
          disabled={examInProgress}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-[#1E3A8A] transition-colors disabled:cursor-default"
        >
          CEFR Placement Suite
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="flex items-center gap-7 text-sm font-medium">
          <button
            type="button"
            disabled={examInProgress}
            onClick={() => onNavigate('learner')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors disabled:opacity-50 ${
              activeView === 'learner'
                ? 'border-[#1E3A8A] text-[#1E3A8A]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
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
                ? 'border-[#1E3A8A] text-[#1E3A8A]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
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
                ? 'border-[#1E3A8A] text-[#1E3A8A]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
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
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="max-w-[150px] truncate">{user.displayName || user.email}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={examInProgress}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E3A8A] rounded-lg hover:bg-[#172E6E] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
