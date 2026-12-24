import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_ID = 'gemini-helium';
const TTS_MODEL_ID = 'gemini-3.8-flash-lite-tts';
const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

// Dedicated module-scope clients (audioAi uses v1beta as required by Gemini 3.8 TTS)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Simple bounded in-memory LRU cache for synthesized WAV clips so replays are instant
const ttsCache = new Map<string, Buffer>();
const TTS_CACHE_LIMIT = 80;

function requireGeminiKey(): void {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your key in the Settings > Secrets panel.'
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

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY) });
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
    console.log(`CEFR Adaptive Placement Server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
