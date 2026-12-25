import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_ID = process.env.GEMINI_MODEL || 'gemini-helium';
const TTS_MODEL_ID = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts';
const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

// Dedicated module-scope clients (audioAi uses v1beta as required by Gemini TTS)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'axcela-testplatform' } },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'axcela-testplatform' } },
});

// Simple bounded in-memory LRU cache for synthesized WAV clips so replays are instant
const ttsCache = new Map<string, Buffer>();
const TTS_CACHE_LIMIT = 80;

// ==================== UNIFIED PERSISTENT STORE ====================
// Priority:
// 1. Upstash Redis / Vercel KV REST (UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
//    or KV_REST_API_URL + KV_REST_API_TOKEN) — 2-click free Vercel Storage
// 2. Supabase PostgREST (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
// 3. Local JSON file fallback (./data/axcela-store.json locally, /tmp/axcela-store.json on Vercel)

interface StoredCandidateInvite {
  id: string;
  email: string;
  fullName: string;
  organization: string;
  pin: string;
  examForm: string;
  testMode?: string;
  testScope?: string;
  status: 'pending' | 'sent' | 'completed';
  createdAtIso: string;
  sentAtIso?: string;
  completedAtIso?: string;
  submissionId?: string;
  ccEmails?: string[];
  note?: string;
}

interface StoredSubmission {
  id: string;
  learnerName: string;
  learnerEmail: string;
  organization: string;
  overallBand: string;
  listeningBand: string;
  readingBand: string;
  useOfEnglishBand: string;
  speakingBand: string;
  createdAtIso: string;
  [key: string]: unknown;
}

interface StoredPlatformSettings {
  webhookUrl: string;
  autoDispatchWebhook: boolean;
  publicTestUrl?: string;
  defaultCcEmails?: string;
  requirePinForLearners?: boolean;
  updatedAtIso?: string;
}

interface StoreData {
  candidates: StoredCandidateInvite[];
  submissions: StoredSubmission[];
  settings?: StoredPlatformSettings;
}

type CloudDbProvider = 'upstash_redis' | 'supabase' | 'local_file';

const STORE_FILE_PATH = process.env.VERCEL
  ? '/tmp/axcela-store.json'
  : path.resolve(__dirname, 'data', 'axcela-store.json');

const REDIS_CANDIDATES_KEY = 'axcela:candidates';
const REDIS_SUBMISSIONS_KEY = 'axcela:submissions';
const REDIS_SETTINGS_KEY = 'axcela:settings';

function getUpstashConfig(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();
  if (url && token) return { url, token };
  return null;
}

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (url && key) return { url, key };
  return null;
}

function getCloudDbProvider(): CloudDbProvider {
  if (getUpstashConfig()) return 'upstash_redis';
  if (getSupabaseConfig()) return 'supabase';
  return 'local_file';
}

async function upstashCommand<T = unknown>(command: string[]): Promise<T> {
  const cfg = getUpstashConfig();
  if (!cfg) throw new Error('Upstash Redis is not configured.');
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Upstash HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }
  const data = (await res.json()) as { result?: T; error?: string };
  if (data.error) throw new Error(`Upstash error: ${data.error}`);
  return data.result as T;
}

function parseRedisHashValues<T>(raw: unknown): T[] {
  const out: T[] = [];
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i += 2) {
      const val = raw[i + 1];
      if (typeof val === 'string') {
        try {
          out.push(JSON.parse(val) as T);
        } catch {
          // Skip malformed item
        }
      }
    }
  } else if (raw && typeof raw === 'object') {
    for (const val of Object.values(raw as Record<string, unknown>)) {
      if (typeof val === 'string') {
        try {
          out.push(JSON.parse(val) as T);
        } catch {
          // Skip malformed item
        }
      }
    }
  }
  return out;
}

async function supabaseFetch<T = unknown>(
  pathWithQuery: string,
  init: RequestInit = {}
): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg) throw new Error('Supabase is not configured.');
  const res = await fetch(`${cfg.url}/rest/v1/${pathWithQuery}`, {
    ...init,
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

function loadLocalFileStore(): StoreData {
  try {
    if (fs.existsSync(STORE_FILE_PATH)) {
      const raw = fs.readFileSync(STORE_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      return {
        candidates: Array.isArray(parsed.candidates) ? parsed.candidates : [],
        submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
        settings: parsed.settings,
      };
    }
  } catch {
    // Fallback to empty store
  }
  return { candidates: [], submissions: [] };
}

function saveLocalFileStore(data: StoreData): void {
  try {
    const dir = path.dirname(STORE_FILE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(STORE_FILE_PATH, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Store] Persist warning:', err instanceof Error ? err.message : err);
  }
}

async function listCandidatesFromStore(): Promise<StoredCandidateInvite[]> {
  const provider = getCloudDbProvider();
  if (provider === 'upstash_redis') {
    const raw = await upstashCommand<unknown>(['HGETALL', REDIS_CANDIDATES_KEY]);
    return parseRedisHashValues<StoredCandidateInvite>(raw).sort(
      (a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '')
    );
  }
  if (provider === 'supabase') {
    const rows = await supabaseFetch<Array<{ payload: StoredCandidateInvite }>>(
      'axcela_kv_store?collection=eq.candidates&select=payload&order=updated_at.desc&limit=1000'
    );
    return (rows || [])
      .map((r) => r.payload)
      .filter(Boolean)
      .sort((a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || ''));
  }
  return loadLocalFileStore().candidates;
}

async function upsertCandidatesInStore(items: StoredCandidateInvite[]): Promise<number> {
  const valid = items.filter((item) => item && item.id && item.email && item.pin);
  if (valid.length === 0) return 0;

  const provider = getCloudDbProvider();
  if (provider === 'upstash_redis') {
    const cmd: string[] = ['HSET', REDIS_CANDIDATES_KEY];
    for (const item of valid) {
      const normalized = { ...item, email: item.email.trim().toLowerCase() };
      cmd.push(normalized.id, JSON.stringify(normalized));
    }
    await upstashCommand(cmd);
    return valid.length;
  }
  if (provider === 'supabase') {
    const now = new Date().toISOString();
    const rows = valid.map((item) => ({
      collection: 'candidates',
      id: item.id,
      payload: { ...item, email: item.email.trim().toLowerCase() },
      updated_at: now,
    }));
    await supabaseFetch('axcela_kv_store?on_conflict=collection,id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(rows),
    });
    return valid.length;
  }

  const store = loadLocalFileStore();
  const map = new Map<string, StoredCandidateInvite>();
  for (const existing of store.candidates) map.set(existing.id, existing);
  for (const item of valid) {
    map.set(item.id, { ...item, email: item.email.trim().toLowerCase() });
  }
  store.candidates = Array.from(map.values())
    .sort((a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || ''))
    .slice(0, 1000);
  saveLocalFileStore(store);
  return store.candidates.length;
}

async function deleteCandidateFromStore(id: string): Promise<void> {
  const provider = getCloudDbProvider();
  if (provider === 'upstash_redis') {
    await upstashCommand(['HDEL', REDIS_CANDIDATES_KEY, id]);
    return;
  }
  if (provider === 'supabase') {
    await supabaseFetch(
      `axcela_kv_store?collection=eq.candidates&id=eq.${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    return;
  }
  const store = loadLocalFileStore();
  store.candidates = store.candidates.filter((c) => c.id !== id);
  saveLocalFileStore(store);
}

async function listSubmissionsFromStore(): Promise<StoredSubmission[]> {
  const provider = getCloudDbProvider();
  if (provider === 'upstash_redis') {
    const raw = await upstashCommand<unknown>(['HGETALL', REDIS_SUBMISSIONS_KEY]);
    return parseRedisHashValues<StoredSubmission>(raw).sort(
      (a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '')
    );
  }
  if (provider === 'supabase') {
    const rows = await supabaseFetch<Array<{ payload: StoredSubmission }>>(
      'axcela_kv_store?collection=eq.submissions&select=payload&order=updated_at.desc&limit=500'
    );
    return (rows || [])
      .map((r) => r.payload)
      .filter(Boolean)
      .sort((a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || ''));
  }
  return loadLocalFileStore().submissions;
}

async function getSubmissionByIdFromStore(id: string): Promise<StoredSubmission | null> {
  const provider = getCloudDbProvider();
  if (provider === 'upstash_redis') {
    const raw = await upstashCommand<string | null>(['HGET', REDIS_SUBMISSIONS_KEY, id]);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as StoredSubmission;
    } catch {
      return null;
    }
  }
  if (provider === 'supabase') {
    const rows = await supabaseFetch<Array<{ payload: StoredSubmission }>>(
      `axcela_kv_store?collection=eq.submissions&id=eq.${encodeURIComponent(id)}&select=payload&limit=1`
    );
    return rows?.[0]?.payload || null;
  }
  const store = loadLocalFileStore();
  return store.submissions.find((s) => s.id === id) || null;
}

async function upsertSubmissionInStore(submission: StoredSubmission): Promise<void> {
  const provider = getCloudDbProvider();
  if (provider === 'upstash_redis') {
    await upstashCommand(['HSET', REDIS_SUBMISSIONS_KEY, submission.id, JSON.stringify(submission)]);
    const emailLower = (submission.learnerEmail || '').trim().toLowerCase();
    if (emailLower) {
      const candidates = await listCandidatesFromStore();
      const matched = candidates.filter((c) => c.email.trim().toLowerCase() === emailLower);
      if (matched.length > 0) {
        await upsertCandidatesInStore(
          matched.map((c) => ({
            ...c,
            status: 'completed' as const,
            completedAtIso: submission.createdAtIso,
            submissionId: submission.id,
          }))
        );
      }
    }
    return;
  }
  if (provider === 'supabase') {
    const now = new Date().toISOString();
    await supabaseFetch('axcela_kv_store?on_conflict=collection,id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([
        {
          collection: 'submissions',
          id: submission.id,
          payload: submission,
          updated_at: now,
        },
      ]),
    });
    const emailLower = (submission.learnerEmail || '').trim().toLowerCase();
    if (emailLower) {
      const candidates = await listCandidatesFromStore();
      const matched = candidates.filter((c) => c.email.trim().toLowerCase() === emailLower);
      if (matched.length > 0) {
        await upsertCandidatesInStore(
          matched.map((c) => ({
            ...c,
            status: 'completed' as const,
            completedAtIso: submission.createdAtIso,
            submissionId: submission.id,
          }))
        );
      }
    }
    return;
  }

  const store = loadLocalFileStore();
  store.submissions = [
    submission,
    ...store.submissions.filter((s) => s.id !== submission.id),
  ].slice(0, 500);
  const emailLower = (submission.learnerEmail || '').trim().toLowerCase();
  if (emailLower) {
    store.candidates = store.candidates.map((c) =>
      c.email.trim().toLowerCase() === emailLower
        ? {
            ...c,
            status: 'completed',
            completedAtIso: submission.createdAtIso,
            submissionId: submission.id,
          }
        : c
    );
  }
  saveLocalFileStore(store);
}

async function deleteSubmissionFromStore(id: string): Promise<void> {
  const provider = getCloudDbProvider();
  if (provider === 'upstash_redis') {
    await upstashCommand(['HDEL', REDIS_SUBMISSIONS_KEY, id]);
    return;
  }
  if (provider === 'supabase') {
    await supabaseFetch(
      `axcela_kv_store?collection=eq.submissions&id=eq.${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    return;
  }
  const store = loadLocalFileStore();
  store.submissions = store.submissions.filter((s) => s.id !== id);
  saveLocalFileStore(store);
}

async function updateSubmissionWebhookInStore(
  id: string,
  webhookStatus: string,
  webhookMessage?: string
): Promise<boolean> {
  const existing = await getSubmissionByIdFromStore(id);
  if (!existing) return false;
  const updated: StoredSubmission = {
    ...existing,
    webhookStatus,
    ...(webhookMessage !== undefined ? { webhookMessage } : {}),
  };
  await upsertSubmissionInStore(updated);
  return true;
}

async function getSettingsFromStore(): Promise<StoredPlatformSettings | null> {
  const provider = getCloudDbProvider();
  if (provider === 'upstash_redis') {
    const raw = await upstashCommand<string | null>(['GET', REDIS_SETTINGS_KEY]);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as StoredPlatformSettings;
    } catch {
      return null;
    }
  }
  if (provider === 'supabase') {
    const rows = await supabaseFetch<Array<{ payload: StoredPlatformSettings }>>(
      'axcela_kv_store?collection=eq.settings&id=eq.global&select=payload&limit=1'
    );
    return rows?.[0]?.payload || null;
  }
  return loadLocalFileStore().settings || null;
}

async function saveSettingsInStore(settings: StoredPlatformSettings): Promise<void> {
  const next: StoredPlatformSettings = {
    ...settings,
    updatedAtIso: new Date().toISOString(),
  };
  const provider = getCloudDbProvider();
  if (provider === 'upstash_redis') {
    await upstashCommand(['SET', REDIS_SETTINGS_KEY, JSON.stringify(next)]);
    return;
  }
  if (provider === 'supabase') {
    await supabaseFetch('axcela_kv_store?on_conflict=collection,id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([
        {
          collection: 'settings',
          id: 'global',
          payload: next,
          updated_at: next.updatedAtIso,
        },
      ]),
    });
    return;
  }
  const store = loadLocalFileStore();
  store.settings = next;
  saveLocalFileStore(store);
}

function generateServerPin(length = 6): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String(crypto.randomInt(0, 10));
  }
  return out;
}

function requireLmsApiKey(req: Request, res: Response, next: NextFunction): void {
  const configuredKey = process.env.LMS_API_KEY?.trim();
  if (!configuredKey) {
    // When LMS_API_KEY is not configured yet (local dev), allow calls cleanly
    next();
    return;
  }
  const headerKey =
    (req.headers['x-api-key'] as string | undefined) ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : undefined);

  if (headerKey && headerKey === configuredKey) {
    next();
    return;
  }

  // Allow same-origin browser Admin Portal requests (GET requests may omit Origin and send Sec-Fetch-Site / Referer)
  const origin = req.headers.origin;
  const referer = req.headers.referer;
  const host = req.headers.host;
  const secFetchSite = req.headers['sec-fetch-site'];
  if (
    secFetchSite === 'same-origin' ||
    (origin && host && origin.includes(host)) ||
    (referer && host && referer.includes(host))
  ) {
    next();
    return;
  }

  res.status(401).json({
    ok: false,
    error: 'Unauthorized. Provide a valid x-api-key or Authorization: Bearer <LMS_API_KEY> header.',
  });
}

function requireGeminiKey(): void {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add GEMINI_API_KEY in your environment variables.'
    );
  }
}

function isSafeWebhookUrl(rawUrl: string): { valid: boolean; reason?: string } {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, reason: 'Webhook URL must start with https:// or http://' };
    }
    const host = parsed.hostname.toLowerCase();
    const blockedHosts = ['localhost', '127.0.0.1', '0.0.0.0', '::1', 'metadata.google.internal'];
    if (
      blockedHosts.includes(host) ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return { valid: false, reason: 'Private or loopback webhook hosts are not permitted.' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Invalid webhook URL format.' };
  }
}

async function sendEmailViaResend(params: {
  to: string;
  cc?: string[];
  subject: string;
  text: string;
  html?: string;
}): Promise<{ sent: boolean; configured: boolean; id?: string; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, configured: false, error: 'RESEND_API_KEY is not configured.' };
  }
  const from =
    process.env.RESEND_FROM_EMAIL?.trim() || 'Axcela Placement Test <onboarding@resend.dev>';

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [params.to],
      ...(params.cc && params.cc.length > 0 ? { cc: params.cc } : {}),
      subject: params.subject,
      text: params.text,
      ...(params.html ? { html: params.html } : {}),
    }),
  });

  const data = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!response.ok) {
    return {
      sent: false,
      configured: true,
      error: data.message || `Resend HTTP ${response.status}`,
    };
  }
  return { sent: true, configured: true, id: data.id };
}

export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // CORS support for axcelaenglish/lms integration
  app.use('/api', (req, res, next) => {
    const allowedEnv = process.env.LMS_ALLOWED_ORIGINS?.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const reqOrigin = req.headers.origin;
    if (!allowedEnv || allowedEnv.length === 0) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin || '*');
    } else if (reqOrigin && allowedEnv.includes(reqOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-api-key');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    const provider = getCloudDbProvider();
    res.json({
      ok: true,
      platform: 'Axcela English Placement Test (CEPT)',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      lmsApiKeyConfigured: Boolean(process.env.LMS_API_KEY),
      emailProviderConfigured: Boolean(process.env.RESEND_API_KEY),
      cloudDbConnected: provider !== 'local_file',
      cloudDbProvider: provider,
      isVercel: Boolean(process.env.VERCEL),
    });
  });

  app.get('/api/v1/health', (_req, res) => {
    const provider = getCloudDbProvider();
    res.json({
      ok: true,
      version: '1.1.0',
      platform: 'Axcela English Placement Test (CEPT)',
      cloudDbConnected: provider !== 'local_file',
      cloudDbProvider: provider,
      endpoints: [
        'POST /api/v1/candidates',
        'GET /api/v1/candidates',
        'POST /api/v1/candidates/verify',
        'GET /api/v1/submissions',
        'GET /api/v1/submissions/:id',
        'DELETE /api/v1/submissions/:id',
        'PATCH /api/v1/submissions/:id/webhook',
        'GET /api/v1/settings',
        'POST /api/v1/settings',
      ],
    });
  });

  /**
   * Natural Studio-Quality Speech Generation via Gemini 3.8 Flash Lite TTS.
   * Returns complete WAV bytes (24kHz mono 16-bit) directly for <audio> playback.
   */
  app.post('/api/tts', async (req, res) => {
    try {
      requireGeminiKey();
      const { text, voice, style } = req.body as {
        text?: string;
        voice?: string;
        style?: string;
      };

      if (!text || typeof text !== 'string' || text.trim().length === 0) {
        res.status(400).json({ error: 'Text script is required for speech generation.' });
        return;
      }

      const trimmedText = text.trim().slice(0, 2200);
      const selectedVoice = voice && ALLOWED_VOICES.has(voice) ? voice : 'Kore';
      const selectedStyle =
        typeof style === 'string' && style.trim()
          ? style.trim().slice(0, 200)
          : 'Natural, warm, articulate English speaker at clear conversational pace';

      const cacheKey = crypto
        .createHash('sha256')
        .update(`${selectedVoice}|${selectedStyle}|${trimmedText}`)
        .digest('hex');

      const cached = ttsCache.get(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.send(cached);
        return;
      }

      const interaction = await audioAi.interactions.create({
        model: TTS_MODEL_ID,
        input: [
          {
            type: 'text',
            text: trimmedText,
            annotations: [
              {
                type: 'speech_metadata',
                style: selectedStyle,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-US',
              voice: selectedVoice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error('Gemini TTS returned no audio data.');
      }

      const wavBuffer = Buffer.from(audio.data, 'base64');

      if (ttsCache.size >= TTS_CACHE_LIMIT) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }
      ttsCache.set(cacheKey, wavBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(wavBuffer);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'TTS synthesis failed.';
      console.error('[API /tts]', message);
      res.status(500).json({ error: message });
    }
  });

  /**
   * Generates a real-time adaptive Part 4 Speaking follow-up or counter-argument question
   * referencing what the learner actually said in Part 3 or Part 4 Turn 1.
   */
  app.post('/api/speaking/followup', async (req, res) => {
    try {
      requireGeminiKey();
      const {
        anchorBand,
        turnNumber,
        selectedPhotoTitles,
        part3Transcript,
        part4Turn1Prompt,
        part4Turn1Transcript,
      } = req.body as {
        anchorBand: string;
        turnNumber: 1 | 2;
        selectedPhotoTitles: string[];
        part3Transcript: string;
        part4Turn1Prompt?: string;
        part4Turn1Transcript?: string;
      };

      if (!anchorBand || typeof part3Transcript !== 'string') {
        res.status(400).json({ error: 'Missing required speaking context.' });
        return;
      }

      const systemInstruction = `You are a certified Cambridge & Oxford CEFR Speaking Examiner conducting Part 4 (Follow-up & Mini-Debate) for an adult professional learner.
Generate ONE crisp, natural, spoken English examiner question (1–2 sentences max) that directly references a concrete detail the candidate mentioned.
Adapt complexity and word count strictly to the candidate's current anchor band (${anchorBand}) and push gently by +0.5 to +1 band only if their transcript shows clear fluency:
- Pre-A1/A1: Warm, very simple, concrete daily-life follow-up using basic everyday words (<= 18 words, one short question; avoid abstract business jargon).
- A1+/A2: Simple concrete workplace preference or everyday routine comparison (<= 24 words).
- A2+/B1: Compare job contexts, practical limitations, or simple workplace examples (<= 30 words).
- B1+/B2: Speculate about consequences, trade-offs between wellbeing and performance, or workplace boundaries (<= 36 words).
- B2+/C1: Nuanced counter-argument, evaluation criteria, long-term organizational value vs. public image (<= 38 words).
Return valid JSON strictly matching the schema.`;

      const userPrompt =
        turnNumber === 1
          ? `Candidate Part 1 CEFR Anchor: ${anchorBand}
Selected Part 3 Workplace Photos: ${(selectedPhotoTitles || []).join(' & ') || 'Workplace options'}
Candidate's Part 3 Extended Talk Transcript:
"${part3Transcript.slice(0, 1800) || '(Very short or empty response)'}"

Generate Turn 1 of Part 4: an adaptive follow-up question referencing what the candidate just said about their chosen options.`
          : `Candidate Part 1 CEFR Anchor: ${anchorBand}
Selected Photos: ${(selectedPhotoTitles || []).join(' & ') || 'Workplace options'}
Part 4 Turn 1 Question: "${part4Turn1Prompt || ''}"
Candidate's Part 4 Turn 1 Answer:
"${(part4Turn1Transcript || '').slice(0, 1500) || '(Short response)'}"

Generate Turn 2 of Part 4: a polite, thought-provoking counter-argument or ceiling-check question that challenges or qualifies their view.`;

      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        system_instruction: systemInstruction,
        input: userPrompt,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              question: {
                type: 'string',
                description: 'Natural spoken English examiner question (1-2 sentences).',
              },
              diagnosticLevel: {
                type: 'string',
                description: 'Target CEFR diagnostic level label, e.g. "B1 → B2" or "B2+" or "C1 confirmation".',
              },
              assessorFocus: {
                type: 'string',
                description: 'Short phrase describing the CEFR criteria tested.',
              },
            },
            required: ['question', 'diagnosticLevel', 'assessorFocus'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Gemini returned an empty follow-up response.');
      }

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate follow-up question.';
      console.error('[API /speaking/followup]', message);
      res.status(500).json({ error: message });
    }
  });

  /**
   * Evaluates the full Part 2 Integrated Speaking test against CEFR criteria
   * using BOTH recorded spoken audio clips (when present) and verbatim transcripts,
   * producing a detailed academic diagnostic report in professional Vietnamese.
   */
  app.post('/api/speaking/evaluate', async (req, res) => {
    try {
      requireGeminiKey();
      const {
        learnerName,
        part1Result,
        speakingResponses,
        audioSamples,
      } = req.body as {
        learnerName: string;
        part1Result: {
          part1Band: string;
          listeningBand: string;
          readingBand: string;
          useOfEnglishBand: string;
          highestPassedTier: string | null;
          ceilingTierAttempted: string | null;
          ceilingAccuracy: number | null;
          stopReason: string;
          missedLearningPoints: {
            tier: string;
            skill: string;
            learningPoint: string;
            userAnswer: string;
            correctAnswer: string;
          }[];
        };
        speakingResponses: {
          taskId: string;
          part: number;
          partLabel: string;
          diagnosticLevel: string;
          assessed: boolean;
          prompt: string;
          assessorFocus: string;
          transcript: string;
          selectedPhotoTitles?: string[];
        }[];
        audioSamples?: {
          taskId: string;
          partLabel: string;
          mimeType: string;
          base64: string;
        }[];
      };

      if (!part1Result || !Array.isArray(speakingResponses)) {
        res.status(400).json({ error: 'Missing Part 1 or Speaking data for evaluation.' });
        return;
      }

      const validAudioSamples = Array.isArray(audioSamples)
        ? audioSamples
            .filter(
              (a) =>
                a &&
                typeof a.base64 === 'string' &&
                a.base64.length > 500 &&
                a.base64.length < 1_200_000 &&
                typeof a.mimeType === 'string'
            )
            .slice(0, 6)
        : [];

      const systemInstruction = `You are a Senior Cambridge & Oxford CEFR Academic Assessment Specialist.
Evaluate an adult learner's complete CEFR placement performance across ALL parts:
- Part 1: Adaptive Objective Test (Listening, Reading, Use of English)
- Part 2: Four-Stage Integrated Speaking Test (Part 1 Interview, Part 2 Voice Message, Part 3 Photo-Based Talk, Part 4 Adaptive Follow-up & Discussion).
${
  validAudioSamples.length > 0
    ? 'MULTIMODAL AUDIO ATTACHED: Listen directly to EVERY attached candidate voice clip (matched by taskId) to transcribe accurately and rigorously assess real pronunciation clarity, word stress, intonation, rhythm, hesitation, and natural fluency in addition to reading all transcripts.'
    : 'Evaluate based strictly on all provided spoken transcripts and task durations.'
}

CRITICAL GRADING RULES:
1. Award a realistic, strictly calibrated Speaking CEFR Band from the 10-band scale: "Pre-A1", "A1", "A1+", "A2", "A2+", "B1", "B1+", "B2", "B2+", "C1".
2. Grade Speaking INDEPENDENTLY from Part 1 based strictly on actual spoken audio and transcript evidence—do NOT blindly copy Part 1's band if the learner's real spoken output is clearly stronger or weaker. Do NOT inflate the band if spoken output is very brief, hesitant, repetitive, or empty. If all responses are near-empty or isolated memorized words, assign "Pre-A1" or "A1".
3. Score the 4 CEFR Speaking criteria on a 1 to 10 integer scale (1=Pre-A1, 2=A1, 3=A1+, 4=A2, 5=A2+, 6=B1, 7=B1+, 8=B2, 9=B2+, 10=C1):
   - fluencyCoherence
   - lexicalResource
   - grammaticalRangeAccuracy
   - taskAchievementPronunciation
4. MANDATORY PER-PART SPEAKING EVALUATION (itemEvaluations):
   - For EVERY single item in speakingResponses, output an entry in itemEvaluations with its exact taskId.
   - verbatimTranscript: Write the exact English words the candidate spoke. If an audio clip is attached for that taskId, listen to the audio and transcribe it faithfully (especially if the browser transcript is missing, cut off, or has speech-to-text errors). If no speech exists, write "(No speech detected)".
   - estimatedBand: CEFR band demonstrated specifically on that item.
   - score: 1–10 integer score for that item.
   - pronunciationFluencyNoteVi: Specific Vietnamese note on pronunciation, stress, intonation, pacing, and hesitation heard in that clip (or fluency/coherence if text-only).
   - feedbackVi: Concrete, actionable Vietnamese feedback on task completion, vocabulary, and grammar for that specific item.
5. Write the full academic diagnostic report in clear, authoritative, professional Vietnamese for the Academic Director / Admin:
   - recommendedCourseTrack: Crisp suggested entry level & course track label (e.g., "B1+ Workplace Intermediate — Lộ trình bứt phá lên B2").
   - recommendedPlacementVi: Synthesize ALL parts (Listening, Reading, Use of English + all 4 Speaking stages) to propose the final recommended CEFR placement, explain any gap between Receptive (L/R) and Productive (Speaking) skills, and state clear entry-class placement advice.
   - Explicitly cite the missed Learning Points from Part 1 (especially at the ceiling tier) in learningPointsGapVi to explain WHY the learner stopped at their current level.
   - Provide 2–4 concrete speakingUpgrades quoting actual sentences/phrases from the learner's speaking output and calibrating each upgraded version to +1 to +2 bands above the learner's actual Speaking band (Pre-A1/A1 -> clear natural A2/B1 phrasing; A2/B1 -> natural B1+/B2 workplace phrasing; B2/C1 -> idiomatic B2+/C1 executive upgrades) with concise Vietnamese explanations.
   - Keep tone constructive, diagnostic, and practical for adult workplace learners.`;

      const transcriptSummary = speakingResponses
        .map(
          (r, i) =>
            `[Item ${i + 1} | taskId=${r.taskId} | ${r.partLabel} | Target: ${r.diagnosticLevel} | Assessed: ${r.assessed}]
Prompt: ${r.prompt}${r.selectedPhotoTitles?.length ? `\nChosen Photos: ${r.selectedPhotoTitles.join(', ')}` : ''}
Assessor Focus: ${r.assessorFocus}
Browser Draft Transcript: "${r.transcript?.trim() || '(No browser transcript captured — transcribe from audio if attached)'}"`
        )
        .join('\n\n');

      const missedText =
        part1Result.missedLearningPoints.length > 0
          ? part1Result.missedLearningPoints
              .slice(0, 12)
              .map(
                (m) =>
                  `- [${m.tier} · ${m.skill}] ${m.learningPoint} (Learner answered: "${m.userAnswer}", Correct: "${m.correctAnswer}")`
              )
              .join('\n')
          : 'No objective errors recorded.';

      const inputPrompt = `Learner Name: ${learnerName || 'Candidate'}
Part 1 Adaptive Objective Placement: ${part1Result.part1Band}
- Listening Band: ${part1Result.listeningBand}
- Reading Band: ${part1Result.readingBand}
- Use of English Band: ${part1Result.useOfEnglishBand}
- Stop Rule Trace: ${part1Result.stopReason}

Missed Objective Learning Points:
${missedText}

Part 2 Integrated Speaking Responses (${validAudioSamples.length} voice recordings attached out of ${speakingResponses.length} tasks):
${transcriptSummary}

Evaluate ALL parts thoroughly, transcribe & score every Speaking item in itemEvaluations (matching exact taskId), and generate the full Vietnamese Academic Diagnostic Report & Placement Proposal in JSON.`;

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'audio'; mime_type: string; data: string }
      > = [];

      for (const clip of validAudioSamples) {
        const cleanMime = clip.mimeType.split(';')[0] || 'audio/webm';
        inputBlocks.push({
          type: 'text',
          text: `Recorded Voice Sample [taskId=${clip.taskId} | ${clip.partLabel}]:`,
        });
        inputBlocks.push({
          type: 'audio',
          mime_type: cleanMime,
          data: clip.base64,
        });
      }
      inputBlocks.push({ type: 'text', text: inputPrompt });

      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        system_instruction: systemInstruction,
        input: inputBlocks,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              speakingBand: {
                type: 'string',
                enum: ['Pre-A1', 'A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1'],
              },
              rubric: {
                type: 'object',
                properties: {
                  fluencyCoherence: { type: 'integer' },
                  lexicalResource: { type: 'integer' },
                  grammaticalRangeAccuracy: { type: 'integer' },
                  taskAchievementPronunciation: { type: 'integer' },
                },
                required: [
                  'fluencyCoherence',
                  'lexicalResource',
                  'grammaticalRangeAccuracy',
                  'taskAchievementPronunciation',
                ],
              },
              rubricNotesVi: {
                type: 'object',
                properties: {
                  fluencyCoherence: { type: 'string' },
                  lexicalResource: { type: 'string' },
                  grammaticalRangeAccuracy: { type: 'string' },
                  taskAchievementPronunciation: { type: 'string' },
                },
                required: [
                  'fluencyCoherence',
                  'lexicalResource',
                  'grammaticalRangeAccuracy',
                  'taskAchievementPronunciation',
                ],
              },
              itemEvaluations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    taskId: { type: 'string' },
                    verbatimTranscript: { type: 'string' },
                    estimatedBand: {
                      type: 'string',
                      enum: ['Pre-A1', 'A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1'],
                    },
                    score: { type: 'integer' },
                    pronunciationFluencyNoteVi: { type: 'string' },
                    feedbackVi: { type: 'string' },
                  },
                  required: [
                    'taskId',
                    'verbatimTranscript',
                    'estimatedBand',
                    'score',
                    'pronunciationFluencyNoteVi',
                    'feedbackVi',
                  ],
                },
              },
              diagnosticReport: {
                type: 'object',
                properties: {
                  overallSummaryVi: { type: 'string' },
                  recommendedCourseTrack: { type: 'string' },
                  recommendedPlacementVi: { type: 'string' },
                  listeningAnalysisVi: { type: 'string' },
                  readingAnalysisVi: { type: 'string' },
                  useOfEnglishAnalysisVi: { type: 'string' },
                  speakingAnalysisVi: { type: 'string' },
                  learningPointsGapVi: { type: 'string' },
                  speakingUpgrades: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        original: { type: 'string' },
                        upgraded: { type: 'string' },
                        targetBand: { type: 'string' },
                        reasonVi: { type: 'string' },
                      },
                      required: ['original', 'upgraded', 'targetBand', 'reasonVi'],
                    },
                  },
                  nextStudyFocusVi: { type: 'string' },
                },
                required: [
                  'overallSummaryVi',
                  'recommendedCourseTrack',
                  'recommendedPlacementVi',
                  'listeningAnalysisVi',
                  'readingAnalysisVi',
                  'useOfEnglishAnalysisVi',
                  'speakingAnalysisVi',
                  'learningPointsGapVi',
                  'speakingUpgrades',
                  'nextStudyFocusVi',
                ],
              },
            },
            required: [
              'speakingBand',
              'rubric',
              'rubricNotesVi',
              'itemEvaluations',
              'diagnosticReport',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new Error('Gemini returned an empty evaluation payload.');
      }

      const parsed = JSON.parse(rawText);
      res.json({
        ...parsed,
        evaluatedBy: 'gemini',
        usedAudioGrading: validAudioSamples.length > 0,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to evaluate speaking test.';
      console.error('[API /speaking/evaluate]', message);
      res.status(500).json({ error: message });
    }
  });

  /**
   * Server-side webhook forwarder for Google Apps Script / Supabase / Make integrations
   * to avoid browser CORS failures while guarding against SSRF.
   */
  app.post('/api/webhook/dispatch', async (req, res) => {
    try {
      const { webhookUrl, payload } = req.body as {
        webhookUrl: string;
        payload: Record<string, unknown>;
      };

      if (!webhookUrl || typeof webhookUrl !== 'string') {
        res.status(400).json({ error: 'Webhook URL is required.' });
        return;
      }

      const check = isSafeWebhookUrl(webhookUrl.trim());
      if (!check.valid) {
        res.status(400).json({ error: check.reason });
        return;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);

      try {
        const upstream = await fetch(webhookUrl.trim(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'CEFR-Adaptive-Placement-Platform/1.0',
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        clearTimeout(timeout);

        const bodyText = await upstream.text().catch(() => '');
        res.status(upstream.ok ? 200 : 502).json({
          ok: upstream.ok,
          status: upstream.status,
          statusText: upstream.statusText,
          responsePreview: bodyText.slice(0, 300),
        });
      } catch (err) {
        clearTimeout(timeout);
        const msg = err instanceof Error ? err.message : 'Webhook request timed out.';
        res.status(502).json({ ok: false, error: msg });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Webhook dispatch failed.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // ==================== AXCELA LMS INTEGRATION API (v1) ====================

  /**
   * POST /api/v1/candidates
   * Allows axcelaenglish/lms to create a candidate test account with a random 6-digit PIN.
   */
  app.post('/api/v1/candidates', requireLmsApiKey, async (req, res) => {
    try {
      const { email, fullName, organization, examForm, testMode, testScope, pin, ccEmails, note } =
        req.body as {
          email?: string;
          fullName?: string;
          organization?: string;
          examForm?: string;
          testMode?: string;
          testScope?: string;
          pin?: string;
          ccEmails?: string[];
          note?: string;
        };

      const cleanEmail = (email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ ok: false, error: 'Valid candidate email is required.' });
        return;
      }

      const allowedForms = new Set(['AUTO', 'Form A', 'Form B', 'Form C', 'Form D', 'Form E']);
      const resolvedMode = testMode === 'comprehensive' ? 'comprehensive' : 'standard';
      const resolvedScope =
        testScope === 'part1_only' || testScope === 'part2_only' ? testScope : 'full';
      const resolvedForm = examForm && allowedForms.has(examForm) ? examForm : 'AUTO';
      const resolvedName =
        (fullName || '').trim() ||
        cleanEmail
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());

      const candidate: StoredCandidateInvite = {
        id: `inv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        email: cleanEmail,
        fullName: resolvedName,
        organization: (organization || '').trim(),
        pin: (pin || '').replace(/\D/g, '').slice(0, 8) || generateServerPin(6),
        examForm: resolvedForm,
        testMode: resolvedMode,
        testScope: resolvedScope,
        status: 'pending',
        createdAtIso: new Date().toISOString(),
        ...(Array.isArray(ccEmails) && ccEmails.length > 0 ? { ccEmails } : {}),
        ...(note ? { note: String(note).slice(0, 400) } : {}),
      };

      await upsertCandidatesInStore([candidate]);

      const baseUrl = (
        process.env.APP_URL || `https://${req.headers.host || 'axcela-test.vercel.app'}`
      ).replace(/\/+$/, '');
      const testLink = `${baseUrl}/?email=${encodeURIComponent(candidate.email)}`;
      const scopeLabel =
        resolvedScope === 'part1_only'
          ? `Phần 1: Nghe – Đọc – Ngữ pháp (${resolvedMode === 'comprehensive' ? '40–50 phút' : '20–25 phút'})`
          : resolvedScope === 'part2_only'
          ? 'Phần 2: Speaking AI (10–12 phút)'
          : `Full Test 4 kỹ năng (${resolvedMode === 'comprehensive' ? '50–60 phút' : '25–35 phút'})`;
      const shortMessage = `Chào ${candidate.fullName}, Axcela gửi link làm bài Axcela English Placement Test — ${scopeLabel}: ${testLink} | Email: ${candidate.email} | Mã PIN: ${candidate.pin}. Lưu ý: dùng máy tính (Chrome/Edge), kiểm tra loa${resolvedScope === 'part1_only' ? '' : ' & micro'}, không chuyển tab.`;

      res.status(201).json({
        ok: true,
        candidate,
        testLink,
        shortMessage,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to create candidate.';
      console.error('[API POST /v1/candidates]', msg);
      res.status(500).json({ ok: false, error: msg });
    }
  });

  /**
   * GET /api/v1/candidates
   * List candidate invites (filterable by email, organization, status, limit).
   */
  app.get('/api/v1/candidates', requireLmsApiKey, async (req, res) => {
    try {
      const emailQ = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
      const orgQ =
        typeof req.query.organization === 'string' ? req.query.organization.trim().toLowerCase() : '';
      const statusQ = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const maxItems = Math.min(500, Math.max(1, Number(req.query.limit) || 100));

      let list = await listCandidatesFromStore();
      if (emailQ) list = list.filter((c) => c.email.toLowerCase().includes(emailQ));
      if (orgQ) list = list.filter((c) => (c.organization || '').toLowerCase().includes(orgQ));
      if (statusQ) list = list.filter((c) => c.status === statusQ);

      res.json({
        ok: true,
        total: list.length,
        candidates: list.slice(0, maxItems),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load candidates.';
      console.error('[API GET /v1/candidates]', msg);
      res.status(500).json({ ok: false, error: msg });
    }
  });

  /**
   * POST /api/v1/candidates/sync
   * Syncs candidate invites created in the Admin Dashboard to the shared Cloud DB store.
   */
  app.post('/api/v1/candidates/sync', async (req, res) => {
    try {
      const { candidates } = req.body as { candidates?: StoredCandidateInvite[] };
      if (!Array.isArray(candidates)) {
        res.status(400).json({ ok: false, error: 'candidates array is required.' });
        return;
      }
      const count = await upsertCandidatesInStore(candidates);
      res.json({ ok: true, count });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to sync candidates.';
      console.error('[API POST /v1/candidates/sync]', msg);
      res.status(500).json({ ok: false, error: msg });
    }
  });

  /**
   * DELETE /api/v1/candidates/:id
   */
  app.delete('/api/v1/candidates/:id', requireLmsApiKey, async (req, res) => {
    try {
      await deleteCandidateFromStore(String(req.params.id));
      res.json({ ok: true });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to delete candidate.';
      console.error('[API DELETE /v1/candidates/:id]', msg);
      res.status(500).json({ ok: false, error: msg });
    }
  });

  /**
   * POST /api/v1/candidates/verify
   * Public endpoint used by learners on the test Check-In screen to verify Email + 6-digit PIN.
   */
  app.post('/api/v1/candidates/verify', async (req, res) => {
    try {
      const { email, pin } = req.body as { email?: string; pin?: string };
      const cleanEmail = (email || '').trim().toLowerCase();
      const cleanPin = (pin || '').trim();
      if (!cleanEmail || !cleanPin) {
        res.status(400).json({ valid: false, error: 'Email and PIN are required.' });
        return;
      }

      const candidates = await listCandidatesFromStore();
      const match = candidates.find(
        (c) => c.email.trim().toLowerCase() === cleanEmail && c.pin.trim() === cleanPin
      );

      if (!match) {
        res.status(404).json({ valid: false, error: 'Invalid email or PIN.' });
        return;
      }

      res.json({
        valid: true,
        candidate: match,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'PIN verification failed.';
      console.error('[API POST /v1/candidates/verify]', msg);
      res.status(500).json({ valid: false, error: msg });
    }
  });

  /**
   * POST /api/v1/submissions/sync
   * Persists completed test submissions (4-skill scores, Radar, AI diagnostic report)
   * into the shared Cloud DB so any Admin and axcelaenglish/lms see them immediately.
   */
  app.post('/api/v1/submissions/sync', async (req, res) => {
    try {
      const { submission } = req.body as { submission?: StoredSubmission };
      if (!submission || !submission.id) {
        res.status(400).json({ ok: false, error: 'Valid submission payload is required.' });
        return;
      }
      await upsertSubmissionInStore(submission);
      res.json({ ok: true, id: submission.id });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to sync submission.';
      console.error('[API POST /v1/submissions/sync]', msg);
      res.status(500).json({ ok: false, error: msg });
    }
  });

  /**
   * GET /api/v1/submissions
   * Admin & LMS endpoint to fetch completed CEFR placement scores (filterable by email, organization, since, limit).
   */
  app.get('/api/v1/submissions', requireLmsApiKey, async (req, res) => {
    try {
      const emailQ = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
      const orgQ =
        typeof req.query.organization === 'string' ? req.query.organization.trim().toLowerCase() : '';
      const sinceQ = typeof req.query.since === 'string' ? Date.parse(req.query.since) : NaN;
      const maxItems = Math.min(200, Math.max(1, Number(req.query.limit) || 100));

      let list = await listSubmissionsFromStore();
      if (emailQ) list = list.filter((s) => (s.learnerEmail || '').toLowerCase().includes(emailQ));
      if (orgQ) list = list.filter((s) => (s.organization || '').toLowerCase().includes(orgQ));
      if (!Number.isNaN(sinceQ)) {
        list = list.filter((s) => Date.parse(s.createdAtIso || '') >= sinceQ);
      }

      res.json({
        ok: true,
        total: list.length,
        submissions: list.slice(0, maxItems),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load submissions.';
      console.error('[API GET /v1/submissions]', msg);
      res.status(500).json({ ok: false, error: msg });
    }
  });

  /**
   * GET /api/v1/submissions/:id
   * LMS endpoint to fetch full diagnostic report for a single placement test submission.
   */
  app.get('/api/v1/submissions/:id', requireLmsApiKey, async (req, res) => {
    try {
      const found = await getSubmissionByIdFromStore(String(req.params.id));
      if (!found) {
        res.status(404).json({ ok: false, error: 'Submission not found.' });
        return;
      }
      res.json({ ok: true, submission: found });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load submission.';
      console.error('[API GET /v1/submissions/:id]', msg);
      res.status(500).json({ ok: false, error: msg });
    }
  });

  /**
   * DELETE /api/v1/submissions/:id
   */
  app.delete('/api/v1/submissions/:id', requireLmsApiKey, async (req, res) => {
    try {
      await deleteSubmissionFromStore(String(req.params.id));
      res.json({ ok: true });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to delete submission.';
      console.error('[API DELETE /v1/submissions/:id]', msg);
      res.status(500).json({ ok: false, error: msg });
    }
  });

  /**
   * PATCH /api/v1/submissions/:id/webhook
   */
  app.patch('/api/v1/submissions/:id/webhook', requireLmsApiKey, async (req, res) => {
    try {
      const { webhookStatus, webhookMessage } = req.body as {
        webhookStatus?: string;
        webhookMessage?: string;
      };
      if (!webhookStatus) {
        res.status(400).json({ ok: false, error: 'webhookStatus is required.' });
        return;
      }
      const updated = await updateSubmissionWebhookInStore(
        String(req.params.id),
        webhookStatus,
        webhookMessage
      );
      res.json({ ok: updated });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update webhook status.';
      console.error('[API PATCH /v1/submissions/:id/webhook]', msg);
      res.status(500).json({ ok: false, error: msg });
    }
  });

  /**
   * GET /api/v1/settings & POST /api/v1/settings
   * Syncs global platform settings (default CC, webhook URL, public test URL, require PIN) across admins.
   */
  app.get('/api/v1/settings', requireLmsApiKey, async (_req, res) => {
    try {
      const settings = await getSettingsFromStore();
      res.json({ ok: true, settings });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to load settings.';
      res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/v1/settings', requireLmsApiKey, async (req, res) => {
    try {
      const { settings } = req.body as { settings?: StoredPlatformSettings };
      if (!settings || typeof settings !== 'object') {
        res.status(400).json({ ok: false, error: 'settings object is required.' });
        return;
      }
      await saveSettingsInStore(settings);
      res.json({ ok: true });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to save settings.';
      res.status(500).json({ ok: false, error: msg });
    }
  });

  // ==================== EMAIL INVITE SENDING (SINGLE + BULK WITH CC) ====================

  app.post('/api/invites/send-email', async (req, res) => {
    try {
      const { to, cc, subject, text, html } = req.body as {
        to?: string;
        cc?: string[];
        subject?: string;
        text?: string;
        html?: string;
      };
      if (!to || !subject || !text) {
        res.status(400).json({ sent: false, error: 'to, subject, and text are required.' });
        return;
      }
      const result = await sendEmailViaResend({ to, cc, subject, text, html });
      res.status(result.sent ? 200 : 200).json(result);
    } catch (error) {
      res.status(500).json({
        sent: false,
        configured: Boolean(process.env.RESEND_API_KEY),
        error: error instanceof Error ? error.message : 'Email sending failed.',
      });
    }
  });

  app.post('/api/invites/send-bulk', async (req, res) => {
    try {
      const { items } = req.body as {
        items?: Array<{
          id: string;
          to: string;
          cc?: string[];
          subject: string;
          text: string;
          html?: string;
        }>;
      };
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ ok: false, error: 'items array is required.' });
        return;
      }
      if (!process.env.RESEND_API_KEY?.trim()) {
        res.json({
          ok: false,
          configured: false,
          sentCount: 0,
          sentIds: [],
          error: 'RESEND_API_KEY is not configured.',
        });
        return;
      }

      const sentIds: string[] = [];
      const failed: Array<{ id: string; to: string; error: string }> = [];

      for (const item of items.slice(0, 100)) {
        const result = await sendEmailViaResend(item);
        if (result.sent) {
          sentIds.push(item.id);
        } else {
          failed.push({ id: item.id, to: item.to, error: result.error || 'Failed' });
        }
      }

      res.json({
        ok: true,
        configured: true,
        sentCount: sentIds.length,
        sentIds,
        failed,
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        configured: Boolean(process.env.RESEND_API_KEY),
        error: error instanceof Error ? error.message : 'Bulk email failed.',
      });
    }
  });

  return app;
}

async function startStandaloneServer() {
  const app = createApiApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Axcela English Placement Server listening on http://0.0.0.0:${PORT}`);
  });
}

// Only start standalone HTTP listener when not imported by Vercel Serverless Function
if (!process.env.VERCEL && process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  startStandaloneServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
