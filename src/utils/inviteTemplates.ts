import { CandidateInvite } from '../types';

export function generateRandomPin(length = 6): string {
  const digits: string[] = [];
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(length);
    crypto.getRandomValues(arr);
    for (let i = 0; i < length; i++) {
      digits.push(String(arr[i] % 10));
    }
    return digits.join('');
  }
  for (let i = 0; i < length; i++) {
    digits.push(String(Math.floor(Math.random() * 10)));
  }
  return digits.join('');
}

export function buildCandidateTestLink(invite: CandidateInvite, baseUrl?: string): string {
  const origin =
    (baseUrl && baseUrl.trim().replace(/\/+$/, '')) ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://axcela-test.vercel.app');
  return `${origin}/?email=${encodeURIComponent(invite.email.trim())}`;
}

export function buildShortChatMessage(invite: CandidateInvite, baseUrl?: string): string {
  const link = buildCandidateTestLink(invite, baseUrl);
  const greeting = invite.fullName.trim() ? `Chào ${invite.fullName.trim()},` : 'Chào anh/chị,';
  const isComp = invite.testMode === 'comprehensive';
  const durationLabel = isComp
    ? 'Bản Toàn Diện · 50–60 phút · có trạm nghỉ & lưu tiến độ trong ngày'
    : 'CEFR · 25–35 phút';
  const formLine =
    !isComp && invite.examForm && invite.examForm !== 'AUTO'
      ? `\n• Bộ đề chỉ định: ${invite.examForm}`
      : '';

  return `${greeting}
Axcela gửi thông tin làm bài Axcela English Placement Test (${durationLabel}):

🔗 Link bài test: ${link}
📧 Email đăng nhập: ${invite.email.trim()}
🔑 Mã PIN: ${invite.pin}${formLine}

Lưu ý trước khi làm bài:
1. Dùng máy tính/laptop (Chrome hoặc Edge) ở nơi yên tĩnh.
2. Kiểm tra loa & micro (có phần Nghe và Nói với AI).
3. ${
    isComp
      ? 'Bài gồm 4 chặng, có trạm dừng nghỉ 1–2 phút và cho phép lưu để làm tiếp trong ngày.'
      : 'Làm liền mạch, không chuyển tab hoặc copy/paste trong lúc thi.'
  }

Chúc anh/chị làm bài thật tốt! — Axcela Vietnam`;
}

export function buildEmailInvite(
  invite: CandidateInvite,
  baseUrl?: string
): { subject: string; text: string; html: string } {
  const link = buildCandidateTestLink(invite, baseUrl);
  const displayName = invite.fullName.trim() || 'Anh/Chị';
  const orgSuffix = invite.organization.trim() ? ` (${invite.organization.trim()})` : '';
  const isComp = invite.testMode === 'comprehensive';
  const subject = `[Axcela] Mời làm bài Kiểm tra đầu vào Tiếng Anh (${
    isComp ? 'CEPT Toàn Diện' : 'CEPT'
  }) – ${displayName}`;
  const formNote =
    !isComp && invite.examForm && invite.examForm !== 'AUTO'
      ? `Bộ đề chỉ định: ${invite.examForm}\n`
      : '';
  const durationText = isComp
    ? '50–60 phút (Bản Toàn Diện 4 chặng: Use of Language → Reading → Listening → AI Speaking; có trạm dừng nghỉ và lưu tiến độ làm tiếp trong ngày)'
    : '25–35 phút (Phần 1: Nghe – Đọc – Ngữ pháp thích ứng; Phần 2: Nói tích hợp với AI)';

  const text = `Chào ${displayName}${orgSuffix},

Axcela trân trọng gửi thông tin truy cập bài Kiểm tra trình độ Tiếng Anh đầu vào — Axcela English Placement Test (CEPT, chuẩn CEFR Pre-A1 đến C1):

• Link làm bài: ${link}
• Email đăng nhập: ${invite.email.trim()}
• Mã PIN truy cập: ${invite.pin}
${formNote}• Thời lượng dự kiến: ${durationText}

Một vài lưu ý nhỏ để bài test diễn ra suôn sẻ:
- Sử dụng máy tính/laptop với trình duyệt Chrome hoặc Microsoft Edge.
- Chuẩn bị tai nghe/loa và micro hoạt động tốt ở không gian yên tĩnh.
- Hạn chế chuyển tab trình duyệt trong quá trình làm bài.

Nếu cần hỗ trợ kỹ thuật, anh/chị vui lòng phản hồi lại email này.
Chúc anh/chị hoàn thành bài test thật tốt!

Trân trọng,
Axcela Vietnam — Confidence for Life`;

  const html = `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; color: #0F172A; line-height: 1.6;">
  <div style="border-bottom: 3px solid #0E7C4B; padding-bottom: 14px; margin-bottom: 20px;">
    <h2 style="margin: 0; color: #13294B; font-size: 20px;">Axcela English Placement Test (${
      isComp ? 'CEPT Toàn Diện' : 'CEPT'
    })</h2>
    <p style="margin: 4px 0 0; color: #0E7C4B; font-size: 13px; font-weight: 600;">Confidence for Life · CEFR Adaptive Assessment</p>
  </div>
  <p>Chào <strong>${escapeHtml(displayName)}</strong>${escapeHtml(orgSuffix)},</p>
  <p>Axcela trân trọng gửi thông tin truy cập bài Kiểm tra trình độ Tiếng Anh đầu vào (chuẩn CEFR Pre-A1 đến C1):</p>
  <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 16px 20px; margin: 18px 0;">
    <p style="margin: 0 0 8px;"><strong>Link làm bài:</strong> <a href="${escapeHtml(link)}" style="color: #0E7C4B; font-weight: 600;">${escapeHtml(link)}</a></p>
    <p style="margin: 0 0 8px;"><strong>Email đăng nhập:</strong> ${escapeHtml(invite.email.trim())}</p>
    <p style="margin: 0 0 4px;"><strong>Mã PIN truy cập:</strong> <span style="font-family: monospace; font-size: 18px; font-weight: 700; color: #13294B; letter-spacing: 2px; background: #E6F5EE; padding: 2px 8px; border-radius: 6px;">${escapeHtml(invite.pin)}</span></p>
    <p style="margin: 8px 0 0; font-size: 13px; color: #475569;"><strong>Chế độ bài thi:</strong> ${
      isComp
        ? 'Bản Toàn Diện (50–60 phút · 4 chặng có trạm nghỉ &amp; Khóa 3 lớp)'
        : 'Bản Chuẩn Nhanh (25–35 phút)'
    }</p>
    ${
      !isComp && invite.examForm && invite.examForm !== 'AUTO'
        ? `<p style="margin: 6px 0 0; font-size: 13px; color: #475569;"><strong>Bộ đề chỉ định:</strong> ${escapeHtml(invite.examForm)}</p>`
        : ''
    }
  </div>
  <p style="margin-bottom: 6px;"><strong>Lưu ý ngắn trước khi làm bài:</strong></p>
  <ul style="margin: 0 0 18px; padding-left: 20px; color: #334155; font-size: 14px;">
    <li>Sử dụng máy tính/laptop với trình duyệt <strong>Chrome</strong> hoặc <strong>Edge</strong>.</li>
    <li>Bật loa &amp; micro tại không gian yên tĩnh (bài thi gồm phần Nghe và Nói với AI).</li>
    <li>${
      isComp
        ? 'Có trạm dừng nghỉ 1–2 phút giữa 4 chặng và hỗ trợ lưu tiến độ làm tiếp trong ngày.'
        : 'Làm bài liền mạch, không chuyển tab trình duyệt hoặc sao chép nội dung.'
    }</li>
  </ul>
  <p style="margin: 18px 0;">
    <a href="${escapeHtml(link)}" style="display: inline-block; background: #13294B; color: #FFFFFF; text-decoration: none; font-weight: 600; padding: 11px 22px; border-radius: 8px;">Bắt đầu làm bài test →</a>
  </p>
  <p style="font-size: 13px; color: #64748B; border-top: 1px solid #E2E8F0; padding-top: 14px; margin-top: 24px;">
    Trân trọng,<br/>
    <strong style="color: #13294B;">Axcela Vietnam</strong> · Confidence for Life
  </p>
</div>`.trim();

  return { subject, text, html };
}

export function buildMailtoHref(
  invite: CandidateInvite,
  ccList: string[],
  baseUrl?: string
): string {
  const { subject, text } = buildEmailInvite(invite, baseUrl);
  const params = new URLSearchParams();
  if (ccList.length > 0) {
    params.set('cc', ccList.join(','));
  }
  params.set('subject', subject);
  params.set('body', text);
  return `mailto:${encodeURIComponent(invite.email.trim())}?${params.toString()}`;
}

export function parseEmailList(raw: string): string[] {
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
}

function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
