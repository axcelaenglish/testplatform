import { CEFRBand, CEFR_BAND_ORDER } from '../types';

interface SkillRadarChartProps {
  listening: CEFRBand;
  reading: CEFRBand;
  useOfEnglish: CEFRBand;
  speaking: CEFRBand;
}

function bandScore(band: CEFRBand): number {
  const idx = CEFR_BAND_ORDER.indexOf(band);
  return idx >= 0 ? idx + 1 : 1; // 1 (Pre-A1) to 10 (C1)
}

export function SkillRadarChart({
  listening,
  reading,
  useOfEnglish,
  speaking,
}: SkillRadarChartProps) {
  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 96;

  // 4 axes: Top (Use of Language), Right (Reading), Bottom (Listening), Left (Speaking)
  const axes: Array<{ label: string; band: CEFRBand; angleDeg: number }> = [
    { label: 'Use of Language', band: useOfEnglish, angleDeg: -90 },
    { label: 'Reading', band: reading, angleDeg: 0 },
    { label: 'Listening', band: listening, angleDeg: 90 },
    { label: 'Speaking', band: speaking, angleDeg: 180 },
  ];

  const pointAt = (angleDeg: number, ratio: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    return {
      x: cx + Math.cos(rad) * maxR * ratio,
      y: cy + Math.sin(rad) * maxR * ratio,
    };
  };

  const rings = [0.25, 0.5, 0.75, 1];
  const dataPoints = axes.map((axis) => pointAt(axis.angleDeg, bandScore(axis.band) / 10));
  const polygonPoints = dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="flex flex-col items-center justify-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[270px] h-auto select-none"
        role="img"
        aria-label={`CEFR 4-Skill Radar Chart: Use of Language ${useOfEnglish}, Reading ${reading}, Listening ${listening}, Speaking ${speaking}`}
      >
        {/* Concentric diamond guide rings */}
        {rings.map((r) => {
          const pts = axes
            .map((a) => {
              const p = pointAt(a.angleDeg, r);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={r}
              points={pts}
              fill="none"
              stroke="#E2E8F0"
              strokeWidth={r === 1 ? 1.5 : 1}
              strokeDasharray={r === 1 ? undefined : '3 3'}
            />
          );
        })}

        {/* Axis lines */}
        {axes.map((a) => {
          const end = pointAt(a.angleDeg, 1);
          return (
            <line
              key={a.label}
              x1={cx}
              y1={cy}
              x2={end.x}
              y2={end.y}
              stroke="#CBD5E1"
              strokeWidth={1}
            />
          );
        })}

        {/* Filled Axcela Radar Area */}
        <polygon
          points={polygonPoints}
          fill="#0E7C4B"
          fillOpacity={0.18}
          stroke="#13294B"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />

        {/* Vertex Dots */}
        {dataPoints.map((p, idx) => (
          <circle
            key={axes[idx].label}
            cx={p.x}
            cy={p.y}
            r={5}
            fill="#0E7C4B"
            stroke="#FFFFFF"
            strokeWidth={2}
          />
        ))}

        {/* Axis Labels */}
        <text
          x={cx}
          y={18}
          textAnchor="middle"
          className="fill-[#13294B] text-[11px] font-bold"
        >
          Use of Language ({useOfEnglish})
        </text>
        <text
          x={size - 6}
          y={cy - 6}
          textAnchor="end"
          className="fill-[#13294B] text-[11px] font-bold"
        >
          Reading
        </text>
        <text
          x={size - 6}
          y={cy + 10}
          textAnchor="end"
          className="fill-[#0E7C4B] text-[11px] font-bold"
        >
          {reading}
        </text>
        <text
          x={cx}
          y={size - 10}
          textAnchor="middle"
          className="fill-[#13294B] text-[11px] font-bold"
        >
          Listening ({listening})
        </text>
        <text
          x={6}
          y={cy - 6}
          textAnchor="start"
          className="fill-[#13294B] text-[11px] font-bold"
        >
          Speaking
        </text>
        <text
          x={6}
          y={cy + 10}
          textAnchor="start"
          className="fill-[#0E7C4B] text-[11px] font-bold"
        >
          {speaking}
        </text>
      </svg>
    </div>
  );
}
