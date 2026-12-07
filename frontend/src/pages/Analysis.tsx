import { Link } from "react-router-dom";
import { useAppState } from "../state/AppState";
import { PageHeader, Panel } from "../components/Section";
import { VerdictPanel } from "../components/VerdictPanel";
import { AnatomyStrip } from "../components/AnatomyStrip";
import { ShapChart } from "../components/ShapChart";
import { FeatureTable } from "../components/FeatureTable";
import { Observations } from "../components/Observations";
import { ComparisonPanel } from "../components/ComparisonPanel";
import { ResultActions } from "../components/ResultActions";
import { pct, prob } from "../lib/format";

export default function Analysis() {
  const { current: r } = useAppState();
  if (!r) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <PageHeader title="Risk analysis">The detailed breakdown of a check appears here.</PageHeader>
        <div className="rounded-2xl border border-dashed border-line p-8">
          <h2 className="text-lg font-semibold">No URL analysed in this tab yet</h2>
          <p className="mt-1 text-muted">Analyse a URL first; its gauge, model inputs and explanation will open here.</p>
          <Link to="/analyze" className="mt-5 inline-flex rounded-xl bg-blue px-5 py-3 font-medium text-white hover:brightness-110">Analyze a URL</Link>
        </div>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <PageHeader title="Risk analysis">
        <span className="break-all font-mono text-ink">{r.url}</span>
      </PageHeader>
      <div className="mb-6"><ResultActions r={r} /></div>
      <div className="space-y-6">
        <VerdictPanel r={r} />

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <Panel title="URL anatomy" intro="How the parser split the address. Only the host core reaches the main model.">
            <AnatomyStrip anatomy={r.anatomy} />
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-muted">Registrable domain</dt><dd className="break-all font-mono">{r.anatomy.registrable_domain || "none"}</dd></div>
              <div><dt className="text-muted">Host core</dt><dd className="break-all font-mono">{r.anatomy.host_core}</dd></div>
              <div className="col-span-2"><dt className="text-muted">Canonical form</dt><dd className="break-all font-mono">{r.canonical_url}</dd></div>
            </dl>
          </Panel>
          <Panel title="Observations" intro="Structural traits of the address that people often look for.">
            <Observations items={r.observations} />
          </Panel>
        </div>

        <Panel title="Feature contributions" intro="How each input moved the score away from the model's average. Positive values push towards phishing.">
          {r.explanation ? <ShapChart explanation={r.explanation} limit={14} /> : <p className="text-sm text-muted">Explanations are switched off on this server.</p>}
        </Panel>

        <FeatureTable features={r.features} contributions={r.explanation?.contributions}
          caption="The 14 inputs of the main model, computed from the host core only (definitions match the research code)." />

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Threshold policy">
            <p className="text-sm text-ink/90">{r.threshold_policy}</p>
            <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div><dt className="text-muted">Review from</dt><dd className="font-mono">{prob(r.thresholds.t_low)}</dd></div>
              <div><dt className="text-muted">High risk from</dt><dd className="font-mono">{prob(r.thresholds.t_high)}</dd></div>
              <div><dt className="text-muted">Binary cut-off</dt><dd className="font-mono">{prob(r.thresholds.decision_threshold)}</dd></div>
            </dl>
          </Panel>
          <Panel title="Model and probability">
            <dl className="space-y-2 text-sm">
              <div><dt className="text-muted">Model</dt><dd>{r.model_name}, version {r.model_version}</dd></div>
              <div><dt className="text-muted">Probability</dt><dd>{r.probability_type}</dd></div>
              <div><dt className="text-muted">Binary prediction</dt><dd>{r.prediction === "PHISHING" ? "Phishing" : "Legitimate"} (label {r.prediction_label}), phishing {pct(r.phishing_probability, 2)}, legitimate {pct(r.legitimate_probability, 2)}</dd></div>
              <div><dt className="text-muted">Labels</dt><dd>{r.label_convention}</dd></div>
              <div><dt className="text-muted">Confidence</dt><dd>{r.confidence_definition}</dd></div>
              <div><dt className="text-muted">Processing time</dt><dd className="font-mono">{r.processing_ms.toFixed(0)} ms</dd></div>
            </dl>
          </Panel>
        </div>

        <ComparisonPanel r={r} />
        {r.comparison && (
          <FeatureTable features={r.comparison.features} caption="The 24 inputs of the full-URL research model (R1), computed from the whole address, including scheme and slashes." />
        )}

        <p className="rounded-xl border border-line bg-raised px-4 py-3 text-sm text-muted">{r.disclaimer}</p>
      </div>
    </div>
  );
}
