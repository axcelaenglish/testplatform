import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Pause, Play, Volume2 } from 'lucide-react';
import {
  gradeObjectiveQuestion,
  inferFormIdFromQuestion,
  pickRandomExamForm,
  randomizeQuestionVariant,
  shuffleArray,
} from '../engine/adaptiveEngine';
import { useSpeechAudio } from '../hooks/useSpeechAudio';
import {
  CEFRBand,
  CEFR_BAND_ORDER,
  CORE_TIER_ORDER,
  CoreTier,
  ExamFormId,
  ObjectiveAnswerRecord,
  ObjectiveSkill,
  Part1Result,
  QuestionItem,
  TIER_SPEECH_RATE,
  TierBlockResult,
  TripleCheckSummary,
} from '../types';

type CompStageKey = 'use_of_english' | 'reading' | 'listening' | 'cross_check';

interface SavedCompSession {
  email: string;
  examForm: ExamFormId;
  savedAtIso: string;
  stage: CompStageKey;
  inRestStop: boolean;
  currentTier: CoreTier;
  usedIds: string[];
  answers: ObjectiveAnswerRecord[];
  stageCount: number;
  floorConfirmed: boolean;
  ceilingConfirmed: boolean;
  crossSkillValidated: boolean;
  crossSkillTarget?: ObjectiveSkill;
  crossSkillExtraItems: number;
  elapsedSeconds: number;
}

const RESUME_KEY_PREFIX = 'axcela_comp_resume_v2_';

export function getSavedComprehensiveSession(email: string): SavedCompSession | null {
  try {
    const key = `${RESUME_KEY_PREFIX}${email.trim().toLowerCase()}`;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedCompSession;
    // Valid for 24 hours ("trong ngày")
    const ageMs = Date.now() - Date.parse(parsed.savedAtIso || '');
    if (Number.isNaN(ageMs) || ageMs > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedComprehensiveSession(email: string): void {
  try {
    localStorage.removeItem(`${RESUME_KEY_PREFIX}${email.trim().toLowerCase()}`);
  } catch {
    // ignore
  }
}

const STAGE_CONFIG: Record<
  Exclude<CompStageKey, 'cross_check'>,
  {
    index: number;
    title: string;
    subtitle: string;
    minItems: number;
    maxItems: number;
    timeHint: string;
  }
> = {
  use_of_english: {
    index: 1,
    title: 'Chặng 1: Use of Language (Ngữ pháp & Từ vựng)',
    subtitle: 'Tách bạch đánh giá độ chính xác Ngữ pháp và độ rộng Từ vựng',
    minItems: 18,
    maxItems: 30,
    timeHint: '15–18 phút',
  },
  reading: {
    index: 2,
    title: 'Chặng 2: Reading (Đọc hiểu đa ngữ cảnh)',
    subtitle: 'Đoạn văn ngắn gồm ý chính, chi tiết và đoán từ trong ngữ cảnh',
    minItems: 18,
    maxItems: 26,
    timeHint: '15–18 phút',
  },
  listening: {
    index: 3,
    title: 'Chặng 3: Listening (Nghe hiểu thực tế)',
    subtitle: 'Hội thoại, thông báo, thảo luận công việc & tranh luận tốc độ tự nhiên',
    minItems: 18,
    maxItems: 26,
    timeHint: '15–18 phút',
  },
};

function tierIndex(t: CoreTier): number {
  return CORE_TIER_ORDER.indexOf(t);
}

function clampTier(idx: number): CoreTier {
  return CORE_TIER_ORDER[Math.max(0, Math.min(CORE_TIER_ORDER.length - 1, idx))];
}

function computeSkillBandFromAnswers(answers: ObjectiveAnswerRecord[]): CEFRBand {
  if (answers.length === 0) return 'A1';
  let highestPassedIdx = -1;
  let ceilingIdx = -1;
  let ceilingAcc = 0;

  for (let i = 0; i < CORE_TIER_ORDER.length; i++) {
    const t = CORE_TIER_ORDER[i];
    const items = answers.filter((a) => a.tier === t);
    if (items.length === 0) continue;
    const acc = Math.round((items.filter((a) => a.isCorrect).length / items.length) * 100);
    if (acc >= 70) {
      highestPassedIdx = i;
    } else if (i > highestPassedIdx && ceilingIdx === -1) {
      ceilingIdx = i;
      ceilingAcc = acc;
    }
  }

  if (highestPassedIdx === -1) {
    const first = answers.filter((a) => a.tier === 'Pre-A1');
    const acc = first.length
      ? (first.filter((a) => a.isCorrect).length / first.length) * 100
      : 0;
    return acc >= 50 ? 'A1' : 'Pre-A1';
  }

  const baseTier = CORE_TIER_ORDER[highestPassedIdx];
  const hasPlus =
    baseTier !== 'Pre-A1' &&
    baseTier !== 'C1' &&
    ceilingIdx === highestPassedIdx + 1 &&
    ceilingAcc >= 45;

  if (hasPlus) {
    const plusCandidate = `${baseTier}+` as CEFRBand;
    if (CEFR_BAND_ORDER.includes(plusCandidate)) return plusCandidate;
  }
  return baseTier as CEFRBand;
}

function pickNextQuestions(
  bank: QuestionItem[],
  skill: ObjectiveSkill,
  tier: CoreTier,
  usedIds: Set<string>,
  preferPassageBatch: boolean,
  preferredSubSkill?: 'grammar' | 'vocabulary'
): QuestionItem[] {
  const candidatesForTier = (t: CoreTier) =>
    bank.filter((q) => q.skill === skill && q.tier === t && !usedIds.has(q.id));

  let pool = candidatesForTier(tier);
  if (pool.length === 0) {
    const baseIdx = tierIndex(tier);
    for (let dist = 1; dist < CORE_TIER_ORDER.length; dist++) {
      const up =
        baseIdx + dist < CORE_TIER_ORDER.length
          ? candidatesForTier(CORE_TIER_ORDER[baseIdx + dist])
          : [];
      const down = baseIdx - dist >= 0 ? candidatesForTier(CORE_TIER_ORDER[baseIdx - dist]) : [];
      if (up.length > 0) {
        pool = up;
        break;
      }
      if (down.length > 0) {
        pool = down;
        break;
      }
    }
  }

  if (pool.length === 0) return [];

  // Same-subSkill Double-Check (e.g., missed Grammar at B1 -> immediately serve another B1 Grammar item!)
  if (preferredSubSkill) {
    const sameSubPool = pool.filter((q) => q.subSkill === preferredSubSkill);
    if (sameSubPool.length > 0) {
      return [randomizeQuestionVariant(shuffleArray(sameSubPool)[0])];
    }
  }

  // For Reading, keep 3-question passage groups together so candidate reads 1 passage -> 3 items
  if (preferPassageBatch) {
    const passageItem = pool.find((q) => q.passageGroupId);
    if (passageItem?.passageGroupId) {
      const group = pool.filter((q) => q.passageGroupId === passageItem.passageGroupId);
      return group.map(randomizeQuestionVariant);
    }
  }

  const picked = shuffleArray(pool)[0];
  return [randomizeQuestionVariant(picked)];
}

interface ComprehensiveTestViewProps {
  learnerName: string;
  learnerEmail: string;
  questionBank: QuestionItem[];
  assignedExamForm?: ExamFormId;
  demoMode?: boolean;
  onSaveAndPause: () => void;
  onCompletePart1: (result: Part1Result) => void;
}

export function ComprehensiveTestView({
  learnerName,
  learnerEmail,
  questionBank,
  assignedExamForm,
  demoMode = false,
  onSaveAndPause,
  onCompletePart1,
}: ComprehensiveTestViewProps) {
  const saved = useMemo(() => getSavedComprehensiveSession(learnerEmail), [learnerEmail]);
  const [examForm] = useState<ExamFormId>(
    () => saved?.examForm ?? assignedExamForm ?? pickRandomExamForm()
  );

  // Strictly scope to the single assigned 108-item Exam Form (0% overlap across Form A-E)
  const formScopedBank = useMemo(() => {
    const scoped = questionBank.filter((q) => inferFormIdFromQuestion(q) === examForm);
    return scoped.length >= 60 ? scoped : questionBank;
  }, [questionBank, examForm]);

  const [stage, setStage] = useState<CompStageKey>(saved?.stage ?? 'use_of_english');
  const [inRestStop, setInRestStop] = useState<boolean>(saved?.inRestStop ?? false);
  const [currentTier, setCurrentTier] = useState<CoreTier>(saved?.currentTier ?? 'A2');
  const [doubleCheckSubSkill, setDoubleCheckSubSkill] = useState<
    'grammar' | 'vocabulary' | undefined
  >(undefined);
  const [usedIds, setUsedIds] = useState<Set<string>>(() => new Set(saved?.usedIds ?? []));
  const [answers, setAnswers] = useState<ObjectiveAnswerRecord[]>(saved?.answers ?? []);
  const [stageCount, setStageCount] = useState<number>(saved?.stageCount ?? 0);

  // Triple-Check states
  const [floorConfirmed, setFloorConfirmed] = useState<boolean>(saved?.floorConfirmed ?? false);
  const [ceilingConfirmed, setCeilingConfirmed] = useState<boolean>(
    saved?.ceilingConfirmed ?? false
  );
  const [crossSkillValidated, setCrossSkillValidated] = useState<boolean>(
    saved?.crossSkillValidated ?? false
  );
  const [crossSkillTarget, setCrossSkillTarget] = useState<ObjectiveSkill | undefined>(
    saved?.crossSkillTarget
  );
  const [crossSkillExtraItems, setCrossSkillExtraItems] = useState<number>(
    saved?.crossSkillExtraItems ?? 0
  );

  // Active item queue (1 item normally, or 3 items for a Reading passage group)
  const [queue, setQueue] = useState<QuestionItem[]>([]);
  const [draftAnswer, setDraftAnswer] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(saved?.elapsedSeconds ?? 0);
  const [savedNotice, setSavedNotice] = useState(false);

  const tabSwitchesRef = useRef(0);
  const currentQuestion = queue[0] ?? null;

  // Initialize queue whenever entering an active stage with empty queue
  useEffect(() => {
    if (inRestStop || queue.length > 0) return;
    const activeSkill: ObjectiveSkill =
      stage === 'cross_check' ? crossSkillTarget || 'listening' : stage;
    const nextBatch = pickNextQuestions(
      formScopedBank,
      activeSkill,
      currentTier,
      usedIds,
      activeSkill === 'reading',
      activeSkill === 'use_of_english' ? doubleCheckSubSkill : undefined
    );
    if (nextBatch.length > 0) {
      const nextUsed = new Set(usedIds);
      nextBatch.forEach((q) => nextUsed.add(q.id));
      setUsedIds(nextUsed);
      setQueue(nextBatch);
    }
  }, [
    inRestStop,
    queue.length,
    stage,
    crossSkillTarget,
    formScopedBank,
    currentTier,
    usedIds,
    doubleCheckSubSkill,
  ]);

  // Track elapsed time (paused during rest stops)
  useEffect(() => {
    if (inRestStop) return;
    const id = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [inRestStop]);

  // Track tab switches for integrity
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && !inRestStop) tabSwitchesRef.current += 1;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [inRestStop]);

  // Persist resume snapshot to localStorage
  const persistSession = useCallback(
    (overrides?: Partial<SavedCompSession>) => {
      try {
        const snapshot: SavedCompSession = {
          email: learnerEmail.trim().toLowerCase(),
          examForm,
          savedAtIso: new Date().toISOString(),
          stage,
          inRestStop,
          currentTier,
          usedIds: Array.from(usedIds),
          answers,
          stageCount,
          floorConfirmed,
          ceilingConfirmed,
          crossSkillValidated,
          crossSkillTarget,
          crossSkillExtraItems,
          elapsedSeconds,
          ...overrides,
        };
        localStorage.setItem(
          `${RESUME_KEY_PREFIX}${learnerEmail.trim().toLowerCase()}`,
          JSON.stringify(snapshot)
        );
      } catch {
        // ignore quota issues
      }
    },
    [
      learnerEmail,
      stage,
      inRestStop,
      currentTier,
      usedIds,
      answers,
      stageCount,
      floorConfirmed,
      ceilingConfirmed,
      crossSkillValidated,
      crossSkillTarget,
      crossSkillExtraItems,
      elapsedSeconds,
    ]
  );

  // Audio player for Listening items
  const speechRate = currentQuestion ? TIER_SPEECH_RATE[currentQuestion.tier] : 1.0;
  const audio = useSpeechAudio(currentQuestion?.audioScript, {
    voice: currentQuestion?.audioVoice || 'Kore',
    style:
      currentQuestion?.audioStyle ||
      'Natural, clear international English speaker for CEFR listening assessment',
    rate: speechRate,
    maxPlays: 2,
    resetKey: currentQuestion?.id,
    useBrowserOnly: demoMode,
  });

  // Compute "Profile Confidence %" (0-92% across objective stages; Speaking completes to 100%)
  const confidencePct = useMemo(() => {
    const baseProgress = Math.min(82, Math.round((answers.length / 72) * 82));
    const tripleBonus =
      (floorConfirmed ? 4 : 0) + (ceilingConfirmed ? 4 : 0) + (crossSkillValidated ? 4 : 0);
    return Math.min(94, Math.max(8, baseProgress + tripleBonus));
  }, [answers.length, floorConfirmed, ceilingConfirmed, crossSkillValidated]);

  const finishComprehensiveObjective = useCallback(
    (
      finalAnswers: ObjectiveAnswerRecord[],
      finalFloor: boolean,
      finalCeiling: boolean,
      finalCrossValidated: boolean,
      extraCrossItems: number,
      crossNote?: string
    ) => {
      clearSavedComprehensiveSession(learnerEmail);

      const uoeAnswers = finalAnswers.filter((a) => a.skill === 'use_of_english');
      const readAnswers = finalAnswers.filter((a) => a.skill === 'reading');
      const listAnswers = finalAnswers.filter((a) => a.skill === 'listening');

      const useOfEnglishBand = computeSkillBandFromAnswers(uoeAnswers);
      const readingBand = computeSkillBandFromAnswers(readAnswers);
      const listeningBand = computeSkillBandFromAnswers(listAnswers);

      const avgIdx = Math.round(
        (CEFR_BAND_ORDER.indexOf(useOfEnglishBand) +
          CEFR_BAND_ORDER.indexOf(readingBand) +
          CEFR_BAND_ORDER.indexOf(listeningBand)) /
          3
      );
      const part1Band = CEFR_BAND_ORDER[Math.max(0, Math.min(CEFR_BAND_ORDER.length - 1, avgIdx))];

      const tierHistory: TierBlockResult[] = CORE_TIER_ORDER.map((tier) => {
        const tierAns = finalAnswers.filter((a) => a.tier === tier);
        const correct = tierAns.filter((a) => a.isCorrect).length;
        const accuracy = tierAns.length ? Math.round((correct / tierAns.length) * 100) : 0;
        return {
          tier,
          total: tierAns.length,
          correct,
          accuracy,
          passed: tierAns.length > 0 && accuracy >= 70,
          answers: tierAns,
        };
      }).filter((b) => b.total > 0);

      const passedTiers = tierHistory.filter((t) => t.passed);
      const highestPassedTier =
        passedTiers.length > 0 ? passedTiers[passedTiers.length - 1].tier : null;
      const ceilingBlock = tierHistory.find(
        (t) => !t.passed && (!highestPassedTier || tierIndex(t.tier) > tierIndex(highestPassedTier))
      );

      const grammarAns = uoeAnswers.filter((a) => a.subSkill === 'grammar');
      const vocabAns = uoeAnswers.filter((a) => a.subSkill === 'vocabulary');
      const grammarAccuracyPct = grammarAns.length
        ? Math.round((grammarAns.filter((a) => a.isCorrect).length / grammarAns.length) * 100)
        : undefined;
      const vocabularyAccuracyPct = vocabAns.length
        ? Math.round((vocabAns.filter((a) => a.isCorrect).length / vocabAns.length) * 100)
        : undefined;

      const bankById = new Map(questionBank.map((q) => [q.id, q]));
      const missedLearningPoints = finalAnswers
        .filter((a) => !a.isCorrect)
        .slice(0, 24)
        .map((a) => ({
          tier: a.tier,
          skill: a.skill,
          learningPoint: a.learningPoint,
          prompt: a.prompt,
          userAnswer: a.userAnswer,
          correctAnswer: a.correctAnswer,
          explanation: bankById.get(a.questionId)?.explanation || '',
        }));

      const tripleCheck: TripleCheckSummary = {
        floorConfirmed: finalFloor,
        ceilingConfirmed: finalCeiling,
        crossSkillValidated: finalCrossValidated,
        crossSkillExtraItems: extraCrossItems,
        crossSkillNoteVi: crossNote,
        grammarAccuracyPct,
        vocabularyAccuracyPct,
      };

      const result: Part1Result = {
        part1Band,
        listeningBand,
        readingBand,
        useOfEnglishBand,
        highestPassedTier,
        ceilingTierAttempted: ceilingBlock?.tier ?? null,
        ceilingAccuracy: ceilingBlock?.accuracy ?? null,
        stopReason: `Comprehensive Triple-Check (${finalAnswers.length} câu): Floor ${
          finalFloor ? '✓' : '—'
        } · Ceiling ${finalCeiling ? '✓' : '—'} · Cross-Skill ${finalCrossValidated ? '✓' : '—'}`,
        tierHistory,
        missedLearningPoints,
        totalQuestionsAnswered: finalAnswers.length,
        totalCorrect: finalAnswers.filter((a) => a.isCorrect).length,
        testMode: 'comprehensive',
        tripleCheck,
        integrity: {
          examForm: `${examForm} (108-item Comprehensive)`,
          tabSwitches: tabSwitchesRef.current,
          copyAttempts: 0,
          pasteAttempts: 0,
          autoTimeouts: 0,
          durationSeconds: elapsedSeconds,
        },
      };

      onCompletePart1(result);
    },
    [learnerEmail, examForm, questionBank, elapsedSeconds, onCompletePart1]
  );

  const handleSubmitAnswer = () => {
    if (!currentQuestion || !draftAnswer.trim()) return;
    audio.stop();

    const isCorrect = gradeObjectiveQuestion(currentQuestion, draftAnswer);
    const record: ObjectiveAnswerRecord = {
      questionId: currentQuestion.id,
      tier: currentQuestion.tier,
      skill: currentQuestion.skill,
      subSkill: currentQuestion.subSkill,
      type: currentQuestion.type,
      prompt: currentQuestion.prompt,
      learningPoint: currentQuestion.learningPoint,
      userAnswer: draftAnswer.trim(),
      correctAnswer: currentQuestion.correctAnswer,
      isCorrect,
    };

    const nextAnswers = [...answers, record];
    const nextStageCount = stageCount + 1;
    const remainingQueue = queue.slice(1);

    setAnswers(nextAnswers);
    setStageCount(nextStageCount);
    setDraftAnswer('');
    setQueue(remainingQueue);

    // Evaluate Triple-Check rules within current stage
    const activeSkill: ObjectiveSkill =
      stage === 'cross_check' ? crossSkillTarget || 'listening' : stage;
    const stageAnswers = nextAnswers.filter((a) => a.skill === activeSkill);

    // Layer 1 (Floor): 3 consecutive correct answers at any single tier
    let nextFloor = floorConfirmed;
    const recent3SameTier = stageAnswers.slice(-3);
    if (
      recent3SameTier.length === 3 &&
      recent3SameTier.every((a) => a.isCorrect && a.tier === recent3SameTier[0].tier)
    ) {
      nextFloor = true;
      setFloorConfirmed(true);
    }

    // Layer 2 (Ceiling): 3 wrong out of 4 recent items at the same upper tier
    let nextCeiling = ceilingConfirmed;
    const sameTierRecent4 = stageAnswers.filter((a) => a.tier === currentTier).slice(-4);
    if (
      sameTierRecent4.length >= 4 &&
      sameTierRecent4.filter((a) => !a.isCorrect).length >= 3
    ) {
      nextCeiling = true;
      setCeilingConfirmed(true);
    }

    // Adaptive tier steering with Same-Level Same-Skill Double-Check on miss:
    // - On 1st miss at currentTier: STAY at exact same tier & immediately double-check same skill/subSkill
    // - On 2 consecutive misses at currentTier: confirm difficulty and step down 1 tier
    // - On 2 consecutive correct at currentTier: step up 1 tier
    let nextTier = currentTier;
    if (remainingQueue.length === 0) {
      const recent2SameTier = stageAnswers.slice(-2);
      const twoWrongSameTier =
        recent2SameTier.length === 2 &&
        recent2SameTier.every((a) => !a.isCorrect && a.tier === currentTier);
      const twoRightSameTier =
        recent2SameTier.length === 2 &&
        recent2SameTier.every((a) => a.isCorrect && a.tier === currentTier);

      if (!isCorrect && !twoWrongSameTier) {
        // Double-check at exact same level & same subSkill before stepping down
        nextTier = currentTier;
        setDoubleCheckSubSkill(currentQuestion.subSkill);
      } else if (twoWrongSameTier) {
        nextTier = clampTier(tierIndex(currentTier) - 1);
        setDoubleCheckSubSkill(undefined);
      } else if (twoRightSameTier) {
        nextTier = clampTier(tierIndex(currentTier) + 1);
        setDoubleCheckSubSkill(undefined);
      } else {
        setDoubleCheckSubSkill(undefined);
      }
      setCurrentTier(nextTier);
    }

    // Check stage completion
    if (stage === 'cross_check') {
      const nextExtra = crossSkillExtraItems + 1;
      setCrossSkillExtraItems(nextExtra);
      if (nextExtra >= 4) {
        const note = `Phát hiện chênh lệch ≥ 2 bậc giữa Reading & Listening → Hệ thống đã kiểm tra chéo thêm 4 câu ${
          crossSkillTarget === 'reading' ? 'Reading' : 'Listening'
        } để chốt chuẩn xác.`;
        finishComprehensiveObjective(nextAnswers, nextFloor, nextCeiling, true, nextExtra, note);
        return;
      }
      persistSession({
        answers: nextAnswers,
        stageCount: nextStageCount,
        currentTier: nextTier,
        crossSkillExtraItems: nextExtra,
      });
      return;
    }

    const cfg = STAGE_CONFIG[stage];
    const hitTripleLock =
      nextStageCount >= cfg.minItems &&
      nextFloor &&
      (nextCeiling || (nextTier === 'C1' && nextStageCount >= cfg.minItems + 4));
    const hitMaxItems = nextStageCount >= cfg.maxItems;

    if ((hitTripleLock || hitMaxItems) && remainingQueue.length === 0) {
      if (stage === 'use_of_english') {
        setStage('reading');
        setStageCount(0);
        setInRestStop(true);
        persistSession({
          stage: 'reading',
          stageCount: 0,
          inRestStop: true,
          answers: nextAnswers,
          currentTier: nextTier,
          floorConfirmed: nextFloor,
          ceilingConfirmed: nextCeiling,
        });
        return;
      }

      if (stage === 'reading') {
        setStage('listening');
        setStageCount(0);
        setInRestStop(true);
        persistSession({
          stage: 'listening',
          stageCount: 0,
          inRestStop: true,
          answers: nextAnswers,
          currentTier: nextTier,
          floorConfirmed: nextFloor,
          ceilingConfirmed: nextCeiling,
        });
        return;
      }

      if (stage === 'listening') {
        // Layer 3: Cross-Skill Validation (Reading vs Listening gap >= 2 CEFR bands)
        const rBand = computeSkillBandFromAnswers(
          nextAnswers.filter((a) => a.skill === 'reading')
        );
        const lBand = computeSkillBandFromAnswers(
          nextAnswers.filter((a) => a.skill === 'listening')
        );
        const gap = Math.abs(CEFR_BAND_ORDER.indexOf(rBand) - CEFR_BAND_ORDER.indexOf(lBand));
        if (gap >= 2 && !crossSkillValidated) {
          const weakerSkill: ObjectiveSkill =
            CEFR_BAND_ORDER.indexOf(rBand) < CEFR_BAND_ORDER.indexOf(lBand)
              ? 'reading'
              : 'listening';
          const weakerBand = weakerSkill === 'reading' ? rBand : lBand;
          const baseCore = (weakerBand.replace('+', '') as CoreTier) || 'A2';
          setCrossSkillTarget(weakerSkill);
          setCrossSkillValidated(true);
          setStage('cross_check');
          setStageCount(0);
          setCurrentTier(baseCore);
          persistSession({
            stage: 'cross_check',
            stageCount: 0,
            crossSkillTarget: weakerSkill,
            crossSkillValidated: true,
            answers: nextAnswers,
            currentTier: baseCore,
          });
          return;
        }

        // No gap >= 2 -> Layer 3 passes cleanly!
        finishComprehensiveObjective(
          nextAnswers,
          nextFloor,
          nextCeiling,
          true,
          0,
          'Reading và Listening cân bằng ổn định (chênh lệch < 2 bậc) — Khóa 3 lớp hoàn tất.'
        );
        return;
      }
    }

    persistSession({
      answers: nextAnswers,
      stageCount: nextStageCount,
      currentTier: nextTier,
      floorConfirmed: nextFloor,
      ceilingConfirmed: nextCeiling,
    });
  };

  const handleSaveAndExitToday = () => {
    audio.stop();
    persistSession();
    setSavedNotice(true);
    setTimeout(() => onSaveAndPause(), 500);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // ==================== REST STOP SCREEN BETWEEN STAGES ====================
  if (inRestStop && stage !== 'cross_check') {
    const nextCfg = STAGE_CONFIG[stage];
    const completedStageNum = nextCfg.index - 1;
    return (
      <main className="max-w-2xl mx-auto px-6 py-12">
        <section className="bg-white border border-slate-200 rounded-xl p-8 lg:p-10 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#E6F5EE] text-[#0E7C4B]">
              Trạm dừng nghỉ · Đã hoàn thành Chặng {completedStageNum}/4
            </span>
            <span className="text-xs font-mono-tabular text-slate-500">
              Hoàn thiện hồ sơ: <strong className="text-[#13294B]">{confidencePct}%</strong>
            </span>
          </div>

          <div>
            <h1 className="text-2xl font-bold text-[#13294B] mb-2">
              Tốt lắm, {learnerName}. Bạn có thể nghỉ 1–2 phút trước khi sang Chặng {nextCfg.index}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Tiến độ của bạn đã được <strong>lưu tự động trong ngày</strong>. Bạn có thể nghỉ ngắn
              hoặc tạm thoát và quay lại đăng nhập bằng đúng Email + Mã PIN để làm tiếp ngay từ
              chặng này.
            </p>
          </div>

          {/* 4-Stage Roadmap */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            {[
              { n: 1, label: 'Use of Language', done: completedStageNum >= 1 },
              { n: 2, label: 'Reading', done: completedStageNum >= 2 },
              { n: 3, label: 'Listening', done: completedStageNum >= 3 },
              { n: 4, label: 'Speaking', done: false },
            ].map((st) => (
              <div
                key={st.n}
                className={`p-3 rounded-lg border ${
                  st.done
                    ? 'bg-[#ECFDF5] border-[#0E7C4B]/30 text-[#0A663D]'
                    : st.n === nextCfg.index
                    ? 'bg-[#13294B]/5 border-[#13294B]/30 text-[#13294B] font-semibold'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                <p className="font-mono-tabular text-[11px] mb-0.5">
                  {st.done ? 'Hoàn thành' : st.n === nextCfg.index ? 'Tiếp theo' : `Chặng ${st.n}`}
                </p>
                <p className="font-medium">{st.label}</p>
              </div>
            ))}
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1">
            <p className="font-semibold text-[#13294B]">{nextCfg.title}</p>
            <p>{nextCfg.subtitle}</p>
            <p className="text-slate-500">Thời gian dự kiến: {nextCfg.timeHint}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setInRestStop(false);
                persistSession({ inRestStop: false });
              }}
              className="flex-1 px-5 py-3 text-sm font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors"
            >
              Tiếp tục {nextCfg.title}
            </button>
            <button
              type="button"
              onClick={handleSaveAndExitToday}
              className="px-4 py-3 text-xs font-semibold text-[#13294B] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              {savedNotice ? 'Đã lưu tiến độ' : 'Lưu & làm tiếp trong ngày'}
            </button>
          </div>
        </section>
      </main>
    );
  }

  // ==================== ACTIVE QUESTION VIEW ====================
  const activeStageMeta =
    stage === 'cross_check'
      ? {
          index: 3,
          title: `Kiểm tra chéo (${crossSkillTarget === 'reading' ? 'Reading' : 'Listening'})`,
          subtitle: 'Hệ thống xác nhận lại 4 câu kỹ năng có độ lệch để đảm bảo kết quả chuẩn xác',
        }
      : STAGE_CONFIG[stage];

  return (
    <main className="max-w-3xl mx-auto px-6 py-8 space-y-5">
      {/* Confidence Progress Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#13294B]">
            Độ hoàn thiện hồ sơ năng lực:{' '}
            <span className="font-mono-tabular text-[#0E7C4B] text-sm">{confidencePct}%</span>
          </span>
          <div className="flex items-center gap-3 text-slate-500 font-mono-tabular">
            <span>{formatTimer(elapsedSeconds)}</span>
            <button
              type="button"
              onClick={handleSaveAndExitToday}
              className="px-2.5 py-1 font-sans text-[11px] font-semibold text-[#13294B] bg-slate-100 rounded-md hover:bg-slate-200 transition-colors"
            >
              Lưu &amp; nghỉ
            </button>
          </div>
        </div>

        {/* Smooth Axcela Confidence Bar */}
        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#0E7C4B] rounded-full transition-all duration-500"
            style={{ width: `${confidencePct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="font-semibold text-slate-700">{activeStageMeta.title}</span>
          <div className="flex items-center gap-2">
            <span className={floorConfirmed ? 'text-[#0E7C4B] font-semibold' : ''}>
              {floorConfirmed ? 'Đã xác nhận đáy' : 'Đang đo nền'}
            </span>
            <span>·</span>
            <span className={ceilingConfirmed ? 'text-[#0E7C4B] font-semibold' : ''}>
              {ceilingConfirmed ? 'Đã xác nhận trần' : 'Đang đo trần'}
            </span>
          </div>
        </div>
      </section>

      {/* Active Question Card */}
      {currentQuestion ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span className="px-2.5 py-1 rounded-md bg-slate-100 text-[#13294B] font-semibold">
              {currentQuestion.skill === 'use_of_english'
                ? currentQuestion.subSkill === 'vocabulary'
                  ? 'Use of Language · Từ vựng'
                  : 'Use of Language · Ngữ pháp'
                : currentQuestion.skill === 'reading'
                ? 'Reading Comprehension'
                : 'Listening Comprehension'}
            </span>
            {stage === 'cross_check' && (
              <span className="px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
                Xác nhận chéo ({crossSkillExtraItems + 1}/4)
              </span>
            )}
          </div>

          {/* Audio Player for Listening */}
          {currentQuestion.audioScript && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#13294B] flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-[#0E7C4B]" />
                  <span>Đoạn ghi âm Listening</span>
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Còn {Math.max(0, 2 - audio.playsUsed)}/2 lượt nghe
                </p>
              </div>
              <button
                type="button"
                onClick={audio.play}
                disabled={audio.playsUsed >= 2 && !audio.isPlaying}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] disabled:opacity-40 transition-colors"
              >
                {audio.isLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang tải...</span>
                  </>
                ) : audio.isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Dừng</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Nghe Audio</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Reading / Context Passage */}
          {currentQuestion.contextText && (
            <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {currentQuestion.contextText}
            </div>
          )}

          {/* Prompt */}
          <h2 className="text-lg font-semibold text-slate-900 leading-snug">
            {currentQuestion.prompt}
          </h2>

          {/* Image Choice Options */}
          {currentQuestion.imageOptions && currentQuestion.imageOptions.length > 0 && (
            <div className="grid grid-cols-2 gap-3.5">
              {currentQuestion.imageOptions.map((img) => {
                const selected = draftAnswer === img.id;
                return (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setDraftAnswer(img.id)}
                    className={`rounded-xl border overflow-hidden text-left transition-all ${
                      selected
                        ? 'border-[#0E7C4B] ring-2 ring-[#0E7C4B]/30 bg-[#ECFDF5]'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                      <img
                        src={img.imageUrl}
                        alt={img.alt}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-2.5 text-xs font-semibold text-slate-900 flex items-center justify-between">
                      <span>{img.label}</span>
                      {selected && <span className="text-[#0E7C4B] font-bold">Đã chọn</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* MCQ / Cloze Options */}
          {currentQuestion.options && currentQuestion.options.length > 0 && (
            <div className="space-y-2.5">
              {currentQuestion.options.map((opt, idx) => {
                const selected = draftAnswer === opt;
                const letter = String.fromCharCode(65 + idx);
                return (
                  <button
                    key={`${currentQuestion.id}-${idx}`}
                    type="button"
                    onClick={() => setDraftAnswer(opt)}
                    className={`w-full text-left px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3 transition-all ${
                      selected
                        ? 'border-[#0E7C4B] bg-[#ECFDF5] text-[#13294B] font-semibold ring-1 ring-[#0E7C4B]'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <span className="flex items-start gap-3">
                      <span
                        className={`font-mono-tabular text-xs font-bold px-2 py-0.5 rounded ${
                          selected ? 'bg-[#0E7C4B] text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {letter}
                      </span>
                      <span>{opt}</span>
                    </span>
                    {selected && (
                      <span className="text-xs font-semibold text-[#0E7C4B] shrink-0">Đã chọn</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Fill-in-the-blank input */}
          {currentQuestion.type === 'fill_blank' && (
            <input
              type="text"
              value={draftAnswer}
              onChange={(e) => setDraftAnswer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draftAnswer.trim()) handleSubmitAnswer();
              }}
              placeholder="Nhập câu trả lời của bạn..."
              className="w-full px-4 py-3 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
            />
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              disabled={!draftAnswer.trim()}
              onClick={handleSubmitAnswer}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] disabled:opacity-40 transition-colors"
            >
              Câu tiếp theo
            </button>
          </div>
        </section>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Đang tải câu hỏi...
        </div>
      )}
    </main>
  );
}
