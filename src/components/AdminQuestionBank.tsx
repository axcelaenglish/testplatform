import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileJson,
  Headphones,
  Loader2,
  PenLine,
  Play,
  RotateCcw,
  Search,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { DEFAULT_QUESTION_BANK } from '../data/questionBank';
import { ALL_50_SPEAKING_TASKS, SPEAKING_FORM_PACKS } from '../data/speakingForms';
import { EXAM_FORMS, inferFormIdFromQuestion } from '../engine/adaptiveEngine';
import { CORE_TIER_ORDER, CoreTier, ExamFormId, ObjectiveSkill, QuestionItem } from '../types';

interface AdminQuestionBankProps {
  questionBank: QuestionItem[];
  savingBank: boolean;
  bankStatusMsg: { type: 'success' | 'error'; text: string } | null;
  audioError: string | null;
  playingAudioId: string | null;
  loadingAudioId: string | null;
  onDismissAudioError: () => void;
  onPlayQuestionAudio: (q: QuestionItem) => Promise<void>;
  onTestSingleQuestion: (q: QuestionItem) => void;
  onTestTierBlock: (tier: CoreTier, examForm?: ExamFormId) => void;
  onDeleteQuestion: (id: string) => Promise<void>;
  onResetBank: () => Promise<void>;
  onDownloadTemplate: () => void;
  onExportJson: () => void;
  onImportJson: (rawText: string, mode: 'merge' | 'replace') => Promise<void>;
}

const SKILL_META: Record<
  ObjectiveSkill,
  { label: string; short: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  listening: {
    label: 'Listening',
    short: 'Listening',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    icon: Headphones,
  },
  reading: {
    label: 'Reading',
    short: 'Reading',
    badgeClass: 'bg-indigo-50 text-[#13294B] border-indigo-200',
    icon: BookOpen,
  },
  use_of_english: {
    label: 'Use of English',
    short: 'Use of English',
    badgeClass: 'bg-[#E6F5EE] text-[#0E7C4B] border-[#0E7C4B]/25',
    icon: PenLine,
  },
};

const TYPE_LABEL: Record<QuestionItem['type'], string> = {
  mcq: 'Trắc nghiệm',
  image_choice: 'Nghe + 4 Ảnh',
  fill_blank: 'Điền từ',
  context_cloze: 'Đoạn văn Cloze',
};

const SKILL_ORDER: Record<ObjectiveSkill, number> = {
  listening: 0,
  reading: 1,
  use_of_english: 2,
};

export function AdminQuestionBank({
  questionBank,
  savingBank,
  bankStatusMsg,
  audioError,
  playingAudioId,
  loadingAudioId,
  onDismissAudioError,
  onPlayQuestionAudio,
  onTestSingleQuestion,
  onTestTierBlock,
  onDeleteQuestion,
  onResetBank,
  onDownloadTemplate,
  onExportJson,
  onImportJson,
}: AdminQuestionBankProps) {
  const [bankSection, setBankSection] = useState<'objective' | 'speaking'>('objective');
  const [speakingForm, setSpeakingForm] = useState<ExamFormId | 'ALL'>('Form A');
  const [expandedSpeakingIds, setExpandedSpeakingIds] = useState<Record<string, boolean>>({});

  // Default to Form A so the user sees a clean 108-question set (Câu 1 → Câu 108) immediately
  const [selectedForm, setSelectedForm] = useState<ExamFormId | 'ALL'>('Form A');
  const [selectedSkill, setSelectedSkill] = useState<ObjectiveSkill | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Lean by default: details collapsed so all questions scan cleanly top-to-bottom
  const [expandAll, setExpandAll] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Collapsible JSON tools drawer
  const [showTools, setShowTools] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');

  const formCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: questionBank.length };
    for (const f of EXAM_FORMS) counts[f] = 0;
    for (const q of questionBank) {
      const f = inferFormIdFromQuestion(q);
      if (f && counts[f] !== undefined) counts[f] += 1;
    }
    return counts;
  }, [questionBank]);

  // Filter & sort questions cleanly by Tier -> Skill -> ID
  const filteredQuestions = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return questionBank
      .filter((item) => {
        const form = inferFormIdFromQuestion(item);
        if (selectedForm !== 'ALL' && form !== selectedForm) {
          return false;
        }
        if (selectedSkill !== 'ALL' && item.skill !== selectedSkill) return false;
        if (!qLower) return true;
        return (
          item.prompt.toLowerCase().includes(qLower) ||
          item.id.toLowerCase().includes(qLower) ||
          item.correctAnswer.toLowerCase().includes(qLower) ||
          item.learningPoint.toLowerCase().includes(qLower) ||
          (item.audioScript || '').toLowerCase().includes(qLower) ||
          (item.contextText || '').toLowerCase().includes(qLower)
        );
      })
      .sort((a, b) => {
        const tierDiff = CORE_TIER_ORDER.indexOf(a.tier) - CORE_TIER_ORDER.indexOf(b.tier);
        if (tierDiff !== 0) return tierDiff;
        const skillDiff = SKILL_ORDER[a.skill] - SKILL_ORDER[b.skill];
        if (skillDiff !== 0) return skillDiff;
        return a.id.localeCompare(b.id);
      });
  }, [questionBank, selectedForm, selectedSkill, searchQuery]);

  // Group into ordered CEFR Tiers with sequential numbering (Câu 1 → Câu X)
  const groupedTiers = useMemo(() => {
    let runningNumber = 1;
    const groups: Array<{
      tier: CoreTier;
      startNum: number;
      endNum: number;
      counts: { listening: number; reading: number; use_of_english: number };
      items: Array<{ question: QuestionItem; num: number }>;
    }> = [];

    for (const tier of CORE_TIER_ORDER) {
      const tierItems = filteredQuestions.filter((q) => q.tier === tier);
      if (tierItems.length === 0) continue;
      const startNum = runningNumber;
      const numbered = tierItems.map((question) => ({ question, num: runningNumber++ }));
      const endNum = runningNumber - 1;
      groups.push({
        tier,
        startNum,
        endNum,
        counts: {
          listening: tierItems.filter((q) => q.skill === 'listening').length,
          reading: tierItems.filter((q) => q.skill === 'reading').length,
          use_of_english: tierItems.filter((q) => q.skill === 'use_of_english').length,
        },
        items: numbered,
      });
    }
    return groups;
  }, [filteredQuestions]);

  const isRowExpanded = (id: string) => (id in expandedIds ? expandedIds[id] : expandAll);

  const toggleRow = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !isRowExpanded(id) }));
  };

  const toggleGroup = (tier: CoreTier) => {
    setCollapsedGroups((prev) => ({ ...prev, [tier]: !prev[tier] }));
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

  const visibleSpeakingTasks = useMemo(() => {
    if (speakingForm === 'ALL') return ALL_50_SPEAKING_TASKS;
    return SPEAKING_FORM_PACKS[speakingForm].tasks.map((t) => ({
      ...t,
      formId: speakingForm,
    }));
  }, [speakingForm]);

  return (
    <div className="space-y-4">
      {/* Top Section Switcher: Objective (5x108 = 540) vs Speaking (5x10 = 50) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-200/70 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setBankSection('objective')}
            className={`px-4 py-1.5 rounded-md font-semibold transition-colors ${
              bankSection === 'objective'
                ? 'bg-white text-[#13294B] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Objective · {questionBank.length} câu (5 bộ × 108)
          </button>
          <button
            type="button"
            onClick={() => setBankSection('speaking')}
            className={`px-4 py-1.5 rounded-md font-semibold transition-colors ${
              bankSection === 'speaking'
                ? 'bg-white text-[#0E7C4B] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Speaking riêng · {ALL_50_SPEAKING_TASKS.length} câu (5 bộ × 10)
          </button>
        </div>
      </div>

      {/* ==================== SPEAKING 5×10 BANK VIEWER ==================== */}
      {bankSection === 'speaking' ? (
        <div className="space-y-4">
          <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {EXAM_FORMS.map((formId) => {
                  const active = speakingForm === formId;
                  return (
                    <button
                      key={formId}
                      type="button"
                      onClick={() => setSpeakingForm(formId)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                        active
                          ? 'bg-[#13294B] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <span>{formId}</span>
                      <span
                        className={`font-mono-tabular text-[11px] px-1.5 rounded ${
                          active ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                        }`}
                      >
                        10
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setSpeakingForm('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    speakingForm === 'ALL'
                      ? 'bg-[#0E7C4B] text-white font-semibold'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Tất cả (50)
                </button>
              </div>
              <span className="text-xs text-slate-500">
                {speakingForm === 'ALL'
                  ? '5 bộ Speaking độc lập · Từ dễ (Pre-A1) đến khó (C1)'
                  : `${speakingForm}: ${SPEAKING_FORM_PACKS[speakingForm].themeLabel}`}
              </span>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
            {visibleSpeakingTasks.map((task, idx) => {
              const expanded = Boolean(expandedSpeakingIds[task.id]);
              return (
                <div key={task.id} className="hover:bg-slate-50/50 transition-colors">
                  <div
                    onClick={() =>
                      setExpandedSpeakingIds((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                    }
                    className="px-4 py-3.5 flex items-start justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span className="font-mono-tabular text-xs font-bold text-[#13294B] bg-slate-100 px-2 py-0.5 rounded shrink-0 mt-0.5 min-w-[54px] text-center">
                        Câu {speakingForm === 'ALL' ? idx + 1 : task.itemNumber}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {speakingForm === 'ALL' && (
                            <span className="font-mono-tabular font-bold text-[#13294B] bg-slate-100 px-2 py-0.5 rounded">
                              {task.formId}
                            </span>
                          )}
                          <span className="font-mono-tabular font-semibold px-2 py-0.5 rounded bg-[#E6F5EE] text-[#0E7C4B]">
                            {task.diagnosticLevel}
                          </span>
                          <span className="font-medium text-slate-600">{task.partLabel}</span>
                          <span className="text-slate-400">
                            · Chuẩn bị {task.prepSeconds}s · Nói {task.responseSeconds}s
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-900 leading-snug whitespace-pre-line">
                          {task.prompt}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="p-1 text-slate-400 hover:text-[#13294B] shrink-0"
                    >
                      {expanded ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {expanded && (
                    <div className="px-4 pb-4 pt-1 ml-0 sm:ml-[66px] space-y-3 text-xs">
                      {task.audioScript && (
                        <div className="p-3 bg-sky-50/50 border border-sky-200/70 rounded-lg space-y-1">
                          <p className="font-semibold text-sky-900">
                            {task.audioSpeakerLabel || 'Examiner Audio'} ({task.audioVoice || 'Kore'})
                          </p>
                          <p className="text-slate-700 leading-relaxed">“{task.audioScript}”</p>
                        </div>
                      )}
                      {task.instructions && task.instructions.length > 0 && (
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                          <p className="font-semibold text-slate-800">Hướng dẫn cho thí sinh:</p>
                          <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                            {task.instructions.map((line, i) => (
                              <li key={i}>{line}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {task.photoOptions && task.photoOptions.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {task.photoOptions.map((photo) => (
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
                              <p className="p-2 font-medium text-slate-800">{photo.title}</p>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg space-y-1">
                        <p className="text-slate-700">
                          <strong className="text-slate-900">Tiêu chí đánh giá:</strong>{' '}
                          {task.assessorFocus}
                        </p>
                        <p className="text-slate-600">
                          <strong className="text-slate-900">Kỳ vọng đầu ra:</strong>{' '}
                          {task.expectedEvidence}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </div>
      ) : (
        <>
          {/* Compact Sticky-Style Control Bar: Exam Form Tabs + Filters + Tools */}
          <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        {/* Row 1: Exam Form Selector Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {EXAM_FORMS.map((formId) => {
              const active = selectedForm === formId;
              return (
                <button
                  key={formId}
                  type="button"
                  onClick={() => setSelectedForm(formId)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#13294B] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <span>{formId}</span>
                  <span
                    className={`font-mono-tabular text-[11px] px-1.5 py-0.2 rounded ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                    }`}
                  >
                    {formCounts[formId] ?? 0}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedForm('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                selectedForm === 'ALL'
                  ? 'bg-[#0E7C4B] text-white font-semibold'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Tất cả ({formCounts.ALL})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !expandAll;
                setExpandAll(next);
                setExpandedIds({});
              }}
              className="px-3 py-1.5 text-xs font-medium text-[#13294B] bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
            >
              {expandAll ? 'Thu gọn chi tiết' : 'Mở hết chi tiết'}
            </button>
            <button
              type="button"
              onClick={() => setShowTools((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import / Export</span>
            </button>
          </div>
        </div>

        {/* Row 2: Search + Skill Filter Pills + Jump-to-Tier */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm câu hỏi, đáp án, audio script, mã câu..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#13294B]"
              />
            </div>

            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg text-xs">
              {(
                [
                  { id: 'ALL', label: 'Mọi kỹ năng' },
                  { id: 'listening', label: 'Listening' },
                  { id: 'reading', label: 'Reading' },
                  { id: 'use_of_english', label: 'Use of English' },
                ] as const
              ).map((sk) => (
                <button
                  key={sk.id}
                  type="button"
                  onClick={() => setSelectedSkill(sk.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    selectedSkill === sk.id
                      ? 'bg-white text-[#13294B] shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sk.label}
                </button>
              ))}
            </div>
          </div>

          <div className="text-xs text-slate-500">
            Đang xem{' '}
            <strong className="font-mono-tabular text-[#13294B]">
              {selectedForm === 'ALL' ? '5 bộ đề' : selectedForm}
            </strong>{' '}
            ·{' '}
            <strong className="font-mono-tabular text-[#0E7C4B]">{filteredQuestions.length}</strong>{' '}
            câu hỏi
          </div>
        </div>

        {/* Optional Collapsible JSON Import / Export Bar */}
        {showTools && (
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#13294B]">
                Quản lý dữ liệu ngân hàng câu hỏi (JSON)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Chọn file .json</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={onDownloadTemplate}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  <span>Mẫu JSON</span>
                </button>
                <button
                  type="button"
                  onClick={onExportJson}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Xuất JSON</span>
                </button>
                <button
                  type="button"
                  disabled={savingBank}
                  onClick={() => void onResetBank()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Khôi phục ({DEFAULT_QUESTION_BANK.length})</span>
                </button>
              </div>
            </div>

            <textarea
              rows={4}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              placeholder='Dán mảng JSON câu hỏi vào đây để nhập hàng loạt...'
              className="w-full p-3 font-mono-tabular text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#13294B]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4 text-xs text-slate-700">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="qbImportMode"
                    checked={importMode === 'merge'}
                    onChange={() => setImportMode('merge')}
                  />
                  <span>Gộp thêm vào bộ đề hiện có</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="qbImportMode"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                  />
                  <span>Thay thế toàn bộ</span>
                </label>
              </div>
              <button
                type="button"
                disabled={savingBank || !importJsonText.trim()}
                onClick={() => void onImportJson(importJsonText, importMode)}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] disabled:opacity-50"
              >
                {savingBank ? 'Đang lưu...' : 'Import JSON'}
              </button>
            </div>
          </div>
        )}
      </section>

      {bankStatusMsg && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs font-medium ${
            bankStatusMsg.type === 'success'
              ? 'bg-[#ECFDF5] border-[#0E7C4B]/30 text-[#0A663D]'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {bankStatusMsg.text}
        </div>
      )}

      {audioError && (
        <div className="px-4 py-2.5 rounded-lg border bg-amber-50 border-amber-200 text-amber-900 text-xs flex items-center justify-between">
          <span>Audio note: {audioError}</span>
          <button type="button" onClick={onDismissAudioError} className="font-semibold underline">
            Đóng
          </button>
        </div>
      )}

      {/* Grouped CEFR Tier Sections — Clean Top-to-Bottom Câu 1 → Câu X */}
      {groupedTiers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-400">
          Không có câu hỏi nào khớp với bộ lọc hiện tại.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedTiers.map((group) => {
            const isGroupCollapsed = Boolean(collapsedGroups[group.tier]);
            return (
              <section
                key={group.tier}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                {/* Lean Group Header */}
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.tier)}
                    className="flex items-center gap-2.5 text-left group"
                  >
                    {isGroupCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#13294B]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-[#13294B]" />
                    )}
                    <span className="px-2.5 py-0.5 rounded-md text-xs font-mono-tabular font-bold bg-[#13294B] text-white">
                      {group.tier}
                    </span>
                    <span className="text-xs font-semibold text-slate-800">
                      Câu {group.startNum} – Câu {group.endNum}
                    </span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs font-mono-tabular text-slate-500">
                      {group.items.length} câu ({group.counts.listening}L · {group.counts.reading}R
                      {group.counts.use_of_english > 0 ? ` · ${group.counts.use_of_english}UoE` : ''}
                      )
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onTestTierBlock(
                        group.tier,
                        selectedForm === 'ALL' ? undefined : selectedForm
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-[#13294B] bg-white border border-slate-300 rounded-md hover:border-[#13294B] hover:bg-[#13294B] hover:text-white transition-colors"
                  >
                    <Play className="w-3 h-3" />
                    <span>
                      Test nhóm {group.tier}
                      {selectedForm !== 'ALL' ? ` (${selectedForm})` : ''}
                    </span>
                  </button>
                </div>

                {/* Numbered Question Rows */}
                {!isGroupCollapsed && (
                  <div className="divide-y divide-slate-100">
                    {group.items.map(({ question: q, num }) => {
                      const expanded = isRowExpanded(q.id);
                      const skillInfo = SKILL_META[q.skill];
                      const SkillIcon = skillInfo.icon;
                      const isPlaying = playingAudioId === q.id;
                      const isLoadingAudio = loadingAudioId === q.id;
                      const itemForm = inferFormIdFromQuestion(q);

                      return (
                        <div key={q.id} className="transition-colors hover:bg-slate-50/50">
                          {/* Compact Scannable Summary Row */}
                          <div
                            onClick={() => toggleRow(q.id)}
                            className="px-4 py-3 flex items-start justify-between gap-3 cursor-pointer"
                          >
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              {/* Sequential Number */}
                              <span className="font-mono-tabular text-xs font-bold text-[#13294B] bg-slate-100 px-2 py-0.5 rounded shrink-0 mt-0.5 min-w-[54px] text-center">
                                Câu {num}
                              </span>

                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold ${skillInfo.badgeClass}`}
                                  >
                                    <SkillIcon className="w-3 h-3" />
                                    <span>{skillInfo.short}</span>
                                  </span>
                                  <span className="text-[11px] text-slate-400">
                                    {TYPE_LABEL[q.type]}
                                  </span>
                                  {selectedForm === 'ALL' && itemForm && (
                                    <span className="text-[11px] font-mono-tabular font-semibold text-slate-500">
                                      · {itemForm}
                                    </span>
                                  )}
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0E7C4B] bg-[#E6F5EE]/70 px-2 py-0.5 rounded">
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span className="max-w-[260px] truncate">{q.correctAnswer}</span>
                                  </span>
                                </div>

                                <p className="text-sm font-medium text-slate-900 leading-snug">
                                  {q.prompt}
                                </p>
                              </div>
                            </div>

                            {/* Compact Right Actions */}
                            <div
                              className="flex items-center gap-1.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {q.audioScript && (
                                <button
                                  type="button"
                                  title="Nghe thử Audio câu này"
                                  onClick={() => void onPlayQuestionAudio(q)}
                                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border transition-colors ${
                                    isPlaying
                                      ? 'bg-[#13294B] text-white border-[#13294B]'
                                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                  }`}
                                >
                                  {isLoadingAudio ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : isPlaying ? (
                                    <Square className="w-3 h-3" />
                                  ) : (
                                    <Volume2 className="w-3 h-3 text-[#0E7C4B]" />
                                  )}
                                  <span className="hidden sm:inline">
                                    {isPlaying ? 'Dừng' : 'Nghe'}
                                  </span>
                                </button>
                              )}

                              <button
                                type="button"
                                title="Chạy thử câu này như thí sinh"
                                onClick={() => onTestSingleQuestion(q)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#13294B] rounded hover:bg-[#0C1C36] transition-colors"
                              >
                                <Play className="w-3 h-3" />
                                <span>Test</span>
                              </button>

                              <button
                                type="button"
                                title={expanded ? 'Thu gọn' : 'Xem chi tiết'}
                                onClick={() => toggleRow(q.id)}
                                className="p-1 text-slate-400 hover:text-[#13294B] rounded"
                              >
                                {expanded ? (
                                  <ChevronDown className="w-4 h-4" />
                                ) : (
                                  <ChevronRight className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Expanded Detail Drawer */}
                          {expanded && (
                            <div className="px-4 pb-4 pt-1 ml-0 sm:ml-[66px] space-y-3 text-xs">
                              {q.audioScript && (
                                <div className="p-3 bg-sky-50/50 border border-sky-200/70 rounded-lg space-y-1">
                                  <p className="font-semibold text-sky-900">
                                    Audio Script ({q.audioVoice || 'Kore'})
                                  </p>
                                  <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                                    “{q.audioScript}”
                                  </p>
                                </div>
                              )}

                              {q.contextText && (
                                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                                  <p className="font-semibold text-slate-700">Đoạn văn / Ngữ cảnh</p>
                                  <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                                    {q.contextText}
                                  </p>
                                </div>
                              )}

                              {q.imageOptions && q.imageOptions.length > 0 && (
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                  {q.imageOptions.map((img) => {
                                    const isKey = img.id === q.correctAnswer;
                                    return (
                                      <div
                                        key={img.id}
                                        className={`rounded-lg border overflow-hidden ${
                                          isKey
                                            ? 'border-[#0E7C4B] ring-1 ring-[#0E7C4B] bg-[#ECFDF5]'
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
                                        <div className="p-2">
                                          <p className="font-semibold text-slate-900">
                                            {img.id}. {img.label}
                                          </p>
                                          {isKey && (
                                            <p className="text-[11px] font-semibold text-[#0E7C4B]">
                                              ✓ Đáp án đúng
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {q.options && q.options.length > 0 && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                  {q.options.map((opt, idx) => {
                                    const isKey = opt === q.correctAnswer;
                                    const letter = String.fromCharCode(65 + idx);
                                    return (
                                      <div
                                        key={`${q.id}-opt-${idx}`}
                                        className={`px-3 py-1.5 rounded-md border flex items-start gap-2 ${
                                          isKey
                                            ? 'bg-[#ECFDF5] border-[#0E7C4B]/40 text-[#0A663D] font-semibold'
                                            : 'bg-white border-slate-200 text-slate-700'
                                        }`}
                                      >
                                        <span className="font-mono-tabular shrink-0">{letter}.</span>
                                        <span>{opt}</span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg flex flex-wrap items-start justify-between gap-3">
                                <div className="space-y-1 flex-1 min-w-[220px]">
                                  <p className="text-slate-700">
                                    <strong className="text-slate-900">Mục tiêu (Learning Point):</strong>{' '}
                                    {q.learningPoint}
                                  </p>
                                  <p className="text-slate-600 leading-relaxed">
                                    <strong className="text-slate-900">Giải thích:</strong>{' '}
                                    {q.explanation}
                                  </p>
                                  <p className="text-[11px] font-mono-tabular text-slate-400">
                                    ID: {q.id}
                                    {q.acceptedVariants && q.acceptedVariants.length > 0
                                      ? ` · Biến thể chấp nhận: ${q.acceptedVariants.join(', ')}`
                                      : ''}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void onDeleteQuestion(q.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 rounded transition-colors shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Xóa câu</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>
  );
}
