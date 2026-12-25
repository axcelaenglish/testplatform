export function RubricReference() {
  const cefrRows = [
    {
      band: 'Pre-A1 → A1',
      listeningReading:
        'Hiểu giờ giấc, con số, giá tiền, biển báo cơ bản và thông tin cá nhân ngắn ở tốc độ chậm (0.85x).',
      useOfLanguage:
        'Động từ "to be", đại từ cơ bản, danh từ số ít/nhiều, "there is/are", từ vựng sinh hoạt hằng ngày.',
      speaking:
        'Giới thiệu tên, công việc, thói quen cơ bản bằng cụm từ quen thuộc hoặc câu ngắn 3–6 từ.',
    },
    {
      band: 'A1+ → A2',
      listeningReading:
        'Nắm được email công việc ngắn, thông báo đổi lịch/phòng họp, giao nhận và hội thoại dịch vụ rõ ràng.',
      useOfLanguage:
        'Quá khứ đơn, tương lai gần (going to), so sánh hơn/nhất, giới từ thời gian và nơi chốn cơ bản.',
      speaking:
        'Mô tả thói quen, công việc đã làm; nối ý đơn giản bằng and, but, because, so.',
    },
    {
      band: 'A2+ → B1',
      listeningReading:
        'Hiểu ý chính, điều kiện trong tin nhắn thoại công việc, quy định nội bộ và bài đọc đời sống (tốc độ 1.0x).',
      useOfLanguage:
        'Hiện tại hoàn thành (since/for), câu điều kiện loại 1 & 2, cấu trúc tin nhắn lịch sự, cụm từ công sở.',
      speaking:
        'Để lại tin nhắn thoại mạch lạc (xin lỗi, lý do, đề xuất), mô tả và so sánh 2 phương án kèm lý do.',
    },
    {
      band: 'B1+ → B2',
      listeningReading:
        'Lọc thông tin gây nhiễu, nhận ra ý nhượng bộ và suy luận nguyên nhân – kết quả ở tốc độ tự nhiên (1.06x).',
      useOfLanguage:
        'Cấu trúc nhượng bộ (despite/although), collocations chính xác, cụm động từ công sở, cách nói giảm nhẹ.',
      speaking:
        'Trình bày đề xuất có cấu trúc, cân nhắc ưu – nhược điểm và dự đoán hệ quả trong bối cảnh công việc.',
    },
    {
      band: 'B2+ → C1',
      listeningReading:
        'Nắm bắt hàm ý, thái độ phê bình tinh tế, đánh đổi chiến lược và bài nói học thuật/quản trị tốc độ nhanh (1.10x).',
      useOfLanguage:
        'Đảo ngữ nhấn mạnh ("Not only did..."), mệnh đề nhượng bộ nâng cao, văn phong chính xác và sắc thái từ.',
      speaking:
        'Phản biện linh hoạt trước quan điểm trái chiều, đưa ra tiêu chí đánh giá và lập luận chặt chẽ, tự nhiên.',
    },
  ];

  const speakingBlueprint = [
    {
      stage: 'Chặng 1 (Câu 1–3)',
      level: 'Pre-A1 → A2',
      tasks: 'Làm quen ngắn · Đọc to kiểm tra phát âm · Hỏi về sở thích & thói quen',
      timing: '5–10s chuẩn bị · 15–30s nói',
      focus: 'Độ rõ phát âm, trọng âm từ, phản xạ câu ngắn và nối ý cơ bản.',
    },
    {
      stage: 'Chặng 2 (Câu 4–6)',
      level: 'A2 → B1+',
      tasks: 'Mô tả ảnh thực tế · Để lại tin nhắn thoại công việc · Giải quyết tình huống',
      timing: '15–20s chuẩn bị · 35–45s nói',
      focus: 'Nghe – hiểu yêu cầu, tổ chức ý mạch lạc và chọn văn phong phù hợp.',
    },
    {
      stage: 'Chặng 3 (Câu 7)',
      level: 'B1 → B2+',
      tasks: 'Chọn & so sánh 2 trong 4 ảnh công sở kèm đề xuất phương án',
      timing: '30s chuẩn bị · 60s nói',
      focus: 'Diễn đạt mở rộng, so sánh lợi ích – hạn chế và bảo vệ lựa chọn.',
    },
    {
      stage: 'Chặng 4 (Câu 8–10)',
      level: 'B1+ → C1',
      tasks: 'Hỏi nối tiếp thích ứng AI · Phản biện tình huống · Đánh giá chiến lược',
      timing: '0–10s chuẩn bị · 35–45s nói',
      focus: 'Phản ứng tức thời, xử lý phản biện, lập luận sắc bén và tự nhiên.',
    },
  ];

  return (
    <main className="max-w-[1200px] mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <div>
        <p className="text-xs font-medium text-[#0E7C4B] mb-1">
          Axcela English Placement Test (CEPT) · Khung đánh giá chuẩn CEFR
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#13294B] tracking-tight mb-2">
          Cấu trúc bài thi &amp; Thang chuẩn CEFR
        </h1>
        <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
          Hệ thống gồm 5 bộ đề song song (Form A–E) hoàn toàn độc lập, chia rõ 10 mức CEFR từ Pre-A1
          đến C1 và cho phép giao linh hoạt Full Test, Chỉ Part 1 hoặc Chỉ Part 2.
        </p>
      </div>

      {/* 4 Compact Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Ngân hàng câu hỏi</p>
          <p className="text-xl font-bold text-[#13294B] mt-0.5 font-mono-tabular">590 câu</p>
          <p className="text-xs text-slate-500 mt-0.5">5 bộ đề song song (A–E)</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Part 1 · Nghe – Đọc – Ngữ pháp</p>
          <p className="text-xl font-bold text-[#13294B] mt-0.5 font-mono-tabular">108 câu / bộ</p>
          <p className="text-xs text-slate-500 mt-0.5">6 bậc × 18 câu (6L · 6R · 6UoL)</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Part 2 · Speaking AI riêng</p>
          <p className="text-xl font-bold text-[#0E7C4B] mt-0.5 font-mono-tabular">10 câu / bộ</p>
          <p className="text-xs text-slate-500 mt-0.5">Từ dễ đến khó · 4 tiêu chí AI</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Độ phân giải thang điểm</p>
          <p className="text-xl font-bold text-[#13294B] mt-0.5 font-mono-tabular">10 mức CEFR</p>
          <p className="text-xs text-slate-500 mt-0.5">Pre-A1 → C1 (có mức A1+…B2+)</p>
        </div>
      </div>

      {/* 01. Test Scopes & Adaptive Modes */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <h2 className="text-base font-bold text-[#13294B]">
          01. Hình thức giao bài &amp; Cơ chế thích ứng
        </h2>

        {/* 3 Scopes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs font-semibold text-[#0E7C4B] mb-1">Full Test (Part 1 + 2)</p>
            <p className="text-sm font-semibold text-slate-900 mb-1">Đánh giá trọn bộ 4 kỹ năng</p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Thi liên mạch Part 1 (Listening · Reading · Use of Language) → Part 2 (Speaking AI 10
              câu). Xuất báo cáo 4 kỹ năng + Biểu đồ Radar.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs font-semibold text-amber-700 mb-1">Chỉ Part 1 (L · R · UoL)</p>
            <p className="text-sm font-semibold text-slate-900 mb-1">
              Nghe, Đọc &amp; Ngữ pháp – Từ vựng
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Không thi Speaking. Học viên nộp xong Part 1 là nhận ngay kết quả CEFR 3 kỹ năng và
              danh sách điểm kiến thức cần ôn.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-xs font-semibold text-[#13294B] mb-1">Chỉ Part 2 (Speaking AI)</p>
            <p className="text-sm font-semibold text-slate-900 mb-1">Phỏng vấn &amp; Nói 10 câu</p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Đăng nhập vào thẳng 10 câu Speaking (10–12 phút). AI chấm trực tiếp trên bản ghi âm +
              bản gỡ băng theo 4 tiêu chí CEFR.
            </p>
          </div>
        </div>

        {/* 2 Modes for Part 1 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-[#13294B]">
              Part 1 — Chế độ Chuẩn nhanh (25–35 phút)
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Khởi điểm ở bậc A2. Đạt <strong>≥ 75%</strong> thì tăng bậc (B1 → B2 → C1);{' '}
              <strong>&lt; 75%</strong> thì hạ bậc (A1 → Pre-A1). Ở bậc kế tiếp: đạt{' '}
              <strong>45%–74%</strong> chốt bậc <strong>+</strong> (ví dụ B1+); dưới{' '}
              <strong>45%</strong> dừng và chốt tại bậc nền đã đạt.
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-[#0E7C4B]">
              Part 1 — Chế độ Toàn diện · Khóa 3 lớp (50–60 phút)
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Chia 4 chặng có trạm nghỉ và lưu tiến độ trong ngày. <strong>Làm sai câu nào tự động
              double-check thêm câu cùng bậc &amp; cùng kỹ năng</strong>. Chốt điểm bằng{' '}
              <strong>Khóa 3 lớp</strong>: Xác nhận đáy (3/3) · Xác nhận trần (sai 3/4) · Kiểm tra
              chéo nếu Reading &amp; Listening lệch ≥ 2 bậc.
            </p>
          </div>
        </div>
      </section>

      {/* 02. Part 2 Speaking Blueprint */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#13294B]">
            02. Cấu trúc Part 2 — Bộ Speaking AI (5 bộ × 10 câu)
          </h2>
          <span className="text-xs text-slate-500">
            4 tiêu chí chấm (1–10): Độ trôi chảy · Từ vựng · Ngữ pháp · Phát âm &amp; Nhiệm vụ
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5 whitespace-nowrap">Chặng</th>
                <th className="py-3 px-5 whitespace-nowrap">Dải trình độ</th>
                <th className="py-3 px-5">Các dạng bài</th>
                <th className="py-3 px-5 whitespace-nowrap">Thời lượng</th>
                <th className="py-3 px-5">Trọng tâm đánh giá</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {speakingBlueprint.map((item) => (
                <tr key={item.stage} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-5 font-semibold text-slate-900 whitespace-nowrap align-top">
                    {item.stage}
                  </td>
                  <td className="py-3.5 px-5 font-mono-tabular text-xs font-semibold text-[#0E7C4B] whitespace-nowrap align-top">
                    {item.level}
                  </td>
                  <td className="py-3.5 px-5 text-slate-700 align-top">{item.tasks}</td>
                  <td className="py-3.5 px-5 tabular-nums text-xs text-slate-600 whitespace-nowrap align-top">
                    {item.timing}
                  </td>
                  <td className="py-3.5 px-5 text-slate-600 align-top">{item.focus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 03. CEFR Diagnostic Matrix */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-[#13294B]">
            03. Bảng đối chiếu năng lực CEFR (Pre-A1 → C1)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5 whitespace-nowrap">Mức CEFR</th>
                <th className="py-3 px-5">Listening &amp; Reading</th>
                <th className="py-3 px-5">Use of Language (Ngữ pháp &amp; Từ vựng)</th>
                <th className="py-3 px-5">Speaking (Phản xạ &amp; Diễn đạt)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {cefrRows.map((row) => (
                <tr key={row.band} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-5 font-mono-tabular font-semibold text-[#13294B] whitespace-nowrap align-top">
                    {row.band}
                  </td>
                  <td className="py-3.5 px-5 text-slate-700 leading-relaxed align-top">
                    {row.listeningReading}
                  </td>
                  <td className="py-3.5 px-5 text-slate-700 leading-relaxed align-top">
                    {row.useOfLanguage}
                  </td>
                  <td className="py-3.5 px-5 text-slate-700 leading-relaxed align-top">
                    {row.speaking}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
