import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Headphones,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  ShieldAlert,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  buildPart1Result,
  evaluateAdaptiveProgression,
  ExamIntegrityLog,
  gradeObjectiveQuestion,
  PASS_THRESHOLD_PCT,
  pickRandomExamForm,
  randomizeQuestionVariant,
  sampleTierBlock,
} from '../engine/adaptiveEngine';
import { useSpeechAudio } from '../hooks/useSpeechAudio';
import {
  CoreTier,
  ExamFormId,
  ObjectiveAnswerRecord,
  Part1Result,
  QuestionItem,
  TIER_SPEECH_RATE,
  TierBlockResult,
} from '../types';

export interface ObjectivePreviewConfig {
  mode: 'single' | 'tier';
  question?: QuestionItem;
  tier?: CoreTier;
  examForm?: ExamFormId;
}

interface ObjectiveTestViewProps {
  learnerName: string;
  questionBank: QuestionItem[];
  assignedExamForm?: ExamFormId;
  demoMode?: boolean;
  previewConfig?: ObjectivePreviewConfig;
  onExitPreview?: () => void;
  onCompletePart1: (result: Part1Result) => void;
}

const SKILL_LABELS: Record<QuestionItem['skill'], string> = {
  listening: 'Listening',
  reading: 'Reading',
  use_of_english: 'Use of English',
};

export const PART1_HARD_CAP_SECONDS = 25 * 60; // 25-minute professional adaptive hard cap

function getSecondsForQuestion(q: QuestionItem): number {
  if (q.skill === 'listening') {
    return q.tier === 'B2' || q.tier === 'C1' ? 95 : 80;
  }
  if (q.skill === 'reading') {
    return q.tier === 'B2' || q.tier === 'C1' ? 90 : 75;
  }
  return q.tier === 'C1' ? 60 : 50;
}

export function ObjectiveTestView({
  learnerName,
  questionBank,
  assignedExamForm,
  demoMode = false,
  previewConfig,
  onExitPreview,
  onCompletePart1,
}: ObjectiveTestViewProps) {
  const isPreview = Boolean(previewConfig);
  const [examForm] = useState<ExamFormId>(
    () => previewConfig?.examForm ?? assignedExamForm ?? pickRandomExamForm()
  );
  const [usedIds] = useState<Set<string>>(() => new Set());

  const initialTier: CoreTier = previewConfig?.tier ?? previewConfig?.question?.tier ?? 'A2';
  const [currentTier, setCurrentTier] = useState<CoreTier>(initialTier);
  const [tierHistory, setTierHistory] = useState<TierBlockResult[]>([]);
  const [currentBlock, setCurrentBlock] = useState<QuestionItem[]>(() => {
    if (previewConfig?.mode === 'single' && previewConfig.question) {
      return [randomizeQuestionVariant(previewConfig.question)];
    }
    const block = sampleTierBlock(questionBank, initialTier, new Set(), examForm);
    block.forEach((q) => usedIds.add(q.id));
    return block;
  });

  const [questionIndex, setQuestionIndex] = useState(0);
  const [questionNumber, setQuestionNumber] = useState(1);
  const [blockAnswers, setBlockAnswers] = useState<ObjectiveAnswerRecord[]>([]);
  const [draftAnswer, setDraftAnswer] = useState('');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Admin preview feedback state
  const [previewOutcome, setPreviewOutcome] = useState<{
    isCorrect: boolean;
    correctAnswer: string;
    explanation: string;
    learningPoint: string;
  } | null>(null);
  const [previewSummary, setPreviewSummary] = useState<{
    correct: number;
    total: number;
    answers: ObjectiveAnswerRecord[];
  } | null>(null);

  // Per-item countdown timer + 25-minute Part 1 hard cap & anti-cheat integrity tracking
  const currentQuestion = currentBlock[questionIndex];
  const [secondsLeft, setSecondsLeft] = useState(() =>
    currentQuestion ? getSecondsForQuestion(currentQuestion) : 60
  );
  const [part1SecondsLeft, setPart1SecondsLeft] = useState(PART1_HARD_CAP_SECONDS);
  const part1StartTsRef = useRef<number>(Date.now());
  const part1FinalizedRef = useRef<boolean>(false);
  const [integrityWarning, setIntegrityWarning] = useState<string | null>(null);
  const integrityRef = useRef<ExamIntegrityLog>({
    examForm,
    tabSwitches: 0,
    copyAttempts: 0,
    pasteAttempts: 0,
    autoTimeouts: 0,
    durationSeconds: 0,
    part1CapExpired: false,
  });
  const warningTimerRef = useRef<number | null>(null);

  const showIntegrityNotice = useCallback((msg: string) => {
    setIntegrityWarning(msg);
    if (warningTimerRef.current !== null) {
      window.clearTimeout(warningTimerRef.current);
    }
    warningTimerRef.current = window.setTimeout(() => setIntegrityWarning(null), 5000);
  }, []);

  const speechRate = TIER_SPEECH_RATE[currentQuestion?.tier ?? currentTier] ?? 1.0;

  const audio = useSpeechAudio(currentQuestion?.audioScript, {
    voice: currentQuestion?.audioVoice || 'Kore',
    style:
      currentQuestion?.audioStyle ||
      (currentTier === 'Pre-A1' || currentTier === 'A1'
        ? 'Warm, clear, unhurried English speaker for adult beginners'
        : currentTier === 'A2' || currentTier === 'B1'
        ? 'Natural, friendly, clear conversational workplace English speaker'
        : 'Articulate, confident, natural-speed executive English speaker'),
    rate: speechRate,
    maxPlays: isPreview ? 10 : 2,
    resetKey: currentQuestion?.id,
    useBrowserOnly: demoMode,
  });

  // Anti-cheat listeners (candidate mode only)
  useEffect(() => {
    if (isPreview) return;

    const handleVisibility = () => {
      if (document.hidden) {
        integrityRef.current.tabSwitches += 1;
        showIntegrityNotice(
          'Exam integrity notice: leaving or switching the exam tab is logged for your examiner.'
        );
      }
    };

    const handleCopyOrCut = (e: ClipboardEvent) => {
      e.preventDefault();
      integrityRef.current.copyAttempts += 1;
      showIntegrityNotice('Copying exam content is disabled during this proctored assessment.');
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ['c', 'x', 'a', 'u', 's', 'p'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        integrityRef.current.copyAttempts += 1;
        showIntegrityNotice('Keyboard copy/save shortcuts are restricted during the exam.');
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    document.addEventListener('copy', handleCopyOrCut);
    document.addEventListener('cut', handleCopyOrCut);
    document.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      document.removeEventListener('copy', handleCopyOrCut);
      document.removeEventListener('cut', handleCopyOrCut);
      document.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('keydown', handleKeyDown);
      if (warningTimerRef.current !== null) {
        window.clearTimeout(warningTimerRef.current);
      }
    };
  }, [isPreview, showIntegrityNotice]);

  const submitCurrentAnswer = useCallback(
    (answerValue: string, timedOut = false) => {
      if (!currentQuestion) return;
      audio.stop();
      if (timedOut) {
        integrityRef.current.autoTimeouts += 1;
      }

      const isCorrect = gradeObjectiveQuestion(currentQuestion, answerValue);
      const record: ObjectiveAnswerRecord = {
        questionId: currentQuestion.id,
        tier: currentQuestion.tier,
        skill: currentQuestion.skill,
        type: currentQuestion.type,
        prompt: currentQuestion.prompt,
        learningPoint: currentQuestion.learningPoint,
        userAnswer: answerValue.trim() || (timedOut ? '(Time expired)' : ''),
        correctAnswer: currentQuestion.correctAnswer,
        isCorrect,
      };

      // In single-item Admin Preview, show immediate feedback instead of advancing
      if (previewConfig?.mode === 'single') {
        setPreviewOutcome({
          isCorrect,
          correctAnswer: currentQuestion.correctAnswer,
          explanation: currentQuestion.explanation,
          learningPoint: currentQuestion.learningPoint,
        });
        return;
      }

      const nextBlockAnswers = [...blockAnswers, record];
      setDraftAnswer('');
      setPreviewOutcome(null);

      if (questionIndex + 1 < currentBlock.length) {
        setBlockAnswers(nextBlockAnswers);
        setQuestionIndex((idx) => idx + 1);
        setQuestionNumber((n) => n + 1);
        return;
      }

      const correctCount = nextBlockAnswers.filter((a) => a.isCorrect).length;

      // In Tier Block Admin Preview, display the block summary cleanly
      if (previewConfig?.mode === 'tier') {
        setPreviewSummary({
          correct: correctCount,
          total: nextBlockAnswers.length,
          answers: nextBlockAnswers,
        });
        return;
      }

      const accuracy = Math.round((correctCount / nextBlockAnswers.length) * 100);
      const passed = accuracy >= PASS_THRESHOLD_PCT;

      const blockResult: TierBlockResult = {
        tier: currentTier,
        total: nextBlockAnswers.length,
        correct: correctCount,
        accuracy,
        passed,
        answers: nextBlockAnswers,
      };

      const nextHistory = [...tierHistory, blockResult];
      const decision = evaluateAdaptiveProgression(nextHistory);

      if (decision.shouldStop || !decision.nextTier) {
        if (part1FinalizedRef.current) return;
        part1FinalizedRef.current = true;
        integrityRef.current.durationSeconds = Math.max(
          1,
          Math.round((Date.now() - part1StartTsRef.current) / 1000)
        );
        const part1Result = buildPart1Result(
          nextHistory,
          decision,
          questionBank,
          integrityRef.current
        );
        onCompletePart1(part1Result);
        return;
      }

      const nextTier = decision.nextTier;
      const nextBlock = sampleTierBlock(questionBank, nextTier, usedIds, examForm);
      nextBlock.forEach((q) => usedIds.add(q.id));

      setTierHistory(nextHistory);
      setCurrentTier(nextTier);
      setCurrentBlock(nextBlock);
      setBlockAnswers([]);
      setQuestionIndex(0);
      setQuestionNumber((n) => n + 1);
    },
    [
      audio,
      blockAnswers,
      currentBlock.length,
      currentQuestion,
      currentTier,
      examForm,
      onCompletePart1,
      previewConfig?.mode,
      questionBank,
      questionIndex,
      tierHistory,
      usedIds,
    ]
  );

  const finalizeOnPart1TimeCap = useCallback(() => {
    if (part1FinalizedRef.current || isPreview) return;
    part1FinalizedRef.current = true;
    audio.stop();
    integrityRef.current.part1CapExpired = true;
    integrityRef.current.durationSeconds = Math.max(
      1,
      Math.round((Date.now() - part1StartTsRef.current) / 1000)
    );

    const historyForScoring = [...tierHistory];
    if (blockAnswers.length > 0 || historyForScoring.length === 0) {
      const partialAnswers = [...blockAnswers];
      if (currentQuestion && !partialAnswers.some((a) => a.questionId === currentQuestion.id)) {
        const ans = draftRef.current;
        const isCorrect = gradeObjectiveQuestion(currentQuestion, ans);
        partialAnswers.push({
          questionId: currentQuestion.id,
          tier: currentQuestion.tier,
          skill: currentQuestion.skill,
          type: currentQuestion.type,
          prompt: currentQuestion.prompt,
          learningPoint: currentQuestion.learningPoint,
          userAnswer: ans.trim() || '(Section time limit reached)',
          correctAnswer: currentQuestion.correctAnswer,
          isCorrect,
        });
      }
      const correct = partialAnswers.filter((a) => a.isCorrect).length;
      const denom = Math.max(1, partialAnswers.length);
      const accuracy = Math.round((correct / denom) * 100);
      historyForScoring.push({
        tier: currentTier,
        total: partialAnswers.length,
        correct,
        accuracy,
        passed: accuracy >= PASS_THRESHOLD_PCT,
        answers: partialAnswers,
      });
    }

    const rawDecision = evaluateAdaptiveProgression(historyForScoring);
    const resolvedBand =
      rawDecision.awardedBand ?? rawDecision.highestPassedTier ?? currentTier;
    const cappedDecision = {
      ...rawDecision,
      shouldStop: true,
      nextTier: null,
      awardedBand: resolvedBand,
      stopReason: `Part 1 25-minute time cap reached → placed at ${resolvedBand} based on completed adaptive evidence.`,
    };

    const part1Result = buildPart1Result(
      historyForScoring,
      cappedDecision,
      questionBank,
      integrityRef.current
    );
    onCompletePart1(part1Result);
  }, [audio, blockAnswers, currentQuestion, currentTier, isPreview, onCompletePart1, questionBank, tierHistory]);

  // Per-question countdown timer + 25-minute Part 1 hard cap (candidate mode only)
  const submitRef = useRef(submitCurrentAnswer);
  submitRef.current = submitCurrentAnswer;
  const draftRef = useRef(draftAnswer);
  draftRef.current = draftAnswer;
  const audioLoadingRef = useRef(audio.isLoading);
  audioLoadingRef.current = audio.isLoading;
  const capFinalizeRef = useRef(finalizeOnPart1TimeCap);
  capFinalizeRef.current = finalizeOnPart1TimeCap;

  useEffect(() => {
    if (isPreview || previewSummary) return;
    let sectionRemaining = PART1_HARD_CAP_SECONDS;
    setPart1SecondsLeft(sectionRemaining);

    const sectionInterval = window.setInterval(() => {
      if (audioLoadingRef.current || part1FinalizedRef.current) return;
      sectionRemaining -= 1;
      if (sectionRemaining <= 0) {
        window.clearInterval(sectionInterval);
        setPart1SecondsLeft(0);
        capFinalizeRef.current();
        return;
      }
      setPart1SecondsLeft(sectionRemaining);
    }, 1000);

    return () => window.clearInterval(sectionInterval);
  }, [isPreview, previewSummary]);

  useEffect(() => {
    if (!currentQuestion || isPreview || previewSummary) return;
    let remaining = getSecondsForQuestion(currentQuestion);
    setSecondsLeft(remaining);

    const interval = window.setInterval(() => {
      if (audioLoadingRef.current || part1FinalizedRef.current) return;
      remaining -= 1;
      if (remaining <= 0) {
        window.clearInterval(interval);
        setSecondsLeft(0);
        submitRef.current(draftRef.current, true);
        return;
      }
      setSecondsLeft(remaining);
    }, 1000);

    return () => window.clearInterval(interval);
  }, [currentQuestion?.id, isPreview, previewSummary]);

  if (previewSummary) {
    const pct = Math.round((previewSummary.correct / previewSummary.total) * 100);
    return (
      <main className="max-w-[820px] mx-auto px-6 py-10">
        <section className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500">Admin Tier Preview Completed</p>
              <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
                Tier {currentTier} Score: {previewSummary.correct}/{previewSummary.total} ({pct}%)
              </h1>
            </div>
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Admin</span>
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
            {previewSummary.answers.map((ans, idx) => (
              <div key={`${ans.questionId}-${idx}`} className="p-4 text-sm space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-medium text-slate-900">
                    {idx + 1}. {ans.prompt}
                  </p>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      ans.isCorrect ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {ans.isCorrect ? 'Correct' : 'Incorrect'}
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  Your answer: <strong>{ans.userAnswer || '—'}</strong> · Key:{' '}
                  <strong className="text-emerald-700">{ans.correctAnswer}</strong>
                </p>
                <p className="text-xs text-slate-500">{ans.learningPoint}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    );
  }

  if (!currentQuestion) {
    return null;
  }

  const renderContextCloze = (text: string, options: string[]) => {
    const parts = text.split('___');
    if (parts.length < 2) {
      return (
        <div className="space-y-4">
          <p className="text-base text-slate-800 leading-relaxed whitespace-pre-line">{text}</p>
          <select
            value={draftAnswer}
            onChange={(e) => setDraftAnswer(e.target.value)}
            className="w-full max-w-sm px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
          >
            <option value="">Select the best answer...</option>
            {options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      );
    }

    return (
      <div className="p-6 bg-slate-50 border border-slate-200 rounded-lg text-base text-slate-800 leading-8">
        <span>{parts[0]}</span>
        <select
          aria-label="Select missing word or phrase"
          value={draftAnswer}
          onChange={(e) => setDraftAnswer(e.target.value)}
          className="mx-1.5 px-3 py-1 text-sm font-semibold text-[#13294B] bg-white border border-[#13294B]/40 rounded-md focus:outline-none focus:ring-2 focus:ring-[#13294B]/25"
        >
          <option value="">[ choose ]</option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <span>{parts.slice(1).join('___')}</span>
      </div>
    );
  };

  const formattedTimer = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
    secondsLeft % 60
  ).padStart(2, '0')}`;
  const formattedSectionCap = `${String(Math.floor(part1SecondsLeft / 60)).padStart(2, '0')}:${String(
    part1SecondsLeft % 60
  ).padStart(2, '0')}`;

  return (
    <main className={`max-w-[820px] mx-auto px-6 py-8 ${isPreview ? '' : 'select-none'}`}>
      {/* Admin Live Sandbox Banner */}
      {isPreview && (
        <div className="mb-5 px-4 py-3 bg-slate-900 text-white rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
          <span>
            Admin Live Sandbox ·{' '}
            {previewConfig?.mode === 'single'
              ? `Testing Single Item (${currentQuestion.id} · Tier ${currentQuestion.tier})`
              : `Testing Tier ${currentTier} Block (${questionIndex + 1}/${currentBlock.length})`}
          </span>
          {onExitPreview && (
            <button
              type="button"
              onClick={() => {
                audio.stop();
                onExitPreview();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/15 hover:bg-white/25 rounded-md font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Exit Sandbox</span>
            </button>
          )}
        </div>
      )}

      {/* Clean Official Proctored Exam Top Bar (Zero internal block/tier noise) */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-6 border-b border-slate-200">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          {currentQuestion.skill === 'listening' ? (
            <Headphones className="w-4 h-4 text-[#13294B] shrink-0" />
          ) : currentQuestion.skill === 'reading' ? (
            <BookOpen className="w-4 h-4 text-[#13294B] shrink-0" />
          ) : (
            <FileText className="w-4 h-4 text-[#13294B] shrink-0" />
          )}
          <span className="font-semibold text-slate-900">
            Part 1 · {SKILL_LABELS[currentQuestion.skill]}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            |
          </span>
          <span className="text-xs text-slate-500">{learnerName}</span>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono-tabular text-slate-600">
          <span>Question {questionNumber}</span>
          {!isPreview && (
            <>
              <span aria-hidden="true">·</span>
              <span
                title="Per-question timer (pauses while audio loads)"
                className={`inline-flex items-center gap-1 font-semibold ${
                  secondsLeft <= 15 ? 'text-red-700' : 'text-slate-800'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Item {formattedTimer}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span
                title="Overall Part 1 adaptive 25-minute cap"
                className={
                  part1SecondsLeft <= 180 ? 'text-amber-700 font-semibold' : 'text-slate-500'
                }
              >
                Cap {formattedSectionCap}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Calm Anti-Cheating Proctor Notice */}
      {integrityWarning && (
        <div className="mb-5 px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-2.5 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{integrityWarning}</span>
        </div>
      )}

      {/* Centered Distraction-Free Official Exam Canvas */}
      <section className="bg-white border border-slate-200 rounded-xl p-7 lg:p-9">
        <h2 className="font-display text-lg lg:text-xl font-semibold text-slate-900 leading-snug mb-6">
          {currentQuestion.prompt}
        </h2>

        {/* STUDIO-QUALITY GEMINI TTS AUDIO PLAYER (Max 2 Plays, No Transcript) */}
        {currentQuestion.audioScript && (
          <div className="mb-6 p-5 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={audio.play}
                  disabled={
                    audio.isLoading || (!audio.isPlaying && audio.playsUsed >= audio.maxPlays)
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors disabled:bg-slate-300 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  {audio.isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>Preparing Audio...</span>
                    </>
                  ) : audio.isPlaying ? (
                    <>
                      <Pause className="w-4 h-4 shrink-0" />
                      <span>Stop Audio</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 shrink-0" />
                      <span>
                        {audio.playsUsed === 0
                          ? 'Play Audio'
                          : audio.playsUsed < audio.maxPlays
                          ? `Replay Audio (${audio.maxPlays - audio.playsUsed} left)`
                          : 'Audio Limit Reached'}
                      </span>
                    </>
                  )}
                </button>

                {/* Waveform Bars */}
                <div className="flex items-end gap-1 h-7 px-2" aria-hidden="true">
                  {[0.4, 0.85, 0.6, 1.0, 0.5, 0.9, 0.45, 0.75, 0.55].map((h, i) => (
                    <span
                      key={i}
                      className={`w-1 rounded-full transition-colors ${
                        audio.isPlaying ? 'bg-[#13294B] animate-audio-bar' : 'bg-slate-300'
                      }`}
                      style={{
                        height: `${Math.round(h * 24)}px`,
                        animationDelay: `${i * 90}ms`,
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-600 font-mono-tabular">
                <Volume2 className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {isPreview
                    ? `Plays: ${audio.playsUsed}`
                    : `Plays: ${audio.playsUsed}/${audio.maxPlays}`}
                </span>
              </div>
            </div>

            <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0E7C4B] transition-all duration-150"
                style={{ width: `${audio.progress}%` }}
              />
            </div>

            {audio.error && (
              <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 leading-relaxed">
                <strong>Không phát được âm thanh:</strong> {audio.error} Hãy kiểm tra âm lượng, tắt
                chế độ Im lặng (nếu dùng điện thoại) hoặc kết nối lại tai nghe Bluetooth rồi bấm
                nghe lại.
              </div>
            )}
          </div>
        )}

        {/* READING PASSAGE */}
        {currentQuestion.contextText && currentQuestion.type !== 'context_cloze' && (
          <div className="mb-6 p-6 bg-slate-50 border border-slate-200 rounded-lg text-sm lg:text-base text-slate-800 leading-relaxed whitespace-pre-line">
            {currentQuestion.contextText}
          </div>
        )}

        {/* MCQ OPTIONS */}
        {currentQuestion.type === 'mcq' && currentQuestion.options && (
          <div className="space-y-3">
            {currentQuestion.options.map((opt, idx) => {
              const letter = String.fromCharCode(65 + idx);
              const selected = draftAnswer === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setDraftAnswer(opt)}
                  className={`w-full text-left px-4 py-3.5 rounded-lg border transition-colors flex items-start gap-3.5 ${
                    selected
                      ? 'border-[#13294B] bg-[#13294B]/5 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50/70'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-6 h-6 rounded-md font-mono-tabular text-xs font-semibold flex items-center justify-center shrink-0 ${
                      selected ? 'bg-[#13294B] text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {letter}
                  </span>
                  <span className="text-sm lg:text-base leading-snug">{opt}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* AUDIO + IMAGE CHOICE */}
        {currentQuestion.type === 'image_choice' && currentQuestion.imageOptions && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {currentQuestion.imageOptions.map((imgOpt) => {
              const selected = draftAnswer === imgOpt.id;
              const isBroken = brokenImages[imgOpt.id];
              return (
                <button
                  key={imgOpt.id}
                  type="button"
                  onClick={() => setDraftAnswer(imgOpt.id)}
                  className={`group text-left rounded-xl overflow-hidden border-2 transition-all ${
                    selected
                      ? 'border-[#13294B] ring-2 ring-[#13294B]/20'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="aspect-[4/3] w-full bg-slate-100 relative overflow-hidden">
                    {!isBroken ? (
                      <img
                        src={imgOpt.imageUrl}
                        alt={imgOpt.alt}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [imgOpt.id]: true }))
                        }
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-500 p-4 text-center">
                        <ImageIcon className="w-6 h-6 mb-2" />
                        <span className="text-xs">{imgOpt.alt}</span>
                      </div>
                    )}
                    {selected && (
                      <div className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[#13294B] text-white flex items-center justify-center shadow-sm">
                        <Check className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                  <div className="px-3.5 py-2.5 bg-white flex items-center justify-between">
                    <span className="font-mono-tabular text-xs font-semibold text-slate-800">
                      {imgOpt.label}
                    </span>
                    <span className="text-xs text-slate-500">
                      {selected ? 'Selected' : 'Select'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* FILL IN THE BLANK (Blocks paste in candidate mode) */}
        {currentQuestion.type === 'fill_blank' && (
          <div>
            <label
              htmlFor="fillBlankInput"
              className="block text-xs font-medium text-slate-600 mb-2"
            >
              Type your answer (1–3 words or digits)
            </label>
            <input
              id="fillBlankInput"
              type="text"
              autoComplete="off"
              value={draftAnswer}
              onChange={(e) => setDraftAnswer(e.target.value)}
              onPaste={(e) => {
                if (!isPreview) {
                  e.preventDefault();
                  integrityRef.current.pasteAttempts += 1;
                  showIntegrityNotice('Pasting text is disabled. Please type your answer directly.');
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draftAnswer.trim()) {
                  e.preventDefault();
                  submitCurrentAnswer(draftAnswer);
                }
              }}
              placeholder="Type your exact answer..."
              className="w-full max-w-md px-4 py-3 text-base text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
            />
          </div>
        )}

        {/* CONTEXT CLOZE */}
        {currentQuestion.type === 'context_cloze' &&
          currentQuestion.contextText &&
          currentQuestion.options &&
          renderContextCloze(currentQuestion.contextText, currentQuestion.options)}

        {/* Instant Feedback Panel for Single-Item Admin Sandbox */}
        {previewOutcome && (
          <div
            className={`mt-6 p-4 rounded-lg border text-sm space-y-1.5 ${
              previewOutcome.isCorrect
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-red-50 border-red-200 text-red-950'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {previewOutcome.isCorrect ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              ) : (
                <XCircle className="w-4 h-4 text-red-700" />
              )}
              <span>
                {previewOutcome.isCorrect
                  ? 'Correct Answer!'
                  : `Incorrect — Correct Key: ${previewOutcome.correctAnswer}`}
              </span>
            </div>
            <p className="text-xs opacity-90">{previewOutcome.explanation}</p>
            <p className="text-xs font-medium opacity-80">
              Learning Point: {previewOutcome.learningPoint}
            </p>
          </div>
        )}

        {/* Clean Action Footer */}
        <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-between gap-4">
          <p className="text-xs text-slate-500">
            {isPreview
              ? 'Admin Sandbox Mode — answer keys and unlimited audio replays enabled.'
              : 'Confirm your response to proceed. You cannot return to previous questions.'}
          </p>
          <button
            type="button"
            disabled={!draftAnswer.trim()}
            onClick={() => submitCurrentAnswer(draftAnswer)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors disabled:bg-slate-300 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <span>{previewConfig?.mode === 'single' ? 'Check Answer' : 'Continue'}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </section>
    </main>
  );
}
