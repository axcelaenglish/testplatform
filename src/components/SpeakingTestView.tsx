import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Image as ImageIcon,
  Loader2,
  Mic,
  Pause,
  Play,
  ShieldAlert,
  Square,
  Volume2,
} from 'lucide-react';
import { buildIntegratedSpeakingPlan } from '../data/speakingTasks';
import { SPEAKING_FORM_PACKS } from '../data/speakingForms';
import { EXAM_FORMS, pickRandomExamForm } from '../engine/adaptiveEngine';
import { useSpeechAudio, useVoiceRecorder } from '../hooks/useSpeechAudio';
import {
  evaluateSpeakingAssessment,
  generateSpeakingFollowUp,
} from '../services/apiService';
import {
  CEFR_BAND_ORDER,
  ExamFormId,
  Part1Result,
  SpeakingAudioSample,
  SpeakingEvaluationResult,
  SpeakingPartNumber,
  SpeakingPhotoOption,
  SpeakingResponseRecord,
  SpeakingTaskItem,
} from '../types';

interface SpeakingTestViewProps {
  learnerName: string;
  part1Result: Part1Result;
  examForm?: ExamFormId;
  demoMode: boolean;
  previewMode?: boolean;
  startPart?: SpeakingPartNumber;
  photoSetChoice?: 'A' | 'B';
  onExitPreview?: () => void;
  onCompleteSpeaking: (
    responses: SpeakingResponseRecord[],
    evaluation: SpeakingEvaluationResult,
    audioSamples: SpeakingAudioSample[]
  ) => void;
}

type TaskPhase = 'briefing' | 'prep' | 'recording' | 'review';

function inferExamFormFromPart1(part1: Part1Result): ExamFormId | undefined {
  const raw = part1.integrity?.examForm || '';
  return EXAM_FORMS.find((f) => raw.startsWith(f));
}

export function SpeakingTestView({
  learnerName,
  part1Result,
  examForm,
  demoMode,
  previewMode = false,
  startPart,
  photoSetChoice,
  onExitPreview,
  onCompleteSpeaking,
}: SpeakingTestViewProps) {
  const [tasks, setTasks] = useState<SpeakingTaskItem[]>(() => {
    if (previewMode && (startPart || photoSetChoice)) {
      const plan = buildIntegratedSpeakingPlan(
        part1Result.part1Band,
        photoSetChoice,
        part1Result.testMode ?? 'standard'
      );
      return startPart ? plan.filter((t) => t.part >= startPart) : plan;
    }

    // Use the dedicated 10-question Speaking Form (Form A–E, Pre-A1 → C1, diverse task types)
    const resolvedForm: ExamFormId =
      examForm ?? inferExamFormFromPart1(part1Result) ?? pickRandomExamForm();
    const tenTasks = SPEAKING_FORM_PACKS[resolvedForm].tasks;

    if (part1Result.testMode === 'comprehensive') {
      return tenTasks;
    }
    return [tenTasks[0], tenTasks[1], tenTasks[3], tenTasks[4], tenTasks[6], tenTasks[7]];
  });
  const [taskIdx, setTaskIdx] = useState(0);
  const [phase, setPhase] = useState<TaskPhase>('briefing');
  const [prepRemaining, setPrepRemaining] = useState(0);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [part3ChosenPhotos, setPart3ChosenPhotos] = useState<SpeakingPhotoOption[]>([]);
  const [responses, setResponses] = useState<SpeakingResponseRecord[]>([]);
  const [audioSamples, setAudioSamples] = useState<SpeakingAudioSample[]>([]);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [aiBusyMessage, setAiBusyMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pasteWarning, setPasteWarning] = useState<string | null>(null);

  const prepIntervalRef = useRef<number | null>(null);
  const currentTask = tasks[taskIdx];

  const speechRate = useMemo(() => {
    const idx = CEFR_BAND_ORDER.indexOf(part1Result.part1Band);
    if (idx <= 2) return 0.9;
    if (idx <= 5) return 0.98;
    return 1.04;
  }, [part1Result.part1Band]);

  const audio = useSpeechAudio(currentTask?.audioScript, {
    voice: currentTask?.audioVoice || 'Kore',
    style:
      currentTask?.audioStyle ||
      'Warm, natural, articulate international English speaking examiner',
    rate: speechRate,
    maxPlays: previewMode ? 10 : 2,
    resetKey: currentTask?.id,
    useBrowserOnly: demoMode,
  });

  const handleAutoStopRecording = useCallback(() => {
    setPhase('review');
  }, []);

  const recorder = useVoiceRecorder(
    currentTask?.responseSeconds ?? 45,
    handleAutoStopRecording
  );

  const clearPrepTimer = useCallback(() => {
    if (prepIntervalRef.current !== null) {
      window.clearInterval(prepIntervalRef.current);
      prepIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearPrepTimer();
  }, [clearPrepTimer]);

  // Anti-copy protection on speaking prompts during live candidate session
  useEffect(() => {
    if (previewMode) return;
    const blockCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      setPasteWarning('Copying speaking prompts is disabled during the live exam.');
      window.setTimeout(() => setPasteWarning(null), 4000);
    };
    document.addEventListener('copy', blockCopy);
    return () => document.removeEventListener('copy', blockCopy);
  }, [previewMode]);

  useEffect(() => {
    clearPrepTimer();
    recorder.resetRecorder();
    setPhase('briefing');
    setPrepRemaining(currentTask?.prepSeconds ?? 0);
    setSelectedPhotoIds([]);
    setErrorMessage(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskIdx]);

  const beginRecordingNow = async () => {
    clearPrepTimer();
    audio.stop();
    setPhase('recording');
    await recorder.startRecording();
  };

  const beginPrepOrRecord = () => {
    if (
      currentTask.requirePhotoSelectionCount &&
      selectedPhotoIds.length < currentTask.requirePhotoSelectionCount
    ) {
      setErrorMessage(
        `Please select ${currentTask.requirePhotoSelectionCount} photographs before starting.`
      );
      return;
    }
    setErrorMessage(null);
    audio.stop();

    if (currentTask.prepSeconds <= 0) {
      void beginRecordingNow();
      return;
    }

    setPhase('prep');
    setPrepRemaining(currentTask.prepSeconds);
    clearPrepTimer();
    let remaining = currentTask.prepSeconds;
    prepIntervalRef.current = window.setInterval(() => {
      remaining -= 1;
      setPrepRemaining(remaining);
      if (remaining <= 0) {
        clearPrepTimer();
        void beginRecordingNow();
      }
    }, 1000);
  };

  const handleStopRecording = () => {
    void recorder.stopRecording();
    setPhase('review');
  };

  const togglePhotoSelection = (photoId: string) => {
    const limit = currentTask.requirePhotoSelectionCount ?? 2;
    setSelectedPhotoIds((prev) => {
      if (prev.includes(photoId)) {
        return prev.filter((id) => id !== photoId);
      }
      if (prev.length >= limit) {
        return [...prev.slice(1), photoId];
      }
      return [...prev, photoId];
    });
  };

  const handleConfirmAndAdvance = async () => {
    if (!currentTask) return;
    if (
      currentTask.requirePhotoSelectionCount &&
      selectedPhotoIds.length < currentTask.requirePhotoSelectionCount
    ) {
      setErrorMessage(
        `Please select ${currentTask.requirePhotoSelectionCount} photographs to continue.`
      );
      return;
    }

    const stoppedClip = await recorder.stopRecording();
    audio.stop();
    clearPrepTimer();
    setErrorMessage(null);

    let chosenPhotosForRecord = part3ChosenPhotos;
    if (currentTask.part === 3 && currentTask.photoOptions) {
      chosenPhotosForRecord = currentTask.photoOptions.filter((p) =>
        selectedPhotoIds.includes(p.id)
      );
      setPart3ChosenPhotos(chosenPhotosForRecord);
    }

    // Store compact voice recordings for ALL Speaking parts (up to 6 clips) for Gemini grading & Admin replay
    const effectiveBase64 = stoppedClip?.base64 || recorder.audioBase64;
    const effectiveMime = stoppedClip?.mimeType || recorder.audioMimeType;
    let nextAudioSamples = audioSamples;
    if (effectiveBase64 && effectiveMime) {
      const sample: SpeakingAudioSample = {
        taskId: currentTask.id,
        partLabel: currentTask.partLabel,
        mimeType: effectiveMime,
        base64: effectiveBase64,
      };
      nextAudioSamples = [...audioSamples.filter((a) => a.taskId !== sample.taskId), sample].slice(
        -6
      );
      setAudioSamples(nextAudioSamples);
    }

    const record: SpeakingResponseRecord = {
      taskId: currentTask.id,
      assetId: currentTask.assetId,
      part: currentTask.part,
      partLabel: currentTask.partLabel,
      diagnosticLevel: currentTask.diagnosticLevel,
      assessed: currentTask.assessed,
      prompt: currentTask.prompt,
      assessorFocus: currentTask.assessorFocus,
      transcript: recorder.transcript.trim(),
      durationSeconds: recorder.elapsedSeconds,
      hasAudio: Boolean(effectiveBase64),
      audioMimeType: effectiveMime || undefined,
      selectedPhotoIds:
        chosenPhotosForRecord.length > 0
          ? chosenPhotosForRecord.map((p) => p.id)
          : undefined,
      selectedPhotoTitles:
        chosenPhotosForRecord.length > 0
          ? chosenPhotosForRecord.map((p) => p.title)
          : undefined,
    };

    const nextResponses = [...responses, record];
    setResponses(nextResponses);

    const nextIdx = taskIdx + 1;

    if (nextIdx < tasks.length) {
      const upcoming = tasks[nextIdx];
      if (upcoming.isDynamicFollowUp) {
        const turnNumber = upcoming.id === 'sp-p4-1' ? 1 : 2;
        const part3Rec = nextResponses.find((r) => r.part === 3);
        const part4Turn1Rec = nextResponses.find((r) => r.taskId === 'sp-p4-1');

        setAiBusyMessage(
          turnNumber === 1
            ? 'Examiner is preparing your follow-up question...'
            : 'Examiner is preparing the next discussion question...'
        );
        try {
          const generated = await generateSpeakingFollowUp({
            anchorBand: part1Result.part1Band,
            turnNumber,
            selectedPhotoTitles: chosenPhotosForRecord.map((p) => p.title),
            part3Transcript: part3Rec?.transcript || '',
            part4Turn1Prompt: part4Turn1Rec?.prompt,
            part4Turn1Transcript: part4Turn1Rec?.transcript,
            demoMode,
          });
          setTasks((prev) =>
            prev.map((t, i) =>
              i === nextIdx
                ? {
                    ...t,
                    prompt: generated.question,
                    audioScript: generated.question,
                    diagnosticLevel: generated.diagnosticLevel || t.diagnosticLevel,
                    assessorFocus: generated.assessorFocus || t.assessorFocus,
                  }
                : t
            )
          );
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : 'Unable to fetch dynamic follow-up.';
          setErrorMessage(`Notice: ${msg} Continuing with standard follow-up question.`);
        } finally {
          setAiBusyMessage(null);
        }
      }

      setTaskIdx(nextIdx);
      return;
    }

    // Completed all speaking items -> Evaluate with Gemini (Multimodal Audio + Transcript)
    setAiBusyMessage(
      'Evaluating your voice recordings and speaking responses to generate your CEFR diagnostic report...'
    );
    try {
      const evaluation = await evaluateSpeakingAssessment({
        learnerName,
        part1Result,
        speakingResponses: nextResponses,
        audioSamples: nextAudioSamples,
        demoMode,
      });

      const evalByTaskId = new Map(
        (evaluation.itemEvaluations || []).map((ev) => [ev.taskId, ev])
      );
      const enrichedResponses: SpeakingResponseRecord[] = nextResponses.map((r) => {
        const itemEv = evalByTaskId.get(r.taskId);
        if (!itemEv) return r;
        const aiText = itemEv.verbatimTranscript?.trim() || '';
        const mergedTranscript =
          r.transcript || (aiText && aiText !== '(No speech detected)' ? aiText : '');
        return {
          ...r,
          transcript: mergedTranscript,
          aiTranscript: aiText || undefined,
          aiEvaluation: itemEv,
        };
      });

      onCompleteSpeaking(enrichedResponses, evaluation, nextAudioSamples);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Evaluation request failed.';
      setErrorMessage(
        `${msg} Please retry submitting below or check your API key in Settings > Secrets.`
      );
      setResponses(responses);
      setAiBusyMessage(null);
    }
  };

  if (!currentTask) return null;

  const responseRemaining = Math.max(
    0,
    currentTask.responseSeconds - recorder.elapsedSeconds
  );

  return (
    <main className={`max-w-[1160px] mx-auto px-6 py-8 ${previewMode ? '' : 'select-none'}`}>
      {/* Admin Live Sandbox Banner */}
      {previewMode && (
        <div className="mb-5 px-4 py-3 bg-slate-900 text-white rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
          <span>
            Admin Speaking Sandbox · Anchor {part1Result.part1Band} · Target:{' '}
            {currentTask.diagnosticLevel} ({currentTask.assetId})
          </span>
          {onExitPreview && (
            <button
              type="button"
              onClick={() => {
                audio.stop();
                void recorder.stopRecording();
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

      {/* Clean Official Proctored Speaking Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-6 border-b border-slate-200">
        <div>
          <p className="text-xs text-slate-500">Part 2 · Speaking Assessment · {learnerName}</p>
          <h1 className="font-display text-xl font-semibold text-slate-900 mt-0.5">
            {currentTask.partLabel}
          </h1>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono-tabular text-slate-600">
          <span>
            Task {taskIdx + 1} / {tasks.length}
          </span>
          <span aria-hidden="true">·</span>
          <span>Prep {currentTask.prepSeconds}s</span>
          <span aria-hidden="true">·</span>
          <span>Speak {currentTask.responseSeconds}s</span>
        </div>
      </div>

      {/* Stage Stepper */}
      <div className="grid grid-cols-4 gap-3 mb-7">
        {[
          { num: 1, label: '1. Interview' },
          { num: 2, label: '2. Voice Message' },
          { num: 3, label: '3. Extended Talk' },
          { num: 4, label: '4. Follow-up' },
        ].map((st) => {
          const active = currentTask.part === st.num;
          const done = currentTask.part > st.num;
          return (
            <div
              key={st.num}
              className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium whitespace-nowrap truncate ${
                active
                  ? 'bg-[#13294B] text-white border-[#13294B]'
                  : done
                  ? 'bg-slate-100 text-slate-800 border-slate-200'
                  : 'bg-white text-slate-400 border-slate-200'
              }`}
            >
              {st.label}
            </div>
          );
        })}
      </div>

      {aiBusyMessage && (
        <div className="mb-6 p-5 bg-white border border-[#13294B]/25 rounded-xl flex items-center gap-3.5 text-sm text-[#13294B]">
          <Loader2 className="w-5 h-5 animate-spin shrink-0" />
          <span className="font-medium">{aiBusyMessage}</span>
        </div>
      )}

      {pasteWarning && (
        <div className="mb-5 p-3.5 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-2.5 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{pasteWarning}</span>
        </div>
      )}

      {errorMessage && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-sm text-amber-900">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Two-Zone Speaking Exam Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT ZONE: Multimodal Audio + Visual Prompt */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-7">
          <h2 className="font-display text-lg lg:text-xl font-semibold text-slate-900 leading-snug mb-5">
            {currentTask.prompt}
          </h2>

          {/* Natural Gemini TTS Audio Prompt */}
          {currentTask.audioScript && (
            <div className="mb-6 p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={audio.play}
                    disabled={
                      audio.isLoading ||
                      phase === 'recording' ||
                      (!audio.isPlaying && audio.playsUsed >= audio.maxPlays)
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors disabled:bg-slate-300 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                  >
                    {audio.isLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Preparing Audio...</span>
                      </>
                    ) : audio.isPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>
                          {audio.playsUsed === 0
                            ? `Listen: ${currentTask.audioSpeakerLabel || 'Audio Prompt'}`
                            : audio.playsUsed < audio.maxPlays
                            ? `Replay Audio (${audio.maxPlays - audio.playsUsed} left)`
                            : 'Audio Limit Reached'}
                        </span>
                      </>
                    )}
                  </button>

                  <div className="flex items-end gap-1 h-5" aria-hidden="true">
                    {[0.4, 0.85, 0.55, 1, 0.6, 0.9, 0.45].map((h, i) => (
                      <span
                        key={i}
                        className={`w-1 rounded-full ${
                          audio.isPlaying ? 'bg-[#13294B] animate-audio-bar' : 'bg-slate-300'
                        }`}
                        style={{
                          height: `${Math.round(h * 18)}px`,
                          animationDelay: `${i * 80}ms`,
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs font-mono-tabular text-slate-500">
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>
                    {previewMode
                      ? `Plays: ${audio.playsUsed}`
                      : `${audio.playsUsed}/${audio.maxPlays} plays`}
                  </span>
                </div>
              </div>

              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2563EB] transition-all duration-150"
                  style={{ width: `${audio.progress}%` }}
                />
              </div>
            </div>
          )}

          {/* Task Bullet Points */}
          {currentTask.instructions && currentTask.instructions.length > 0 && (
            <div className="mb-6 p-4 bg-white border border-slate-200 rounded-lg">
              <p className="text-xs font-semibold text-slate-700 mb-2">
                In your response, make sure to cover:
              </p>
              <ul className="space-y-1.5 text-sm text-slate-700">
                {currentTask.instructions.map((bullet, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-mono-tabular text-xs font-semibold text-[#13294B] mt-0.5">
                      0{idx + 1}.
                    </span>
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* PART 3: INTERACTIVE 2-OF-4 PHOTOGRAPH SELECTOR */}
          {currentTask.photoOptions && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-semibold text-slate-700">
                  Select {currentTask.requirePhotoSelectionCount ?? 2} photographs to describe and
                  compare:
                </p>
                <span className="font-mono-tabular text-xs font-semibold text-[#13294B]">
                  Selected {selectedPhotoIds.length}/{currentTask.requirePhotoSelectionCount ?? 2}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {currentTask.photoOptions.map((photo) => {
                  const selected = selectedPhotoIds.includes(photo.id);
                  const broken = brokenImages[photo.id];
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      disabled={phase === 'recording'}
                      onClick={() => togglePhotoSelection(photo.id)}
                      className={`text-left rounded-xl overflow-hidden border-2 transition-all disabled:opacity-85 ${
                        selected
                          ? 'border-[#13294B] ring-2 ring-[#13294B]/20'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="aspect-[4/3] w-full bg-slate-100 relative overflow-hidden">
                        {!broken ? (
                          <img
                            src={photo.imageUrl}
                            alt={photo.alt}
                            referrerPolicy="no-referrer"
                            draggable={false}
                            onError={() =>
                              setBrokenImages((prev) => ({ ...prev, [photo.id]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-slate-500">
                            <ImageIcon className="w-6 h-6 mb-1" />
                            <span className="text-xs">{photo.title}</span>
                          </div>
                        )}
                        {selected && (
                          <div className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[#13294B] text-white flex items-center justify-center shadow-sm">
                            <Check className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="p-3 bg-white">
                        <p className="text-xs font-semibold text-slate-900">{photo.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                          {photo.caption}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* PART 4: SELECTED PHOTOS CONTEXT */}
          {currentTask.showSelectedPhotosContext && part3ChosenPhotos.length > 0 && (
            <div className="mt-4 pt-5 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-500 mb-3">
                Your selected photographs from Part 3:
              </p>
              <div className="grid grid-cols-2 gap-3">
                {part3ChosenPhotos.map((photo) => (
                  <div
                    key={photo.id}
                    className="rounded-lg overflow-hidden border border-slate-200 bg-slate-50"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden">
                      <img
                        src={photo.imageUrl}
                        alt={photo.alt}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="px-2.5 py-2 text-xs font-medium text-slate-700 truncate">
                      {photo.title}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT ZONE: Prep/Response Timers, Voice Recorder & Live Transcript */}
        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#13294B]" />
                {phase === 'prep'
                  ? 'Preparation Time'
                  : phase === 'recording'
                  ? 'Recording Voice'
                  : phase === 'review'
                  ? 'Response Recorded'
                  : 'Ready'}
              </span>
              <span
                className={`font-mono-tabular text-lg font-semibold ${
                  phase === 'recording'
                    ? 'text-red-700'
                    : phase === 'prep'
                    ? 'text-amber-700'
                    : 'text-slate-900'
                }`}
              >
                {phase === 'prep'
                  ? `00:${String(prepRemaining).padStart(2, '0')}`
                  : phase === 'recording'
                  ? `00:${String(responseRemaining).padStart(2, '0')}`
                  : `00:${String(currentTask.responseSeconds).padStart(2, '0')}`}
              </span>
            </div>

            <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  phase === 'recording'
                    ? 'bg-red-600'
                    : phase === 'prep'
                    ? 'bg-amber-500'
                    : 'bg-[#13294B]'
                }`}
                style={{
                  width:
                    phase === 'prep' && currentTask.prepSeconds > 0
                      ? `${
                          ((currentTask.prepSeconds - prepRemaining) /
                            currentTask.prepSeconds) *
                          100
                        }%`
                      : phase === 'recording'
                      ? `${Math.min(
                          100,
                          (recorder.elapsedSeconds / currentTask.responseSeconds) * 100
                        )}%`
                      : phase === 'review'
                      ? '100%'
                      : '0%',
                }}
              />
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap gap-3">
            {phase === 'briefing' && (
              <>
                {currentTask.prepSeconds > 0 ? (
                  <button
                    type="button"
                    disabled={Boolean(aiBusyMessage)}
                    onClick={beginPrepOrRecord}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors whitespace-nowrap"
                  >
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>Start {currentTask.prepSeconds}s Prep</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={Boolean(aiBusyMessage)}
                  onClick={() => {
                    if (
                      currentTask.requirePhotoSelectionCount &&
                      selectedPhotoIds.length < currentTask.requirePhotoSelectionCount
                    ) {
                      setErrorMessage(
                        `Please select ${currentTask.requirePhotoSelectionCount} photographs before recording.`
                      );
                      return;
                    }
                    void beginRecordingNow();
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    currentTask.prepSeconds > 0
                      ? 'text-slate-800 bg-white border border-slate-300 hover:bg-slate-50'
                      : 'text-white bg-[#13294B] hover:bg-[#0C1C36]'
                  }`}
                >
                  <Mic className="w-4 h-4 shrink-0" />
                  <span>Record Now</span>
                </button>
              </>
            )}

            {phase === 'prep' && (
              <button
                type="button"
                onClick={() => void beginRecordingNow()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors"
              >
                <Mic className="w-4 h-4 shrink-0" />
                <span>Skip Prep & Start Speaking</span>
              </button>
            )}

            {phase === 'recording' && (
              <button
                type="button"
                onClick={handleStopRecording}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
              >
                <Square className="w-4 h-4 shrink-0" />
                <span>Stop Recording</span>
              </button>
            )}

            {phase === 'review' && (
              <button
                type="button"
                disabled={Boolean(aiBusyMessage)}
                onClick={() => void beginRecordingNow()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
              >
                <Mic className="w-3.5 h-3.5 shrink-0" />
                <span>Re-record Response</span>
              </button>
            )}
          </div>

          {recorder.micError && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 leading-relaxed">
              {recorder.micError}
            </p>
          )}

          {/* Transcript Box (Blocks external paste in candidate mode) */}
          <div className="select-text">
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="speakingTranscript"
                className="text-xs font-medium text-slate-700"
              >
                Live Spoken Transcript
              </label>
              <span className="font-mono-tabular text-xs text-slate-500">
                {recorder.audioBase64 ? 'Voice Audio Captured · ' : ''}
                {recorder.transcript.trim().split(/\s+/).filter(Boolean).length} words
              </span>
            </div>
            <textarea
              id="speakingTranscript"
              rows={5}
              value={recorder.transcript}
              onChange={(e) => recorder.setTranscript(e.target.value)}
              onPaste={(e) => {
                if (!previewMode) {
                  e.preventDefault();
                  setPasteWarning(
                    'Pasting pre-written scripts is disabled during the live speaking exam.'
                  );
                  window.setTimeout(() => setPasteWarning(null), 4000);
                }
              }}
              placeholder="Speak clearly into your microphone. Live transcription appears here automatically."
              className="w-full px-3.5 py-3 text-sm text-slate-800 bg-white border border-slate-300 rounded-lg leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
            />
          </div>

          <div className="pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={Boolean(aiBusyMessage) || phase === 'recording'}
              onClick={() => void handleConfirmAndAdvance()}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors disabled:bg-slate-300 disabled:cursor-not-allowed"
            >
              {aiBusyMessage ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>Processing...</span>
                </>
              ) : (
                <>
                  <span>
                    {taskIdx + 1 === tasks.length
                      ? previewMode
                        ? 'Finish & Evaluate Sandbox'
                        : 'Finish & Submit Assessment'
                      : 'Next Task'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </>
              )}
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
}
