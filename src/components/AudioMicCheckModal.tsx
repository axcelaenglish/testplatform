import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Headphones, Mic, Play, Square, Volume2, X } from 'lucide-react';
import {
  classifyMicError,
  getPreferredMicDeviceId,
  openSafeAudioStream,
  pickSupportedRecorderMime,
  setPreferredMicDeviceId,
  useSpeechAudio,
} from '../hooks/useSpeechAudio';

export interface HardwareCheckStatus {
  speakerOk: boolean;
  micOk: boolean;
}

interface AudioMicCheckModalProps {
  open: boolean;
  demoMode?: boolean;
  initialStatus?: HardwareCheckStatus;
  onClose: (status: HardwareCheckStatus) => void;
}

function playSoftTestChime(): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) {
        resolve(false);
        return;
      }
      const ctx = new AudioCtxCtor();
      void ctx.resume().catch(() => {});
      const now = ctx.currentTime;

      const freqs = [523.25, 659.25]; // Clean C5 -> E5 chime
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);
        gain.gain.setValueAtTime(0.001, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.16 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.3);
      });

      window.setTimeout(() => {
        void ctx.close().catch(() => {});
        resolve(true);
      }, 520);
    } catch {
      resolve(false);
    }
  });
}

export function AudioMicCheckModal({
  open,
  demoMode = false,
  initialStatus,
  onClose,
}: AudioMicCheckModalProps) {
  const [speakerOk, setSpeakerOk] = useState(Boolean(initialStatus?.speakerOk));
  const [speakerIssue, setSpeakerIssue] = useState(false);

  const [micOk, setMicOk] = useState(Boolean(initialStatus?.micOk));
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>(() => getPreferredMicDeviceId());
  const [testingMic, setTestingMic] = useState(false);
  const [micCountdown, setMicCountdown] = useState(0);
  const [liveLevel, setLiveLevel] = useState(0);
  const [peakLevel, setPeakLevel] = useState(0);
  const [micErrorPopup, setMicErrorPopup] = useState<string | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [playingBack, setPlayingBack] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const stopTimerRef = useRef<number | null>(null);
  const playbackRef = useRef<HTMLAudioElement | null>(null);
  const peakRef = useRef(0);

  const sampleSpeech = useSpeechAudio(
    'Hello! Welcome to the Axcela English Placement Test. If you can hear this voice clearly, your speakers or headphones are ready.',
    {
      voice: 'Kore',
      style: 'Warm, clear international English exam narrator',
      rate: 0.98,
      maxPlays: 10,
      resetKey: open ? 'hw-check-open' : 'hw-check-closed',
      useBrowserOnly: demoMode,
    }
  );

  const cleanupMicTest = useCallback(() => {
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTestingMic(false);
    setMicCountdown(0);
    setLiveLevel(0);
  }, []);

  const loadMicDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setMicDevices(devices.filter((d) => d.kind === 'audioinput'));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadMicDevices();
    } else {
      sampleSpeech.stop();
      cleanupMicTest();
      if (playbackRef.current) {
        playbackRef.current.pause();
        playbackRef.current = null;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    return () => {
      cleanupMicTest();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [cleanupMicTest, recordedUrl]);

  if (!open) return null;

  const handlePlaySpeakerTest = async () => {
    setSpeakerIssue(false);
    await playSoftTestChime();
    sampleSpeech.play();
  };

  const handleSelectMic = (id: string) => {
    setSelectedMicId(id);
    setPreferredMicDeviceId(id);
    setMicErrorPopup(null);
  };

  const handleStartMicTest = async () => {
    setMicErrorPopup(null);
    sampleSpeech.stop();
    if (playbackRef.current) {
      playbackRef.current.pause();
      playbackRef.current = null;
      setPlayingBack(false);
    }
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }

    cleanupMicTest();
    peakRef.current = 0;
    setPeakLevel(0);

    try {
      const stream = await openSafeAudioStream(selectedMicId || undefined);
      streamRef.current = stream;
      void loadMicDevices();

      // Live VU level analyser
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxCtor) {
        const ctx = new AudioCtxCtor();
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        audioCtxRef.current = ctx;

        const dataArr = new Uint8Array(analyser.frequencyBinCount);
        meterTimerRef.current = window.setInterval(() => {
          analyser.getByteTimeDomainData(dataArr);
          let sumSq = 0;
          for (let i = 0; i < dataArr.length; i++) {
            const norm = (dataArr[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / dataArr.length);
          const pct = Math.min(100, Math.round(rms * 340));
          setLiveLevel(pct);
          if (pct > peakRef.current) {
            peakRef.current = pct;
            setPeakLevel(pct);
          }
        }, 70);
      }

      // Record 3-second test clip for self-playback
      const chunks: Blob[] = [];
      if (typeof MediaRecorder !== 'undefined') {
        const mime = pickSupportedRecorderMime();
        const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        mr.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        mr.onstop = () => {
          if (chunks.length > 0) {
            const blob = new Blob(chunks, { type: mr.mimeType || mime || 'audio/webm' });
            const url = URL.createObjectURL(blob);
            setRecordedUrl(url);
          }
          if (peakRef.current >= 4) {
            setMicOk(true);
            setMicErrorPopup(null);
          } else {
            setMicOk(false);
            setMicErrorPopup(
              'Micro đã mở nhưng KHÔNG thu được tín hiệu tiếng nói. Hãy kiểm tra: (1) Nút tắt tiếng (Mute) trên tai nghe/dây cáp, (2) Chọn đúng nguồn Micro ở ô phía trên (nếu dùng tai nghe Bluetooth), (3) Nói lớn hơn gần Micro rồi thử lại.'
            );
          }
        };
        mr.start(250);
        recorderRef.current = mr;
      }

      setTestingMic(true);
      setMicCountdown(3);
      const tick1 = window.setTimeout(() => setMicCountdown(2), 1000);
      const tick2 = window.setTimeout(() => setMicCountdown(1), 2000);
      stopTimerRef.current = window.setTimeout(() => {
        window.clearTimeout(tick1);
        window.clearTimeout(tick2);
        cleanupMicTest();
      }, 3200);
    } catch (err) {
      const classified = classifyMicError(err);
      setMicOk(false);
      setMicErrorPopup(classified.messageVi);
    }
  };

  const handlePlayBackClip = () => {
    if (!recordedUrl) return;
    if (playbackRef.current) {
      playbackRef.current.pause();
      playbackRef.current = null;
      setPlayingBack(false);
      return;
    }
    const audio = new Audio(recordedUrl);
    playbackRef.current = audio;
    setPlayingBack(true);
    audio.onended = () => {
      setPlayingBack(false);
      playbackRef.current = null;
    };
    audio.onerror = () => {
      setPlayingBack(false);
      playbackRef.current = null;
      setSpeakerIssue(true);
    };
    void audio.play().catch(() => {
      setPlayingBack(false);
      setSpeakerIssue(true);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Kiểm tra Loa và Micro"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#13294B]">Kiểm tra Loa &amp; Micro</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hỗ trợ loa ngoài, điện thoại, tai nghe Bluetooth và tai nghe có dây
            </p>
          </div>
          <button
            type="button"
            onClick={() => onClose({ speakerOk, micOk })}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Step 1: Speaker / Headphones */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Headphones className="w-4 h-4 text-[#13294B]" />
                <p className="text-sm font-semibold text-[#13294B]">1. Kiểm tra Loa / Tai nghe</p>
              </div>
              {speakerOk && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7C4B] bg-[#ECFDF5] px-2.5 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Đã OK</span>
                </span>
              )}
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Bấm nút dưới đây để nghe tiếng chuông và câu tiếng Anh mẫu, sau đó xác nhận.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handlePlaySpeakerTest()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{sampleSpeech.isPlaying ? 'Đang phát (bấm dừng)' : 'Phát âm thanh thử'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSpeakerOk(true);
                  setSpeakerIssue(false);
                }}
                className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                  speakerOk
                    ? 'bg-[#0E7C4B] text-white border-[#0E7C4B]'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                Tôi nghe rõ
              </button>

              <button
                type="button"
                onClick={() => {
                  setSpeakerOk(false);
                  setSpeakerIssue(true);
                }}
                className="px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors"
              >
                Không nghe thấy
              </button>
            </div>

            {(speakerIssue || sampleSpeech.error) && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 space-y-1.5">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Không nghe thấy âm thanh? Kiểm tra nhanh 4 điểm sau:</span>
                </p>
                <ul className="list-disc pl-5 space-y-1 text-red-800">
                  <li>
                    <strong>Điện thoại (iPhone/Android):</strong> Gạt tắt chế độ Im lặng (Silent) và
                    tăng âm lượng Media lên trên 60%.
                  </li>
                  <li>
                    <strong>Tai nghe Bluetooth:</strong> Kiểm tra đã kết nối đúng thiết bị và không
                    đang phát nhạc ở máy khác.
                  </li>
                  <li>
                    <strong>Tai nghe có dây / Loa ngoài:</strong> Cắm chặt giắc và chọn đúng loa đầu
                    ra trong phần Âm thanh của máy tính.
                  </li>
                  <li>
                    <strong>Trình duyệt:</strong> Đảm bảo tab trình duyệt không bị tắt tiếng (Mute
                    tab).
                  </li>
                </ul>
              </div>
            )}
          </div>

          {/* Step 2: Microphone */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mic className="w-4 h-4 text-[#13294B]" />
                <p className="text-sm font-semibold text-[#13294B]">2. Kiểm tra Micro thu âm</p>
              </div>
              {micOk && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7C4B] bg-[#ECFDF5] px-2.5 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Thu âm OK</span>
                </span>
              )}
            </div>

            {micDevices.length > 1 && (
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Chọn nguồn Micro (Bluetooth / Tai nghe / Máy tính):
                </label>
                <select
                  value={selectedMicId}
                  onChange={(e) => handleSelectMic(e.target.value)}
                  className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#13294B]"
                >
                  <option value="">Mặc định của thiết bị (Khuyên dùng)</option>
                  {micDevices.map((d, idx) => (
                    <option key={d.deviceId || idx} value={d.deviceId}>
                      {d.label || `Microphone ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <p className="text-xs text-slate-600 leading-relaxed">
              Bấm <strong>Thu thử 3 giây</strong> rồi nói to:{' '}
              <em>&ldquo;Hello, testing my microphone&rdquo;</em>. Thanh sóng màu xanh phải nhảy khi
              bạn nói.
            </p>

            {/* Live VU Meter */}
            <div className="space-y-1">
              <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 rounded-full ${
                    liveLevel > 8 ? 'bg-[#0E7C4B]' : 'bg-slate-400'
                  }`}
                  style={{ width: `${Math.max(testingMic ? 4 : 0, liveLevel)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {testingMic
                    ? `Đang thu thử... còn ${micCountdown}s (hãy nói vào micro)`
                    : peakLevel >= 4
                    ? `Đã nhận tín hiệu giọng nói rõ (cường độ ${peakLevel}%)`
                    : 'Chưa thu thử'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {testingMic ? (
                <button
                  type="button"
                  onClick={cleanupMicTest}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Dừng thu thử</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleStartMicTest()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0E7C4B] rounded-lg hover:bg-[#0A663D] transition-colors"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>{recordedUrl ? 'Thu thử lại (3 giây)' : 'Thu thử Micro (3 giây)'}</span>
                </button>
              )}

              {recordedUrl && !testingMic && (
                <button
                  type="button"
                  onClick={handlePlayBackClip}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#13294B] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{playingBack ? 'Đang phát lại...' : 'Nghe lại giọng mình'}</span>
                </button>
              )}
            </div>

            {micErrorPopup && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 space-y-1.5">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Cảnh báo lỗi Micro</span>
                </p>
                <p className="text-red-800 leading-relaxed">{micErrorPopup}</p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            {speakerOk && micOk
              ? 'Loa và Micro đều sẵn sàng để làm bài!'
              : 'Nên kiểm tra cả Loa & Micro trước khi bắt đầu.'}
          </p>
          <button
            type="button"
            onClick={() => onClose({ speakerOk, micOk })}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#13294B] rounded-lg hover:bg-[#0C1C36] transition-colors shrink-0"
          >
            Hoàn tất
          </button>
        </div>
      </div>
    </div>
  );
}
