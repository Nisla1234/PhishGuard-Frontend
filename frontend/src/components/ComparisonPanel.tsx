import type { PredictResponse } from "../types";
import { pct } from "../lib/format";
import { AnatomyStrip } from "./AnatomyStrip";

/** The R1 full-URL model, shown beside the main model to demonstrate the dataset format shortcut. */
export function ComparisonPanel({ r }: { r: PredictResponse }) {
  const c = r.comparison;
  if (!c) return null;
  const agree = (c.prediction === "PHISHING") === (r.prediction === "PHISHING");
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <h3 className="text-lg font-semibold">Second opinion from the full-URL research model</h3>
      <p className="prose-measure mt-1 text-sm text-muted">
        Shown for comparison only. This model scored higher on the research test set, but it learned that legitimate URLs in the
        dataset are written as bare <span className="font-mono">https://www.</span> homepages. A trailing slash alone can change its answer.
      </p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <ModelCard title="Main model (R2)" sub={r.model_name} prediction={r.prediction} p={r.phishing_probability} main />
        <ModelCard title="Full-URL model (R1)" sub={c.model_name} prediction={c.prediction} p={c.phishing_probability} />
      </div>
      <p className={`mt-4 text-sm ${agree ? "text-muted" : "text-warn"}`}>
        {agree
          ? "Both models give the same binary answer for this URL."
          : "The two models disagree. When the full-URL model reacts to the scheme, 'www.' or a trailing slash, its answer reflects how the dataset was collected rather than the website."}
      </p>
      <div className="mt-5 rounded-xl bg-raised p-4">
        <AnatomyStrip anatomy={r.anatomy} mode="full" />
      </div>
    </section>
  );
}

function ModelCard({ title, sub, prediction, p, main }: { title: string; sub: string; prediction: string; p: number; main?: boolean }) {
  const phish = prediction === "PHISHING";
  return (
    <div className={`rounded-xl border p-4 ${main ? "border-blue/60" : "border-line"}`}>
      <div className="text-sm font-medium text-ink">{title}</div>
      <div className="text-xs text-muted">{sub}</div>
      <div className="mt-3 flex items-baseline justify-between gap-3">
        <span className={`font-medium ${phish ? "text-danger" : "text-safe"}`}>{phish ? "Phishing" : "Legitimate"}</span>
        <span className="font-mono text-lg text-ink">{pct(p)}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
        <div className={`h-full rounded-full ${main ? "bg-series-a" : "bg-series-b"}`} style={{ width: `${Math.max(1, p * 100)}%` }} />
      </div>
    </div>
  );
}
