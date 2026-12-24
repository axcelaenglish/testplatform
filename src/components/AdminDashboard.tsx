import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  FileJson,
  FlaskConical,
  KeyRound,
  Loader2,
  Lock,
  Mic,
  Play,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Square,
  Trash2,
  Upload,
  Users,
  Volume2,
} from 'lucide-react';
import { DEFAULT_QUESTION_BANK } from '../data/questionBank';
import {
  WELLBEING_PHOTO_OPTIONS_SET_A,
  WORKSTYLE_PHOTO_OPTIONS_SET_B,
} from '../data/speakingTasks';
import {
  EXAM_FORMS,
  inferFormIdFromQuestion,
  TIER_SKILL_BLUEPRINT,
} from '../engine/adaptiveEngine';
import { dispatchWebhook } from '../services/apiService';
import { fetchSpeakingAudioForSubmission } from '../services/storageService';
import {
  CandidateInvite,
  CEFRBand,
  CEFR_BAND_ORDER,
  CORE_TIER_ORDER,
  CoreTier,
  ExamFormId,
  ObjectiveSkill,
  PlatformSettings,
  QuestionItem,
  SpeakingAudioSample,
  SpeakingPartNumber,
  TestSubmission,
} from '../types';
import { AdminCandidateAccess } from './AdminCandidateAccess';
import { SpeakingAudioClipPlayer } from './SpeakingAudioClipPlayer';

interface AdminDashboardProps {
  user: User | null;
  isCloudAdmin: boolean;
  submissions: TestSubmission[];
  invites: CandidateInvite[];
  questionBank: QuestionItem[];
  settings: PlatformSettings;
  loadingData: boolean;
  demoMode?: boolean;
  onSignIn: () => void;
  onRefreshData: () => Promise<void>;
  onDeleteSubmission: (id: string) => Promise<void>;
  onUpdateSubmissionWebhook: (
    id: string,
    status: TestSubmission['webhookStatus'],
    msg?: string
  ) => Promise<void>;
  onUpsertInvite: (invite: CandidateInvite) => Promise<void>;
  onUpsertInvitesBatch: (invites: CandidateInvite[]) => Promise<void>;
  onDeleteInvite: (id: string) => Promise<void>;
  onSaveQuestionBank: (nextBank: QuestionItem[]) => Promise<void>;
  onSaveSettings: (nextSettings: PlatformSettings) => Promise<void>;
  onTestSingleQuestion: (question: QuestionItem) => void;
  onTestTierBlock: (tier: CoreTier, examForm?: ExamFormId) => void;
  onTestSpeaking: (config: {
    anchorBand: CEFRBand;
    startPart: SpeakingPartNumber;
    photoSetChoice: 'A' | 'B';
  }) => void;
}

type AdminTab = 'candidates' | 'submissions' | 'bank' | 'sandbox' | 'webhook';

const DEFAULT_ADMIN_PIN = 'admin123';

const SKILL_DISPLAY: Record<ObjectiveSkill, string> = {
  listening: 'Listening',
  reading: 'Reading',
  use_of_english: 'Use of English',
};

const TYPE_DISPLAY: Record<QuestionItem['type'], string> = {
  mcq: 'Multiple Choice',
  image_choice: 'Audio + 4-Photo Match',
  fill_blank: 'Fill-in-the-Blank',
  context_cloze: 'Context Cloze',
};

const SPEAKING_PART_OPTIONS: Array<{
  part: SpeakingPartNumber;
  title: string;
  desc: string;
}> = [
  {
    part: 1,
    title: 'Part 1 — Interview',
    desc: 'Warm-up + calibrated routine questions with audio prompts',
  },
  {
    part: 2,
    title: 'Part 2 — Voice Message',
    desc: 'Listen to workplace voicemail & record a structured spoken reply',
  },
  {
    part: 3,
    title: 'Part 3 — Photo-Based Talk',
    desc: 'Audio brief + choose 2 of 4 real photographs (30s prep / 60s talk)',
  },
  {
    part: 4,
    title: 'Part 4 — AI Follow-up & Debate',
    desc: 'Adaptive follow-up & counter-argument referencing candidate ideas',
  },
];

const adminAudioBlobCache = new Map<string, string>();

export function AdminDashboard({
  user,
  isCloudAdmin,
  submissions,
  invites,
  questionBank,
  settings,
  loadingData,
  demoMode = false,
  onSignIn,
  onRefreshData,
  onDeleteSubmission,
  onUpdateSubmissionWebhook,
  onUpsertInvite,
  onUpsertInvitesBatch,
  onDeleteInvite,
  onSaveQuestionBank,
  onSaveSettings,
  onTestSingleQuestion,
  onTestTierBlock,
  onTestSpeaking,
}: AdminDashboardProps) {
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [activeTab, setActiveTab] = useState<AdminTab>('candidates');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [bandFilter, setBandFilter] = useState<CEFRBand | 'ALL'>('ALL');

  // Question Bank Inspector & Manager states
  const [bankFormFilter, setBankFormFilter] = useState<ExamFormId | 'ALL'>('ALL');
  const [bankTierFilter, setBankTierFilter] = useState<CoreTier | 'ALL'>('ALL');
  const [bankSkillFilter, setBankSkillFilter] = useState<ObjectiveSkill | 'ALL'>('ALL');
  const [bankSearch, setBankSearch] = useState('');
  const [expandAllDetails, setExpandAllDetails] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [bankStatusMsg, setBankStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [savingBank, setSavingBank] = useState(false);

  // Admin inline Gemini TTS audition player
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const adminAudioRef = useRef<HTMLAudioElement | null>(null);

  // Test Anywhere Sandbox states
  const [sandboxExamForm, setSandboxExamForm] = useState<ExamFormId | 'AUTO'>('AUTO');
  const [sandboxAnchorBand, setSandboxAnchorBand] = useState<CEFRBand>('B1+');
  const [sandboxStartPart, setSandboxStartPart] = useState<SpeakingPartNumber>(1);
  const [sandboxPhotoSet, setSandboxPhotoSet] = useState<'A' | 'B'>('A');

  // Webhook settings states
  const [webhookUrlInput, setWebhookUrlInput] = useState(settings.webhookUrl);
  const [autoDispatchInput, setAutoDispatchInput] = useState(settings.autoDispatchWebhook);
  const [webhookStatusMsg, setWebhookStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [resendingId, setResendingId] = useState<string | null>(null);

  // On-demand recorded Speaking audio clips for currently viewed candidate report
  const [reportAudioClips, setReportAudioClips] = useState<Record<string, SpeakingAudioSample>>({});
  const [loadingReportAudio, setLoadingReportAudio] = useState(false);

  const hasAccess = isCloudAdmin || pinUnlocked;

  const selectedSubmission = useMemo(
    () => submissions.find((s) => s.id === selectedSubmissionId) ?? null,
    [submissions, selectedSubmissionId]
  );

  useEffect(() => {
    if (!selectedSubmissionId) {
      setReportAudioClips({});
      setLoadingReportAudio(false);
      return;
    }
    let cancelled = false;
    setLoadingReportAudio(true);
    void fetchSpeakingAudioForSubmission(selectedSubmissionId)
      .then((clips) => {
        if (!cancelled) {
          setReportAudioClips(clips);
          setLoadingReportAudio(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setReportAudioClips({});
          setLoadingReportAudio(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSubmissionId]);

  const filteredSubmissions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return submissions.filter((s) => {
      if (bandFilter !== 'ALL' && s.overallBand !== bandFilter) return false;
      if (!q) return true;
      return (
        s.learnerName.toLowerCase().includes(q) ||
        s.learnerEmail.toLowerCase().includes(q) ||
        (s.organization || '').toLowerCase().includes(q) ||
        s.overallBand.toLowerCase().includes(q)
      );
    });
  }, [submissions, searchTerm, bandFilter]);

  const averageBandLabel = useMemo(() => {
    if (submissions.length === 0) return '—';
    const avgIdx =
      submissions.reduce((sum, s) => sum + CEFR_BAND_ORDER.indexOf(s.overallBand), 0) /
      submissions.length;
    return CEFR_BAND_ORDER[Math.round(avgIdx)] ?? '—';
  }, [submissions]);

  const formSummaryMatrix = useMemo(() => {
    return EXAM_FORMS.map((formId) => {
      const items = questionBank.filter((q) => inferFormIdFromQuestion(q) === formId);
      return {
        formId,
        listening: items.filter((q) => q.skill === 'listening').length,
        reading: items.filter((q) => q.skill === 'reading').length,
        use_of_english: items.filter((q) => q.skill === 'use_of_english').length,
        total: items.length,
      };
    });
  }, [questionBank]);

  const tierSkillMatrix = useMemo(() => {
    const scope =
      bankFormFilter === 'ALL'
        ? questionBank
        : questionBank.filter((q) => inferFormIdFromQuestion(q) === bankFormFilter);
    return CORE_TIER_ORDER.map((tier) => {
      const items = scope.filter((q) => q.tier === tier);
      return {
        tier,
        listening: items.filter((q) => q.skill === 'listening').length,
        reading: items.filter((q) => q.skill === 'reading').length,
        use_of_english: items.filter((q) => q.skill === 'use_of_english').length,
        total: items.length,
        blueprint: TIER_SKILL_BLUEPRINT[tier],
      };
    });
  }, [questionBank, bankFormFilter]);

  const filteredBank = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return questionBank.filter((item) => {
      if (bankFormFilter !== 'ALL' && inferFormIdFromQuestion(item) !== bankFormFilter) return false;
      if (bankTierFilter !== 'ALL' && item.tier !== bankTierFilter) return false;
      if (bankSkillFilter !== 'ALL' && item.skill !== bankSkillFilter) return false;
      if (!q) return true;
      return (
        item.prompt.toLowerCase().includes(q) ||
        item.learningPoint.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.audioScript || '').toLowerCase().includes(q) ||
        (item.contextText || '').toLowerCase().includes(q)
      );
    });
  }, [questionBank, bankFormFilter, bankTierFilter, bankSkillFilter, bankSearch]);

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === DEFAULT_ADMIN_PIN) {
      setPinUnlocked(true);
      setPinError('');
    } else {
      setPinError('Incorrect Admin PIN. Default PIN is admin123.');
    }
  };

  // ==================== ADMIN NATURAL AUDIO AUDITION ====================

  const stopAdminAudio = () => {
    if (adminAudioRef.current) {
      adminAudioRef.current.pause();
      adminAudioRef.current.currentTime = 0;
      adminAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingAudioId(null);
    setLoadingAudioId(null);
  };

  const handlePlayQuestionAudio = async (item: QuestionItem) => {
    if (!item.audioScript) return;
    setAudioError(null);

    if (playingAudioId === item.id || loadingAudioId === item.id) {
      stopAdminAudio();
      return;
    }

    stopAdminAudio();

    if (demoMode) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(item.audioScript);
        utter.lang = 'en-GB';
        utter.onend = () => setPlayingAudioId(null);
        utter.onerror = () => setPlayingAudioId(null);
        setPlayingAudioId(item.id);
        window.speechSynthesis.speak(utter);
      }
      return;
    }

    const voice = item.audioVoice || 'Kore';
    const style = item.audioStyle || 'Speak naturally and clearly at a steady pace.';
    const cacheKey = `${voice}|${style}|${item.audioScript}`;

    setLoadingAudioId(item.id);
    try {
      let url = adminAudioBlobCache.get(cacheKey);
      if (!url) {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: item.audioScript, voice, style }),
        });
        if (!res.ok) {
          throw new Error(`TTS returned HTTP ${res.status}`);
        }
        const blob = await res.blob();
        url = URL.createObjectURL(blob);
        adminAudioBlobCache.set(cacheKey, url);
      }

      const audio = new Audio(url);
      adminAudioRef.current = audio;
      audio.onended = () => {
        setPlayingAudioId(null);
        adminAudioRef.current = null;
      };
      audio.onerror = () => {
        setPlayingAudioId(null);
        setAudioError('Audio playback failed.');
        adminAudioRef.current = null;
      };
      setLoadingAudioId(null);
      setPlayingAudioId(item.id);
      await audio.play();
    } catch (err) {
      setLoadingAudioId(null);
      setPlayingAudioId(null);
      setAudioError(err instanceof Error ? err.message : 'Unable to generate Gemini audio.');
    }
  };

  const isQuestionExpanded = (id: string) =>
    expandedIds[id] !== undefined ? expandedIds[id] : expandAllDetails;

  const toggleQuestionExpanded = (id: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [id]: !(prev[id] !== undefined ? prev[id] : expandAllDetails),
    }));
  };

  // ==================== QUESTION BANK ACTIONS ====================

  const downloadJsonFile = (filename: string, data: unknown) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadTemplate = () => {
    const template: QuestionItem[] = [
      {
        id: 'custom-b1-l-101',
        tier: 'B1',
        skill: 'listening',
        type: 'mcq',
        prompt: 'Listen to the team update. What is the main reason for rescheduling?',
        audioScript:
          'Hi everyone, we need to move Friday’s sprint review to Monday at 10 AM because our lead QA engineer is attending a client audit.',
        options: [
          'The conference room is unavailable.',
          'The lead QA engineer is at a client audit.',
          'The project deadline was canceled.',
          'Half the team is on holiday.',
        ],
        correctAnswer: 'The lead QA engineer is at a client audit.',
        learningPoint: 'B1 Listening: Identifying reasons for workplace schedule changes',
        explanation: 'The speaker states the lead QA engineer is attending a client audit.',
      },
      {
        id: 'custom-b2-u-102',
        tier: 'B2',
        skill: 'use_of_english',
        type: 'fill_blank',
        prompt: 'Type ONE word: "Had we ___ the vendor earlier, we would have avoided the delay."',
        correctAnswer: 'contacted',
        acceptedVariants: ['contacted', 'notified', 'informed'],
        learningPoint: 'B2 Grammar: Inverted third conditional ("Had + subject + past participle")',
        explanation: 'Third conditional inversion requires a past participle such as "contacted".',
      },
    ];
    downloadJsonFile('cefr_question_bank_template.json', template);
  };

  const handleImportJson = async () => {
    setBankStatusMsg(null);
    if (!importJsonText.trim()) {
      setBankStatusMsg({
        type: 'error',
        text: 'Please paste a JSON array or upload a .json file first.',
      });
      return;
    }

    try {
      const parsed = JSON.parse(importJsonText);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error('JSON must be a non-empty array of question objects.');
      }

      const validTiers = new Set<CoreTier>(CORE_TIER_ORDER);
      const validSkills = new Set<ObjectiveSkill>(['listening', 'reading', 'use_of_english']);
      const validTypes = new Set(['mcq', 'image_choice', 'fill_blank', 'context_cloze']);

      const validated: QuestionItem[] = parsed.map((raw, idx) => {
        if (!raw || typeof raw !== 'object') {
          throw new Error(`Item #${idx + 1} is not an object.`);
        }
        const item = raw as Partial<QuestionItem>;
        if (!item.tier || !validTiers.has(item.tier)) {
          throw new Error(`Item #${idx + 1}: invalid tier "${String(item.tier)}".`);
        }
        if (!item.skill || !validSkills.has(item.skill)) {
          throw new Error(`Item #${idx + 1}: invalid skill "${String(item.skill)}".`);
        }
        if (!item.type || !validTypes.has(item.type)) {
          throw new Error(`Item #${idx + 1}: invalid type "${String(item.type)}".`);
        }
        if (!item.prompt || !item.correctAnswer || !item.learningPoint) {
          throw new Error(
            `Item #${idx + 1}: missing required fields (prompt, correctAnswer, learningPoint).`
          );
        }
        return {
          id:
            (item.id && String(item.id).replace(/[^a-zA-Z0-9_-]/g, '_')) ||
            `imp-${item.tier.toLowerCase()}-${Date.now()}-${idx}`,
          tier: item.tier,
          skill: item.skill,
          type: item.type,
          prompt: String(item.prompt),
          contextText: item.contextText ? String(item.contextText) : undefined,
          audioScript: item.audioScript ? String(item.audioScript) : undefined,
          options: Array.isArray(item.options) ? item.options.map(String) : undefined,
          imageOptions: Array.isArray(item.imageOptions) ? item.imageOptions : undefined,
          correctAnswer: String(item.correctAnswer),
          acceptedVariants: Array.isArray(item.acceptedVariants)
            ? item.acceptedVariants.map(String)
            : undefined,
          learningPoint: String(item.learningPoint),
          explanation: item.explanation ? String(item.explanation) : 'Validated CEFR diagnostic item.',
        };
      });

      const nextBank =
        importMode === 'replace'
          ? validated
          : [
              ...questionBank.filter((q) => !validated.some((v) => v.id === q.id)),
              ...validated,
            ];

      setSavingBank(true);
      await onSaveQuestionBank(nextBank);
      setImportJsonText('');
      setBankStatusMsg({
        type: 'success',
        text: `Imported ${validated.length} questions successfully. Active bank now has ${nextBank.length} items.`,
      });
    } catch (err) {
      setBankStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Invalid JSON payload.',
      });
    } finally {
      setSavingBank(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportJsonText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleDeleteQuestion = async (id: string) => {
    const next = questionBank.filter((q) => q.id !== id);
    if (next.length === 0) return;
    setSavingBank(true);
    try {
      await onSaveQuestionBank(next);
    } finally {
      setSavingBank(false);
    }
  };

  const handleResetBank = async () => {
    setSavingBank(true);
    try {
      await onSaveQuestionBank(DEFAULT_QUESTION_BANK);
      setBankStatusMsg({
        type: 'success',
        text: `Question bank reset to ${DEFAULT_QUESTION_BANK.length} calibrated CEFR items.`,
      });
    } finally {
      setSavingBank(false);
    }
  };

  // ==================== WEBHOOK ACTIONS ====================

  const handleSaveWebhookSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setWebhookStatusMsg(null);
    try {
      await onSaveSettings({
        webhookUrl: webhookUrlInput.trim(),
        autoDispatchWebhook: autoDispatchInput,
        updatedAtIso: new Date().toISOString(),
      });
      setWebhookStatusMsg({
        type: 'success',
        text: 'Webhook settings saved successfully.',
      });
    } catch (err) {
      setWebhookStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save webhook settings.',
      });
    }
  };

  const handleTestWebhook = async () => {
    if (!webhookUrlInput.trim()) {
      setWebhookStatusMsg({ type: 'error', text: 'Enter a Webhook URL before testing.' });
      return;
    }
    setTestingWebhook(true);
    setWebhookStatusMsg(null);
    try {
      const samplePayload = {
        event: 'cefr_placement_test.ping',
        timestamp: new Date().toISOString(),
        learnerName: 'Test Candidate (Webhook Verification)',
        learnerEmail: 'candidate@example.com',
        overallBand: 'B1+',
        listeningBand: 'B2',
        readingBand: 'B1+',
        useOfEnglishBand: 'B1',
        speakingBand: 'B1+',
      };
      const result = await dispatchWebhook(webhookUrlInput.trim(), samplePayload);
      if (result.ok) {
        setWebhookStatusMsg({
          type: 'success',
          text: `Webhook reachable (HTTP ${result.status ?? 200}). Payload delivered successfully.`,
        });
      } else {
        setWebhookStatusMsg({
          type: 'error',
          text: result.error || `Webhook returned HTTP ${result.status}.`,
        });
      }
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleResendWebhook = async (submission: TestSubmission) => {
    if (!settings.webhookUrl) {
      setWebhookStatusMsg({
        type: 'error',
        text: 'Configure a Webhook URL in the Webhook Settings tab first.',
      });
      return;
    }
    setResendingId(submission.id);
    try {
      const res = await dispatchWebhook(settings.webhookUrl, {
        event: 'cefr_placement_test.completed',
        submission,
      });
      await onUpdateSubmissionWebhook(
        submission.id,
        res.ok ? 'synced' : 'failed',
        res.ok ? `HTTP ${res.status ?? 200}` : res.error
      );
    } finally {
      setResendingId(null);
    }
  };

  // ==================== LOCK SCREEN ====================
  if (!hasAccess) {
    return (
      <main className="max-w-md mx-auto px-6 py-16">
        <section className="bg-white border border-slate-200 rounded-xl p-8">
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-[#13294B] flex items-center justify-center mb-5">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display text-xl font-semibold text-slate-900 mb-1.5">
            Academic Admin Portal
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            Sign in with your authorized Admin Google account for cloud sync across devices, or
            enter the local Admin PIN.
          </p>

          <button
            type="button"
            onClick={onSignIn}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors mb-5"
          >
            {user ? 'Switch Google Account (Admin)' : 'Sign In with Admin Google Account'}
          </button>

          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-2.5 bg-white text-slate-400">or unlock with PIN</span>
            </div>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-3">
            <div>
              <label htmlFor="adminPin" className="block text-xs font-medium text-slate-700 mb-1.5">
                Admin PIN (default: <span className="font-mono-tabular">admin123</span>)
              </label>
              <input
                id="adminPin"
                type="password"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter PIN"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
              />
            </div>
            {pinError && <p className="text-xs text-red-700">{pinError}</p>}
            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
            >
              Unlock Dashboard
            </button>
          </form>
        </section>
      </main>
    );
  }

  // ==================== DETAILED REPORT VIEW (PRINT-READY) ====================
  if (selectedSubmission) {
    const sub = selectedSubmission;
    const integrity = sub.part1Summary.integrity;
    const totalIntegrityFlags = integrity
      ? integrity.tabSwitches + integrity.copyAttempts + integrity.pasteAttempts
      : 0;

    return (
      <main className="max-w-[1100px] mx-auto px-6 py-8">
        {/* Top Action Bar (hidden on print) */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6 no-print">
          <button
            type="button"
            onClick={() => setSelectedSubmissionId(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to All Submissions</span>
          </button>

          <div className="flex items-center gap-3">
            {settings.webhookUrl && (
              <button
                type="button"
                disabled={resendingId === sub.id}
                onClick={() => void handleResendWebhook(sub)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{resendingId === sub.id ? 'Syncing...' : 'Push to Webhook'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Export PDF Report</span>
            </button>
          </div>
        </div>

        {/* Report Document */}
        <article className="bg-white border border-slate-200 rounded-xl p-8 lg:p-10 space-y-8 print-report">
          {/* Header & Score Summary */}
          <div className="flex flex-wrap items-start justify-between gap-6 pb-6 border-b border-slate-200">
            <div>
              <p className="text-xs text-slate-500 mb-1">
                CEFR Academic Diagnostic Report · Submission {sub.id}
              </p>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                {sub.learnerName}
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                {sub.learnerEmail}
                {sub.organization ? ` · ${sub.organization}` : ''}
              </p>
              <p className="text-xs text-slate-500 mt-2 font-mono-tabular">
                Completed: {new Date(sub.createdAtIso).toLocaleString()} · Speaking Grading:{' '}
                {sub.speakingSummary.usedAudioGrading
                  ? 'Gemini Multimodal Audio + Transcript'
                  : sub.speakingSummary.evaluatedBy === 'gemini'
                  ? 'Gemini AI Transcript Engine'
                  : 'Demo Mode'}
              </p>
            </div>

            <div className="px-6 py-4 bg-slate-50 border border-slate-200 rounded-xl text-center min-w-[175px]">
              <p className="text-xs text-slate-500 mb-1">Overall CEFR Band</p>
              <p className="font-mono-tabular text-4xl font-bold text-[#13294B]">
                {sub.overallBand}
              </p>
            </div>
          </div>

          {/* 4-Skill Score Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'Listening', band: sub.listeningBand },
              { label: 'Reading', band: sub.readingBand },
              { label: 'Use of English', band: sub.useOfEnglishBand },
              { label: 'Integrated Speaking', band: sub.speakingBand },
            ].map((item) => (
              <div key={item.label} className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500 mb-1">{item.label}</p>
                <p className="font-mono-tabular text-xl font-bold text-slate-900">{item.band}</p>
              </div>
            ))}
          </div>

          {/* Exam Integrity & Proctoring Telemetry */}
          {integrity && (
            <section
              className={`p-4 rounded-lg border text-xs ${
                totalIntegrityFlags > 0
                  ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="font-semibold flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>Exam Form & Proctoring Integrity Log</span>
                </span>
                <span className="font-mono-tabular font-semibold">
                  Assigned Form: {integrity.examForm}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular">
                <div>
                  Tab Switches:{' '}
                  <strong className={integrity.tabSwitches > 0 ? 'text-amber-800' : 'text-slate-900'}>
                    {integrity.tabSwitches}
                  </strong>
                </div>
                <div>
                  Copy Blocked:{' '}
                  <strong className={integrity.copyAttempts > 0 ? 'text-amber-800' : 'text-slate-900'}>
                    {integrity.copyAttempts}
                  </strong>
                </div>
                <div>
                  Paste Blocked:{' '}
                  <strong className={integrity.pasteAttempts > 0 ? 'text-amber-800' : 'text-slate-900'}>
                    {integrity.pasteAttempts}
                  </strong>
                </div>
                <div>
                  Auto-Timeouts:{' '}
                  <strong className="text-slate-900">{integrity.autoTimeouts}</strong>
                </div>
              </div>
              {typeof integrity.durationSeconds === 'number' && integrity.durationSeconds > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-200/70 flex flex-wrap items-center gap-4 font-mono-tabular text-slate-600">
                  <span>
                    Part 1 Duration:{' '}
                    <strong className="text-slate-900">
                      {Math.floor(integrity.durationSeconds / 60)}m{' '}
                      {String(integrity.durationSeconds % 60).padStart(2, '0')}s
                    </strong>
                  </span>
                  {integrity.part1CapExpired && (
                    <span className="text-amber-800 font-semibold">
                      · 25-min section cap reached
                    </span>
                  )}
                </div>
              )}
            </section>
          )}

          {/* AI Proposed Overall Placement & Recommendation */}
          {(sub.diagnosticReport.recommendedPlacementVi ||
            sub.diagnosticReport.recommendedCourseTrack) && (
            <section className="p-5 bg-[#13294B]/5 border border-[#13294B]/20 rounded-xl space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-[#13294B]">
                  Đề xuất kết quả & xếp trình độ tổng hợp từ AI (All-Parts Placement Proposal)
                </h2>
                {sub.diagnosticReport.recommendedCourseTrack && (
                  <span className="text-xs font-semibold text-slate-900">
                    {sub.diagnosticReport.recommendedCourseTrack}
                  </span>
                )}
              </div>
              {sub.diagnosticReport.recommendedPlacementVi && (
                <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                  {sub.diagnosticReport.recommendedPlacementVi}
                </p>
              )}
            </section>
          )}

          {/* Executive Summary (Vietnamese) */}
          <section className="space-y-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              1. Đánh giá tổng quan năng lực (Overall Executive Summary)
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {sub.diagnosticReport.overallSummaryVi}
            </p>
          </section>

          {/* Part 1 Adaptive Routing Trace */}
          <section className="pt-6 border-t border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900">
                2. Lộ trình bài thi thích ứng Part 1 (Band-Gatekeeper Trace)
              </h2>
              <span className="font-mono-tabular text-xs text-slate-600">
                Correct: {sub.part1Summary.totalCorrect}/{sub.part1Summary.totalQuestionsAnswered}
              </span>
            </div>
            <p className="text-sm text-slate-600">{sub.part1Summary.stopReason}</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {sub.part1Summary.tierHistory.map((block, idx) => (
                <div
                  key={`${block.tier}-${idx}`}
                  className="p-3.5 border border-slate-200 rounded-lg bg-white"
                >
                  <p className="text-xs text-slate-500">
                    Stage {idx + 1} · Tier {block.tier}
                  </p>
                  <p className="font-mono-tabular text-lg font-semibold text-slate-900 mt-1">
                    {block.accuracy}% ({block.correct}/{block.total})
                  </p>
                  <p
                    className={`text-xs font-medium mt-1 ${
                      block.passed ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {block.passed ? 'Passed (≥75%)' : 'Ceiling Reached'}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Per-Skill Analysis (Vietnamese) */}
          <section className="pt-6 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                Listening ({sub.listeningBand})
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {sub.diagnosticReport.listeningAnalysisVi}
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                Reading ({sub.readingBand})
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {sub.diagnosticReport.readingAnalysisVi}
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                Use of English ({sub.useOfEnglishBand})
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {sub.diagnosticReport.useOfEnglishAnalysisVi}
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">
                Integrated Speaking ({sub.speakingBand})
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {sub.diagnosticReport.speakingAnalysisVi}
              </p>
            </div>
          </section>

          {/* Learning Points Gap Analysis */}
          <section className="pt-6 border-t border-slate-200 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              3. Điểm gãy năng lực (Learning Points Gap Analysis)
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {sub.diagnosticReport.learningPointsGapVi}
            </p>

            {sub.part1Summary.missedLearningPoints.length > 0 && (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-4 whitespace-nowrap">Tier / Skill</th>
                      <th className="py-2.5 px-4">Missed Learning Point</th>
                      <th className="py-2.5 px-4">Learner Answer</th>
                      <th className="py-2.5 px-4">Correct Key</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {sub.part1Summary.missedLearningPoints.map((m, idx) => (
                      <tr key={idx}>
                        <td className="py-3 px-4 font-mono-tabular font-medium text-slate-800 whitespace-nowrap align-top">
                          {m.tier} · {m.skill}
                        </td>
                        <td className="py-3 px-4 text-slate-700 align-top">
                          <p className="font-medium text-slate-900">{m.learningPoint}</p>
                          {m.explanation && <p className="text-slate-500 mt-0.5">{m.explanation}</p>}
                        </td>
                        <td className="py-3 px-4 text-red-700 align-top">{m.userAnswer}</td>
                        <td className="py-3 px-4 text-emerald-700 font-medium align-top">
                          {m.correctAnswer}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Speaking Rubric 4 Criteria */}
          <section className="pt-6 border-t border-slate-200 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              4. Bảng chấm điểm Speaking theo chuẩn CEFR (4 Criteria)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(
                [
                  {
                    key: 'fluencyCoherence',
                    label: 'Fluency & Coherence',
                    score: sub.speakingSummary.rubric.fluencyCoherence,
                    note: sub.speakingSummary.rubricNotesVi.fluencyCoherence,
                  },
                  {
                    key: 'lexicalResource',
                    label: 'Lexical Resource',
                    score: sub.speakingSummary.rubric.lexicalResource,
                    note: sub.speakingSummary.rubricNotesVi.lexicalResource,
                  },
                  {
                    key: 'grammaticalRangeAccuracy',
                    label: 'Grammatical Range & Accuracy',
                    score: sub.speakingSummary.rubric.grammaticalRangeAccuracy,
                    note: sub.speakingSummary.rubricNotesVi.grammaticalRangeAccuracy,
                  },
                  {
                    key: 'taskAchievementPronunciation',
                    label: 'Task Achievement & Pronunciation',
                    score: sub.speakingSummary.rubric.taskAchievementPronunciation,
                    note: sub.speakingSummary.rubricNotesVi.taskAchievementPronunciation,
                  },
                ] as const
              ).map((c) => (
                <div key={c.key} className="p-4 border border-slate-200 rounded-lg">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-900">{c.label}</span>
                    <span className="font-mono-tabular text-xs font-bold text-[#13294B]">
                      {c.score}/10
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mb-2.5">
                    <div
                      className="h-full bg-[#13294B]"
                      style={{ width: `${Math.min(100, c.score * 10)}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{c.note}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Speaking Upgrades */}
          {sub.diagnosticReport.speakingUpgrades.length > 0 && (
            <section className="pt-6 border-t border-slate-200 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                5. Gợi ý nâng cấp diễn đạt Speaking (B2/C1 Upgrades)
              </h2>
              <div className="space-y-3">
                {sub.diagnosticReport.speakingUpgrades.map((up, idx) => (
                  <div
                    key={idx}
                    className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                  >
                    <p className="text-xs text-slate-500">
                      Original Learner Utterance → Target {up.targetBand}
                    </p>
                    <p className="text-sm text-slate-600 italic">“{up.original}”</p>
                    <p className="text-sm font-medium text-[#13294B]">“{up.upgraded}”</p>
                    <p className="text-xs text-slate-600">{up.reasonVi}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Full Speaking Audio Playback, Verbatim Transcript & Per-Part AI Feedback */}
          <section className="pt-6 border-t border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900">
                6. Nghe lại Audio, Bản gỡ băng & Chấm điểm AI chi tiết từng phần Speaking
              </h2>
              <span className="text-xs font-mono-tabular text-slate-500">
                {Object.keys(reportAudioClips).length}/{sub.speakingSummary.responses.length} audio
                clips available
              </span>
            </div>
            <div className="space-y-4">
              {sub.speakingSummary.responses.map((resp, idx) => {
                const clip = reportAudioClips[resp.taskId];
                const itemEv = resp.aiEvaluation;
                const displayTranscript =
                  resp.aiTranscript && resp.aiTranscript !== '(No speech detected)'
                    ? resp.aiTranscript
                    : resp.transcript;
                const usedAiTranscription = Boolean(
                  resp.aiTranscript &&
                    resp.aiTranscript !== '(No speech detected)' &&
                    resp.aiTranscript !== resp.transcript
                );

                return (
                  <div
                    key={`${resp.taskId}-${idx}`}
                    className="p-5 border border-slate-200 rounded-xl space-y-3 bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-semibold text-slate-900">
                          {resp.partLabel}
                        </span>
                        <span className="ml-2 text-xs font-mono-tabular text-slate-500">
                          Target: {resp.diagnosticLevel} · {resp.durationSeconds}s
                        </span>
                      </div>
                      {itemEv && (
                        <span className="font-mono-tabular text-xs font-bold text-[#13294B] bg-[#13294B]/8 px-2.5 py-1 rounded-md">
                          AI: {itemEv.estimatedBand} · {itemEv.score}/10
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      <strong>Prompt:</strong> {resp.prompt}
                    </p>
                    {resp.selectedPhotoTitles && resp.selectedPhotoTitles.length > 0 && (
                      <p className="text-xs text-[#13294B]">
                        <strong>Chosen Photos:</strong> {resp.selectedPhotoTitles.join(' + ')}
                      </p>
                    )}

                    {/* Admin Audio Replay & Download Player */}
                    <SpeakingAudioClipPlayer
                      clip={clip}
                      loading={loadingReportAudio}
                      filePrefix={`${sub.learnerName}_${sub.id}`}
                    />

                    {/* Verbatim Spoken Text */}
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-700">
                          Văn bản bài nói (Transcript)
                        </span>
                        {usedAiTranscription && (
                          <span className="text-[#13294B] font-medium">
                            AI gỡ băng chuẩn hóa từ audio
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-900 leading-relaxed">
                        {displayTranscript || '(No spoken response recorded)'}
                      </p>
                    </div>

                    {/* Per-Part Detailed AI Feedback */}
                    {itemEv && (
                      <div className="p-3.5 bg-slate-50/60 border border-slate-200 rounded-lg space-y-1.5 text-xs leading-relaxed">
                        <p className="text-slate-700">
                          <strong className="text-slate-900">Phát âm & Độ trôi chảy:</strong>{' '}
                          {itemEv.pronunciationFluencyNoteVi}
                        </p>
                        <p className="text-slate-700">
                          <strong className="text-slate-900">Feedback chi tiết từ AI:</strong>{' '}
                          {itemEv.feedbackVi}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Next Study Focus */}
          <section className="pt-6 border-t border-slate-200 space-y-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              7. Lộ trình đào tạo khuyến nghị (Recommended Next Study Focus)
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {sub.diagnosticReport.nextStudyFocusVi}
            </p>
          </section>
        </article>
      </main>
    );
  }

  // ==================== MAIN ADMIN CONSOLE ====================
  return (
    <main className="max-w-[1280px] mx-auto px-6 py-8 space-y-8">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            Academic Management Console ·{' '}
            {isCloudAdmin ? 'Cloud Sync Active (Firestore)' : 'PIN Session (Local Cache)'}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
            CEFR Placement Admin Dashboard
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void onRefreshData()}
            disabled={loadingData}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Refresh Data</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 mb-1">Total Candidates Assessed</p>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900">
            {submissions.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 mb-1">Median Overall CEFR</p>
          <p className="font-mono-tabular text-2xl font-bold text-[#13294B]">{averageBandLabel}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 mb-1">Active Question Bank</p>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900">
            {questionBank.length} items · 5 Forms
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 mb-1">Webhook Auto-Sync</p>
          <p className="font-mono-tabular text-lg font-semibold text-slate-900">
            {settings.webhookUrl ? 'Configured' : 'Not Set'}
          </p>
        </div>
      </div>

      {/* Segmented Interactive Tab Bar */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => {
            stopAdminAudio();
            setActiveTab('candidates');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'candidates'
              ? 'bg-white text-[#13294B] shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5 text-[#0E7C4B]" />
          <span>Tài khoản &amp; Mã PIN ({invites.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            stopAdminAudio();
            setActiveTab('submissions');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'submissions'
              ? 'bg-white text-[#13294B] shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Learner Reports ({submissions.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('bank')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'bank'
              ? 'bg-white text-[#13294B] shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          <span>All Questions ({questionBank.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            stopAdminAudio();
            setActiveTab('sandbox');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'sandbox'
              ? 'bg-white text-[#13294B] shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FlaskConical className="w-3.5 h-3.5" />
          <span>Test Anywhere</span>
        </button>
        <button
          type="button"
          onClick={() => {
            stopAdminAudio();
            setActiveTab('webhook');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'webhook'
              ? 'bg-white text-[#13294B] shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span>LMS API &amp; Webhook</span>
        </button>
      </div>

      {/* ==================== TAB 0: CANDIDATE ACCOUNTS & PIN ==================== */}
      {activeTab === 'candidates' && (
        <AdminCandidateAccess
          invites={invites}
          submissions={submissions}
          settings={settings}
          onUpsertInvite={onUpsertInvite}
          onUpsertInvitesBatch={onUpsertInvitesBatch}
          onDeleteInvite={onDeleteInvite}
          onSaveSettings={onSaveSettings}
        />
      )}

      {/* ==================== TAB 1: SUBMISSIONS TABLE ==================== */}
      {activeTab === 'submissions' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search learner name, email, or cohort..."
                className="w-full pl-9 pr-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="bandFilter" className="text-xs text-slate-500">
                CEFR Band:
              </label>
              <select
                id="bandFilter"
                value={bandFilter}
                onChange={(e) => setBandFilter(e.target.value as CEFRBand | 'ALL')}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#13294B]"
              >
                <option value="ALL">All Bands</option>
                {CEFR_BAND_ORDER.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-medium text-slate-900 mb-1">No test submissions yet</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Completed learner placement tests will appear here automatically with full skill
                scores, exam integrity logs, speaking transcripts, and Vietnamese diagnostic
                reports.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-5">Candidate</th>
                    <th className="py-3 px-4 whitespace-nowrap">Overall</th>
                    <th className="py-3 px-4 whitespace-nowrap">Listening</th>
                    <th className="py-3 px-4 whitespace-nowrap">Reading</th>
                    <th className="py-3 px-4 whitespace-nowrap">Use of Eng.</th>
                    <th className="py-3 px-4 whitespace-nowrap">Speaking</th>
                    <th className="py-3 px-4 whitespace-nowrap">Form / Integrity</th>
                    <th className="py-3 px-4 whitespace-nowrap">Completed</th>
                    <th className="py-3 px-5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredSubmissions.map((sub) => {
                    const integrity = sub.part1Summary.integrity;
                    const alerts = integrity
                      ? integrity.tabSwitches + integrity.copyAttempts + integrity.pasteAttempts
                      : 0;
                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <p className="font-medium text-slate-900">{sub.learnerName}</p>
                          <p className="text-xs text-slate-500">
                            {sub.learnerEmail}
                            {sub.organization ? ` · ${sub.organization}` : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular font-bold text-[#13294B]">
                          {sub.overallBand}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-slate-700">
                          {sub.listeningBand}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-slate-700">
                          {sub.readingBand}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-slate-700">
                          {sub.useOfEnglishBand}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-slate-700">
                          {sub.speakingBand}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-xs whitespace-nowrap">
                          {integrity ? (
                            <span className={alerts > 0 ? 'text-amber-700 font-medium' : 'text-slate-600'}>
                              {integrity.examForm}
                              {alerts > 0 ? ` · ${alerts} flag${alerts > 1 ? 's' : ''}` : ' · Clean'}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-xs text-slate-500 whitespace-nowrap">
                          {new Date(sub.createdAtIso).toLocaleDateString()}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedSubmissionId(sub.id)}
                              className="px-3 py-1.5 text-xs font-semibold text-[#13294B] bg-[#13294B]/8 rounded-md hover:bg-[#13294B]/15 transition-colors"
                            >
                              View Report
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete submission for ${sub.learnerName}`}
                              onClick={() => void onDeleteSubmission(sub.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ==================== TAB 2: FULL QUESTION BANK INSPECTOR & MANAGER ==================== */}
      {activeTab === 'bank' && (
        <div className="space-y-6">
          {/* 5 Zero-Overlap Parallel Exam Forms Strip */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  5 Zero-Overlap Parallel Exam Forms (40 Items Each · 200 Total)
                </h2>
                <p className="text-xs text-slate-500">
                  Progressive CEFR weighting: Pre-A1 (3L + 3R) → A1 (3L + 2R + 1 Grammar) → A2/B1
                  (2L + 2R + 2 UoE) → B2/C1 (2L + 2R + 4 Use of English). Click any form to inspect
                  its 40 unique items.
                </p>
              </div>
              {bankFormFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setBankFormFilter('ALL')}
                  className="text-xs font-semibold text-[#13294B] hover:underline"
                >
                  Show All 5 Forms ({questionBank.length})
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {formSummaryMatrix.map((f) => {
                const isSelected = bankFormFilter === f.formId;
                return (
                  <button
                    key={f.formId}
                    type="button"
                    onClick={() => setBankFormFilter(isSelected ? 'ALL' : f.formId)}
                    className={`p-3.5 rounded-lg border text-left transition-colors ${
                      isSelected
                        ? 'border-[#13294B] bg-[#13294B]/6 ring-1 ring-[#13294B]'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular text-sm font-bold text-[#13294B]">
                        {f.formId}
                      </span>
                      <span className="font-mono-tabular text-xs font-semibold text-slate-900">
                        {f.total} items
                      </span>
                    </div>
                    <p className="text-[11px] font-mono-tabular text-slate-500 mt-1">
                      L:{f.listening} · R:{f.reading} · UoE:{f.use_of_english}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Tier Coverage Matrix + Quick Tier Live Test */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  CEFR Tier Coverage Matrix{' '}
                  {bankFormFilter !== 'ALL' ? `(${bankFormFilter})` : '(All 5 Forms Combined)'}
                </h2>
                <p className="text-xs text-slate-500">
                  Lower tiers focus on Listening & Reading; B2 & C1 expand to 8 items with 4 Use of
                  English (Grammar, Collocations, Word Formation, Register).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportPanel((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#13294B] bg-[#13294B]/8 rounded-lg hover:bg-[#13294B]/15"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{showImportPanel ? 'Hide JSON Import' : 'Bulk Import JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  <span>JSON Template</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadJsonFile('cefr_question_bank_export.json', questionBank)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  disabled={savingBank}
                  onClick={() => void handleResetBank()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset ({DEFAULT_QUESTION_BANK.length})</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-6">Core Tier</th>
                    <th className="py-2.5 px-4 text-right">Per-Form Blueprint</th>
                    <th className="py-2.5 px-4 text-right">Listening</th>
                    <th className="py-2.5 px-4 text-right">Reading</th>
                    <th className="py-2.5 px-4 text-right">Use of English</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-6 text-right">Live Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono-tabular">
                  {tierSkillMatrix.map((row) => (
                    <tr key={row.tier} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-6 font-semibold text-[#13294B]">{row.tier}</td>
                      <td className="py-2.5 px-4 text-right text-xs text-slate-500">
                        {row.blueprint.listening}L · {row.blueprint.reading}R ·{' '}
                        {row.blueprint.use_of_english}UoE ({row.blueprint.total})
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-700">{row.listening}</td>
                      <td className="py-2.5 px-4 text-right text-slate-700">{row.reading}</td>
                      <td className="py-2.5 px-4 text-right text-slate-700">
                        {row.use_of_english}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-slate-900">
                        {row.total}
                      </td>
                      <td className="py-2.5 px-6 text-right font-sans">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setBankTierFilter(row.tier)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                          >
                            Filter
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              stopAdminAudio();
                              onTestTierBlock(
                                row.tier,
                                bankFormFilter === 'ALL' ? undefined : bankFormFilter
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-[#13294B] rounded-md hover:bg-[#0C1C36]"
                          >
                            <Play className="w-3 h-3" />
                            <span>
                              Test {bankFormFilter === 'ALL' ? row.tier : `${bankFormFilter} ${row.tier}`}
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Collapsible Bulk JSON Import */}
          {showImportPanel && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Bulk Import Questions (JSON Array)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Upload or paste batches of 30–150+ questions. Validated and synced to Firestore
                    automatically.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Load .json File</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <textarea
                rows={6}
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
                placeholder='Paste JSON array here, e.g. [{"id":"b2-r-10","tier":"B2","skill":"reading","type":"mcq","prompt":"...","options":[...],"correctAnswer":"...","learningPoint":"...","explanation":"..."}]'
                className="w-full p-3.5 font-mono-tabular text-xs text-slate-800 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
              />

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'merge'}
                      onChange={() => setImportMode('merge')}
                    />
                    <span>Merge with existing bank</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                    />
                    <span>Replace entire bank</span>
                  </label>
                </div>

                <button
                  type="button"
                  disabled={savingBank}
                  onClick={() => void handleImportJson()}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors disabled:bg-slate-300"
                >
                  {savingBank ? 'Saving...' : 'Validate & Import JSON'}
                </button>
              </div>
            </section>
          )}

          {bankStatusMsg && (
            <div
              className={`px-4 py-3 rounded-lg border text-xs font-medium ${
                bankStatusMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {bankStatusMsg.text}
            </div>
          )}

          {audioError && (
            <div className="px-4 py-3 rounded-lg border bg-amber-50 border-amber-200 text-amber-900 text-xs flex items-center justify-between">
              <span>Audio audition note: {audioError}</span>
              <button
                type="button"
                onClick={() => setAudioError(null)}
                className="font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Full Question Inspector List (All Questions Visible with Full Media, Script, Key & Live Test) */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="Search prompt, audio script, passage, learning point, or ID..."
                  className="w-full pl-9 pr-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#13294B]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by Exam Form"
                  value={bankFormFilter}
                  onChange={(e) => setBankFormFilter(e.target.value as ExamFormId | 'ALL')}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                >
                  <option value="ALL">All 5 Forms ({questionBank.length})</option>
                  {EXAM_FORMS.map((f) => (
                    <option key={f} value={f}>
                      {f} ({questionBank.filter((q) => inferFormIdFromQuestion(q) === f).length})
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by CEFR Tier"
                  value={bankTierFilter}
                  onChange={(e) => setBankTierFilter(e.target.value as CoreTier | 'ALL')}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                >
                  <option value="ALL">All Tiers</option>
                  {CORE_TIER_ORDER.map((t) => (
                    <option key={t} value={t}>
                      Tier {t}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Skill"
                  value={bankSkillFilter}
                  onChange={(e) => setBankSkillFilter(e.target.value as ObjectiveSkill | 'ALL')}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                >
                  <option value="ALL">All Skills</option>
                  <option value="listening">Listening</option>
                  <option value="reading">Reading</option>
                  <option value="use_of_english">Use of English</option>
                </select>

                <button
                  type="button"
                  onClick={() => {
                    const next = !expandAllDetails;
                    setExpandAllDetails(next);
                    setExpandedIds({});
                  }}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
                >
                  {expandAllDetails ? 'Collapse All Details' : 'Expand All Details'}
                </button>
              </div>
            </div>

            <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 text-xs text-slate-600 flex items-center justify-between">
              <span>
                Showing <strong className="font-mono-tabular text-slate-900">{filteredBank.length}</strong>{' '}
                of {questionBank.length} calibrated items
              </span>
              {(bankFormFilter !== 'ALL' ||
                bankTierFilter !== 'ALL' ||
                bankSkillFilter !== 'ALL' ||
                bankSearch) && (
                <button
                  type="button"
                  onClick={() => {
                    setBankFormFilter('ALL');
                    setBankTierFilter('ALL');
                    setBankSkillFilter('ALL');
                    setBankSearch('');
                  }}
                  className="text-[#13294B] font-medium hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-200">
              {filteredBank.map((q, index) => {
                const expanded = isQuestionExpanded(q.id);
                const isPlaying = playingAudioId === q.id;
                const isLoadingAudio = loadingAudioId === q.id;
                const itemForm = inferFormIdFromQuestion(q);

                return (
                  <article key={q.id} className="p-5 hover:bg-slate-50/40 transition-colors">
                    {/* Question Header Row */}
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1 min-w-0 flex-1">
                        <p className="text-xs font-mono-tabular text-slate-500">
                          <span className="text-slate-400 mr-1.5">#{index + 1}</span>
                          {itemForm && (
                            <>
                              <span className="font-semibold text-slate-800">{itemForm}</span> ·{' '}
                            </>
                          )}
                          <span className="font-bold text-[#13294B]">{q.tier}</span> ·{' '}
                          <span className="font-medium text-slate-700">
                            {SKILL_DISPLAY[q.skill]}
                          </span>{' '}
                          · {TYPE_DISPLAY[q.type]} · {q.id}
                          {q.audioVoice ? ` · Voice: ${q.audioVoice}` : ''}
                        </p>
                        <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                          {q.prompt}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            stopAdminAudio();
                            onTestSingleQuestion(q);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#13294B] rounded-md hover:bg-[#0C1C36] transition-colors"
                        >
                          <Play className="w-3 h-3" />
                          <span>Test Item Live</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleQuestionExpanded(q.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                        >
                          {expanded ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" />
                              <span>Inspect</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete question ${q.id}`}
                          onClick={() => void handleDeleteQuestion(q.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Expanded Full Question Details */}
                    {expanded && (
                      <div className="mt-4 pt-4 border-t border-slate-100 space-y-4">
                        {/* Audio Script + Live Natural Gemini TTS Audition */}
                        {q.audioScript && (
                          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
                                <Volume2 className="w-3.5 h-3.5 text-[#13294B]" />
                                <span>
                                  Audio Script ({q.audioVoice || 'Kore'}
                                  {q.audioStyle ? ` · ${q.audioStyle}` : ''})
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() => void handlePlayQuestionAudio(q)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                                  isPlaying
                                    ? 'bg-slate-900 text-white'
                                    : 'bg-white border border-slate-300 text-slate-800 hover:bg-slate-100'
                                }`}
                              >
                                {isLoadingAudio ? (
                                  <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Generating Voice...</span>
                                  </>
                                ) : isPlaying ? (
                                  <>
                                    <Square className="w-3 h-3" />
                                    <span>Stop Audio</span>
                                  </>
                                ) : (
                                  <>
                                    <Play className="w-3 h-3" />
                                    <span>Play Natural Audio</span>
                                  </>
                                )}
                              </button>
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                              “{q.audioScript}”
                            </p>
                          </div>
                        )}

                        {/* Reading / Cloze Context Passage */}
                        {q.contextText && (
                          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                            <p className="text-xs font-semibold text-slate-700">
                              Reading / Context Passage
                            </p>
                            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                              {q.contextText}
                            </p>
                          </div>
                        )}

                        {/* Image Choice Options (4-Photo Grid) */}
                        {q.imageOptions && q.imageOptions.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-xs font-semibold text-slate-700">
                              Image Options (Shuffled automatically per exam form)
                            </p>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                              {q.imageOptions.map((img) => {
                                const isKey = img.id === q.correctAnswer;
                                return (
                                  <div
                                    key={img.id}
                                    className={`rounded-lg border overflow-hidden ${
                                      isKey
                                        ? 'border-emerald-500 ring-1 ring-emerald-500 bg-emerald-50/40'
                                        : 'border-slate-200 bg-white'
                                    }`}
                                  >
                                    <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                                      <img
                                        src={img.imageUrl}
                                        alt={img.alt}
                                        className="w-full h-full object-cover"
                                        loading="lazy"
                                      />
                                    </div>
                                    <div className="p-2 text-xs">
                                      <p className="font-semibold text-slate-900">
                                        {img.id}. {img.label}
                                      </p>
                                      {isKey && (
                                        <p className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                                          Correct Key
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* MCQ / Cloze Options */}
                        {q.options && q.options.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt, oIdx) => {
                              const isKey = opt === q.correctAnswer;
                              const letter = String.fromCharCode(65 + oIdx);
                              return (
                                <div
                                  key={`${q.id}-opt-${oIdx}`}
                                  className={`px-3 py-2 rounded-md border text-xs flex items-start gap-2 ${
                                    isKey
                                      ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950 font-medium'
                                      : 'bg-white border-slate-200 text-slate-700'
                                  }`}
                                >
                                  <span className="font-mono-tabular font-semibold shrink-0">
                                    {letter}.
                                  </span>
                                  <span>{opt}</span>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Key, Accepted Variants, Learning Point & Academic Explanation */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-slate-50/70 p-3.5 rounded-lg border border-slate-200/80">
                          <div className="space-y-1">
                            <p className="text-slate-600">
                              <span className="font-semibold text-slate-800">Answer Key: </span>
                              <span className="font-mono-tabular font-semibold text-emerald-700">
                                {q.correctAnswer}
                              </span>
                            </p>
                            {q.acceptedVariants && q.acceptedVariants.length > 0 && (
                              <p className="text-slate-600">
                                <span className="font-semibold text-slate-800">
                                  Accepted Variants:{' '}
                                </span>
                                <span className="font-mono-tabular">
                                  {q.acceptedVariants.join(', ')}
                                </span>
                              </p>
                            )}
                            <p className="text-slate-700">
                              <span className="font-semibold text-slate-800">Learning Point: </span>
                              {q.learningPoint}
                            </p>
                          </div>
                          <div className="text-slate-600 leading-relaxed">
                            <span className="font-semibold text-slate-800">Explanation: </span>
                            {q.explanation}
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 3: TEST ANYWHERE (LIVE SANDBOX) ==================== */}
      {activeTab === 'sandbox' && (
        <div className="space-y-6">
          {/* Part 1 Objective Tier Sandbox */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Part 1: Test Any Parallel Form & CEFR Tier Live
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Pick any of the 5 non-overlapping exam forms (Forms A–E) and launch a progressive
                  tier block (6 items at Pre-A1–B1; 8 items with deep Use of English at B2 & C1).
                </p>
              </div>
              <div className="min-w-[210px]">
                <label
                  htmlFor="sandboxFormSelect"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Target Exam Form
                </label>
                <select
                  id="sandboxFormSelect"
                  value={sandboxExamForm}
                  onChange={(e) => setSandboxExamForm(e.target.value as ExamFormId | 'AUTO')}
                  className="w-full px-3 py-2 text-xs font-mono-tabular font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#13294B]"
                >
                  <option value="AUTO">Auto-Rotate (Forms A–E)</option>
                  {EXAM_FORMS.map((f) => (
                    <option key={f} value={f}>
                      {f} (40 unique items)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {CORE_TIER_ORDER.map((tier) => {
                const bp = TIER_SKILL_BLUEPRINT[tier];
                return (
                  <div
                    key={tier}
                    className="p-4 border border-slate-200 rounded-lg bg-slate-50/50 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <p className="font-mono-tabular text-lg font-bold text-[#13294B]">{tier}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5 font-mono-tabular">
                        {bp.total} items ({bp.listening}L · {bp.reading}R · {bp.use_of_english}UoE)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onTestTierBlock(
                          tier,
                          sandboxExamForm === 'AUTO' ? undefined : sandboxExamForm
                        )
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#13294B] rounded-md hover:bg-[#0C1C36] transition-colors"
                    >
                      <Play className="w-3 h-3" />
                      <span>
                        {sandboxExamForm === 'AUTO' ? `Launch ${tier}` : `${sandboxExamForm} · ${tier}`}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Part 2 Integrated Speaking Sandbox */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Part 2: Test Any Integrated Speaking Stage Live
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Jump straight into any Oxford/Cambridge Speaking stage (Parts 1–4) at any CEFR
                anchor band and photo set—including Gemini natural audio prompts, real voice
                recording, and multimodal grading without saving to learner records.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <label
                  htmlFor="sandboxAnchor"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  1. Simulated Part 1 Anchor Band
                </label>
                <select
                  id="sandboxAnchor"
                  value={sandboxAnchorBand}
                  onChange={(e) => setSandboxAnchorBand(e.target.value as CEFRBand)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono-tabular text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#13294B]"
                >
                  {CEFR_BAND_ORDER.map((b) => (
                    <option key={b} value={b}>
                      Anchor: {b}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Controls Part 1 Interview difficulty & Part 2 Voice Message scenario (A2/B1 vs
                  B1+/C1).
                </p>
              </div>

              <div>
                <label
                  htmlFor="sandboxPart"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  2. Starting Speaking Stage
                </label>
                <select
                  id="sandboxPart"
                  value={sandboxStartPart}
                  onChange={(e) =>
                    setSandboxStartPart(Number(e.target.value) as SpeakingPartNumber)
                  }
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#13294B]"
                >
                  {SPEAKING_PART_OPTIONS.map((p) => (
                    <option key={p.part} value={p.part}>
                      {p.title}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Jump straight to Part 3 Photo Talk or Part 4 AI Debate if needed.
                </p>
              </div>

              <div>
                <label
                  htmlFor="sandboxPhotoSet"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  3. Part 3 Visual Stimulus Set
                </label>
                <select
                  id="sandboxPhotoSet"
                  value={sandboxPhotoSet}
                  onChange={(e) => setSandboxPhotoSet(e.target.value as 'A' | 'B')}
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#13294B]"
                >
                  <option value="A">Set A — Workplace Wellbeing (4 Photos)</option>
                  <option value="B">Set B — Modern Workstyles (4 Photos)</option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Real learners receive randomized set selection and shuffled card positions.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  onTestSpeaking({
                    anchorBand: sandboxAnchorBand,
                    startPart: sandboxStartPart,
                    photoSetChoice: sandboxPhotoSet,
                  })
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors"
              >
                <Mic className="w-4 h-4" />
                <span>
                  Launch Speaking Sandbox (Part {sandboxStartPart} · {sandboxAnchorBand} · Set{' '}
                  {sandboxPhotoSet})
                </span>
              </button>
            </div>

            {/* Quick Part Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-200">
              {SPEAKING_PART_OPTIONS.map((p) => (
                <div
                  key={p.part}
                  className="p-4 border border-slate-200 rounded-lg bg-slate-50/50 flex flex-col justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900">{p.title}</p>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">{p.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onTestSpeaking({
                        anchorBand: sandboxAnchorBand,
                        startPart: p.part,
                        photoSetChoice: sandboxPhotoSet,
                      })
                    }
                    className="w-full px-3 py-1.5 text-xs font-semibold text-[#13294B] bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors"
                  >
                    Jump to Part {p.part}
                  </button>
                </div>
              ))}
            </div>

            {/* Visual Preview of Both Speaking Photo Sets */}
            <div className="pt-4 border-t border-slate-200 space-y-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Inspect Part 3 Speaking Visual Sets (8 Documentary Photographs)
              </h3>
              {[
                { label: 'Set A — Workplace Wellbeing', photos: WELLBEING_PHOTO_OPTIONS_SET_A },
                { label: 'Set B — Modern Workstyles', photos: WORKSTYLE_PHOTO_OPTIONS_SET_B },
              ].map((group) => (
                <div key={group.label} className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">{group.label}</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {group.photos.map((photo) => (
                      <div
                        key={photo.id}
                        className="rounded-lg border border-slate-200 overflow-hidden bg-white"
                      >
                        <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                          <img
                            src={photo.imageUrl}
                            alt={photo.alt}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        </div>
                        <div className="p-2.5">
                          <p className="text-xs font-semibold text-slate-900">{photo.title}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">{photo.caption}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 4: LMS API & WEBHOOK SETTINGS ==================== */}
      {activeTab === 'webhook' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-7 space-y-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#13294B] mb-1">
                Outbound Webhook (Đẩy kết quả tự động sang LMS / Sheets)
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Gắn URL webhook của <strong>axcelaenglish/lms</strong> (hoặc Google Apps Script /
                Supabase / Make). Ngay khi học viên hoàn thành bài test, hệ thống tự động POST trọn
                bộ điểm CEFR (Overall, Listening, Reading, Use of English, Speaking) &amp; báo cáo
                học thuật.
              </p>
            </div>

            <form onSubmit={(e) => void handleSaveWebhookSettings(e)} className="space-y-5">
              <div>
                <label
                  htmlFor="webhookUrl"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Webhook Endpoint URL (HTTPS)
                </label>
                <input
                  id="webhookUrl"
                  type="url"
                  value={webhookUrlInput}
                  onChange={(e) => setWebhookUrlInput(e.target.value)}
                  placeholder="https://lms.axcela.vn/api/webhooks/placement-test"
                  className="w-full px-3.5 py-2.5 text-sm font-mono-tabular text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
                />
              </div>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoDispatchInput}
                  onChange={(e) => setAutoDispatchInput(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#13294B]"
                />
                <span className="text-sm text-slate-700">
                  Tự động đẩy kết quả về LMS ngay lập tức khi thí sinh nộp bài
                </span>
              </label>

              {webhookStatusMsg && (
                <div
                  className={`p-3.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${
                    webhookStatusMsg.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {webhookStatusMsg.type === 'success' && (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{webhookStatusMsg.text}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors"
                >
                  Save Webhook Settings
                </button>
                <button
                  type="button"
                  disabled={testingWebhook || !webhookUrlInput.trim()}
                  onClick={() => void handleTestWebhook()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{testingWebhook ? 'Testing...' : 'Test Webhook'}</span>
                </button>
              </div>
            </form>
          </section>

          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-7 space-y-5">
            <div>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#E6F5EE] text-[#0E7C4B] mb-2">
                REST API v1 · Ready for axcelaenglish/lms
              </span>
              <h2 className="font-display text-lg font-semibold text-[#13294B] mb-1">
                Axcela LMS Integration API
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Gọi trực tiếp từ backend của <code>axcelaenglish/lms</code> để tạo tài khoản + mã
                PIN cho học viên mới hoặc đồng bộ bảng điểm CEFR về hồ sơ học viên trên LMS. Gửi
                header <code>x-api-key: &lt;LMS_API_KEY&gt;</code> (cấu hình trong Vercel Env).
              </p>
            </div>

            <div className="space-y-3 text-xs font-mono-tabular">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="font-bold text-[#0E7C4B]">POST /api/v1/candidates</p>
                <p className="font-sans text-slate-600 mt-0.5">
                  Tạo tài khoản thí sinh + mã PIN 6 số từ LMS. Trả về{' '}
                  <code>{`{ candidate, testLink, shortMessage }`}</code>.
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="font-bold text-[#13294B]">GET /api/v1/candidates?email=...</p>
                <p className="font-sans text-slate-600 mt-0.5">
                  Tra cứu danh sách tài khoản thí sinh, mã PIN &amp; trạng thái đã thi hay chưa.
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="font-bold text-[#13294B]">GET /api/v1/submissions?email=...</p>
                <p className="font-sans text-slate-600 mt-0.5">
                  Lấy danh sách kết quả thi CEFR (Overall, Listening, Reading, Use of English,
                  Speaking) để cập nhật trình độ đầu vào trên LMS.
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="font-bold text-[#13294B]">GET /api/v1/submissions/:id</p>
                <p className="font-sans text-slate-600 mt-0.5">
                  Lấy chi tiết báo cáo chẩn đoán học thuật (Diagnostic Report) của 1 lượt thi.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
