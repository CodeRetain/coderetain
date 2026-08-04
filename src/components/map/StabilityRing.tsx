import { useEffect, useState } from "react";

// Progress ring: the arc fills toward 21d of stability. r=16 → circumference
// 2·π·16 ≈ 100.5, which is the dasharray; offset backs it off by (1−p).
const CIRC = 100.5;

export function StabilityRing({ color, p }: { color: string; p: number }) {
  const target = Math.round(CIRC * (1 - p) * 10) / 10;
  // Mount with the ring empty (offset = CIRC) and no transition, then commit
  // the real offset a couple of frames later. Setting the target offset in
  // the same frame as the initial paint gives the browser nothing to
  // transition from, which is what caused the occasional first-paint jank.
  const [offset, setOffset] = useState(CIRC);
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    setOffset(CIRC);
    setAnimate(false);
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setAnimate(true);
        setOffset(target);
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (animate) setOffset(target);
  }, [target, animate]);

  return (
    <svg
      width="46"
      height="46"
      viewBox="0 0 46 46"
      aria-hidden="true"
      style={{ flex: "none" }}
    >
      <circle cx="23" cy="23" r="16" fill="none" stroke="var(--line)" strokeWidth="4" />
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
        style={{ transition: animate ? "stroke-dashoffset 0.7s ease" : "none" }}
      />
      <circle cx="23" cy="23" r="6" fill={color} />
    </svg>
  );
}
