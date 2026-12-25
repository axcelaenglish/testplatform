import { useState } from 'react';
import { TestSubmission } from '../types';
import { SkillRadarChart } from './SkillRadarChart';

interface CompletionViewProps {
  submission: TestSubmission;
  isAdminMode?: boolean;
  onStartNewTest: () => void;
  onGoToAdmin: () => void;
}

export function CompletionView({
  submission,
  isAdminMode = false,
  onStartNewTest,
  onGoToAdmin,
}: CompletionViewProps) {
  const [showDetailedReport, setShowDetailedReport] = useState(true);
  const triple = submission.part1Summary.tripleCheck;
  const missed = submission.part1Summary.missedLearningPoints || [];

  const scope = submission.testScope || 'full';
  const isPart1Only = scope === 'part1_only';
  const isPart2Only = scope === 'part2_only';

  return (
    <main className="max-w-[1060px] mx-auto px-6 py-10 space-y-8">
      {/* Executive Completion Banner + 4-Skill Radar Chart */}
      <section className="bg-white border border-slate-200 rounded-xl p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-semibold text-[#0E7C4B]">
              Đã hoàn thành bài kiểm tra · Kết quả đã được ghi nhận
              {isPart1Only
                ? ' (Phần 1: Listening · Reading · Use of Language)'
                : isPart2Only
                ? ' (Phần 2: AI Speaking)'
                : submission.testMode === 'comprehensive'
                ? ' (Full 4 kỹ năng · Bản Toàn Diện)'
                : ' (Full 4 kỹ năng)'}
            </p>

            <div>
              <h1 className="text-3xl font-bold text-[#13294B] tracking-tight mb-2">
                Chúc mừng, {submission.learnerName}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isPart1Only
                  ? 'Dưới đây là kết quả đánh giá CEFR Phần 1 (Listening, Reading, Use of Language) cùng phân tích chi tiết các điểm kiến thức cần cải thiện.'
                  : isPart2Only
                  ? 'Dưới đây là kết quả đánh giá CEFR Phần 2 (AI Speaking) theo 4 tiêu chí chấm điểm cùng góp ý nâng cấp diễn đạt.'
                  : 'Dưới đây là kết quả đánh giá năng lực CEFR 4 kỹ năng cùng phân tích chi tiết các điểm kiến thức cần cải thiện.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <div className="px-5 py-3.5 bg-[#13294B] text-white rounded-xl text-center min-w-[165px]">
                <p className="text-[11px] font-medium text-slate-300 mb-0.5">
                  {isPart1Only
                    ? 'Trình độ Phần 1 (CEFR)'
                    : isPart2Only
                    ? 'Trình độ Speaking (CEFR)'
                    : 'Trình độ tổng quan (CEFR)'}
                </p>
                <p className="font-mono-tabular text-3xl font-bold text-white">
                  {submission.overallBand}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 flex-1 min-w-[240px]">
                {[
                  {
                    label: 'Use of Language',
                    value: isPart2Only ? 'Không thi' : submission.useOfEnglishBand,
                    muted: isPart2Only,
                  },
                  {
                    label: 'Reading',
                    value: isPart2Only ? 'Không thi' : submission.readingBand,
                    muted: isPart2Only,
                  },
                  {
                    label: 'Listening',
                    value: isPart2Only ? 'Không thi' : submission.listeningBand,
                    muted: isPart2Only,
                  },
                  {
                    label: 'Speaking',
                    value: isPart1Only ? 'Không thi' : submission.speakingBand,
                    muted: isPart1Only,
                  },
                ].map((sk) => (
                  <div
                    key={sk.label}
                    className={`px-3.5 py-2.5 border rounded-lg flex items-center justify-between ${
                      sk.muted
                        ? 'bg-slate-50/50 border-slate-200/70 text-slate-400'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <span className={`text-xs ${sk.muted ? 'text-slate-400' : 'text-slate-600'}`}>
                      {sk.label}
                    </span>
                    <span
                      className={`font-mono-tabular text-sm font-bold ${
                        sk.muted ? 'text-slate-400 font-normal text-xs' : 'text-[#13294B]'
                      }`}
                    >
                      {sk.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Triple-Check Verification Summary */}
            {triple && (
              <div className="p-3.5 bg-[#ECFDF5] border border-[#0E7C4B]/25 rounded-lg space-y-1 text-xs">
                <p className="font-semibold text-[#0A663D]">
                  Xác nhận 3 lớp: {triple.floorConfirmed ? 'Đạt chuẩn đáy' : 'Chưa chốt đáy'} ·{' '}
                  {triple.ceilingConfirmed ? 'Xác nhận trần' : 'Chưa chốt trần'} ·{' '}
                  {triple.crossSkillValidated ? 'Đã kiểm tra chéo' : 'Chưa kiểm tra chéo'}
                </p>
                {(triple.grammarAccuracyPct !== undefined ||
                  triple.vocabularyAccuracyPct !== undefined) && (
                  <p className="text-[#0A663D]/90">
                    Chi tiết Use of Language: <strong>Ngữ pháp {triple.grammarAccuracyPct ?? '—'}%</strong>{' '}
                    · <strong>Từ vựng {triple.vocabularyAccuracyPct ?? '—'}%</strong>
                  </p>
                )}
                {triple.crossSkillNoteVi && (
                  <p className="text-slate-700">{triple.crossSkillNoteVi}</p>
                )}
              </div>
            )}

            <p className="text-xs text-slate-500 font-mono-tabular">
              Mã hồ sơ: {submission.id}
            </p>
          </div>

          {/* Right: 4-Skill Radar Chart */}
          <div className="lg:col-span-5 p-4 bg-slate-50/70 border border-slate-200 rounded-xl">
            <p className="text-xs font-semibold text-center text-[#13294B] mb-2">
              Biểu đồ Radar Năng lực 4 Kỹ năng (CEFR)
            </p>
            <SkillRadarChart
              listening={submission.listeningBand}
              reading={submission.readingBand}
              useOfEnglish={submission.useOfEnglishBand}
              speaking={submission.speakingBand}
            />
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowDetailedReport((prev) => !prev)}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors"
          >
            {showDetailedReport ? 'Ẩn báo cáo chi tiết' : 'Xem báo cáo chi tiết'}
          </button>
          {isAdminMode && (
            <button
              type="button"
              onClick={onGoToAdmin}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Mở Admin Portal
            </button>
          )}
          <button
            type="button"
            onClick={onStartNewTest}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            Quay về trang chủ
          </button>
        </div>
      </section>

      {/* Deep Diagnostic Report + Missed Grammar/Vocab Learning Points */}
      {showDetailedReport && (
        <section className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div>
            <h2 className="text-lg font-bold text-[#13294B] mb-2">
              Nhận xét học thuật tổng quan
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {submission.diagnosticReport.overallSummaryVi}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-slate-100">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[#13294B]">
                Listening ({submission.listeningBand}) &amp; Reading ({submission.readingBand})
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {submission.diagnosticReport.listeningAnalysisVi}
              </p>
              <p className="text-sm text-slate-600 leading-relaxed">
                {submission.diagnosticReport.readingAnalysisVi}
              </p>
            </div>
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[#13294B]">
                Use of Language ({submission.useOfEnglishBand}) &amp; Speaking (
                {submission.speakingBand})
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {submission.diagnosticReport.useOfEnglishAnalysisVi}
              </p>
              <p className="text-sm text-slate-600 leading-relaxed">
                {submission.diagnosticReport.speakingAnalysisVi}
              </p>
            </div>
          </div>

          {/* Specific Missed Grammar / Vocabulary / Skill Points */}
          {missed.length > 0 && (
            <div className="pt-5 border-t border-slate-100 space-y-3">
              <h3 className="text-sm font-bold text-[#13294B]">
                Các điểm Ngữ pháp &amp; Từ vựng cần củng cố ({missed.length} câu)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {missed.slice(0, 12).map((item, idx) => (
                  <div
                    key={`${item.learningPoint}-${idx}`}
                    className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular font-bold text-[#13294B]">
                        {item.tier} · {item.skill}
                      </span>
                      <span className="text-[#0E7C4B] font-semibold">
                        Đáp án: {item.correctAnswer}
                      </span>
                    </div>
                    <p className="font-semibold text-slate-800">{item.learningPoint}</p>
                    <p className="text-slate-500">
                      Bạn chọn: <span className="line-through text-red-600">{item.userAnswer}</span>
                    </p>
                    {item.explanation && (
                      <p className="text-slate-600 leading-relaxed">{item.explanation}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-5 border-t border-slate-100">
            <h3 className="text-sm font-bold text-[#13294B] mb-1.5">
              Trọng tâm học tập 6–8 tuần tiếp theo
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
