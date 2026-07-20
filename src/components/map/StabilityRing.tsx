// Progress ring: the arc fills toward 21d of stability. r=16 → circumference
// 2·π·16 ≈ 100.5, which is the dasharray; offset backs it off by (1−p).
const CIRC = 100.5;

export function StabilityRing({ color, p }: { color: string; p: number }) {
  const offset = Math.round(CIRC * (1 - p) * 10) / 10;
  return (
    <svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true" style={{ flex: "none" }}>
      <circle cx="23" cy="23" r="16" fill="none" stroke="#1c222b" strokeWidth="4" />
      <circle
        cx="23"
        cy="23"
        r="16"
        fill="none"
        stroke={color}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={CIRC}
        strokeDashoffset={offset}
        transform="rotate(-90 23 23)"
        style={{ transition: "stroke-dashoffset 0.7s ease" }}
      />
      <circle cx="23" cy="23" r="6" fill={color} />
    </svg>
  );
}
