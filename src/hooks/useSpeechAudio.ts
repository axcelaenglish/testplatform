import { useCallback, useEffect, useRef, useState } from 'react';
import { GeminiVoiceName } from '../types';

export interface SpeechAudioState {
  isPlaying: boolean;
  isLoading: boolean;
  playsUsed: number;
  maxPlays: number;
  progress: number; // 0-100
  supported: boolean;
  audioSource: 'gemini_tts' | 'browser_fallback';
  error: string | null;
  play: () => void;
  stop: () => void;
}

// Client-side session cache so replay #2 or revisiting in Admin plays instantaneously
const clientWavUrlCache = new Map<string, string>();

export interface SpeechAudioOptions {
  voice?: GeminiVoiceName;
  style?: string;
  rate?: number;
  maxPlays?: number;
  resetKey?: string;
  useBrowserOnly?: boolean;
}

/**
 * Natural Gemini 3.8 Flash Lite TTS Audio Player with client-side blob caching,
 * accurate HTMLAudioElement progress tracking, Cambridge max-plays enforcement,
 * and automatic browser Web Speech fallback only when offline/demo.
 */
export function useSpeechAudio(
  script: string | undefined,
  options: SpeechAudioOptions = {}
): SpeechAudioState {
  const {
    voice = 'Kore',
    style,
    rate = 1.0,
    maxPlays = 2,
    resetKey,
    useBrowserOnly = false,
  } = options;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [playsUsed, setPlaysUsed] = useState(0);
  const [progress, setProgress] = useState(0);
  const [audioSource, setAudioSource] = useState<'gemini_tts' | 'browser_fallback'>('gemini_tts');
  const [error, setError] = useState<string | null>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
      audioElRef.current = null;
    }
    clearFallbackTimer();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsLoading(false);
    setIsPlaying(false);
    setProgress(0);
  }, [clearFallbackTimer]);

  useEffect(() => {
    stop();
    setPlaysUsed(0);
    setError(null);
  }, [resetKey, script, stop]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const playBrowserFallback = useCallback(
    (text: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setError('Audio playback is unavailable in this browser.');
        return;
      }
      setAudioSource('browser_fallback');
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = rate;
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => /en-(GB|US)/i.test(v.lang) && /natural|google|samantha|daniel/i.test(v.name)) ||
        voices.find((v) => v.lang.startsWith('en'));
      if (preferred) utterance.voice = preferred;

      const wordCount = text.trim().split(/\s+/).length;
      const estimatedMs = Math.max(2500, (wordCount / (2.45 * rate)) * 1000);
      const startedAt = Date.now();

      utterance.onstart = () => {
        setIsPlaying(true);
        setPlaysUsed((prev) => prev + 1);
        setProgress(5);
        clearFallbackTimer();
        fallbackTimerRef.current = window.setInterval(() => {
          const pct = Math.min(96, Math.round(((Date.now() - startedAt) / estimatedMs) * 100));
          setProgress(pct);
        }, 120);
      };
      utterance.onend = () => {
        clearFallbackTimer();
        setIsPlaying(false);
        setProgress(100);
      };
      utterance.onerror = () => {
        clearFallbackTimer();
        setIsPlaying(false);
        setProgress(0);
      };
      window.speechSynthesis.speak(utterance);
    },
    [clearFallbackTimer, rate]
  );

  const playWavUrl = useCallback(
    (objectUrl: string) => {
      const el = new Audio(objectUrl);
      el.playbackRate = Math.max(0.85, Math.min(1.12, rate));
      audioElRef.current = el;
      setAudioSource('gemini_tts');

      el.onplay = () => {
        setIsLoading(false);
        setIsPlaying(true);
        setPlaysUsed((prev) => prev + 1);
      };
      el.ontimeupdate = () => {
        if (el.duration && Number.isFinite(el.duration)) {
          setProgress(Math.min(100, Math.round((el.currentTime / el.duration) * 100)));
        }
      };
      el.onended = () => {
        setIsPlaying(false);
        setProgress(100);
        audioElRef.current = null;
      };
      el.onerror = () => {
        setIsPlaying(false);
        setIsLoading(false);
        audioElRef.current = null;
        if (script) playBrowserFallback(script);
      };

      void el.play().catch(() => {
        setIsPlaying(false);
        setIsLoading(false);
        if (script) playBrowserFallback(script);
      });
    },
    [playBrowserFallback, rate, script]
  );

  const play = useCallback(() => {
    if (!script) return;
    if (isPlaying || isLoading) {
      stop();
      return;
    }
    if (playsUsed >= maxPlays) return;
    setError(null);

    if (useBrowserOnly) {
      playBrowserFallback(script);
      return;
    }

    const cacheKey = `${voice}|${style || ''}|${script}`;
    const existingUrl = clientWavUrlCache.get(cacheKey);
    if (existingUrl) {
      playWavUrl(existingUrl);
      return;
    }

    setIsLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;

    fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: script, voice, style }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`TTS HTTP ${res.status}`);
        }
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        clientWavUrlCache.set(cacheKey, objectUrl);
        playWavUrl(objectUrl);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setIsLoading(false);
        // Seamless fallback to browser speech if server TTS is unreachable
        playBrowserFallback(script);
      });
  }, [
    isLoading,
    isPlaying,
    maxPlays,
    playBrowserFallback,
    playWavUrl,
    playsUsed,
    script,
    stop,
    style,
    useBrowserOnly,
    voice,
  ]);

  return {
    isPlaying,
    isLoading,
    playsUsed,
    maxPlays,
    progress,
    supported: true,
    audioSource,
    error,
    play,
    stop,
  };
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult:
    | ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface RecordedAudioClip {
  base64: string;
  mimeType: string;
}

export interface VoiceRecorderState {
  isRecording: boolean;
  transcript: string;
  setTranscript: (value: string) => void;
  elapsedSeconds: number;
  recognitionSupported: boolean;
  micError: string | null;
  audioBase64: string | null;
  audioMimeType: string | null;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<RecordedAudioClip | null>;
  resetRecorder: () => void;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Captures compact MediaRecorder audio (base64 for real Gemini multimodal pronunciation grading)
 * alongside live Web Speech Recognition transcription, awaiting encoding cleanly on stop.
 */
export function useVoiceRecorder(maxSeconds: number, onAutoStop?: () => void): VoiceRecorderState {
  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? ((window as unknown as Record<string, unknown>).SpeechRecognition ||
          (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as
          | (new () => SpeechRecognitionInstance)
          | undefined
      : undefined;

  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMimeType, setAudioMimeType] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const finalTranscriptRef = useRef<string>('');
  const latestAudioRef = useRef<RecordedAudioClip | null>(null);
  const pendingStopPromiseRef = useRef<Promise<RecordedAudioClip | null> | null>(null);
  const resolveStopRef = useRef<((clip: RecordedAudioClip | null) => void) | null>(null);
  const onAutoStopRef = useRef(onAutoStop);
  onAutoStopRef.current = onAutoStop;

  const stopStreamsOnly = useCallback((): Promise<RecordedAudioClip | null> => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    const mr = mediaRecorderRef.current;
    mediaRecorderRef.current = null;

    let stopPromise: Promise<RecordedAudioClip | null> = Promise.resolve(latestAudioRef.current);
    if (mr && mr.state !== 'inactive') {
      stopPromise = new Promise<RecordedAudioClip | null>((resolve) => {
        const timeoutId = window.setTimeout(() => {
          resolveStopRef.current = null;
          resolve(latestAudioRef.current);
        }, 700);
        resolveStopRef.current = (clip) => {
          window.clearTimeout(timeoutId);
          resolveStopRef.current = null;
          resolve(clip);
        };
        try {
          mr.stop();
        } catch {
          window.clearTimeout(timeoutId);
          resolveStopRef.current = null;
          resolve(latestAudioRef.current);
        }
      });
      pendingStopPromiseRef.current = stopPromise;
    } else if (pendingStopPromiseRef.current) {
      stopPromise = pendingStopPromiseRef.current;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    return stopPromise;
  }, []);

  const stopRecording = useCallback(async (): Promise<RecordedAudioClip | null> => {
    setIsRecording(false);
    const clip = await stopStreamsOnly();
    return clip ?? latestAudioRef.current;
  }, [stopStreamsOnly]);

  const resetRecorder = useCallback(() => {
    void stopStreamsOnly();
    setIsRecording(false);
    setTranscript('');
    finalTranscriptRef.current = '';
    setElapsedSeconds(0);
    setMicError(null);
    setAudioBase64(null);
    setAudioMimeType(null);
    latestAudioRef.current = null;
    pendingStopPromiseRef.current = null;
    audioChunksRef.current = [];
  }, [stopStreamsOnly]);

  useEffect(() => {
    return () => {
      void stopStreamsOnly();
    };
  }, [stopStreamsOnly]);

  const startRecording = useCallback(async () => {
    setMicError(null);
    void stopStreamsOnly();
    audioChunksRef.current = [];
    latestAudioRef.current = null;
    pendingStopPromiseRef.current = null;
    finalTranscriptRef.current = transcript.trim() ? `${transcript.trim()} ` : '';

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        if (typeof MediaRecorder !== 'undefined') {
          const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus'
            : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';

          const recorder = preferredMime
            ? new MediaRecorder(stream, {
                mimeType: preferredMime,
                audioBitsPerSecond: 16000,
              })
            : new MediaRecorder(stream);

          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              audioChunksRef.current.push(ev.data);
            }
          };

          recorder.onstop = () => {
            const chunks = audioChunksRef.current;
            if (chunks.length > 0) {
              const mime = recorder.mimeType || 'audio/webm';
              const blob = new Blob(chunks, { type: mime });
              if (blob.size <= 500_000) {
                void blobToBase64(blob)
                  .then((b64) => {
                    const clip = { base64: b64, mimeType: mime };
                    latestAudioRef.current = clip;
                    setAudioBase64(b64);
                    setAudioMimeType(mime);
                    resolveStopRef.current?.(clip);
                  })
                  .catch(() => {
                    resolveStopRef.current?.(null);
                  });
                return;
              }
            }
            resolveStopRef.current?.(null);
          };

          recorder.start(500);
          mediaRecorderRef.current = recorder;
        }
      }
    } catch {
      setMicError(
        'Microphone access was blocked or unavailable. You can still type your spoken response below.'
      );
      return;
    }

    if (SpeechRecognitionCtor) {
      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onresult = (event) => {
          let finalChunk = '';
          let interimChunk = '';
          for (let i = 0; i < event.results.length; i++) {
            const result = event.results[i];
            if (result.isFinal) {
              finalChunk += `${result[0].transcript.trim()} `;
            } else {
              interimChunk += result[0].transcript;
            }
          }
          const combined = `${finalTranscriptRef.current}${finalChunk}${interimChunk}`.trim();
          setTranscript(combined);
        };

        recognition.onerror = (ev) => {
          if (ev.error === 'not-allowed') {
            setMicError('Microphone permission denied. Please allow mic access or type below.');
          }
        };

        recognition.start();
        recognitionRef.current = recognition;
      } catch {
        setMicError(
          'Live browser transcription is unavailable. Your voice is still being recorded for AI evaluation.'
        );
      }
    } else {
      setMicError(
        'Your voice is being recorded directly for AI evaluation. You may also type key points below.'
      );
    }

    setIsRecording(true);
    setElapsedSeconds(0);
    const startTs = Date.now();
    timerRef.current = window.setInterval(() => {
      const secs = Math.floor((Date.now() - startTs) / 1000);
      setElapsedSeconds(secs);
      if (secs >= maxSeconds) {
        void stopRecording();
        onAutoStopRef.current?.();
      }
    }, 250);
  }, [SpeechRecognitionCtor, maxSeconds, stopRecording, stopStreamsOnly, transcript]);

  return {
    isRecording,
    transcript,
    setTranscript,
    elapsedSeconds,
    recognitionSupported: Boolean(SpeechRecognitionCtor),
    micError,
    audioBase64,
    audioMimeType,
    startRecording,
    stopRecording,
    resetRecorder,
  };
}
