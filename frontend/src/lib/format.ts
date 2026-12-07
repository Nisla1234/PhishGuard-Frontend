import type { Verdict } from "../types";

export const pct = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`;
export const prob = (x: number) => x.toFixed(3);
export const num = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(3));
export const int = (x: number) => x.toLocaleString("en-US");

/** Show suspicious URLs as inert text: hxxp and [.] stop accidental clicks and auto-linking. */
export const defang = (u: string) => u.replace(/^http/i, "hxxp").replace(/\./g, "[.]");

export const verdictTone: Record<Verdict, { text: string; bg: string; border: string; label: string }> = {
  PHISHING: { text: "text-danger", bg: "bg-danger-soft", border: "border-danger", label: "Phishing" },
  SUSPICIOUS: { text: "text-warn", bg: "bg-warn-soft", border: "border-warn", label: "Suspicious" },
  LEGITIMATE: { text: "text-safe", bg: "bg-safe-soft", border: "border-safe", label: "Legitimate" },
};

export const shortTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
