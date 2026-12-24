import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  Headphones,
  Loader2,
  Mic,
  Pause,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import { useSpeechAudio } from '../hooks/useSpeechAudio';

interface LearnerLandingProps {
  user: User | null;
  questionCount: number;
  demoMode: boolean;
  onToggleDemoMode: (next: boolean) => void;
  onSignIn: () => void;
  onStartExam: (profile: {
    learnerName: string;
    learnerEmail: string;
    organization: string;
  }) => void;
}

export function LearnerLanding({
  user,
  questionCount,
  demoMode,
  onToggleDemoMode,
  onSignIn,
  onStartExam,
}: LearnerLandingProps) {
  const [learnerName, setLearnerName] = useState(user?.displayName || '');
  const [learnerEmail, setLearnerEmail] = useState(user?.email || '');
  const [organization, setOrganization] = useState('');
  const [error, setError] = useState('');

  const soundCheck = useSpeechAudio(
    'Hello, and welcome to your CEFR English placement assessment. If you can hear this voice clearly, your speakers are ready to begin.',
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!learnerName.trim() || !learnerEmail.trim()) {
      setError('Please enter your full name and email address to begin.');
      return;
    }
    soundCheck.stop();
    setError('');
    onStartExam({
      learnerName: learnerName.trim(),
      learnerEmail: learnerEmail.trim(),
      organization: organization.trim(),
    });
  };

  return (
    <main className="max-w-[1280px] mx-auto px-6 py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        {/* Left Column: Authoritative Assessment Overview */}
        <section className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-8 lg:p-10">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-4">
              <span>Adult General & Workplace English</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">10 CEFR Bands (Pre-A1 to C1)</span>
              <span aria-hidden="true">·</span>
              <span>5 Randomized Exam Forms</span>
            </div>

            <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 leading-tight max-w-2xl [text-wrap:balance] mb-5">
              Adaptive CEFR Placement & Integrated Speaking Assessment
            </h1>

            <p className="text-base text-slate-600 leading-relaxed max-w-2xl mb-8">
              An authentic, proctored two-part assessment calibrated to Cambridge and Oxford CEFR
              standards. Questions, options, and visual prompts are dynamically mixed across five
              exam forms for every candidate.
            </p>

            {/* Two-Part Architecture Overview */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 border-t border-slate-100">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-2">
                  <Headphones className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                  <span>Part 1. Adaptive Objective Test</span>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed mb-3">
                  Adapts automatically to your proficiency ceiling across Listening (including
                  audio-to-photo matching), Reading, and Use of English with studio-quality natural
                  voices.
                </p>
                <p className="text-xs text-slate-500">
                  50–95s Per Item · 25-Min Hard Cap · Max 2 Audio Plays
                </p>
              </div>

              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-2">
                  <Mic className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                  <span>Part 2. Integrated Speaking</span>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed mb-3">
                  Oxford-format 4-stage assessment combining examiner interview, audio voicemail
                  response, two-photograph extended talk, and adaptive follow-up discussion.
                </p>
                <p className="text-xs text-slate-500">
                  Auto-Paced Prep & Speak (~10m) · Voice + Transcript Grading
                </p>
              </div>
            </div>

            {/* Proctored Integrity Notice */}
            <div className="mt-6 pt-5 border-t border-slate-100 flex items-start gap-3 text-xs text-slate-600">
              <ShieldCheck className="w-4 h-4 text-[#1E3A8A] mt-0.5 shrink-0" />
              <p className="leading-relaxed">
                <strong>Exam Integrity Active:</strong> Copying exam text, pasting external text,
                and switching browser tabs are restricted and logged automatically in your
                assessment record.
              </p>
            </div>
          </div>

          {/* Bottom Metric Strip */}
          <div className="grid grid-cols-3 gap-6 pt-8 mt-8 border-t border-slate-100">
            <div>
              <p className="font-mono-tabular text-2xl font-semibold text-slate-900">20–35 min</p>
              <p className="text-xs text-slate-500 mt-1">Adaptive cap (25m P1 + ~10m P2)</p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-semibold text-slate-900">
                {questionCount} items
              </p>
              <p className="text-xs text-slate-500 mt-1">Calibrated CEFR question pool</p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-semibold text-slate-900">5 forms</p>
              <p className="text-xs text-slate-500 mt-1">Anti-cheating randomized forms</p>
            </div>
          </div>
        </section>

        {/* Right Column: Candidate Registration Form */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 mb-1.5">
              Candidate Check-In
            </h2>
            <p className="text-sm text-slate-500 mb-5">
              Verify your audio and enter your details to start the proctored session.
            </p>

            {/* Quick Examiner Voice Sound Check */}
            <div className="mb-5 p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">Audio & Speaker Check</p>
                <p className="text-xs text-slate-500 truncate">
                  Test the natural examiner voice before starting
                </p>
              </div>
              <button
                type="button"
                onClick={soundCheck.play}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                {soundCheck.isLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Loading...</span>
                  </>
                ) : soundCheck.isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Test Audio</span>
                  </>
                )}
              </button>
            </div>

            {/* Cloud Sync Sign-In Box */}
            {!user ? (
              <div className="mb-5 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-600 leading-relaxed mb-2.5">
                  Sign in with Google so your completed exam syncs directly to the Admin Dashboard.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="w-full py-2 px-4 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  Continue with Google for Cloud Auto-Sync
                </button>
              </div>
            ) : (
              <div className="mb-5 p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg flex items-center gap-2.5 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="truncate">
                  Signed in as <strong>{user.email}</strong>
                </span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="learnerName"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="learnerName"
                  type="text"
                  required
                  value={learnerName}
                  onChange={(e) => setLearnerName(e.target.value)}
                  placeholder="Nguyen Minh Anh"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label
                  htmlFor="learnerEmail"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="learnerEmail"
                  type="email"
                  required
                  value={learnerEmail}
                  onChange={(e) => setLearnerEmail(e.target.value)}
                  placeholder="minhanh@company.com"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label
                  htmlFor="organization"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Company / Class Code (Optional)
                </label>
                <input
                  id="organization"
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="e.g. Cohort Q4-2026 / Operations"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                />
              </div>

              {error && <p className="text-xs text-red-700 font-medium">{error}</p>}

              <button
                type="submit"
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg hover:bg-[#172E6E] transition-colors"
              >
                <span>Begin Placement Exam</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </form>
          </div>

          {/* Optional Demo Mode Switch */}
          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-700">Offline Demo Evaluation Mode</p>
              <p className="text-xs text-slate-500">
                Skip live Gemini TTS & AI scoring for quick offline testing
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={demoMode}
              onClick={() => onToggleDemoMode(!demoMode)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                demoMode ? 'bg-[#1E3A8A]' : 'bg-slate-200'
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
