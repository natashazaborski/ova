/**
 * A static picture of the four stages in the source text, for its own
 * 28-day example. Text for each stage sits directly below it.
 */
const STAGES = [
  { from: 1, to: 5, row: 0, color: "#A95865" },
  { from: 1, to: 13, row: 1, color: "#E8C3AA" },
  { from: 14, to: 14, row: 0, color: "#23685F" },
  { from: 15, to: 28, row: 0, color: "#C9BEDD" },
];

export function CycleTimeline() {
  const x = (day: number) => (day - 1) * 24;
  return (
    <svg
      viewBox="0 0 672 116"
      role="img"
      aria-label="Example 28-day cycle. Stage 1, days 1 to 5. Stage 2, days 1 to 13. Stage 3, day 14. Stage 4, days 15 to 28."
      className="block w-full"
    >
      {STAGES.map((s, i) => {
        const width = (s.to - s.from + 1) * 24 - 4;
        const y = s.row * 42;
        return (
          <g key={s.from + "-" + s.to}>
            <rect x={x(s.from) + 2} y={y} width={width} height="36" rx="10" fill={s.color} />
            <text x={x(s.from) + 2 + width / 2} y={y + 26} textAnchor="middle" fontSize="24" fontWeight="600" fill={i === 0 || i === 2 ? "#fff" : "#35273E"}>
              {i + 1}
            </text>
          </g>
        );
      })}
      {[1, 7, 14, 21, 28].map((day) => (
        <text key={day} x={Math.min(x(day) + 12, 656)} y="112" textAnchor="middle" fontSize="24" fill="#5E5865">
          {day}
        </text>
      ))}
    </svg>
  );
}
