import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_QUESTION_BANK } from '../data/questionBank';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  CandidateInvite,
  PlatformSettings,
  QuestionItem,
  SpeakingAudioSample,
  TestSubmission,
} from '../types';
import {
  deleteLocalSpeakingAudioClips,
  loadLocalSpeakingAudioClips,
  saveLocalSpeakingAudioClips,
} from './audioStore';

const LS_SUBMISSIONS_KEY = 'cefr_platform_submissions_v1';
const LS_QUESTION_BANK_KEY = 'cefr_platform_question_bank_v5';
const LS_SETTINGS_KEY = 'cefr_platform_settings_v1';
const LS_INVITES_KEY = 'axcela_candidate_invites_v1';

export function isVerifiedAdminEmail(email?: string | null, emailVerified?: boolean | null): boolean {
  return Boolean(
    email &&
      emailVerified &&
      email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
}

// ==================== LOCAL STORAGE HELPERS ====================

export function loadLocalInvites(): CandidateInvite[] {
  try {
    const raw = localStorage.getItem(LS_INVITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalInvites(invites: CandidateInvite[]): void {
  localStorage.setItem(LS_INVITES_KEY, JSON.stringify(invites.slice(0, 500)));
}

export function loadLocalSubmissions(): TestSubmission[] {
  try {
    const raw = localStorage.getItem(LS_SUBMISSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalSubmission(submission: TestSubmission): void {
  const existing = loadLocalSubmissions();
  const filtered = existing.filter((s) => s.id !== submission.id);
  const next = [submission, ...filtered].slice(0, 100);
  localStorage.setItem(LS_SUBMISSIONS_KEY, JSON.stringify(next));
}

export function updateLocalSubmissionWebhook(
  id: string,
  webhookStatus: TestSubmission['webhookStatus'],
  webhookMessage?: string
): void {
  const existing = loadLocalSubmissions();
  const next = existing.map((s) =>
    s.id === id ? { ...s, webhookStatus, webhookMessage } : s
  );
  localStorage.setItem(LS_SUBMISSIONS_KEY, JSON.stringify(next));
}

export function deleteLocalSubmission(id: string): void {
  const existing = loadLocalSubmissions();
  localStorage.setItem(
    LS_SUBMISSIONS_KEY,
    JSON.stringify(existing.filter((s) => s.id !== id))
  );
}

export function loadLocalQuestionBank(): QuestionItem[] {
  try {
    const raw = localStorage.getItem(LS_QUESTION_BANK_KEY);
    if (!raw) return DEFAULT_QUESTION_BANK;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_QUESTION_BANK;
  } catch {
    return DEFAULT_QUESTION_BANK;
  }
}

export function saveLocalQuestionBank(questions: QuestionItem[]): void {
  localStorage.setItem(LS_QUESTION_BANK_KEY, JSON.stringify(questions));
}

export function loadLocalSettings(): PlatformSettings {
  try {
    const raw = localStorage.getItem(LS_SETTINGS_KEY);
    if (!raw) {
      return {
        webhookUrl: '',
        autoDispatchWebhook: true,
        publicTestUrl: '',
        defaultCcEmails: '',
        requirePinForLearners: false,
      };
    }
    const parsed = JSON.parse(raw);
    return {
      webhookUrl: typeof parsed.webhookUrl === 'string' ? parsed.webhookUrl : '',
      autoDispatchWebhook: Boolean(parsed.autoDispatchWebhook),
      publicTestUrl: typeof parsed.publicTestUrl === 'string' ? parsed.publicTestUrl : '',
      defaultCcEmails: typeof parsed.defaultCcEmails === 'string' ? parsed.defaultCcEmails : '',
      requirePinForLearners: Boolean(parsed.requirePinForLearners),
      updatedAtIso: parsed.updatedAtIso,
    };
  } catch {
    return {
      webhookUrl: '',
      autoDispatchWebhook: true,
      publicTestUrl: '',
      defaultCcEmails: '',
      requirePinForLearners: false,
    };
  }
}

export function saveLocalSettings(settings: PlatformSettings): void {
  localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
}

// ==================== FIRESTORE OPERATIONS ====================

export async function saveSubmissionToCloud(
  submission: TestSubmission,
  audioSamples: SpeakingAudioSample[] = []
): Promise<void> {
  // 1. Always mirror submission & recorded Speaking audio locally for immediate access
  saveLocalSubmission(submission);
  if (audioSamples.length > 0) {
    await saveLocalSpeakingAudioClips(submission.id, audioSamples);
  }

  // 2. Always persist to shared Cloud DB backend (works for ALL Email+PIN learners without Google Sign-In)
  try {
    await fetch('/api/v1/submissions/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ submission }),
    });
  } catch (apiErr) {
    console.warn('[Submissions] Shared Cloud DB sync warning:', apiErr);
  }

  // 3. Also mirror to Firestore if user is signed in with verified Google account
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return;
  }

  const path = `submissions/${submission.id}`;
  try {
    const payload = {
      id: submission.id.slice(0, 128),
      ownerId: user.uid,
      learnerName: submission.learnerName.trim().slice(0, 120) || 'Candidate',
      learnerEmail: submission.learnerEmail.trim().slice(0, 160) || user.email || 'learner@local',
      organization: (submission.organization || '').trim().slice(0, 120),
      overallBand: submission.overallBand,
      listeningBand: submission.listeningBand,
      readingBand: submission.readingBand,
      useOfEnglishBand: submission.useOfEnglishBand,
      speakingBand: submission.speakingBand,
      part1Summary: submission.part1Summary,
      speakingSummary: submission.speakingSummary,
      diagnosticReport: submission.diagnosticReport,
      webhookStatus: submission.webhookStatus,
      status: 'completed' as const,
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'submissions', submission.id), payload);

    // Save recorded Speaking audio clips in dedicated subcollection (keeps parent doc light)
    const validClips = audioSamples.filter(
      (c) => c && c.taskId && c.base64 && c.base64.length >= 20 && c.base64.length <= 700_000
    );
    for (const clip of validClips) {
      const cleanClipId = clip.taskId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      const clipPath = `submissions/${submission.id}/speakingAudio/${cleanClipId}`;
      try {
        await setDoc(doc(db, 'submissions', submission.id, 'speakingAudio', cleanClipId), {
          taskId: cleanClipId,
          ownerId: user.uid,
          partLabel: (clip.partLabel || 'Speaking Response').slice(0, 120),
          mimeType: (clip.mimeType || 'audio/webm').slice(0, 60),
          base64: clip.base64,
          createdAt: serverTimestamp(),
        });
      } catch (clipError) {
        console.warn(`[SpeakingAudio] Could not sync clip ${clipPath}:`, clipError);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchSpeakingAudioForSubmission(
  submissionId: string
): Promise<Record<string, SpeakingAudioSample>> {
  const localClips = await loadLocalSpeakingAudioClips(submissionId);
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !submissionId) {
    return localClips;
  }

  const subPath = `submissions/${submissionId}/speakingAudio`;
  try {
    const q = query(collection(db, 'submissions', submissionId, 'speakingAudio'), limit(10));
    const snap = await getDocs(q);
    if (snap.empty) {
      return localClips;
    }
    const merged: Record<string, SpeakingAudioSample> = { ...localClips };
    const fetchedList: SpeakingAudioSample[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      if (typeof data.base64 === 'string' && data.base64.length >= 20) {
        const clip: SpeakingAudioSample = {
          taskId: typeof data.taskId === 'string' ? data.taskId : d.id,
          partLabel: typeof data.partLabel === 'string' ? data.partLabel : 'Speaking Response',
          mimeType: typeof data.mimeType === 'string' ? data.mimeType : 'audio/webm',
          base64: data.base64,
        };
        merged[clip.taskId] = clip;
        fetchedList.push(clip);
      }
    }
    if (fetchedList.length > 0) {
      void saveLocalSpeakingAudioClips(submissionId, fetchedList);
    }
    return merged;
  } catch (error) {
    console.warn(`[SpeakingAudio] Falling back to local cache for ${subPath}:`, error);
    return localClips;
  }
}

export async function updateSubmissionWebhookInCloud(
  submissionId: string,
  webhookStatus: TestSubmission['webhookStatus'],
  webhookMessage?: string
): Promise<void> {
  updateLocalSubmissionWebhook(submissionId, webhookStatus, webhookMessage);

  try {
    await fetch(`/api/v1/submissions/${encodeURIComponent(submissionId)}/webhook`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookStatus, webhookMessage }),
    });
  } catch {
    // Non-blocking
  }

  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const path = `submissions/${submissionId}`;
  try {
    await updateDoc(doc(db, 'submissions', submissionId), {
      webhookStatus,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSubmissionFromCloud(submissionId: string): Promise<void> {
  deleteLocalSubmission(submissionId);
  await deleteLocalSpeakingAudioClips(submissionId);

  try {
    await fetch(`/api/v1/submissions/${encodeURIComponent(submissionId)}`, {
      method: 'DELETE',
    });
  } catch {
    // Non-blocking
  }

  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const path = `submissions/${submissionId}`;
  try {
    // Clean up any subcollection audio clips first
    try {
      const audioSnap = await getDocs(
        query(collection(db, 'submissions', submissionId, 'speakingAudio'), limit(12))
      );
      for (const clipDoc of audioSnap.docs) {
        await deleteDoc(clipDoc.ref);
      }
    } catch {
      // Ignore if subcollection doesn't exist
    }
    await deleteDoc(doc(db, 'submissions', submissionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllSubmissions(isCloudAdmin: boolean): Promise<TestSubmission[]> {
  const local = loadLocalSubmissions();
  const byId = new Map<string, TestSubmission>();
  for (const item of local) {
    if (item && item.id) byId.set(item.id, item);
  }

  // 1. Pull from shared Cloud DB API (works across all devices & Admin PIN sessions)
  try {
    const res = await fetch('/api/v1/submissions?limit=200');
    if (res.ok) {
      const data = (await res.json()) as { submissions?: TestSubmission[] };
      if (Array.isArray(data.submissions)) {
        for (const item of data.submissions) {
          if (item && item.id) {
            byId.set(item.id, item);
          }
        }
      }
    }
  } catch {
    // Offline/static fallback
  }

  // 2. Also pull from Firestore if signed-in Firebase user
  const user = auth.currentUser;
  if (user && user.emailVerified) {
    const path = 'submissions';
    try {
      const q = isCloudAdmin
        ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(100))
        : query(
            collection(db, path),
            where('ownerId', '==', user.uid),
            orderBy('createdAt', 'desc'),
            limit(50)
          );
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        const data = d.data();
        const createdAtIso =
          data.createdAt && typeof data.createdAt.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString();
        const id = data.id || d.id;
        byId.set(id, {
          id,
          ownerId: data.ownerId || '',
          learnerName: data.learnerName || 'Candidate',
          learnerEmail: data.learnerEmail || '',
          organization: data.organization || '',
          overallBand: data.overallBand,
          listeningBand: data.listeningBand,
          readingBand: data.readingBand,
          useOfEnglishBand: data.useOfEnglishBand,
          speakingBand: data.speakingBand,
          part1Summary: data.part1Summary,
          speakingSummary: data.speakingSummary,
          diagnosticReport: data.diagnosticReport,
          webhookStatus: data.webhookStatus || 'not_configured',
          status: 'completed',
          createdAtIso,
        });
      }
    } catch (error) {
      console.warn('[Submissions] Firestore read skipped, using Cloud DB / local:', error);
    }
  }

  const merged = Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
  );
  try {
    localStorage.setItem(LS_SUBMISSIONS_KEY, JSON.stringify(merged.slice(0, 100)));
  } catch {
    // Ignore quota errors
  }
  return merged;
}

export async function fetchQuestionBank(): Promise<QuestionItem[]> {
  const localBank = loadLocalQuestionBank();
  const user = auth.currentUser;
  if (!user) return localBank;

  const path = 'questionBank';
  try {
    const q = query(
      collection(db, path),
      where('tier', 'in', ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1']),
      limit(500)
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      return localBank;
    }
    const defaultById = new Map(DEFAULT_QUESTION_BANK.map((item) => [item.id, item]));
    const cloudQuestions: QuestionItem[] = snap.docs.map((d) => {
      const data = d.data();
      const id = data.id || d.id;
      const fallback = defaultById.get(id);
      return {
        id,
        formId: fallback?.formId,
        tier: data.tier,
        skill: data.skill,
        type: data.type,
        prompt: data.prompt,
        contextText: data.contextText,
        audioScript: data.audioScript,
        audioVoice: fallback?.audioVoice,
        audioStyle: fallback?.audioStyle,
        options: data.options,
        imageOptions: data.imageOptions,
        correctAnswer: data.correctAnswer,
        acceptedVariants: data.acceptedVariants,
        learningPoint: data.learningPoint,
        explanation: data.explanation,
      };
    });
    saveLocalQuestionBank(cloudQuestions);
    return cloudQuestions;
  } catch (error) {
    // If questionBank hasn't been seeded yet or user isn't signed in, keep local default cleanly
    console.warn('Using local question bank cache:', error);
    return localBank;
  }
}

export async function saveQuestionBankToCloud(
  questions: QuestionItem[],
  isCloudAdmin: boolean
): Promise<void> {
  saveLocalQuestionBank(questions);
  if (!isCloudAdmin || !auth.currentUser?.emailVerified) {
    return;
  }

  const path = 'questionBank';
  try {
    // Firestore batch supports up to 500 ops; chunk cleanly at 200
    const sanitized = questions.slice(0, 500).map((q, idx) => {
      const cleanId = (q.id || `q-${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      return {
        id: cleanId,
        tier: q.tier,
        skill: q.skill,
        type: q.type,
        prompt: q.prompt.slice(0, 2000),
        ...(q.contextText ? { contextText: q.contextText.slice(0, 3000) } : {}),
        ...(q.audioScript ? { audioScript: q.audioScript.slice(0, 3000) } : {}),
        ...(q.options && q.options.length > 0 ? { options: q.options.slice(0, 6) } : {}),
        ...(q.imageOptions && q.imageOptions.length > 0
          ? { imageOptions: q.imageOptions.slice(0, 4) }
          : {}),
        correctAnswer: q.correctAnswer.slice(0, 300),
        ...(q.acceptedVariants && q.acceptedVariants.length > 0
          ? { acceptedVariants: q.acceptedVariants.slice(0, 10) }
          : {}),
        learningPoint: q.learningPoint.slice(0, 250),
        explanation: q.explanation.slice(0, 1000),
        updatedAt: serverTimestamp(),
      };
    });

    for (let i = 0; i < sanitized.length; i += 200) {
      const batch = writeBatch(db);
      for (const item of sanitized.slice(i, i + 200)) {
        batch.set(doc(db, path, item.id), item);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPlatformSettings(isCloudAdmin: boolean): Promise<PlatformSettings> {
  let resolved = loadLocalSettings();

  // 1. Pull from shared Cloud DB API
  try {
    const res = await fetch('/api/v1/settings');
    if (res.ok) {
      const data = (await res.json()) as { settings?: Partial<PlatformSettings> | null };
      if (data.settings && typeof data.settings === 'object') {
        resolved = {
          ...resolved,
          ...data.settings,
          webhookUrl:
            typeof data.settings.webhookUrl === 'string'
              ? data.settings.webhookUrl
              : resolved.webhookUrl,
          autoDispatchWebhook:
            typeof data.settings.autoDispatchWebhook === 'boolean'
              ? data.settings.autoDispatchWebhook
              : resolved.autoDispatchWebhook,
        };
        saveLocalSettings(resolved);
      }
    }
  } catch {
    // Non-blocking
  }

  // 2. Also check Firestore if signed-in Cloud Admin
  if (!isCloudAdmin || !auth.currentUser?.emailVerified) {
    return resolved;
  }

  const path = 'settings/global';
  try {
    const snap = await getDoc(doc(db, 'settings', 'global'));
    if (!snap.exists()) return resolved;
    const data = snap.data();
    const merged: PlatformSettings = {
      ...resolved,
      webhookUrl: typeof data.webhookUrl === 'string' ? data.webhookUrl : resolved.webhookUrl,
      autoDispatchWebhook:
        typeof data.autoDispatchWebhook === 'boolean'
          ? data.autoDispatchWebhook
          : resolved.autoDispatchWebhook,
      updatedAtIso:
        data.updatedAt && typeof data.updatedAt.toDate === 'function'
          ? data.updatedAt.toDate().toISOString()
          : resolved.updatedAtIso,
    };
    saveLocalSettings(merged);
    return merged;
  } catch (error) {
    console.warn(`[Settings] Falling back to resolved settings for ${path}:`, error);
    return resolved;
  }
}

export async function savePlatformSettingsToCloud(
  settings: PlatformSettings,
  isCloudAdmin: boolean
): Promise<void> {
  saveLocalSettings(settings);

  try {
    await fetch('/api/v1/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings }),
    });
  } catch {
    // Non-blocking
  }

  if (!isCloudAdmin || !auth.currentUser?.emailVerified) {
    return;
  }

  const path = 'settings/global';
  try {
    await setDoc(doc(db, 'settings', 'global'), {
      webhookUrl: settings.webhookUrl.trim().slice(0, 500),
      autoDispatchWebhook: Boolean(settings.autoDispatchWebhook),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn(`[Settings] Saved locally; cloud sync warning for ${path}:`, error);
  }
}

// ==================== CANDIDATE INVITES (EMAIL + PIN) ====================

export async function fetchCandidateInvites(isCloudAdmin: boolean): Promise<CandidateInvite[]> {
  const local = loadLocalInvites();
  let merged = [...local];

  // 1. Pull from server API (includes invites created by LMS or other admin sessions)
  try {
    const res = await fetch('/api/v1/candidates?limit=250');
    if (res.ok) {
      const data = (await res.json()) as { candidates?: CandidateInvite[] };
      if (Array.isArray(data.candidates)) {
        const byId = new Map<string, CandidateInvite>();
        for (const item of merged) byId.set(item.id, item);
        for (const item of data.candidates) byId.set(item.id, item);
        merged = Array.from(byId.values());
      }
    }
  } catch {
    // Ignore when running purely static without backend
  }

  // 2. Pull from Firestore if signed-in Cloud Admin
  if (isCloudAdmin && auth.currentUser?.emailVerified) {
    try {
      const snap = await getDocs(
        query(collection(db, 'candidateInvites'), orderBy('createdAtIso', 'desc'), limit(250))
      );
      if (!snap.empty) {
        const byId = new Map<string, CandidateInvite>();
        for (const item of merged) byId.set(item.id, item);
        for (const d of snap.docs) {
          const data = d.data() as CandidateInvite;
          byId.set(data.id || d.id, { ...data, id: data.id || d.id });
        }
        merged = Array.from(byId.values());
      }
    } catch {
      // Firestore rules may not yet include candidateInvites — local + API still work
    }
  }

  merged.sort(
    (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
  );
  saveLocalInvites(merged);
  return merged;
}

export async function upsertCandidateInvite(
  invite: CandidateInvite,
  isCloudAdmin: boolean
): Promise<CandidateInvite[]> {
  const current = loadLocalInvites();
  const next = [invite, ...current.filter((i) => i.id !== invite.id)].sort(
    (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
  );
  saveLocalInvites(next);

  // Sync to backend server store (for cross-device PIN login & LMS API)
  try {
    await fetch('/api/v1/candidates/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidates: [invite] }),
    });
  } catch {
    // Offline/static fallback
  }

  // Sync to Firestore if Cloud Admin
  if (isCloudAdmin && auth.currentUser?.emailVerified) {
    try {
      await setDoc(doc(db, 'candidateInvites', invite.id), {
        ...invite,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking if Firestore rules haven't been re-published yet
    }
  }

  return next;
}

export async function upsertCandidateInvitesBatch(
  invites: CandidateInvite[],
  isCloudAdmin: boolean
): Promise<CandidateInvite[]> {
  const current = loadLocalInvites();
  const map = new Map<string, CandidateInvite>();
  for (const item of current) map.set(item.id, item);
  for (const item of invites) map.set(item.id, item);
  const next = Array.from(map.values()).sort(
    (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
  );
  saveLocalInvites(next);

  try {
    await fetch('/api/v1/candidates/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidates: invites }),
    });
  } catch {
    // Non-blocking
  }

  if (isCloudAdmin && auth.currentUser?.emailVerified) {
    try {
      const batch = writeBatch(db);
      for (const item of invites.slice(0, 200)) {
        batch.set(doc(db, 'candidateInvites', item.id), {
          ...item,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch {
      // Non-blocking
    }
  }

  return next;
}

export async function deleteCandidateInvite(
  id: string,
  isCloudAdmin: boolean
): Promise<CandidateInvite[]> {
  const next = loadLocalInvites().filter((i) => i.id !== id);
  saveLocalInvites(next);

  try {
    await fetch(`/api/v1/candidates/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {
    // Non-blocking
  }

  if (isCloudAdmin && auth.currentUser?.emailVerified) {
    try {
      await deleteDoc(doc(db, 'candidateInvites', id));
    } catch {
      // Non-blocking
    }
  }

  return next;
}

export async function verifyCandidatePin(
  email: string,
  pin: string
): Promise<{ valid: boolean; invite?: CandidateInvite; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanPin = pin.trim();
  if (!cleanEmail || !cleanPin) {
    return { valid: false, error: 'Vui lòng nhập đầy đủ Email và mã PIN 6 chữ số.' };
  }

  // 1. Verify against backend API first (works across devices & LMS-created accounts)
  try {
    const res = await fetch('/api/v1/candidates/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, pin: cleanPin }),
    });
    if (res.ok) {
      const data = (await res.json()) as { valid?: boolean; candidate?: CandidateInvite };
      if (data.valid && data.candidate) {
        return { valid: true, invite: data.candidate };
      }
    }
  } catch {
    // Fall through to local check
  }

  // 2. Fallback: check local invites (works offline or on same browser)
  const localInvites = loadLocalInvites();
  const match = localInvites.find(
    (inv) => inv.email.trim().toLowerCase() === cleanEmail && inv.pin.trim() === cleanPin
  );
  if (match) {
    return { valid: true, invite: match };
  }

  return {
    valid: false,
    error: 'Email hoặc mã PIN không đúng. Vui lòng kiểm tra lại thông tin từ Axcela.',
  };
}

