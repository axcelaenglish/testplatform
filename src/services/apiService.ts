import {
  CEFRBand,
  CEFR_BAND_ORDER,
  Part1Result,
  SpeakingAudioSample,
  SpeakingEvaluationResult,
  SpeakingResponseRecord,
} from '../types';

export interface FollowUpRequest {
  anchorBand: CEFRBand;
  turnNumber: 1 | 2;
  selectedPhotoTitles: string[];
  part3Transcript: string;
  part4Turn1Prompt?: string;
  part4Turn1Transcript?: string;
  demoMode?: boolean;
}

export interface FollowUpResponse {
  question: string;
  diagnosticLevel: string;
  assessorFocus: string;
}

export async function generateSpeakingFollowUp(
  payload: FollowUpRequest
): Promise<FollowUpResponse> {
  if (payload.demoMode) {
    const chosen = payload.selectedPhotoTitles.join(' and ') || 'these workplace policies';
    if (payload.turnNumber === 1) {
      return {
        question: `You highlighted ${chosen}. Do you think one wellbeing policy like this can work equally well for every type of job, or are there clear exceptions?`,
        diagnosticLevel: 'B1 → B2',
        assessorFocus: 'Generalisation and exception; comparison; workplace examples.',
      };
    }
    return {
      question:
        'Some managers argue that focusing too much on wellbeing programmes can reduce urgency around business targets. How would you respond to that concern?',
      diagnosticLevel: 'B2 → B2+',
      assessorFocus: 'Counter-argument handling; hedging; balanced workplace reasoning.',
    };
  }

  const response = await fetch('/api/speaking/followup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Follow-up generation failed (HTTP ${response.status}).`);
  }
  return data as FollowUpResponse;
}

function buildDemoEvaluation(
  learnerName: string,
  part1Result: Part1Result,
  speakingResponses: SpeakingResponseRecord[]
): SpeakingEvaluationResult {
  const totalWords = speakingResponses
    .map((r) => r.transcript.trim().split(/\s+/).filter(Boolean).length)
    .reduce((a, b) => a + b, 0);

  const part1Idx = CEFR_BAND_ORDER.indexOf(part1Result.part1Band);
  let speakingIdx = part1Idx;
  if (totalWords < 25) speakingIdx = Math.min(part1Idx, 1);
  else if (totalWords < 65) speakingIdx = Math.max(1, part1Idx - 1);
  else if (totalWords > 160) speakingIdx = Math.min(CEFR_BAND_ORDER.length - 1, part1Idx + 1);

  const speakingBand = CEFR_BAND_ORDER[speakingIdx];
  const baseScore = Math.max(1, Math.min(10, speakingIdx + 1));

  const missedSummary =
    part1Result.missedLearningPoints.length > 0
      ? part1Result.missedLearningPoints
          .slice(0, 5)
          .map((m) => `• [${m.tier} - ${m.skill}] ${m.learningPoint}`)
          .join('\n')
      : 'Học viên trả lời chính xác toàn bộ các mục tiêu ngữ pháp và đọc/nghe ở các bậc đã thi.';

  const firstSample =
    speakingResponses.find((r) => r.transcript.trim().length > 15)?.transcript.trim() ||
    'I think flexible working time is good for workers because they are not tired.';

  return {
    speakingBand,
    rubric: {
      fluencyCoherence: baseScore,
      lexicalResource: Math.max(1, baseScore - (totalWords < 80 ? 1 : 0)),
      grammaticalRangeAccuracy: baseScore,
      taskAchievementPronunciation: Math.min(10, baseScore + (totalWords > 120 ? 1 : 0)),
    },
    rubricNotesVi: {
      fluencyCoherence: `Độ trôi chảy ở mức ${speakingBand} (${totalWords} từ ghi nhận qua 4 phần). Ý tưởng có liên kết cơ bản nhưng cần mở rộng thêm câu nối lập luận.`,
      lexicalResource: `Vốn từ đáp ứng ngữ cảnh công sở quen thuộc; cần bổ sung collocations học thuật/doanh nghiệp chính xác hơn để chạm bậc kế tiếp.`,
      grammaticalRangeAccuracy: `Kiểm soát được cấu trúc câu đơn và câu ghép phổ biến; cần tăng độ chính xác với mệnh đề điều kiện và bị động.`,
      taskAchievementPronunciation: `Hoàn thành các yêu cầu trọng tâm từ Interview, Voicemail đến so sánh ảnh Part 3 và phản biện Part 4.`,
    },
    itemEvaluations: speakingResponses.map((r) => {
      const words = r.transcript.trim().split(/\s+/).filter(Boolean).length;
      const itemScore = words === 0 ? 1 : Math.max(1, Math.min(10, baseScore + (words > 35 ? 1 : 0)));
      return {
        taskId: r.taskId,
        verbatimTranscript: r.transcript.trim() || '(No speech detected)',
        estimatedBand: words === 0 ? 'Pre-A1' : speakingBand,
        score: itemScore,
        pronunciationFluencyNoteVi:
          words === 0
            ? 'Không ghi nhận nội dung nói rõ ràng ở câu này.'
            : `Tốc độ nói và nhịp ngắt nghỉ phù hợp mức ${speakingBand} (${r.durationSeconds}s, ${words} từ); cần chú ý trọng âm từ khóa và nối âm tự nhiên hơn.`,
        feedbackVi:
          words === 0
            ? 'Cần hoàn thành câu trả lời bằng giọng nói để AI có đủ dữ liệu chấm điểm.'
            : `Trả lời đúng trọng tâm "${r.partLabel}". Nên bổ sung thêm ví dụ thực tế và từ nối lập luận để nâng độ mạch lạc lên bậc kế tiếp.`,
      };
    }),
    diagnosticReport: {
      overallSummaryVi: `[Chế độ Demo] Học viên ${learnerName} hoàn thành bài thi thích ứng Part 1 tại mức ${part1Result.part1Band} (${part1Result.stopReason}) và thể hiện kỹ năng Nói tích hợp ở mức ${speakingBand}. Kết quả cho thấy nền tảng giao tiếp thực tế tương đối rõ ràng, nhưng bắt đầu gặp trần năng lực khi xử lý lập luận đa chiều và cấu trúc phức.`,
      recommendedCourseTrack: `${speakingBand} Adult Workplace Track — Chuẩn hóa nền tảng & nâng bậc kế tiếp`,
      recommendedPlacementVi: `Đề xuất xếp lớp đầu vào ở lộ trình ${part1Result.part1Band} / ${speakingBand} (Nghe ${part1Result.listeningBand}, Đọc ${part1Result.readingBand}, Use of English ${part1Result.useOfEnglishBand}, Nói ${speakingBand}). Ưu tiên lấp các lỗ hổng Learning Points tại bậc trần và luyện phản xạ nói theo tình huống công sở.`,
      listeningAnalysisVi: `Kỹ năng Nghe đạt ước lượng ${part1Result.listeningBand}. Học viên nắm bắt được thông tin chính trong hội thoại công sở, nhưng cần luyện thêm kỹ năng lọc thông tin gây nhiễu (distractors) và tốc độ nói tự nhiên.`,
      readingAnalysisVi: `Kỹ năng Đọc hiểu đạt mức ${part1Result.readingBand}. Đọc hiểu tốt email và thông báo công việc rõ ràng; cần phát triển kỹ năng suy luận thái độ tác giả ở bậc cao hơn.`,
      useOfEnglishAnalysisVi: `Use of English đạt mức ${part1Result.useOfEnglishBand}. Cần củng cố độ chính xác về liên từ nhượng bộ, collocations công sở và kiểm soát thì trong ngữ cảnh thực tế.`,
      speakingAnalysisVi: `Kỹ năng Nói (4 phần chuẩn Oxford Integrated) đạt mức ${speakingBand}. Học viên phản xạ tương đối tốt với phần Interview và Voice Message, có nỗ lực so sánh 2 bức ảnh ở Part 3 nhưng cần phát triển lập luận có điều kiện (hedging) ở Part 4.`,
      learningPointsGapVi: `Các điểm gãy năng lực ghi nhận tại bậc trần (${part1Result.ceilingTierAttempted ?? part1Result.part1Band}):\n${missedSummary}`,
      speakingUpgrades: [
        {
          original: firstSample.slice(0, 140),
          upgraded:
            'Offering flexible starting hours can significantly reduce commute fatigue, provided that teams still maintain overlapping core collaboration hours.',
          targetBand: 'B2+ / C1',
          reasonVi:
            'Sử dụng cụm từ chuyên nghiệp ("commute fatigue", "overlapping core collaboration hours") và mệnh đề điều kiện có giới hạn ("provided that") để nâng độ sắc bén lập luận.',
        },
        {
          original: 'I agree because wellbeing is very important for the company.',
          upgraded:
            'While wellbeing initiatives undeniably boost retention, leadership still needs clear metrics to verify whether they translate into sustained team performance.',
          targetBand: 'B2 / C1',
          reasonVi:
            'Thay vì đồng ý một chiều, dùng cấu trúc nhượng bộ "While..." giúp câu trả lời cân bằng và đạt tiêu chí phản biện B2+/C1.',
        },
      ],
      nextStudyFocusVi:
        'Ưu tiên 3 trọng tâm trong 6–8 tuần tới: (1) Luyện nghe hội thoại đa giọng có thông tin bẫy ở tốc độ 1.05x, (2) Hệ thống hóa từ nối nhượng bộ & collocations công sở theo các Learning Points bị sai, (3) Thực hành cấu trúc PREP (Point–Reason–Example–Point) kèm cụm từ hedging khi phản biện.',
    },
    evaluatedBy: 'demo',
    usedAudioGrading: false,
  };
}

export async function evaluateSpeakingAssessment(params: {
  learnerName: string;
  part1Result: Part1Result;
  speakingResponses: SpeakingResponseRecord[];
  audioSamples?: SpeakingAudioSample[];
  demoMode?: boolean;
}): Promise<SpeakingEvaluationResult> {
  if (params.demoMode) {
    return buildDemoEvaluation(params.learnerName, params.part1Result, params.speakingResponses);
  }

  const response = await fetch('/api/speaking/evaluate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      learnerName: params.learnerName,
      part1Result: params.part1Result,
      speakingResponses: params.speakingResponses,
      audioSamples: params.audioSamples || [],
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `AI Speaking evaluation failed (HTTP ${response.status}).`);
  }
  return data as SpeakingEvaluationResult;
}

export async function dispatchWebhook(
  webhookUrl: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status?: number; responsePreview?: string; error?: string }> {
  const response = await fetch('/api/webhook/dispatch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ webhookUrl, payload }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return {
      ok: false,
      status: data.status ?? response.status,
      error: data.error || `Webhook error (HTTP ${response.status})`,
    };
  }
  return data;
}
