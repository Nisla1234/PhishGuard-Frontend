import { ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import type { PredictResponse } from "../types";
import { pct, verdictTone } from "../lib/format";
import { RiskGauge, thresholdNote } from "./RiskGauge";

const ICON = { PHISHING: ShieldAlert, SUSPICIOUS: ShieldQuestion, LEGITIMATE: ShieldCheck } as const;

export function VerdictPanel({ r }: { r: PredictResponse }) {
  const tone = verdictTone[r.verdict];
  const Icon = ICON[r.verdict];
  return (
    <section className={`rounded-2xl border ${tone.border} ${tone.bg} p-5 sm:p-7`} aria-live="polite">
      <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
        <div className="min-w-0">
          <div className={`flex items-center gap-3 ${tone.text}`}>
            <Icon className="size-8 shrink-0" strokeWidth={1.8} aria-hidden />
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{r.headline}</h2>
          </div>
          <p className="prose-measure mt-3 text-ink/90">{r.message}</p>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted">Phishing probability</dt>
              <dd className="font-mono text-xl text-ink">{pct(r.phishing_probability)}</dd>
            </div>
            <div>
              <dt className="text-muted">Confidence</dt>
              <dd className="font-mono text-xl text-ink" title={r.confidence_definition}>{pct(r.confidence)}</dd>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <dt className="text-muted">Risk level</dt>
              <dd className={`text-xl font-medium ${tone.text}`}>{r.risk_level.charAt(0) + r.risk_level.slice(1).toLowerCase()}</dd>
            </div>
          </dl>
          <p className="mt-4 text-sm text-muted">
            <span className="text-ink">Recommended: </span>
            {r.recommended_action.charAt(0) + r.recommended_action.slice(1).toLowerCase()}
          </p>
        </div>
        <div className="flex flex-col items-center">
          <RiskGauge p={r.phishing_probability} thresholds={r.thresholds} verdict={r.verdict} />
          <p className="mt-1 max-w-[260px] text-center text-xs text-muted">{thresholdNote(r.phishing_probability, r.thresholds)}</p>
        </div>
      </div>
    </section>
  );
}
