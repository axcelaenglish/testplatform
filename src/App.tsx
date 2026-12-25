import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { CompletionView } from './components/CompletionView';
import { ComprehensiveTestView } from './components/ComprehensiveTestView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ActiveNavView, Header } from './components/Header';
import { LearnerLanding } from './components/LearnerLanding';
import { ObjectiveTestView } from './components/ObjectiveTestView';
import { RubricReference } from './components/RubricReference';
import { SpeakingAudioClipPlayer } from './components/SpeakingAudioClipPlayer';
import { SpeakingTestView } from './components/SpeakingTestView';
import { computeOverallCEFRBand } from './engine/adaptiveEngine';
import { useAutoUpdate } from './hooks/useAutoUpdate';
import { auth, googleProvider } from './lib/firebase';
import { dispatchWebhook } from './services/apiService';
import {
  deleteCandidateInvite,
  deleteSubmissionFromCloud,
  fetchAllSubmissions,
  fetchCandidateInvites,
  fetchPlatformSettings,
  fetchQuestionBank,
  isVerifiedAdminEmail,
  loadLocalInvites,
  loadLocalQuestionBank,
  loadLocalSettings,
  loadLocalSubmissions,
  savePlatformSettingsToCloud,
  saveQuestionBankToCloud,
  saveSubmissionToCloud,
  updateSubmissionWebhookInCloud,
  upsertCandidateInvite,
  upsertCandidateInvitesBatch,
} from './services/storageService';
import {
  CandidateInvite,
  CEFRBand,
  CoreTier,
  ExamFormId,
  Part1Result,
  PlatformSettings,
  QuestionItem,
  SpeakingAudioSample,
  SpeakingEvaluationResult,
  SpeakingPartNumber,
  SpeakingResponseRecord,
  TestMode,
  TestScope,
  TestSubmission,
} from './types';

type LearnerStage = 'landing' | 'part1' | 'part1_bridge' | 'part2' | 'completed';

interface CandidateProfile {
  learnerName: string;
  learnerEmail: string;
  organization: string;
  assignedExamForm?: ExamFormId;
  inviteId?: string;
  testMode: TestMode;
  testScope: TestScope;
}

type AdminSandboxState =
  | { kind: 'objective_single'; question: QuestionItem }
  | { kind: 'objective_tier'; tier: CoreTier; examForm?: ExamFormId }
  | {
      kind: 'speaking';
      anchorBand: CEFRBand;
      startPart: SpeakingPartNumber;
      photoSetChoice: 'A' | 'B';
    }
  | {
      kind: 'speaking_result';
      anchorBand: CEFRBand;
      responses: SpeakingResponseRecord[];
      evaluation: SpeakingEvaluationResult;
      audioSamples: SpeakingAudioSample[];
    }
  | null;

function createSyntheticPart1Result(anchorBand: CEFRBand): Part1Result {
  return {
    part1Band: anchorBand,
    listeningBand: anchorBand,
    readingBand: anchorBand,
    useOfEnglishBand: anchorBand,
    highestPassedTier: null,
    ceilingTierAttempted: null,
    ceilingAccuracy: null,
    tierHistory: [],
    missedLearningPoints: [],
    totalQuestionsAnswered: 0,
    totalCorrect: 0,
    stopReason: `Admin Live Sandbox anchored at ${anchorBand}.`,
  };
}

function isInitialAdminUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  return path.startsWith('/admin') || params.get('admin') === '1';
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => isInitialAdminUrl());
  const [activeView, setActiveView] = useState<ActiveNavView>(() =>
    isInitialAdminUrl() ? 'admin' : 'learner'
  );
  const [learnerStage, setLearnerStage] = useState<LearnerStage>('landing');
  const [demoMode, setDemoMode] = useState(false);

  const [candidate, setCandidate] = useState<CandidateProfile | null>(null);
  const [part1Result, setPart1Result] = useState<Part1Result | null>(null);
  const [latestSubmission, setLatestSubmission] = useState<TestSubmission | null>(null);
  const [adminSandbox, setAdminSandbox] = useState<AdminSandboxState>(null);

  const [questionBank, setQuestionBank] = useState<QuestionItem[]>(() => loadLocalQuestionBank());
  const [submissions, setSubmissions] = useState<TestSubmission[]>(() => loadLocalSubmissions());
  const [invites, setInvites] = useState<CandidateInvite[]>(() => loadLocalInvites());
  const [settings, setSettings] = useState<PlatformSettings>(() => loadLocalSettings());
  const [loadingData, setLoadingData] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const isCloudAdmin = isVerifiedAdminEmail(user?.email, user?.emailVerified);
  const isAdminMode = isAdminRoute || isCloudAdmin;

  const navigateToView = (view: ActiveNavView) => {
    setAdminSandbox(null);
    setActiveView(view);
    if (view === 'admin') {
      setIsAdminRoute(true);
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/admin')) {
        window.history.pushState({}, '', '/admin');
      }
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const refreshCloudData = useCallback(async () => {
    if (!authReady) return;
    setLoadingData(true);
    try {
      const [bankData, subData, inviteData, settingsData] = await Promise.all([
        fetchQuestionBank(),
        fetchAllSubmissions(isCloudAdmin),
        fetchCandidateInvites(isCloudAdmin),
        fetchPlatformSettings(isCloudAdmin),
      ]);
      setQuestionBank(bankData);
      setSubmissions(subData);
      setInvites(inviteData);
      setSettings(settingsData);
    } catch (err) {
      console.error('Data sync warning:', err);
    } finally {
      setLoadingData(false);
    }
  }, [authReady, isCloudAdmin]);

  useEffect(() => {
    if (authReady) {
      void refreshCloudData();
    }
  }, [authReady, user?.uid, refreshCloudData]);

  const handleSignIn = async () => {
    setAuthNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      setAuthNotice(`Google Sign-In note: ${msg}`);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleStartExam = (profile: CandidateProfile) => {
    setCandidate(profile);
    setLatestSubmission(null);
    if (profile.testScope === 'part2_only') {
      setPart1Result({
        ...createSyntheticPart1Result('B1'),
        stopReason: 'Speaking-only assessment (Part 2 Only).',
      });
      setLearnerStage('part2');
      return;
    }
    setPart1Result(null);
    setLearnerStage('part1');
  };

  const handleCompletePart1 = async (result: Part1Result) => {
    setPart1Result(result);

    if (candidate && candidate.testScope === 'part1_only') {
      const submissionId = `cefr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const missedSummary =
        result.missedLearningPoints.length > 0
          ? result.missedLearningPoints
              .slice(0, 6)
              .map((m) => `• [${m.tier} · ${m.skill}] ${m.learningPoint}`)
              .join('\n')
          : 'Không ghi nhận lỗi sai trọng yếu ở Phần 1.';

      const submission: TestSubmission = {
        id: submissionId,
        ownerId: user?.uid || 'guest_local',
        learnerName: candidate.learnerName,
        learnerEmail: candidate.learnerEmail,
        organization: candidate.organization,
        overallBand: result.part1Band,
        listeningBand: result.listeningBand,
        readingBand: result.readingBand,
        useOfEnglishBand: result.useOfEnglishBand,
        speakingBand: result.part1Band,
        part1Summary: result,
        speakingSummary: {
          anchorBand: result.part1Band,
          responses: [],
          rubric: {
            fluencyCoherence: 0,
            lexicalResource: 0,
            grammaticalRangeAccuracy: 0,
            taskAchievementPronunciation: 0,
          },
          rubricNotesVi: {
            fluencyCoherence: 'Bài thi này chỉ đánh giá Phần 1 (không bao gồm Speaking).',
            lexicalResource: 'Bài thi này chỉ đánh giá Phần 1 (không bao gồm Speaking).',
            grammaticalRangeAccuracy: 'Bài thi này chỉ đánh giá Phần 1 (không bao gồm Speaking).',
            taskAchievementPronunciation: 'Bài thi này chỉ đánh giá Phần 1 (không bao gồm Speaking).',
          },
          evaluatedBy: 'demo',
          usedAudioGrading: false,
        },
        diagnosticReport: {
          overallSummaryVi: `Thí sinh hoàn thành Phần 1 (Listening · Reading · Use of Language) đạt trình độ CEFR ${result.part1Band}. Listening: ${result.listeningBand} · Reading: ${result.readingBand} · Use of Language: ${result.useOfEnglishBand}.`,
          recommendedCourseTrack: `CEFR ${result.part1Band} (Dựa trên Phần 1: Nghe · Đọc · Ngữ pháp)`,
          recommendedPlacementVi: `Kết quả Phần 1 xác định trình độ nền tảng ${result.part1Band}. ${result.stopReason}`,
          listeningAnalysisVi: `Kỹ năng Nghe hiểu đạt mức ${result.listeningBand}.`,
          readingAnalysisVi: `Kỹ năng Đọc hiểu đạt mức ${result.readingBand}.`,
          useOfEnglishAnalysisVi: `Kỹ năng Ngữ pháp & Từ vựng đạt mức ${result.useOfEnglishBand}.`,
          speakingAnalysisVi: 'Không áp dụng (tài khoản được cấu hình chỉ thi Phần 1).',
          learningPointsGapVi: missedSummary,
          speakingUpgrades: [],
          nextStudyFocusVi:
            'Tập trung ôn tập các điểm Ngữ pháp / Từ vựng vừa làm sai ở Phần 1 và bổ sung thêm đánh giá Speaking khi cần xếp lớp giao tiếp.',
        },
        webhookStatus: 'not_configured',
        testMode: candidate.testMode,
        testScope: 'part1_only',
        status: 'completed',
        createdAtIso: new Date().toISOString(),
      };

      if (settings.webhookUrl && settings.autoDispatchWebhook) {
        const hookResult = await dispatchWebhook(settings.webhookUrl, {
          event: 'cefr_placement_test.completed',
          submission,
        });
        submission.webhookStatus = hookResult.ok ? 'synced' : 'failed';
        submission.webhookMessage = hookResult.ok
          ? `HTTP ${hookResult.status ?? 200}`
          : hookResult.error;
      }

      await saveSubmissionToCloud(submission, []);

      if (candidate.inviteId) {
        const matched = invites.find((i) => i.id === candidate.inviteId);
        if (matched) {
          const updatedInvite: CandidateInvite = {
            ...matched,
            status: 'completed',
            completedAtIso: submission.createdAtIso,
            submissionId: submission.id,
          };
          const nextInvites = await upsertCandidateInvite(updatedInvite, isCloudAdmin);
          setInvites(nextInvites);
        }
      }

      setSubmissions((prev) => [submission, ...prev.filter((s) => s.id !== submission.id)]);
      setLatestSubmission(submission);
      setLearnerStage('completed');
      return;
    }

    setLearnerStage('part1_bridge');
  };

  const handleCompleteSpeaking = async (
    responses: SpeakingResponseRecord[],
    evaluation: SpeakingEvaluationResult,
    audioSamples: SpeakingAudioSample[] = []
  ) => {
    if (!candidate || !part1Result) return;

    const overallBand =
      candidate.testScope === 'part2_only'
        ? evaluation.speakingBand
        : computeOverallCEFRBand({
            listening: part1Result.listeningBand,
            reading: part1Result.readingBand,
            useOfEnglish: part1Result.useOfEnglishBand,
            speaking: evaluation.speakingBand,
          });

    const submissionId = `cefr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    let webhookStatus: TestSubmission['webhookStatus'] = 'not_configured';
    let webhookMessage: string | undefined;

    const submission: TestSubmission = {
      id: submissionId,
      ownerId: user?.uid || 'guest_local',
      learnerName: candidate.learnerName,
      learnerEmail: candidate.learnerEmail,
      organization: candidate.organization,
      overallBand,
      listeningBand:
        candidate.testScope === 'part2_only' ? evaluation.speakingBand : part1Result.listeningBand,
      readingBand:
        candidate.testScope === 'part2_only' ? evaluation.speakingBand : part1Result.readingBand,
      useOfEnglishBand:
        candidate.testScope === 'part2_only'
          ? evaluation.speakingBand
          : part1Result.useOfEnglishBand,
      speakingBand: evaluation.speakingBand,
      part1Summary: part1Result,
      speakingSummary: {
        anchorBand: part1Result.part1Band,
        responses,
        rubric: evaluation.rubric,
        rubricNotesVi: evaluation.rubricNotesVi,
        evaluatedBy: evaluation.evaluatedBy,
        usedAudioGrading: evaluation.usedAudioGrading,
      },
      diagnosticReport: evaluation.diagnosticReport,
      webhookStatus,
      testMode: candidate.testMode,
      testScope: candidate.testScope,
      status: 'completed',
      createdAtIso: new Date().toISOString(),
    };

    // Auto-dispatch to configured webhook (Google Sheets / Supabase / Make) if enabled
    if (settings.webhookUrl && settings.autoDispatchWebhook) {
      const hookResult = await dispatchWebhook(settings.webhookUrl, {
        event: 'cefr_placement_test.completed',
        submission,
      });
      webhookStatus = hookResult.ok ? 'synced' : 'failed';
      webhookMessage = hookResult.ok ? `HTTP ${hookResult.status ?? 200}` : hookResult.error;
      submission.webhookStatus = webhookStatus;
      submission.webhookMessage = webhookMessage;
    }

    await saveSubmissionToCloud(submission, audioSamples);

    // Mark matching candidate invite as completed
    if (candidate.inviteId) {
      const matched = invites.find((i) => i.id === candidate.inviteId);
      if (matched) {
        const updatedInvite: CandidateInvite = {
          ...matched,
          status: 'completed',
          completedAtIso: submission.createdAtIso,
          submissionId: submission.id,
        };
        const nextInvites = await upsertCandidateInvite(updatedInvite, isCloudAdmin);
        setInvites(nextInvites);
      }
    }

    setSubmissions((prev) => [submission, ...prev.filter((s) => s.id !== submission.id)]);
    setLatestSubmission(submission);
    setLearnerStage('completed');
  };

  const handleUpsertInvite = async (invite: CandidateInvite) => {
    const next = await upsertCandidateInvite(invite, isCloudAdmin);
    setInvites(next);
  };

  const handleUpsertInvitesBatch = async (batch: CandidateInvite[]) => {
    const next = await upsertCandidateInvitesBatch(batch, isCloudAdmin);
    setInvites(next);
  };

  const handleDeleteInvite = async (id: string) => {
    const next = await deleteCandidateInvite(id, isCloudAdmin);
    setInvites(next);
  };

  const handleDeleteSubmission = async (id: string) => {
    await deleteSubmissionFromCloud(id);
    setSubmissions((prev) => prev.filter((s) => s.id !== id));
  };

  const handleUpdateSubmissionWebhook = async (
    id: string,
    status: TestSubmission['webhookStatus'],
    msg?: string
  ) => {
    await updateSubmissionWebhookInCloud(id, status, msg);
    setSubmissions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, webhookStatus: status, webhookMessage: msg } : s))
    );
  };

  const handleSaveQuestionBank = async (nextBank: QuestionItem[]) => {
    await saveQuestionBankToCloud(nextBank, isCloudAdmin);
    setQuestionBank(nextBank);
  };

  const handleSaveSettings = async (nextSettings: PlatformSettings) => {
    await savePlatformSettingsToCloud(nextSettings, isCloudAdmin);
    setSettings(nextSettings);
  };

  const examInProgress =
    activeView === 'learner' &&
    (learnerStage === 'part1' || learnerStage === 'part1_bridge' || learnerStage === 'part2');

  const { updateAvailable, reloadNow } = useAutoUpdate({
    deferReload: examInProgress || (activeView === 'learner' && learnerStage === 'completed'),
  });

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
        {updateAvailable && !examInProgress && (
          <div className="bg-[#13294B] text-white text-xs px-4 py-2 flex items-center justify-center gap-3 no-print">
            <span>Hệ thống vừa có bản cập nhật mới.</span>
            <button
              type="button"
              onClick={reloadNow}
              className="px-2.5 py-1 rounded bg-white text-[#13294B] font-semibold hover:bg-slate-100 transition-colors"
            >
              Tải lại ngay
            </button>
          </div>
        )}
        <Header
          activeView={activeView}
          onNavigate={navigateToView}
          user={user}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          examInProgress={examInProgress}
          showAdminNav={isAdminMode}
          candidateName={candidate?.learnerName}
        />

        {authNotice && (
          <div className="max-w-[1280px] mx-auto w-full px-6 pt-4 no-print">
            <div className="px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-center justify-between">
              <span>{authNotice}</span>
              <button
                type="button"
                onClick={() => setAuthNotice(null)}
                className="font-semibold underline ml-4"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div className="flex-1">
          {activeView === 'rubric' && <RubricReference />}

          {activeView === 'admin' && !adminSandbox && (
            <AdminDashboard
              user={user}
              isCloudAdmin={isCloudAdmin}
              submissions={submissions}
              invites={invites}
              questionBank={questionBank}
              settings={settings}
              loadingData={loadingData}
              demoMode={demoMode}
              onSignIn={() => void handleSignIn()}
              onRefreshData={refreshCloudData}
              onDeleteSubmission={handleDeleteSubmission}
              onUpdateSubmissionWebhook={handleUpdateSubmissionWebhook}
              onUpsertInvite={handleUpsertInvite}
              onUpsertInvitesBatch={handleUpsertInvitesBatch}
              onDeleteInvite={handleDeleteInvite}
              onSaveQuestionBank={handleSaveQuestionBank}
              onSaveSettings={handleSaveSettings}
              onTestSingleQuestion={(question) =>
                setAdminSandbox({ kind: 'objective_single', question })
              }
              onTestTierBlock={(tier, examForm) =>
                setAdminSandbox({ kind: 'objective_tier', tier, examForm })
              }
              onTestSpeaking={(cfg) => setAdminSandbox({ kind: 'speaking', ...cfg })}
            />
          )}

          {activeView === 'admin' && adminSandbox?.kind === 'objective_single' && (
            <ObjectiveTestView
              key={`preview-single-${adminSandbox.question.id}`}
              learnerName="Admin Sandbox Tester"
              questionBank={questionBank}
              demoMode={demoMode}
              previewConfig={{ mode: 'single', question: adminSandbox.question }}
              onExitPreview={() => setAdminSandbox(null)}
              onCompletePart1={() => setAdminSandbox(null)}
            />
          )}

          {activeView === 'admin' && adminSandbox?.kind === 'objective_tier' && (
            <ObjectiveTestView
              key={`preview-tier-${adminSandbox.tier}-${adminSandbox.examForm ?? 'auto'}-${Date.now()}`}
              learnerName="Admin Sandbox Tester"
              questionBank={questionBank}
              demoMode={demoMode}
              previewConfig={{
                mode: 'tier',
                tier: adminSandbox.tier,
                examForm: adminSandbox.examForm,
              }}
              onExitPreview={() => setAdminSandbox(null)}
              onCompletePart1={() => setAdminSandbox(null)}
            />
          )}

          {activeView === 'admin' && adminSandbox?.kind === 'speaking' && (
            <SpeakingTestView
              key={`preview-speaking-${adminSandbox.anchorBand}-${adminSandbox.startPart}-${adminSandbox.photoSetChoice}`}
              learnerName="Admin Sandbox Tester"
              part1Result={createSyntheticPart1Result(adminSandbox.anchorBand)}
              demoMode={demoMode}
              previewMode
              startPart={adminSandbox.startPart}
              photoSetChoice={adminSandbox.photoSetChoice}
              onExitPreview={() => setAdminSandbox(null)}
              onCompleteSpeaking={(responses, evaluation, audioSamples) =>
                setAdminSandbox({
                  kind: 'speaking_result',
                  anchorBand: adminSandbox.anchorBand,
                  responses,
                  evaluation,
                  audioSamples,
                })
              }
            />
          )}

          {activeView === 'admin' && adminSandbox?.kind === 'speaking_result' && (
            <main className="max-w-3xl mx-auto px-6 py-10 space-y-6">
              <button
                type="button"
                onClick={() => setAdminSandbox(null)}
                className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Return to Admin Dashboard</span>
              </button>

              <section className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
                  <div>
                    <p className="text-xs text-slate-500 mb-1">
                      Admin Speaking Sandbox Result (Not Saved to Learner Records)
                    </p>
                    <h1 className="font-display text-2xl font-bold text-slate-900">
                      Evaluated Speaking Band: {adminSandbox.evaluation.speakingBand}
                    </h1>
                    <p className="text-xs text-slate-600 mt-1">
                      Anchor Band: {adminSandbox.anchorBand} · Grading Mode:{' '}
                      {adminSandbox.evaluation.usedAudioGrading
                        ? 'Multimodal Voice Audio + Transcript'
                        : adminSandbox.evaluation.evaluatedBy === 'gemini'
                        ? 'Gemini Transcript Analysis'
                        : 'Demo Mode'}
                    </p>
                  </div>
                  <div className="px-5 py-3 bg-slate-50 border border-slate-200 rounded-lg text-center">
                    <p className="text-xs text-slate-500">Speaking</p>
                    <p className="font-mono-tabular text-3xl font-bold text-[#13294B]">
                      {adminSandbox.evaluation.speakingBand}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    {
                      label: 'Fluency & Coherence',
                      score: adminSandbox.evaluation.rubric.fluencyCoherence,
                      note: adminSandbox.evaluation.rubricNotesVi.fluencyCoherence,
                    },
                    {
                      label: 'Lexical Resource',
                      score: adminSandbox.evaluation.rubric.lexicalResource,
                      note: adminSandbox.evaluation.rubricNotesVi.lexicalResource,
                    },
                    {
                      label: 'Grammatical Range & Accuracy',
                      score: adminSandbox.evaluation.rubric.grammaticalRangeAccuracy,
                      note: adminSandbox.evaluation.rubricNotesVi.grammaticalRangeAccuracy,
                    },
                    {
                      label: 'Task Achievement & Pronunciation',
                      score: adminSandbox.evaluation.rubric.taskAchievementPronunciation,
                      note: adminSandbox.evaluation.rubricNotesVi.taskAchievementPronunciation,
                    },
                  ].map((c) => (
                    <div key={c.label} className="p-4 border border-slate-200 rounded-lg">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-semibold text-slate-900">{c.label}</span>
                        <span className="font-mono-tabular text-xs font-bold text-[#13294B]">
                          {c.score}/10
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{c.note}</p>
                    </div>
                  ))}
                </div>

                {adminSandbox.evaluation.diagnosticReport.recommendedPlacementVi && (
                  <div className="p-4 bg-[#13294B]/5 border border-[#13294B]/20 rounded-lg space-y-1.5">
                    <p className="text-xs font-semibold text-[#13294B]">
                      Đề xuất xếp trình độ từ AI
                      {adminSandbox.evaluation.diagnosticReport.recommendedCourseTrack
                        ? ` · ${adminSandbox.evaluation.diagnosticReport.recommendedCourseTrack}`
                        : ''}
                    </p>
                    <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                      {adminSandbox.evaluation.diagnosticReport.recommendedPlacementVi}
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Academic Speaking Analysis
                  </h2>
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                    {adminSandbox.evaluation.diagnosticReport.speakingAnalysisVi}
                  </p>
                </div>

                <div className="space-y-4 pt-4 border-t border-slate-200">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Audio Replay, Verbatim Text & Per-Part AI Feedback
                  </h2>
                  {adminSandbox.responses.map((r, i) => {
                    const clip = adminSandbox.audioSamples.find((a) => a.taskId === r.taskId);
                    const itemEv = r.aiEvaluation;
                    const displayText =
                      r.aiTranscript && r.aiTranscript !== '(No speech detected)'
                        ? r.aiTranscript
                        : r.transcript;
                    return (
                      <div
                        key={`${r.taskId}-${i}`}
                        className="p-4 bg-white border border-slate-200 rounded-lg space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-900">
                            {r.partLabel} ({r.durationSeconds}s)
                          </p>
                          {itemEv && (
                            <span className="font-mono-tabular text-xs font-bold text-[#13294B]">
                              AI Band: {itemEv.estimatedBand} · {itemEv.score}/10
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600">Prompt: {r.prompt}</p>
                        <SpeakingAudioClipPlayer clip={clip} filePrefix="sandbox_speaking" />
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                          <p className="text-[11px] font-semibold text-slate-500 mb-1">
                            Bản gỡ băng câu nói (Transcript)
                          </p>
                          <p className="text-sm text-slate-900 leading-relaxed">
                            {displayText || '(No spoken response recorded)'}
                          </p>
                        </div>
                        {itemEv && (
                          <div className="p-3 bg-slate-50/70 border border-slate-200 rounded-md space-y-1.5 text-xs">
                            <p className="text-slate-700">
                              <strong className="text-slate-900">Phát âm & Độ trôi chảy:</strong>{' '}
                              {itemEv.pronunciationFluencyNoteVi}
                            </p>
                            <p className="text-slate-700">
                              <strong className="text-slate-900">Nhận xét chi tiết từ AI:</strong>{' '}
                              {itemEv.feedbackVi}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </main>
          )}

          {activeView === 'learner' && learnerStage === 'landing' && (
            <LearnerLanding
              user={user}
              questionCount={questionBank.length}
              demoMode={demoMode}
              requirePin={Boolean(settings.requirePinForLearners)}
              isAdminMode={isAdminMode}
              onToggleDemoMode={setDemoMode}
              onSignIn={() => void handleSignIn()}
              onStartExam={handleStartExam}
            />
          )}

          {activeView === 'learner' &&
            learnerStage === 'part1' &&
            candidate &&
            (candidate.testMode === 'comprehensive' ? (
              <ComprehensiveTestView
                learnerName={candidate.learnerName}
                learnerEmail={candidate.learnerEmail}
                questionBank={questionBank}
                assignedExamForm={candidate.assignedExamForm}
                demoMode={demoMode}
                onSaveAndPause={() => setLearnerStage('landing')}
                onCompletePart1={handleCompletePart1}
              />
            ) : (
              <ObjectiveTestView
                learnerName={candidate.learnerName}
                questionBank={questionBank}
                assignedExamForm={candidate.assignedExamForm}
                demoMode={demoMode}
                onCompletePart1={handleCompletePart1}
              />
            ))}

          {activeView === 'learner' &&
            learnerStage === 'part1_bridge' &&
            candidate &&
            part1Result && (
              <main className="max-w-2xl mx-auto px-6 py-14">
                <section className="bg-white border border-slate-200 rounded-xl p-8 lg:p-10 space-y-6">
                  <p className="text-xs font-semibold text-[#0E7C4B]">
                    Hoàn thành Phần 1 · Sẵn sàng sang Phần 2
                  </p>

                  <div>
                    <h1 className="text-2xl font-bold text-[#13294B] mb-2">
                      Phần 2: Đánh giá Kỹ năng Nói (Speaking)
                    </h1>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Cảm ơn {candidate.learnerName}. Kết quả Phần 1 của bạn đã được ghi nhận. Tiếp
                      theo là bài đánh giá Nói gồm 4 chặng:
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs text-slate-700">
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                      <p className="font-semibold text-slate-900 mb-0.5">01. Phỏng vấn ngắn</p>
                      <p className="text-slate-600">Câu hỏi làm quen và công việc hằng ngày</p>
                    </div>
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                      <p className="font-semibold text-slate-900 mb-0.5">02. Tin nhắn thoại</p>
                      <p className="text-slate-600">Nghe tình huống và để lại lời nhắn trả lời</p>
                    </div>
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                      <p className="font-semibold text-slate-900 mb-0.5">03. Trình bày theo ảnh</p>
                      <p className="text-slate-600">Chọn 2 trong 4 ảnh, so sánh và đề xuất</p>
                    </div>
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                      <p className="font-semibold text-slate-900 mb-0.5">04. Trao đổi mở rộng</p>
                      <p className="text-slate-600">Câu hỏi nối tiếp và phản biện theo trình độ</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setLearnerStage('part2')}
                    className="w-full px-5 py-3 text-sm font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors"
                  >
                    Bắt đầu Phần 2: Speaking
                  </button>
                </section>
              </main>
            )}

          {activeView === 'learner' &&
            learnerStage === 'part2' &&
            candidate &&
            part1Result && (
              <SpeakingTestView
                learnerName={candidate.learnerName}
                part1Result={part1Result}
                examForm={candidate.assignedExamForm}
                demoMode={demoMode}
                onCompleteSpeaking={(responses, evaluation, audioSamples) =>
                  void handleCompleteSpeaking(responses, evaluation, audioSamples)
                }
              />
            )}

          {activeView === 'learner' &&
            learnerStage === 'completed' &&
            latestSubmission && (
              <CompletionView
                submission={latestSubmission}
                isAdminMode={isAdminMode}
                onStartNewTest={() => {
                  setLearnerStage('landing');
                  setPart1Result(null);
                  setLatestSubmission(null);
                }}
                onGoToAdmin={() => navigateToView('admin')}
              />
            )}
        </div>

        <footer className="border-t border-slate-200 bg-white no-print">
          <div className="max-w-[1280px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <span>
              <strong className="text-[#13294B]">Axcela English Placement Test</strong> · Confidence
              for Life
            </span>
            <div className="flex items-center gap-4">
              <span>CEFR Pre-A1 – C1</span>
              {!examInProgress && !isAdminMode && (
                <button
                  type="button"
                  onClick={() => navigateToView('admin')}
                  className="text-slate-400 hover:text-[#13294B] transition-colors"
                >
                  Admin
                </button>
              )}
            </div>
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  );
}
