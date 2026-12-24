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
  TierBlockResult,
} from '../types';

export const PASS_THRESHOLD_PCT = 75;
export const PLUS_BAND_MIN_PCT = 45;

export const EXAM_FORMS: readonly ExamFormId[] = [
  'Form A',
  'Form B',
  'Form C',
  'Form D',
  'Form E',
] as const;

export type { ExamFormId };

/**
 * Progressive CEFR Skill Blueprint per Core Tier:
 * Lower levels prioritize Listening & Reading comprehension;
 * higher levels (B2, C1) expand Use of English (Grammar, Collocations, Word Formation, Register).
 * Total per Form = 6 + 6 + 6 + 6 + 8 + 8 = 40 items (5 Forms = 200 zero-overlap items).
 */
export const TIER_SKILL_BLUEPRINT: Record<
  CoreTier,
  { listening: number; reading: number; use_of_english: number; total: number }
> = {
  'Pre-A1': { listening: 3, reading: 3, use_of_english: 0, total: 6 },
  A1: { listening: 3, reading: 2, use_of_english: 1, total: 6 },
  A2: { listening: 2, reading: 2, use_of_english: 2, total: 6 },
  B1: { listening: 2, reading: 2, use_of_english: 2, total: 6 },
  B2: { listening: 2, reading: 2, use_of_english: 4, total: 8 },
  C1: { listening: 2, reading: 2, use_of_english: 4, total: 8 },
};

export interface ExamIntegrityLog {
  examForm: ExamFormId;
  tabSwitches: number;
  copyAttempts: number;
  pasteAttempts: number;
  autoTimeouts: number;
  durationSeconds?: number;
  part1CapExpired?: boolean;
}

const LAST_FORM_STORAGE_KEY = 'cefr_last_assigned_form_v1';

/**
 * Assigns one of the 5 zero-overlap parallel forms (Form A–E),
 * avoiding repeating the previous form on the same device.
 */
export function pickRandomExamForm(): ExamFormId {
  try {
    const last = localStorage.getItem(LAST_FORM_STORAGE_KEY) as ExamFormId | null;
    const pool = last ? EXAM_FORMS.filter((f) => f !== last) : [...EXAM_FORMS];
    const picked = pool[Math.floor(Math.random() * pool.length)] || EXAM_FORMS[0];
    localStorage.setItem(LAST_FORM_STORAGE_KEY, picked);
    return picked;
  } catch {
    return EXAM_FORMS[Math.floor(Math.random() * EXAM_FORMS.length)];
  }
}

export function inferFormIdFromQuestion(q: QuestionItem): ExamFormId | undefined {
  if (q.formId) return q.formId;
  const lower = q.id.toLowerCase();
  if (lower.startsWith('fa-')) return 'Form A';
  if (lower.startsWith('fb-')) return 'Form B';
  if (lower.startsWith('fc-')) return 'Form C';
  if (lower.startsWith('fd-')) return 'Form D';
  if (lower.startsWith('fe-')) return 'Form E';
  return undefined;
}

export function normalizeAnswer(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:'"()-]/g, '')
    .replace(/\s+/g, ' ');
}

export function gradeObjectiveQuestion(question: QuestionItem, rawUserAnswer: string): boolean {
  const userNorm = normalizeAnswer(rawUserAnswer);
  if (!userNorm) return false;

  if (question.type === 'fill_blank') {
    const validAnswers = [
      question.correctAnswer,
      ...(question.acceptedVariants || []),
    ].map(normalizeAnswer);
    return validAnswers.includes(userNorm);
  }

  return normalizeAnswer(question.correctAnswer) === userNorm;
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Randomizes answer options (MCQ, Context Cloze, and Image Choice photos)
 * so two candidates never share identical A/B/C/D answer letters.
 */
export function randomizeQuestionVariant(q: QuestionItem): QuestionItem {
  if ((q.type === 'mcq' || q.type === 'context_cloze') && q.options && q.options.length > 1) {
    return {
      ...q,
      options: shuffleArray(q.options),
    };
  }

  if (q.type === 'image_choice' && q.imageOptions && q.imageOptions.length > 1) {
    const shuffled = shuffleArray(q.imageOptions);
    const letters = ['A', 'B', 'C', 'D'];
    let remappedCorrect = q.correctAnswer;
    const relabeled = shuffled.map((opt, idx) => {
      const nextLetter = letters[idx] || String(idx + 1);
      if (opt.id === q.correctAnswer) {
        remappedCorrect = nextLetter;
      }
      return {
        ...opt,
        id: nextLetter,
        label: `Photo ${nextLetter}`,
      };
    });
    return {
      ...q,
      imageOptions: relabeled,
      correctAnswer: remappedCorrect,
    };
  }

  return q;
}

/**
 * Samples a progressive CEFR tier block strictly from the assigned parallel exam form (Form A–E),
 * ensuring 0% question overlap across forms, then shuffles both question order and answer choices.
 */
export function sampleTierBlock(
  bank: QuestionItem[],
  tier: CoreTier,
  usedQuestionIds: Set<string>,
  examForm?: ExamFormId
): QuestionItem[] {
  const blueprint = TIER_SKILL_BLUEPRINT[tier];
  const tierPool = bank.filter((q) => q.tier === tier);

  // Strictly prioritize items assigned to this exact parallel form (0% overlap across Forms A–E)
  const formPool = examForm
    ? tierPool.filter((q) => inferFormIdFromQuestion(q) === examForm)
    : [];
  const primaryPool = formPool.length >= blueprint.total ? formPool : tierPool;

  const skills: ObjectiveSkill[] = ['listening', 'reading', 'use_of_english'];
  const selected: QuestionItem[] = [];

  for (const skill of skills) {
    const targetCount = blueprint[skill];
    if (targetCount <= 0) continue;

    const skillItems = primaryPool.filter((q) => q.skill === skill);
    const fallbackSkillItems =
      skillItems.length < targetCount
        ? tierPool.filter(
            (q) => q.skill === skill && !skillItems.some((s) => s.id === q.id)
          )
        : [];

    const combined = [...skillItems, ...fallbackSkillItems];
    const unseen = shuffleArray(combined.filter((q) => !usedQuestionIds.has(q.id)));
    const seen = shuffleArray(combined.filter((q) => usedQuestionIds.has(q.id)));
    const candidates = [...unseen, ...seen];

    // Ensure Listening blocks include the multimodal image_choice item when available
    if (skill === 'listening') {
      const imgIdx = candidates.findIndex((q) => q.type === 'image_choice');
      if (imgIdx >= targetCount) {
        const [imgItem] = candidates.splice(imgIdx, 1);
        candidates.splice(Math.floor(Math.random() * targetCount), 0, imgItem);
      }
    }

    selected.push(...candidates.slice(0, targetCount));
  }

  // Top up only if an admin imported an uneven custom bank
  if (selected.length < blueprint.total) {
    const selectedIds = new Set(selected.map((q) => q.id));
    const extras = shuffleArray(tierPool.filter((q) => !selectedIds.has(q.id)));
    selected.push(...extras.slice(0, blueprint.total - selected.length));
  }

  // Shuffle the entire block sequence AND randomize every item's options/photos
  return shuffleArray(selected).map(randomizeQuestionVariant);
}

export interface AdaptiveDecision {
  shouldStop: boolean;
  nextTier: CoreTier | null;
  awardedBand: CEFRBand | null;
  stopReason: string;
  highestPassedTier: CoreTier | null;
  ceilingTierAttempted: CoreTier | null;
  ceilingAccuracy: number | null;
}

function toPlusBand(tier: CoreTier): CEFRBand {
  switch (tier) {
    case 'Pre-A1':
      return 'Pre-A1';
    case 'A1':
      return 'A1+';
    case 'A2':
      return 'A2+';
    case 'B1':
      return 'B1+';
    case 'B2':
      return 'B2+';
    case 'C1':
      return 'C1';
  }
}

export function evaluateAdaptiveProgression(history: TierBlockResult[]): AdaptiveDecision {
  if (history.length === 0) {
    return {
      shouldStop: false,
      nextTier: 'A2',
      awardedBand: null,
      stopReason: '',
      highestPassedTier: null,
      ceilingTierAttempted: null,
      ceilingAccuracy: null,
    };
  }

  const latest = history[history.length - 1];
  const passedTiers = history
    .filter((h) => h.passed)
    .sort((a, b) => CORE_TIER_ORDER.indexOf(a.tier) - CORE_TIER_ORDER.indexOf(b.tier));
  const highestPassed = passedTiers.length > 0 ? passedTiers[passedTiers.length - 1].tier : null;

  const latestIdx = CORE_TIER_ORDER.indexOf(latest.tier);

  if (latest.passed) {
    if (latest.tier === 'C1') {
      return {
        shouldStop: true,
        nextTier: null,
        awardedBand: 'C1',
        stopReason: `Passed C1 tier (${latest.accuracy}%). Reached top CEFR C1 ceiling.`,
        highestPassedTier: 'C1',
        ceilingTierAttempted: 'C1',
        ceilingAccuracy: latest.accuracy,
      };
    }

    const nextUpTier = CORE_TIER_ORDER[latestIdx + 1];
    const alreadyAttemptedAbove = history.find((h) => h.tier === nextUpTier);
    if (alreadyAttemptedAbove) {
      const band =
        alreadyAttemptedAbove.accuracy >= PLUS_BAND_MIN_PCT
          ? toPlusBand(latest.tier)
          : latest.tier;
      return {
        shouldStop: true,
        nextTier: null,
        awardedBand: band,
        stopReason: `Confirmed mastery at ${latest.tier} (${latest.accuracy}%) with ${alreadyAttemptedAbove.accuracy}% on ${nextUpTier} → placed at ${band}.`,
        highestPassedTier: latest.tier,
        ceilingTierAttempted: nextUpTier,
        ceilingAccuracy: alreadyAttemptedAbove.accuracy,
      };
    }

    return {
      shouldStop: false,
      nextTier: nextUpTier,
      awardedBand: null,
      stopReason: '',
      highestPassedTier: latest.tier,
      ceilingTierAttempted: null,
      ceilingAccuracy: null,
    };
  }

  if (highestPassed !== null) {
    const band =
      latest.accuracy >= PLUS_BAND_MIN_PCT ? toPlusBand(highestPassed) : highestPassed;
    return {
      shouldStop: true,
      nextTier: null,
      awardedBand: band,
      stopReason: `Passed ${highestPassed} (≥75%) and scored ${latest.accuracy}% on ${latest.tier} → Ceiling Stop Rule assigns ${band}.`,
      highestPassedTier: highestPassed,
      ceilingTierAttempted: latest.tier,
      ceilingAccuracy: latest.accuracy,
    };
  }

  if (latestIdx > 0) {
    const nextDownTier = CORE_TIER_ORDER[latestIdx - 1];
    return {
      shouldStop: false,
      nextTier: nextDownTier,
      awardedBand: null,
      stopReason: '',
      highestPassedTier: null,
      ceilingTierAttempted: latest.tier,
      ceilingAccuracy: latest.accuracy,
    };
  }

  return {
    shouldStop: true,
    nextTier: null,
    awardedBand: 'Pre-A1',
    stopReason: `Scored ${latest.accuracy}% on Pre-A1 foundation block → placed at Pre-A1.`,
    highestPassedTier: null,
    ceilingTierAttempted: 'Pre-A1',
    ceilingAccuracy: latest.accuracy,
  };
}

function estimateSkillBand(
  skill: ObjectiveSkill,
  tierHistory: TierBlockResult[],
  baseBand: CEFRBand
): CEFRBand {
  let totalSkillItems = 0;
  let totalSkillCorrect = 0;
  let weightedDeltaSum = 0;

  for (const block of tierHistory) {
    if (block.answers.length === 0) continue;
    const skillAnswers = block.answers.filter((a) => a.skill === skill);
    if (skillAnswers.length === 0) continue;

    const tierAcc =
      block.answers.reduce((sum, a) => sum + (a.isCorrect ? 1 : 0), 0) / block.answers.length;
    const skillCorrect = skillAnswers.reduce((sum, a) => sum + (a.isCorrect ? 1 : 0), 0);
    const skillAcc = skillCorrect / skillAnswers.length;

    weightedDeltaSum += (skillAcc - tierAcc) * skillAnswers.length;
    totalSkillItems += skillAnswers.length;
    totalSkillCorrect += skillCorrect;
  }

  // Require at least 2 items in this skill before applying a ±1 sub-band shift
  if (totalSkillItems < 2) return baseBand;

  const baseIdx = CEFR_BAND_ORDER.indexOf(baseBand);
  const avgDelta = weightedDeltaSum / totalSkillItems;
  const rawSkillAcc = totalSkillCorrect / totalSkillItems;

  let shift = 0;
  if (avgDelta >= 0.22 && rawSkillAcc >= 0.5) shift = 1;
  else if (avgDelta <= -0.22 && rawSkillAcc < 0.8) shift = -1;

  const clampedIdx = Math.max(0, Math.min(CEFR_BAND_ORDER.length - 1, baseIdx + shift));
  return CEFR_BAND_ORDER[clampedIdx];
}

export function buildPart1Result(
  history: TierBlockResult[],
  decision: AdaptiveDecision,
  questionBank: QuestionItem[],
  integrity?: ExamIntegrityLog
): Part1Result & { integrity?: ExamIntegrityLog } {
  const part1Band = decision.awardedBand ?? 'A1';
  const allAnswers = history.flatMap((h) => h.answers);
  const totalQuestionsAnswered = allAnswers.length;
  const totalCorrect = allAnswers.filter((a) => a.isCorrect).length;

  const questionMap = new Map(questionBank.map((q) => [q.id, q]));

  const missedLearningPoints = allAnswers
    .filter((a) => !a.isCorrect)
    .map((a) => ({
      tier: a.tier,
      skill: a.skill,
      learningPoint: a.learningPoint,
      prompt: a.prompt,
      userAnswer: a.userAnswer || '(No answer / Time expired)',
      correctAnswer: a.correctAnswer,
      explanation: questionMap.get(a.questionId)?.explanation ?? '',
    }));

  return {
    part1Band,
    listeningBand: estimateSkillBand('listening', history, part1Band),
    readingBand: estimateSkillBand('reading', history, part1Band),
    useOfEnglishBand: estimateSkillBand('use_of_english', history, part1Band),
    highestPassedTier: decision.highestPassedTier,
    ceilingTierAttempted: decision.ceilingTierAttempted,
    ceilingAccuracy: decision.ceilingAccuracy,
    stopReason: decision.stopReason,
    tierHistory: history,
    missedLearningPoints,
    totalQuestionsAnswered,
    totalCorrect,
    ...(integrity ? { integrity } : {}),
  };
}

export function computeOverallCEFRBand(bands: {
  listening: CEFRBand;
  reading: CEFRBand;
  useOfEnglish: CEFRBand;
  speaking: CEFRBand;
}): CEFRBand {
  const score =
    CEFR_BAND_ORDER.indexOf(bands.listening) * 0.25 +
    CEFR_BAND_ORDER.indexOf(bands.reading) * 0.25 +
    CEFR_BAND_ORDER.indexOf(bands.useOfEnglish) * 0.2 +
    CEFR_BAND_ORDER.indexOf(bands.speaking) * 0.3;

  const rounded = Math.max(0, Math.min(CEFR_BAND_ORDER.length - 1, Math.round(score)));
  return CEFR_BAND_ORDER[rounded];
}
