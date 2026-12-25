export type CEFRBand =
  | 'Pre-A1'
  | 'A1'
  | 'A1+'
  | 'A2'
  | 'A2+'
  | 'B1'
  | 'B1+'
  | 'B2'
  | 'B2+'
  | 'C1';

export type CoreTier = 'Pre-A1' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1';

export type ObjectiveSkill = 'listening' | 'reading' | 'use_of_english';

export type QuestionType = 'mcq' | 'image_choice' | 'fill_blank' | 'context_cloze';

export type GeminiVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type ExamFormId = 'Form A' | 'Form B' | 'Form C' | 'Form D' | 'Form E';

export type TestMode = 'standard' | 'comprehensive';

export interface ImageChoiceOption {
  id: string;
  label: string;
  imageUrl: string;
  alt: string;
}

export interface QuestionItem {
  id: string;
  formId?: ExamFormId;
  tier: CoreTier;
  skill: ObjectiveSkill;
  subSkill?: 'grammar' | 'vocabulary';
  passageGroupId?: string;
  type: QuestionType;
  prompt: string;
  contextText?: string;
  audioScript?: string;
  audioVoice?: GeminiVoiceName;
  audioStyle?: string;
  options?: string[];
  imageOptions?: ImageChoiceOption[];
  correctAnswer: string;
  acceptedVariants?: string[];
  learningPoint: string;
  explanation: string;
}

export interface ObjectiveAnswerRecord {
  questionId: string;
  tier: CoreTier;
  skill: ObjectiveSkill;
  subSkill?: 'grammar' | 'vocabulary';
  type: QuestionType;
  prompt: string;
  learningPoint: string;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
}

export interface TierBlockResult {
  tier: CoreTier;
  total: number;
  correct: number;
  accuracy: number; // 0-100
  passed: boolean;
  answers: ObjectiveAnswerRecord[];
}

export interface TripleCheckSummary {
  floorConfirmed: boolean;
  ceilingConfirmed: boolean;
  crossSkillValidated: boolean;
  crossSkillExtraItems: number;
  crossSkillNoteVi?: string;
  grammarAccuracyPct?: number;
  vocabularyAccuracyPct?: number;
}

export interface Part1Result {
  part1Band: CEFRBand;
  listeningBand: CEFRBand;
  readingBand: CEFRBand;
  useOfEnglishBand: CEFRBand;
  highestPassedTier: CoreTier | null;
  ceilingTierAttempted: CoreTier | null;
  ceilingAccuracy: number | null;
  stopReason: string;
  tierHistory: TierBlockResult[];
  missedLearningPoints: {
    tier: CoreTier;
    skill: ObjectiveSkill;
    learningPoint: string;
    prompt: string;
    userAnswer: string;
    correctAnswer: string;
    explanation: string;
  }[];
  totalQuestionsAnswered: number;
  totalCorrect: number;
  testMode?: TestMode;
  tripleCheck?: TripleCheckSummary;
  integrity?: {
    examForm: string;
    tabSwitches: number;
    copyAttempts: number;
    pasteAttempts: number;
    autoTimeouts: number;
    durationSeconds?: number;
    part1CapExpired?: boolean;
  };
}

export type SpeakingPartNumber = 1 | 2 | 3 | 4;

export interface SpeakingPhotoOption {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
  alt: string;
}

export interface SpeakingTaskItem {
  id: string;
  assetId: string;
  part: SpeakingPartNumber;
  partLabel: string;
  itemNumber: number;
  diagnosticLevel: string;
  assessed: boolean;
  prompt: string;
  instructions?: string[];
  audioScript?: string;
  audioVoice?: GeminiVoiceName;
  audioStyle?: string;
  audioSpeakerLabel?: string;
  prepSeconds: number;
  responseSeconds: number;
  expectedEvidence: string;
  assessorFocus: string;
  photoOptions?: SpeakingPhotoOption[];
  requirePhotoSelectionCount?: number;
  showSelectedPhotosContext?: boolean;
  isDynamicFollowUp?: boolean;
}

export interface SpeakingItemEvaluation {
  taskId: string;
  verbatimTranscript: string;
  estimatedBand: CEFRBand;
  score: number; // 1-10
  pronunciationFluencyNoteVi: string;
  feedbackVi: string;
}

export interface SpeakingResponseRecord {
  taskId: string;
  assetId: string;
  part: SpeakingPartNumber;
  partLabel: string;
  diagnosticLevel: string;
  assessed: boolean;
  prompt: string;
  assessorFocus: string;
  transcript: string;
  aiTranscript?: string;
  durationSeconds: number;
  hasAudio?: boolean;
  audioMimeType?: string;
  selectedPhotoIds?: string[];
  selectedPhotoTitles?: string[];
  aiEvaluation?: SpeakingItemEvaluation;
}

export interface SpeakingAudioSample {
  taskId: string;
  partLabel: string;
  mimeType: string;
  base64: string;
}

export interface SpeakingRubricScores {
  fluencyCoherence: number; // 1-10
  lexicalResource: number; // 1-10
  grammaticalRangeAccuracy: number; // 1-10
  taskAchievementPronunciation: number; // 1-10
}

export interface SpeakingUpgradeItem {
  original: string;
  upgraded: string;
  targetBand: string;
  reasonVi: string;
}

export interface DiagnosticReport {
  overallSummaryVi: string;
  recommendedCourseTrack?: string;
  recommendedPlacementVi?: string;
  listeningAnalysisVi: string;
  readingAnalysisVi: string;
  useOfEnglishAnalysisVi: string;
  speakingAnalysisVi: string;
  learningPointsGapVi: string;
  speakingUpgrades: SpeakingUpgradeItem[];
  nextStudyFocusVi: string;
}

export interface SpeakingEvaluationResult {
  speakingBand: CEFRBand;
  rubric: SpeakingRubricScores;
  rubricNotesVi: {
    fluencyCoherence: string;
    lexicalResource: string;
    grammaticalRangeAccuracy: string;
    taskAchievementPronunciation: string;
  };
  itemEvaluations?: SpeakingItemEvaluation[];
  diagnosticReport: DiagnosticReport;
  evaluatedBy: 'gemini' | 'demo';
  usedAudioGrading?: boolean;
}

export interface TestSubmission {
  id: string;
  ownerId: string;
  learnerName: string;
  learnerEmail: string;
  organization: string;
  overallBand: CEFRBand;
  listeningBand: CEFRBand;
  readingBand: CEFRBand;
  useOfEnglishBand: CEFRBand;
  speakingBand: CEFRBand;
  part1Summary: Part1Result;
  speakingSummary: {
    anchorBand: CEFRBand;
    responses: SpeakingResponseRecord[];
    rubric: SpeakingRubricScores;
    rubricNotesVi: SpeakingEvaluationResult['rubricNotesVi'];
    evaluatedBy: 'gemini' | 'demo';
    usedAudioGrading?: boolean;
  };
  diagnosticReport: DiagnosticReport;
  webhookStatus: 'not_configured' | 'synced' | 'failed';
  webhookMessage?: string;
  testMode?: TestMode;
  testScope?: TestScope;
  status: 'completed';
  createdAtIso: string;
}

export type CandidateExamFormChoice = ExamFormId | 'AUTO';
export type TestScope = 'full' | 'part1_only' | 'part2_only';

export interface CandidateInvite {
  id: string;
  email: string;
  fullName: string;
  organization: string;
  pin: string; // 6-digit random numeric PIN
  examForm: CandidateExamFormChoice;
  testMode?: TestMode; // 'standard' (25-35m) or 'comprehensive' (50-60m, 85-100 items)
  testScope?: TestScope; // 'full' (Part 1 + 2), 'part1_only' (L/R/UoL), 'part2_only' (Speaking)
  status: 'pending' | 'sent' | 'completed';
  createdAtIso: string;
  sentAtIso?: string;
  completedAtIso?: string;
  submissionId?: string;
  ccEmails?: string[];
  note?: string;
}

export interface PlatformSettings {
  webhookUrl: string;
  autoDispatchWebhook: boolean;
  publicTestUrl?: string;
  defaultCcEmails?: string;
  requirePinForLearners?: boolean;
  updatedAtIso?: string;
}

export const CEFR_BAND_ORDER: CEFRBand[] = [
  'Pre-A1',
  'A1',
  'A1+',
  'A2',
  'A2+',
  'B1',
  'B1+',
  'B2',
  'B2+',
  'C1',
];

export const CORE_TIER_ORDER: CoreTier[] = ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1'];

export const TIER_SPEECH_RATE: Record<CoreTier, number> = {
  'Pre-A1': 0.86,
  A1: 0.9,
  A2: 0.96,
  B1: 1.0,
  B2: 1.04,
  C1: 1.08,
};
