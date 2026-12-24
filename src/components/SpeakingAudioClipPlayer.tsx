import { useEffect, useState } from 'react';
import { Download, Loader2, MicOff, Volume2 } from 'lucide-react';
import { base64AudioToBlobUrl } from '../services/audioStore';
import { SpeakingAudioSample } from '../types';

interface SpeakingAudioClipPlayerProps {
  clip?: SpeakingAudioSample;
  loading?: boolean;
  filePrefix?: string;
}

export function SpeakingAudioClipPlayer({
  clip,
  loading = false,
  filePrefix = 'speaking',
}: SpeakingAudioClipPlayerProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!clip?.base64) {
      setBlobUrl(null);
      return;
    }
    const url = base64AudioToBlobUrl(clip.base64, clip.mimeType || 'audio/webm');
    setBlobUrl(url);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [clip?.base64, clip?.mimeType]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500 no-print">
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        <span>Đang tải bản ghi âm giọng nói...</span>
      </div>
    );
  }

  if (!clip || !blobUrl) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500 no-print">
        <MicOff className="w-3.5 h-3.5 shrink-0 text-slate-400" />
        <span>Không có file ghi âm (học viên nhập văn bản hoặc chưa bật micro).</span>
      </div>
    );
  }

  const ext = clip.mimeType.includes('mp4')
    ? 'm4a'
    : clip.mimeType.includes('ogg')
    ? 'ogg'
    : 'webm';
  const safeName = `${filePrefix}_${clip.taskId}.${ext}`.replace(/[^a-zA-Z0-9._-]/g, '_');

  return (
    <div className="flex flex-wrap items-center gap-3 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg no-print">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#13294B] shrink-0">
        <Volume2 className="w-3.5 h-3.5" />
        <span>Audio học viên</span>
      </div>
      <audio
        controls
        preload="metadata"
        src={blobUrl}
        className="h-8 flex-1 min-w-[200px]"
      />
      <a
        href={blobUrl}
        download={safeName}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Tải audio</span>
      </a>
    </div>
  );
}
