import { useState } from 'react';
import { CheckCircle2, FileText, RotateCcw, Send } from 'lucide-react';
import { TestSubmission } from '../types';

interface CompletionViewProps {
  submission: TestSubmission;
  onStartNewTest: () => void;
  onGoToAdmin: () => void;
}

export function CompletionView({
  submission,
  onStartNewTest,
  onGoToAdmin,
}: CompletionViewProps) {
  const [showDetailedReport, setShowDetailedReport] = useState(true);

  return (
    <main className="max-w-[1040px] mx-auto px-6 py-10 space-y-8">
      {/* Executive Completion Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 mb-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Assessment Completed & Automatically Reported to Admin</span>
            </div>
            <h1 className="font-display text-3xl font-bold text-slate-900 tracking-tight mb-2">
              Thank you, {submission.learnerName}
            </h1>
            <p className="text-sm text-slate-600 max-w-xl leading-relaxed">
              Your adaptive objective test and 4-part Integrated Speaking responses have been
              evaluated and recorded for the Academic Team.
            </p>
            <p className="text-xs text-slate-500 mt-3 font-mono-tabular">
              Submission ID: {submission.id} ·{' '}
              {submission.webhookStatus === 'synced'
                ? 'External Webhook: Synced'
                : submission.webhookStatus === 'failed'
                ? 'External Webhook: Retry Available in Admin'
                : 'Saved to Admin Dashboard'}
            </p>
          </div>

          <div className="px-6 py-5 bg-slate-50 border border-slate-200 rounded-xl text-center min-w-[190px]">
            <p className="text-xs font-medium text-slate-500 mb-1">Overall CEFR Placement</p>
            <p className="font-mono-tabular text-4xl font-bold text-[#1E3A8A]">
              {submission.overallBand}
            </p>
          </div>
        </div>

        {/* 4-Skill Breakdown Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8 pt-6 border-t border-slate-100">
          {[
            { label: 'Listening', value: submission.listeningBand },
            { label: 'Reading', value: submission.readingBand },
            { label: 'Use of English', value: submission.useOfEnglishBand },
            { label: 'Integrated Speaking', value: submission.speakingBand },
          ].map((skill) => (
            <div key={skill.label} className="p-4 bg-slate-50/70 border border-slate-200 rounded-lg">
              <p className="text-xs text-slate-500 mb-1">{skill.label}</p>
              <p className="font-mono-tabular text-xl font-semibold text-slate-900">
                {skill.value}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowDetailedReport((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg hover:bg-[#172E6E] transition-colors"
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>
              {showDetailedReport ? 'Hide Diagnostic Summary' : 'View Diagnostic Summary'}
            </span>
          </button>
          <button
            type="button"
            onClick={onGoToAdmin}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>Open Admin Report Portal</span>
          </button>
          <button
            type="button"
            onClick={onStartNewTest}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>New Candidate Session</span>
          </button>
        </div>
      </section>

      {/* Diagnostic Preview */}
      {showDetailedReport && (
        <section className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 mb-2">
              Nhận xét học thuật tổng quan (Academic Diagnostic Summary)
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {submission.diagnosticReport.overallSummaryVi}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                Listening ({submission.listeningBand}) & Reading ({submission.readingBand})
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mb-3">
                {submission.diagnosticReport.listeningAnalysisVi}
              </p>
              <p className="text-sm text-slate-600 leading-relaxed">
                {submission.diagnosticReport.readingAnalysisVi}
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                Use of English ({submission.useOfEnglishBand}) & Speaking ({submission.speakingBand})
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mb-3">
                {submission.diagnosticReport.useOfEnglishAnalysisVi}
              </p>
              <p className="text-sm text-slate-600 leading-relaxed">
                {submission.diagnosticReport.speakingAnalysisVi}
              </p>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
              Lộ trình cải thiện khuyến nghị (Next Study Focus)
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {submission.diagnosticReport.nextStudyFocusVi}
            </p>
          </div>
        </section>
      )}
    </main>
  );
}
