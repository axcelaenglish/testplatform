import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { EXAM_FORMS } from '../engine/adaptiveEngine';
import {
  CandidateExamFormChoice,
  CandidateInvite,
  PlatformSettings,
  TestMode,
  TestScope,
  TestSubmission,
} from '../types';
import {
  buildCandidateTestLink,
  buildEmailInvite,
  buildMailtoHref,
  buildShortChatMessage,
  generateRandomPin,
  parseEmailList,
} from '../utils/inviteTemplates';

const SCOPE_OPTIONS: Array<{ value: TestScope; label: string; sub: string }> = [
  { value: 'full', label: 'Full Test (Part 1 + 2)', sub: 'L · R · UoL + Speaking' },
  { value: 'part1_only', label: 'Chỉ Part 1', sub: 'Listening · Reading · UoL' },
  { value: 'part2_only', label: 'Chỉ Part 2', sub: 'Speaking AI (10 câu)' },
];

interface AdminCandidateAccessProps {
  invites: CandidateInvite[];
  submissions: TestSubmission[];
  settings: PlatformSettings;
  onUpsertInvite: (invite: CandidateInvite) => Promise<void>;
  onUpsertInvitesBatch: (invites: CandidateInvite[]) => Promise<void>;
  onDeleteInvite: (id: string) => Promise<void>;
  onSaveSettings: (nextSettings: PlatformSettings) => Promise<void>;
}

export function AdminCandidateAccess({
  invites,
  submissions,
  settings,
  onUpsertInvite,
  onUpsertInvitesBatch,
  onDeleteInvite,
  onSaveSettings,
}: AdminCandidateAccessProps) {
  // Single create form
  const [createMode, setCreateMode] = useState<'single' | 'bulk'>('single');
  const [emailInput, setEmailInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [orgInput, setOrgInput] = useState('');
  const [pinInput, setPinInput] = useState(() => generateRandomPin(6));
  const [examFormChoice, setExamFormChoice] = useState<CandidateExamFormChoice>('AUTO');
  const [testModeChoice, setTestModeChoice] = useState<TestMode>('standard');
  const [testScopeChoice, setTestScopeChoice] = useState<TestScope>('full');

  // Bulk paste input
  const [bulkText, setBulkText] = useState('');
  const [bulkOrg, setBulkOrg] = useState('');
  const [bulkForm, setBulkForm] = useState<CandidateExamFormChoice>('AUTO');
  const [bulkTestMode, setBulkTestMode] = useState<TestMode>('standard');
  const [bulkTestScope, setBulkTestScope] = useState<TestScope>('full');

  // CC & Public URL
  const [ccInput, setCcInput] = useState(settings.defaultCcEmails || '');
  const [publicUrlInput, setPublicUrlInput] = useState(
    settings.publicTestUrl || (typeof window !== 'undefined' ? window.location.origin : '')
  );

  // Table search, filter, selection
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'pending' | 'sent' | 'completed'>('ALL');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Preview & feedback
  const [previewInviteId, setPreviewInviteId] = useState<string | null>(null);
  const [previewTab, setPreviewTab] = useState<'chat' | 'email'>('chat');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sendingBulk, setSendingBulk] = useState(false);
  const [sendingSingleId, setSendingSingleId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(
    null
  );

  const effectiveBaseUrl = useMemo(() => {
    const trimmed = publicUrlInput.trim();
    if (trimmed) return trimmed.replace(/\/+$/, '');
    return typeof window !== 'undefined' ? window.location.origin : '';
  }, [publicUrlInput]);

  const ccEmails = useMemo(() => parseEmailList(ccInput), [ccInput]);

  // Map completed submissions by lowercase email for live status badges
  const submissionByEmail = useMemo(() => {
    const map = new Map<string, TestSubmission>();
    for (const sub of submissions) {
      const key = sub.learnerEmail.trim().toLowerCase();
      if (key && !map.has(key)) {
        map.set(key, sub);
      }
    }
    return map;
  }, [submissions]);

  // Enriched invites with live completed status
  const enrichedInvites = useMemo(() => {
    return invites.map((inv) => {
      const matchedSub = submissionByEmail.get(inv.email.trim().toLowerCase());
      if (matchedSub) {
        return {
          ...inv,
          status: 'completed' as const,
          submissionId: matchedSub.id,
          completedAtIso: matchedSub.createdAtIso,
          achievedBand: matchedSub.overallBand,
        };
      }
      return { ...inv, achievedBand: undefined };
    });
  }, [invites, submissionByEmail]);

  const filteredInvites = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedInvites.filter((inv) => {
      if (statusFilter !== 'ALL' && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.email.toLowerCase().includes(q) ||
        inv.fullName.toLowerCase().includes(q) ||
        inv.organization.toLowerCase().includes(q) ||
        inv.pin.includes(q)
      );
    });
  }, [enrichedInvites, searchQuery, statusFilter]);

  const previewInvite = useMemo(
    () => enrichedInvites.find((i) => i.id === previewInviteId) ?? enrichedInvites[0] ?? null,
    [enrichedInvites, previewInviteId]
  );

  const allFilteredSelected =
    filteredInvites.length > 0 && filteredInvites.every((inv) => selectedIds.has(inv.id));

  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      setNotice({ type: 'error', text: 'Trình duyệt chặn clipboard. Hãy copy thủ công từ khung xem trước.' });
    }
  };

  const handleCreateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setNotice({ type: 'error', text: 'Vui lòng nhập địa chỉ email hợp lệ.' });
      return;
    }

    const fallbackName =
      nameInput.trim() ||
      cleanEmail
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());

    const newInvite: CandidateInvite = {
      id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      email: cleanEmail,
      fullName: fallbackName,
      organization: orgInput.trim(),
      pin: pinInput.trim() || generateRandomPin(6),
      examForm: examFormChoice,
      testMode: testModeChoice,
      testScope: testScopeChoice,
      status: 'pending',
      createdAtIso: new Date().toISOString(),
      ccEmails: ccEmails.length > 0 ? ccEmails : undefined,
    };

    await onUpsertInvite(newInvite);
    setPreviewInviteId(newInvite.id);
    setEmailInput('');
    setNameInput('');
    setPinInput(generateRandomPin(6));
    const scopeName =
      testScopeChoice === 'part1_only'
        ? 'Chỉ Part 1 (L/R/UoL)'
        : testScopeChoice === 'part2_only'
        ? 'Chỉ Part 2 (Speaking)'
        : 'Full Test (Part 1 + 2)';
    setNotice({
      type: 'success',
      text: `Đã tạo tài khoản cho ${newInvite.email} · PIN: ${newInvite.pin} · ${scopeName} · ${
        newInvite.examForm === 'AUTO' ? 'Auto A–E' : newInvite.examForm
      }.`,
    });
  };

  const handleCreateBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const created: CandidateInvite[] = [];
    for (const line of lines) {
      // Support formats:
      // 1) email@domain.com
      // 2) Full Name, email@domain.com
      // 3) Full Name, email@domain.com, Company/Class
      const parts = line.split(/[,|\t;]+/).map((p) => p.trim()).filter(Boolean);
      const emailPart = parts.find((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p));
      if (!emailPart) continue;

      const cleanEmail = emailPart.toLowerCase();
      const nonEmailParts = parts.filter((p) => p !== emailPart);
      const fullName =
        nonEmailParts[0] ||
        cleanEmail
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());
      const org = nonEmailParts[1] || bulkOrg.trim();

      created.push({
        id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        email: cleanEmail,
        fullName,
        organization: org,
        pin: generateRandomPin(6),
        examForm: bulkForm,
        testMode: bulkTestMode,
        testScope: bulkTestScope,
        status: 'pending',
        createdAtIso: new Date().toISOString(),
        ccEmails: ccEmails.length > 0 ? ccEmails : undefined,
      });
    }

    if (created.length === 0) {
      setNotice({
        type: 'error',
        text: 'Không tìm thấy email hợp lệ nào. Mỗi dòng nhập 1 email hoặc "Họ tên, email@company.com".',
      });
      return;
    }

    await onUpsertInvitesBatch(created);
    setBulkText('');
    setPreviewInviteId(created[0].id);
    // Auto-select newly created batch so Admin can send immediately!
    setSelectedIds(new Set(created.map((c) => c.id)));
    setNotice({
      type: 'success',
      text: `Đã tạo nhanh ${created.length} tài khoản + mã PIN ngẫu nhiên và tự động chọn sẵn để gửi đồng loạt!`,
    });
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredInvites.map((i) => i.id)));
    }
  };

  const selectAllPending = () => {
    const pendingIds = filteredInvites.filter((i) => i.status === 'pending').map((i) => i.id);
    setSelectedIds(new Set(pendingIds));
  };

  const sendSingleEmailViaApiOrMailto = async (inv: CandidateInvite) => {
    setSendingSingleId(inv.id);
    setNotice(null);
    const { subject, text, html } = buildEmailInvite(inv, effectiveBaseUrl);

    try {
      const res = await fetch('/api/invites/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: inv.email,
          cc: ccEmails,
          subject,
          text,
          html,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.sent) {
        const updated: CandidateInvite = {
          ...inv,
          status: inv.status === 'completed' ? 'completed' : 'sent',
          sentAtIso: new Date().toISOString(),
          ccEmails: ccEmails.length > 0 ? ccEmails : inv.ccEmails,
        };
        await onUpsertInvite(updated);
        setNotice({
          type: 'success',
          text: `Đã gửi email tự động tới ${inv.email}${ccEmails.length ? ` (CC: ${ccEmails.join(', ')})` : ''}.`,
        });
      } else {
        // Fallback: open user's default Mail / Gmail composer pre-filled with To, CC, Subject, Body
        window.open(buildMailtoHref(inv, ccEmails, effectiveBaseUrl), '_blank', 'noopener');
        const updated: CandidateInvite = {
          ...inv,
          status: inv.status === 'completed' ? 'completed' : 'sent',
          sentAtIso: new Date().toISOString(),
          ccEmails: ccEmails.length > 0 ? ccEmails : inv.ccEmails,
        };
        await onUpsertInvite(updated);
        setNotice({
          type: 'info',
          text: `Đã mở trình soạn Email (kèm sẵn To, CC & nội dung) cho ${inv.email}. Muốn gửi tự động 1-click không cần mở Gmail, hãy thêm RESEND_API_KEY trong biến môi trường.`,
        });
      }
    } catch {
      window.open(buildMailtoHref(inv, ccEmails, effectiveBaseUrl), '_blank', 'noopener');
      setNotice({
        type: 'info',
        text: `Đã mở ứng dụng Email có sẵn cho ${inv.email}.`,
      });
    } finally {
      setSendingSingleId(null);
    }
  };

  const handleBulkSendEmails = async () => {
    const targets = enrichedInvites.filter((i) => selectedIds.has(i.id));
    if (targets.length === 0) return;

    setSendingBulk(true);
    setNotice(null);

    try {
      const items = targets.map((inv) => {
        const { subject, text, html } = buildEmailInvite(inv, effectiveBaseUrl);
        return {
          id: inv.id,
          to: inv.email,
          cc: ccEmails,
          subject,
          text,
          html,
        };
      });

      const res = await fetch('/api/invites/send-bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.configured) {
        const sentIds = new Set<string>(data.sentIds || []);
        const updatedBatch = targets
          .filter((t) => sentIds.has(t.id))
          .map((t) => ({
            ...t,
            status: t.status === 'completed' ? ('completed' as const) : ('sent' as const),
            sentAtIso: new Date().toISOString(),
            ccEmails: ccEmails.length > 0 ? ccEmails : t.ccEmails,
          }));
        if (updatedBatch.length > 0) {
          await onUpsertInvitesBatch(updatedBatch);
        }
        setNotice({
          type: 'success',
          text: `Đã gửi email hàng loạt thành công ${data.sentCount}/${targets.length} thí sinh${
            ccEmails.length ? ` (CC: ${ccEmails.join(', ')})` : ''
          }!`,
        });
      } else {
        // Server email provider not configured -> copy all formatted messages + offer mailto for first
        const combined = targets
          .map(
            (inv, idx) =>
              `--- [${idx + 1}/${targets.length}] ${inv.fullName} (${inv.email}) ---\n${buildShortChatMessage(
                inv,
                effectiveBaseUrl
              )}`
          )
          .join('\n\n');
        await copyToClipboard(combined, 'bulk-all');
        setNotice({
          type: 'info',
          text: `Chưa gắn RESEND_API_KEY nên chưa gửi SMTP tự động được — hệ thống đã tự động COPY toàn bộ ${targets.length} tin nhắn cá nhân hóa vào Clipboard để bạn dán gửi ngay! (Hoặc bấm nút "Mở Gmail" ở từng dòng kèm CC).`,
        });
      }
    } catch {
      setNotice({
        type: 'error',
        text: 'Không kết nối được API gửi email. Hãy dùng nút Copy hàng loạt hoặc Mở Gmail ở từng dòng.',
      });
    } finally {
      setSendingBulk(false);
    }
  };

  const handleCopyBulkChatMessages = async () => {
    const targets = enrichedInvites.filter((i) => selectedIds.has(i.id));
    if (targets.length === 0) return;
    const combined = targets
      .map(
        (inv, idx) =>
          `[${idx + 1}] ${inv.fullName} — ${inv.email}\n${buildShortChatMessage(inv, effectiveBaseUrl)}`
      )
      .join('\n\n====================\n\n');
    await copyToClipboard(combined, 'bulk-chat');
    setNotice({
      type: 'success',
      text: `Đã copy ${targets.length} tin nhắn ngắn (link + email + PIN + lưu ý) sẵn sàng gửi Zalo/Chat!`,
    });
  };

  const handleExportSelectedCsv = () => {
    const targets =
      selectedIds.size > 0
        ? enrichedInvites.filter((i) => selectedIds.has(i.id))
        : filteredInvites;
    const headers = ['Full Name', 'Email', 'PIN', 'Exam Form', 'Organization', 'Status', 'Test Link'];
    const rows = targets.map((inv) => [
      inv.fullName,
      inv.email,
      inv.pin,
      inv.examForm,
      inv.organization,
      inv.status,
      buildCandidateTestLink(inv, effectiveBaseUrl),
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `axcela_candidate_pins_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRegeneratePin = async (inv: CandidateInvite) => {
    const nextPin = generateRandomPin(6);
    await onUpsertInvite({ ...inv, pin: nextPin });
    setNotice({
      type: 'success',
      text: `Đã đổi mã PIN mới cho ${inv.email}: ${nextPin}`,
    });
  };

  const handleSaveGlobalInvitePrefs = async () => {
    await onSaveSettings({
      ...settings,
      publicTestUrl: effectiveBaseUrl,
      defaultCcEmails: ccInput.trim(),
    });
    setNotice({
      type: 'success',
      text: 'Đã lưu Link test mặc định và danh sách email CC mặc định.',
    });
  };

  const handleToggleRequirePin = async () => {
    await onSaveSettings({
      ...settings,
      requirePinForLearners: !settings.requirePinForLearners,
    });
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    for (const id of ids) {
      await onDeleteInvite(id);
    }
    setSelectedIds(new Set());
    setNotice({ type: 'info', text: `Đã xóa ${ids.length} tài khoản thí sinh.` });
  };

  return (
    <div className="space-y-6">
      {/* Top Bar: Access Policy + Public Test Link + CC Defaults */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-[#E6F5EE] text-[#0E7C4B] rounded-lg shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#13294B]">
                Cấp tài khoản Email + Mã PIN &amp; Gửi lời mời thi (Đơn lẻ / Hàng loạt)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tạo nhanh tài khoản thí sinh với mã PIN 6 số ngẫu nhiên, copy tin nhắn Zalo hoặc gửi
                email hàng loạt kèm CC.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-right">
              <p className="text-xs font-semibold text-slate-800">Bắt buộc mã PIN khi vào thi</p>
              <p className="text-[11px] text-slate-500">
                {settings.requirePinForLearners
                  ? 'Đang bật — Chỉ thí sinh có Email + PIN mới vào thi được'
                  : 'Đang mở — Học viên dùng PIN hoặc thi thử tự do'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(settings.requirePinForLearners)}
              onClick={() => void handleToggleRequirePin()}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                settings.requirePinForLearners ? 'bg-[#0E7C4B]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  settings.requirePinForLearners ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-100">
          <div className="md:col-span-5">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Đường link bài test gửi học viên (Public URL)
            </label>
            <input
              type="url"
              value={publicUrlInput}
              onChange={(e) => setPublicUrlInput(e.target.value)}
              placeholder="https://test.axcela.vn"
              className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
            />
          </div>
          <div className="md:col-span-5">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              CC thêm người nhận khi gửi Email (HR / CS / Quản lý — cách nhau dấu phẩy)
            </label>
            <input
              type="text"
              value={ccInput}
              onChange={(e) => setCcInput(e.target.value)}
              placeholder="hr@company.com, academic@axcela.vn"
              className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
            />
          </div>
          <div className="md:col-span-2 flex items-end">
            <button
              type="button"
              onClick={() => void handleSaveGlobalInvitePrefs()}
              className="w-full px-3 py-2 text-xs font-semibold text-[#13294B] bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors"
            >
              Lưu mặc định
            </button>
          </div>
        </div>
      </section>

      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            notice.type === 'success'
              ? 'bg-[#ECFDF5] border-[#0E7C4B]/30 text-[#0A663D]'
              : notice.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-sky-50 border-sky-200 text-sky-900'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-semibold underline shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Main Split: Left = Create Account(s) | Right = Instant Copy Message & Email Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Quick Create & Bulk Create */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h3 className="font-display text-sm font-bold text-[#13294B] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#0E7C4B]" />
              <span>Tạo tài khoản thí sinh mới</span>
            </h3>
            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setCreateMode('single')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  createMode === 'single'
                    ? 'bg-white text-[#13294B] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tạo từng người
              </button>
              <button
                type="button"
                onClick={() => setCreateMode('bulk')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  createMode === 'bulk'
                    ? 'bg-white text-[#13294B] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tạo hàng loạt
              </button>
            </div>
          </div>

          {createMode === 'single' ? (
            <form onSubmit={(e) => void handleCreateSingle(e)} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email học viên <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="minhanh@company.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Họ và tên (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Nguyễn Minh Anh"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mã PIN ngẫu nhiên (6 số)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
                      className="w-full px-3 py-2 text-sm font-mono-tabular font-bold tracking-widest text-[#13294B] bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:border-[#13294B]"
                    />
                    <button
                      type="button"
                      onClick={() => setPinInput(generateRandomPin(6))}
                      title="Đổi mã PIN ngẫu nhiên"
                      className="px-3 py-2 text-xs font-semibold text-[#13294B] bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors shrink-0 inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Random</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Công ty / Lớp / Cohort
                  </label>
                  <input
                    type="text"
                    value={orgInput}
                    onChange={(e) => setOrgInput(e.target.value)}
                    placeholder="VD: Cohort Q1-2027 / FPT"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Phần thi giao cho học viên
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {SCOPE_OPTIONS.map((opt) => {
                    const active = testScopeChoice === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setTestScopeChoice(opt.value)}
                        className={`px-2.5 py-2 rounded-lg border text-left transition-colors ${
                          active
                            ? 'bg-[#13294B] text-white border-[#13294B]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-xs font-semibold leading-tight">{opt.label}</p>
                        <p
                          className={`text-[10px] mt-0.5 leading-tight ${
                            active ? 'text-slate-200' : 'text-slate-500'
                          }`}
                        >
                          {opt.sub}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className={`grid grid-cols-1 ${
                  testScopeChoice === 'part2_only' ? '' : 'sm:grid-cols-2'
                } gap-3`}
              >
                {testScopeChoice !== 'part2_only' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Độ dài Part 1
                    </label>
                    <select
                      value={testModeChoice}
                      onChange={(e) => setTestModeChoice(e.target.value as TestMode)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
                    >
                      <option value="standard">Chuẩn nhanh (25–35p · ~40 câu)</option>
                      <option value="comprehensive">
                        Toàn diện (50–60p · 85–100 câu · Khóa 3 lớp)
                      </option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {testScopeChoice === 'part2_only'
                      ? 'Chọn bộ đề Speaking (5 bộ × 10 câu)'
                      : 'Chọn bộ đề (5 bộ × 108 câu)'}
                  </label>
                  <select
                    value={examFormChoice}
                    onChange={(e) => setExamFormChoice(e.target.value as CandidateExamFormChoice)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
                  >
                    <option value="AUTO">Tự động ngẫu nhiên (Form A–E)</option>
                    {EXAM_FORMS.map((f) => (
                      <option key={f} value={f}>
                        Chỉ định cố định: {f} (
                        {testScopeChoice === 'part2_only' ? '10 câu Speaking' : '108 câu'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                {testScopeChoice === 'part2_only'
                  ? 'Học viên đăng nhập sẽ vào thẳng Phần 2: Speaking AI gồm 10 câu từ dễ đến khó (Pre-A1 → C1), không cần làm Part 1.'
                  : testScopeChoice === 'part1_only'
                  ? 'Học viên chỉ làm Phần 1 (Listening · Reading · Use of Language) và nhận báo cáo kết quả ngay sau khi nộp, không thi Speaking.'
                  : 'Học viên làm trọn vẹn từ đầu đến cuối: Phần 1 (Nghe · Đọc · Ngữ pháp) → Phần 2 (Speaking AI 10 câu) và nhận báo cáo 4 kỹ năng.'}
              </p>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo tài khoản &amp; Sinh tin nhắn ngay</span>
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleCreateBulk(e)} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Dán danh sách học viên (mỗi dòng 1 người)
                </label>
                <textarea
                  rows={5}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={`nguyen.an@company.com\nTrần Minh Đức, duc.tran@company.com\nLê Thu Hà, ha.le@company.com, Batch Q1`}
                  className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#13294B]/20 focus:border-[#13294B]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Hỗ trợ: chỉ nhập <code>email</code>, hoặc <code>Họ tên, email</code>, hoặc{' '}
                  <code>Họ tên, email, Công ty/Lớp</code>. Mỗi người tự có 1 mã PIN 6 số riêng.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Phần thi cho nhóm này
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {SCOPE_OPTIONS.map((opt) => {
                    const active = bulkTestScope === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setBulkTestScope(opt.value)}
                        className={`px-2.5 py-2 rounded-lg border text-left transition-colors ${
                          active
                            ? 'bg-[#0E7C4B] text-white border-[#0E7C4B]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-xs font-semibold leading-tight">{opt.label}</p>
                        <p
                          className={`text-[10px] mt-0.5 leading-tight ${
                            active ? 'text-emerald-100' : 'text-slate-500'
                          }`}
                        >
                          {opt.sub}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className={`grid grid-cols-1 ${
                  bulkTestScope === 'part2_only' ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
                } gap-3`}
              >
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Công ty / Lớp mặc định
                  </label>
                  <input
                    type="text"
                    value={bulkOrg}
                    onChange={(e) => setBulkOrg(e.target.value)}
                    placeholder="VD: Doanh nghiệp ABC"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#13294B]"
                  />
                </div>
                {bulkTestScope !== 'part2_only' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Độ dài Part 1
                    </label>
                    <select
                      value={bulkTestMode}
                      onChange={(e) => setBulkTestMode(e.target.value as TestMode)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#13294B]"
                    >
                      <option value="standard">Chuẩn nhanh (25–35p)</option>
                      <option value="comprehensive">Toàn diện (50–60p)</option>
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {bulkTestScope === 'part2_only' ? 'Bộ đề Speaking' : 'Bộ đề cho nhóm này'}
                  </label>
                  <select
                    value={bulkForm}
                    onChange={(e) => setBulkForm(e.target.value as CandidateExamFormChoice)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#13294B]"
                  >
                    <option value="AUTO">Auto (Form A–E)</option>
                    {EXAM_FORMS.map((f) => (
                      <option key={f} value={f}>
                        Cố định: {f}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0E7C4B] rounded-lg hover:bg-[#0A663D] transition-colors"
              >
                <Users className="w-4 h-4" />
                <span>Tạo hàng loạt + Tự sinh mã PIN ngẫu nhiên</span>
              </button>
            </form>
          )}
        </section>

        {/* Right: Live Message & Short Email Preview with 1-Click Copy */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-display text-sm font-bold text-[#13294B]">
                Mẫu tin nhắn &amp; Email gửi học viên
              </h3>
              <p className="text-[11px] text-slate-500">
                {previewInvite
                  ? `Đang xem cho: ${previewInvite.fullName} (${previewInvite.email}) · PIN ${previewInvite.pin}`
                  : 'Tạo hoặc chọn 1 thí sinh để xem & copy nhanh tin nhắn'}
              </p>
            </div>
            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setPreviewTab('chat')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
                  previewTab === 'chat'
                    ? 'bg-white text-[#13294B] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Tin ngắn (Zalo/Chat)</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('email')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
                  previewTab === 'email'
                    ? 'bg-white text-[#13294B] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email ngắn</span>
              </button>
            </div>
          </div>

          {previewInvite ? (
            <>
              {previewTab === 'chat' ? (
                <pre className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed max-h-[260px] overflow-y-auto">
                  {buildShortChatMessage(previewInvite, effectiveBaseUrl)}
                </pre>
              ) : (
                <div className="space-y-2">
                  <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                    <span className="font-semibold text-slate-500">Tiêu đề: </span>
                    <span className="text-slate-900 font-medium">
                      {buildEmailInvite(previewInvite, effectiveBaseUrl).subject}
                    </span>
                    {ccEmails.length > 0 && (
                      <div className="mt-1 text-[11px] text-[#0E7C4B]">
                        CC: {ccEmails.join(', ')}
                      </div>
                    )}
                  </div>
                  <pre className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed max-h-[220px] overflow-y-auto">
                    {buildEmailInvite(previewInvite, effectiveBaseUrl).text}
                  </pre>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void copyToClipboard(
                      previewTab === 'chat'
                        ? buildShortChatMessage(previewInvite, effectiveBaseUrl)
                        : `${buildEmailInvite(previewInvite, effectiveBaseUrl).subject}\n\n${
                            buildEmailInvite(previewInvite, effectiveBaseUrl).text
                          }`,
                      `preview-${previewTab}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors"
                >
                  {copiedKey === `preview-${previewTab}` ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Đã copy!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>
                        {previewTab === 'chat' ? 'Copy tin nhắn ngắn' : 'Copy nội dung Email'}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void sendSingleEmailViaApiOrMailto(previewInvite)}
                  disabled={sendingSingleId === previewInvite.id}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0E7C4B] rounded-lg hover:bg-[#0A663D] transition-colors disabled:opacity-50"
                >
                  {sendingSingleId === previewInvite.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Gửi Email{ccEmails.length ? ` (+${ccEmails.length} CC)` : ''}</span>
                </button>

                <a
                  href={buildMailtoHref(previewInvite, ccEmails, effectiveBaseUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Mở ứng dụng Mail</span>
                </a>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              Chưa có tài khoản thí sinh nào. Hãy tạo tài khoản đầu tiên ở khung bên trái để lấy
              mã PIN và mẫu tin nhắn ngay!
            </div>
          )}
        </section>
      </div>

      {/* Candidate List with Select / Select All & Bulk Send */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo email, tên, mã PIN, công ty..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-64 focus:outline-none focus:border-[#13294B]"
              />
            </div>

            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg text-xs">
              {(
                [
                  { id: 'ALL', label: `Tất cả (${enrichedInvites.length})` },
                  {
                    id: 'pending',
                    label: `Chưa gửi (${enrichedInvites.filter((i) => i.status === 'pending').length})`,
                  },
                  {
                    id: 'sent',
                    label: `Đã gửi (${enrichedInvites.filter((i) => i.status === 'sent').length})`,
                  },
                  {
                    id: 'completed',
                    label: `Đã thi (${enrichedInvites.filter((i) => i.status === 'completed').length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    statusFilter === tab.id
                      ? 'bg-white text-[#13294B] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleSelectAllFiltered}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#13294B] bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
            >
              {allFilteredSelected ? (
                <CheckSquare className="w-3.5 h-3.5 text-[#0E7C4B]" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
              <span>{allFilteredSelected ? 'Bỏ chọn tất cả' : 'Select All'}</span>
            </button>
            <button
              type="button"
              onClick={selectAllPending}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Chọn người chưa gửi
            </button>
            <button
              type="button"
              onClick={handleExportSelectedCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất CSV</span>
            </button>
          </div>
        </div>

        {/* Bulk Action Bar when >= 1 selected */}
        {selectedIds.size > 0 && (
          <div className="px-4 py-3 bg-[#13294B] text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>
                Đang chọn <strong>{selectedIds.size}</strong> thí sinh
                {ccEmails.length > 0 ? ` · CC: ${ccEmails.join(', ')}` : ''}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={sendingBulk}
                onClick={() => void handleBulkSendEmails()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0E7C4B] text-white rounded-lg hover:bg-[#0A663D] transition-colors disabled:opacity-50"
              >
                {sendingBulk ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Gửi Email đồng loạt ({selectedIds.size})</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyBulkChatMessages()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/15 text-white rounded-lg hover:bg-white/25 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy {selectedIds.size} tin nhắn Zalo</span>
              </button>
              <button
                type="button"
                onClick={() => void handleBulkDelete()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-red-500/20 text-red-100 rounded-lg hover:bg-red-500/35 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa</span>
              </button>
            </div>
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAllFiltered}
                    aria-label="Select all candidates"
                    className="rounded border-slate-300 text-[#0E7C4B] focus:ring-[#0E7C4B]"
                  />
                </th>
                <th className="py-3 px-3">Thí sinh / Email</th>
                <th className="py-3 px-3">Mã PIN</th>
                <th className="py-3 px-3">Bộ đề</th>
                <th className="py-3 px-3">Trạng thái</th>
                <th className="py-3 px-4 text-right">Thao tác nhanh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredInvites.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Chưa có thí sinh nào phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredInvites.map((inv) => {
                  const isSelected = selectedIds.has(inv.id);
                  const isPreviewing = previewInvite?.id === inv.id;
                  return (
                    <tr
                      key={inv.id}
                      onClick={() => setPreviewInviteId(inv.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#E6F5EE]/50'
                          : isPreviewing
                          ? 'bg-slate-50/90'
                          : 'hover:bg-slate-50/60'
                      }`}
                    >
                      <td
                        className="py-3 px-4"
                        onClick={(e) => {
                          e.stopPropagation();
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(inv.id)}
                          aria-label={`Select ${inv.email}`}
                          className="rounded border-slate-300 text-[#0E7C4B] focus:ring-[#0E7C4B]"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-slate-900">{inv.fullName}</p>
                        <p className="text-slate-500">{inv.email}</p>
                        {inv.organization && (
                          <p className="text-[11px] text-slate-400">{inv.organization}</p>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-mono-tabular font-bold text-sm tracking-wider text-[#13294B] bg-slate-100 px-2 py-0.5 rounded">
                            {inv.pin}
                          </span>
                          <button
                            type="button"
                            title="Đổi mã PIN mới"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleRegeneratePin(inv);
                            }}
                            className="p-1 text-slate-400 hover:text-[#13294B] rounded"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          {inv.testScope === 'part2_only' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-800">
                              Chỉ Part 2 (Speaking) · {inv.examForm === 'AUTO' ? 'Auto' : inv.examForm}
                            </span>
                          ) : (
                            <>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  inv.testScope === 'part1_only'
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-[#E6F5EE] text-[#0E7C4B]'
                                }`}
                              >
                                {inv.testScope === 'part1_only' ? 'Chỉ Part 1' : 'Full P1+P2'}
                              </span>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                  inv.testMode === 'comprehensive'
                                    ? 'bg-[#13294B]/10 text-[#13294B]'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {inv.testMode === 'comprehensive' ? 'Toàn diện' : 'Nhanh'} ·{' '}
                                {inv.examForm === 'AUTO' ? 'Auto' : inv.examForm}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {inv.status === 'completed' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#E6F5EE] text-[#0E7C4B]">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Đã thi · {inv.achievedBand || 'Done'}</span>
                          </span>
                        ) : inv.status === 'sent' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-50 text-sky-800">
                            <Mail className="w-3 h-3" />
                            <span>Đã gửi</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800">
                            Chưa gửi
                          </span>
                        )}
                      </td>
                      <td
                        className="py-3 px-4 text-right"
                        onClick={(e) => {
                          e.stopPropagation();
                        }}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            title="Copy tin nhắn ngắn (Zalo/Chat)"
                            onClick={() =>
                              void copyToClipboard(
                                buildShortChatMessage(inv, effectiveBaseUrl),
                                `chat-${inv.id}`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#13294B] bg-slate-100 rounded hover:bg-slate-200 transition-colors"
                          >
                            {copiedKey === `chat-${inv.id}` ? (
                              <Check className="w-3 h-3 text-[#0E7C4B]" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>Copy</span>
                          </button>
                          <button
                            type="button"
                            title="Gửi email (kèm CC)"
                            disabled={sendingSingleId === inv.id}
                            onClick={() => void sendSingleEmailViaApiOrMailto(inv)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#0E7C4B] rounded hover:bg-[#0A663D] transition-colors disabled:opacity-50"
                          >
                            {sendingSingleId === inv.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            <span>Gửi</span>
                          </button>
                          <button
                            type="button"
                            title="Xóa tài khoản"
                            onClick={() => void onDeleteInvite(inv.id)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
