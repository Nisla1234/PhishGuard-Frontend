import { motion, useReducedMotion } from "framer-motion";
import type { Thresholds, Verdict } from "../types";
import { prob } from "../lib/format";

const R = 92;
const CX = 110;
const CY = 108;
const polar = (t: number, r = R) => {
  const a = Math.PI * (1 - t);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)] as const;
};
const arc = (t0: number, t1: number) => {
  const [x0, y0] = polar(t0);
  const [x1, y1] = polar(t1);
  return `M ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y1}`;
};

/**
 * Semicircle from 0 to 1 with the three published zones. The zone edges are the model's
 * development-set thresholds, read from the API response, never constants in the UI.
 */
export function RiskGauge({ p, thresholds, verdict, size = 260 }: { p: number; thresholds: Thresholds; verdict: Verdict; size?: number }) {
  const reduce = useReducedMotion();
  const { t_low, t_high } = thresholds;
  const [nx, ny] = polar(p, R - 20);
  const color = verdict === "PHISHING" ? "var(--red)" : verdict === "SUSPICIOUS" ? "var(--amber)" : "var(--green)";
  const tick = (t: number, label: string) => {
    const [x0, y0] = polar(t, R + 9);
    const [x1, y1] = polar(t, R - 9);
    const [lx, ly] = polar(t, R + 22);
    return (
      <g key={label}>
        <line x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--ink)" strokeWidth={1.5} />
        <text x={lx} y={ly} textAnchor="middle" fontSize={10} fill="var(--muted)" fontFamily="var(--font-mono)">{label}</text>
      </g>
    );
  };
  return (
    <svg viewBox="0 0 220 132" width={size} role="img" aria-label={`Phishing probability ${prob(p)} on a scale from 0 to 1. Review from ${prob(t_low)}, high risk from ${prob(t_high)}.`}>
      <path d={arc(0, t_low)} stroke="var(--green)" strokeOpacity={0.85} strokeWidth={14} fill="none" />
      <path d={arc(t_low + 0.004, t_high)} stroke="var(--amber)" strokeOpacity={0.85} strokeWidth={14} fill="none" />
      <path d={arc(t_high + 0.004, 1)} stroke="var(--red)" strokeOpacity={0.85} strokeWidth={14} fill="none" />
      {tick(t_low, prob(t_low))}
      {tick(t_high, prob(t_high))}
      <motion.line
        x1={CX} y1={CY} initial={reduce ? false : { x2: polar(0, R - 20)[0], y2: polar(0, R - 20)[1] }}
        animate={{ x2: nx, y2: ny }} transition={{ type: "spring", stiffness: 70, damping: 14 }}
        stroke={color} strokeWidth={3.5} strokeLinecap="round"
      />
      <circle cx={CX} cy={CY} r={6} fill={color} stroke="var(--surface)" strokeWidth={2} />
      <text x={CX - R} y={CY + 18} textAnchor="middle" fontSize={10} fill="var(--muted)" fontFamily="var(--font-mono)">0</text>
      <text x={CX + R} y={CY + 18} textAnchor="middle" fontSize={10} fill="var(--muted)" fontFamily="var(--font-mono)">1</text>
    </svg>
  );
}

/** One plain sentence on where the score sits relative to the nearest threshold. */
export function thresholdNote(p: number, t: Thresholds) {
  const d = (x: number) => Math.abs(p - x).toFixed(3);
  if (p < t.t_low) return `${d(t.t_low)} below the review threshold (${prob(t.t_low)}).`;
  if (p < t.t_high) {
    const nearer = p - t.t_low < t.t_high - p ? `${d(t.t_low)} above the review threshold` : `${d(t.t_high)} below the high-risk threshold`;
    return `${nearer}.`;
  }
  return `${d(t.t_high)} above the high-risk threshold (${prob(t.t_high)}).`;
}
