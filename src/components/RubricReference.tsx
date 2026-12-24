export function RubricReference() {
  const cefrRows = [
    {
      band: 'Pre-A1 → A1',
      listeningReading:
        'Understands clock times, numbers, prices, basic door signs, and short personal details at slow speed (0.85x).',
      useOfEnglish:
        'Present simple of "to be", basic personal pronouns, singular/plural nouns, "there is/are", core daily vocabulary.',
      speaking:
        'Provides name, age, location, and short memorised phrases or 3–5 word statements with noticeable pauses.',
    },
    {
      band: 'A1+ → A2',
      listeningReading:
        'Follows short workplace emails, schedule/room changes, delivery notices, and slow clear service conversations.',
      useOfEnglish:
        'Past simple for finished events, near future (going to), comparatives/superlatives, basic prepositions of time/place.',
      speaking:
        'Describes familiar routines and simple past actions; connects ideas using basic linkers (and, but, because, so).',
    },
    {
      band: 'A2+ → B1',
      listeningReading:
        'Grasps main ideas and conditions in work voicemails, HR policies, and general adult-interest articles at 1.0x speed.',
      useOfEnglish:
        'Present perfect with since/for, 1st & 2nd conditionals, functional voice message register, common workplace collocations.',
      speaking:
        'Leaves organised functional voicemails (apology, reason, request), compares two photos with connected reasons.',
    },
    {
      band: 'B1+ → B2',
      listeningReading:
        'Filters distractors, distinguishes concession from core concerns, and infers cause-effect in natural-speed talks (1.06x).',
      useOfEnglish:
        'Concessive structures (despite vs. although), precise verb-noun collocations, workplace phrasal verbs, hedging.',
      speaking:
        'Integrates listening points into a persuasive voicemail recommendation; weighs benefits/drawbacks and speculates on consequences.',
    },
    {
      band: 'B2+ → C1',
      listeningReading:
        'Detects irony, implicit criticism, nuanced trade-offs, and high-register abstract critiques at brisk speed (1.10x).',
      useOfEnglish:
        'Negative adverbial inversion ("Not only did..."), concessive gerund clauses, register precision and figurative nuance.',
      speaking:
        'Handles counter-arguments spontaneously, proposes evaluation criteria, distinguishes evidence from appearance with precision.',
    },
  ];

  const speakingBlueprint = [
    {
      part: 'Part 1 — Interview',
      level: 'Pre-A1 → A2+',
      format: 'Audio prompt + timed spoken answers',
      timing: '5–10s Prep / 15–45s Response',
      focus: 'Intelligibility, personal/work routines, connected past/present perfect explanation.',
    },
    {
      part: 'Part 2 — Voice Message',
      level: 'A2+ → B2+ / C1',
      format: 'Incoming audio voicemail (Priya) or workplace scenario + 3 task bullets',
      timing: '20s Prep / 40–45s Response',
      focus: 'Listening-to-speaking integration, functional organisation, addressing concerns & proposing safeguards.',
    },
    {
      part: 'Part 3 — Photo-Based Talk',
      level: 'A2 → B2+ / C1',
      format: 'Audio instructions + interactive selection of 2 from 4 real workplace photographs',
      timing: '30s Prep / 60s Response',
      focus: 'Extended discourse, visual description, comparison of benefits/drawbacks, clear recommendation.',
    },
    {
      part: 'Part 4 — Adaptive Follow-up & Debate',
      level: 'B1 → C1 Confirmation',
      format: 'AI-generated follow-up referencing Part 3 + counter-argument (photos remain visible)',
      timing: '0s Prep / 35s Response × 2',
      focus: 'Generalisation & exceptions, ethical/practical trade-offs, hedging, evidence-based synthesis.',
    },
  ];

  return (
    <main className="max-w-[1280px] mx-auto px-6 py-10 space-y-8">
      <div>
        <p className="text-xs text-slate-500 mb-2">
          Academic Assessment Framework · Multi-Stage Adaptive Testing (MST)
        </p>
        <h1 className="font-display text-3xl font-bold text-slate-900 tracking-tight mb-3">
          CEFR Diagnostic Learning Points & Speaking Blueprint
        </h1>
        <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
          Our engine pairs a 6-tier Band-Gatekeeper Ceiling Stop Rule (interpolating 10 CEFR bands
          from Pre-A1 to C1) with a 4-part Oxford/Cambridge-aligned Integrated Speaking assessment.
        </p>
      </div>

      {/* Band-Gatekeeper Ceiling Stop Rule */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="font-display text-lg font-semibold text-slate-900 mb-4">
          01. Part 1 Adaptive Band-Gatekeeper Logic
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="border-t border-slate-200 pt-4">
            <p className="font-mono-tabular text-sm font-semibold text-[#1E3A8A] mb-1">
              Anchor at A2 (6 items/tier)
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every candidate begins at A2 (2 Listening, 2 Reading, 2 Use of English). Scoring ≥75%
              advances upward (B1 → B2 → C1); scoring &lt;75% routes downward (A1 → Pre-A1).
            </p>
          </div>
          <div className="border-t border-slate-200 pt-4">
            <p className="font-mono-tabular text-sm font-semibold text-emerald-700 mb-1">
              45% – 74% at Tier N+1 → Band N+
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              After passing Tier N (≥75%), partial mastery (45%–74%) at Tier N+1 triggers the
              Ceiling Stop Rule and awards the plus band (e.g., B1+ or B2+).
            </p>
          </div>
          <div className="border-t border-slate-200 pt-4">
            <p className="font-mono-tabular text-sm font-semibold text-amber-700 mb-1">
              &lt; 45% at Tier N+1 → Band N
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              If accuracy drops below 45% at Tier N+1, the exam halts immediately at Tier N and tags
              the exact missed Learning Points for the Admin Gap Report.
            </p>
          </div>
        </div>
      </section>

      {/* Diagnostic Learning Points Matrix */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            02. CEFR Diagnostic Thresholds (Pre-A1 → C1)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-6 whitespace-nowrap">CEFR Band</th>
                <th className="py-3.5 px-6">Listening & Reading (Adult Real-World)</th>
                <th className="py-3.5 px-6">Use of English (Grammar & Lexis)</th>
                <th className="py-3.5 px-6">Speaking Output & Reflex</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {cefrRows.map((row) => (
                <tr key={row.band} className="hover:bg-slate-50/70">
                  <td className="py-4 px-6 font-mono-tabular font-semibold text-[#1E3A8A] whitespace-nowrap align-top">
                    {row.band}
                  </td>
                  <td className="py-4 px-6 text-slate-700 leading-relaxed align-top">
                    {row.listeningReading}
                  </td>
                  <td className="py-4 px-6 text-slate-700 leading-relaxed align-top">
                    {row.useOfEnglish}
                  </td>
                  <td className="py-4 px-6 text-slate-700 leading-relaxed align-top">
                    {row.speaking}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Part 2 Integrated Speaking Package */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            03. Part 2 Integrated Speaking Blueprint (Audio + Visual Stimulus)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-6 whitespace-nowrap">Stage</th>
                <th className="py-3.5 px-6 whitespace-nowrap">Diagnostic Range</th>
                <th className="py-3.5 px-6">Multimodal Stimulus</th>
                <th className="py-3.5 px-6 whitespace-nowrap">Prep / Response</th>
                <th className="py-3.5 px-6">Assessor Focus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {speakingBlueprint.map((item) => (
                <tr key={item.part} className="hover:bg-slate-50/70">
                  <td className="py-4 px-6 font-semibold text-slate-900 whitespace-nowrap align-top">
                    {item.part}
                  </td>
                  <td className="py-4 px-6 font-mono-tabular text-xs font-semibold text-[#1E3A8A] whitespace-nowrap align-top">
                    {item.level}
                  </td>
                  <td className="py-4 px-6 text-slate-700 align-top">{item.format}</td>
                  <td className="py-4 px-6 font-mono-tabular text-xs text-slate-600 whitespace-nowrap align-top">
                    {item.timing}
                  </td>
                  <td className="py-4 px-6 text-slate-700 align-top">{item.focus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
