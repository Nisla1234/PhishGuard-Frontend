import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, ApiError } from "../services/api";
import type { ResearchSummary } from "../types";
import { PageHeader, Panel, ResearchNotice } from "../components/Section";
import { int, pct } from "../lib/format";

const METRICS: [string, string][] = [
  ["roc_auc", "ROC-AUC"], ["pr_auc", "PR-AUC"], ["mcc", "MCC"], ["accuracy", "Accuracy"],
  ["recall", "Recall (phishing caught)"], ["specificity", "Specificity"], ["f1", "F1"], ["brier", "Brier score (lower is better)"],
];

export default function Research() {
  const [d, setD] = useState<ResearchSummary | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.researchSummary().then(setD).catch((e) => setErr(e instanceof ApiError ? e.message : "Research results could not be loaded.")); }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <PageHeader title="About the research">
        PhishGuard is the practical part of a final-year dissertation on zero-fetch phishing URL detection. Every figure on this page is
        read from the executed research notebook's output files, served by the API.
      </PageHeader>
      <ResearchNotice />
      {err && <p className="mt-6 rounded-xl border border-line bg-surface p-4 text-sm text-muted">{err}</p>}
      {!d && !err && <div className="mt-6 grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-48" />)}</div>}
      {d && <Body d={d} />}
    </div>
  );
}

function Body({ d }: { d: ResearchSummary }) {
  const r1 = d.selected_models.R1, r2 = d.selected_models.R2;
  const models = Array.from(new Set(d.all_models_test.map((m) => m.model))).filter((m) => !m.startsWith("Dummy"));
  const auc = models.map((m) => ({
    model: m.replace(" (RBF, subsample)", "").replace("HistGradientBoosting", "HistGB").replace("Logistic Regression", "Logistic reg."),
    R2: d.all_models_test.find((x) => x.model === m && x.representation === "R2")?.roc_auc,
    R1: d.all_models_test.find((x) => x.model === m && x.representation === "R1")?.roc_auc,
  }));
  const st = d.format_shortcut.stress_test;
  const strata = Object.entries(d.stratified_R2);

  return (
    <div className="mt-8 space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Fact v={int(Number(d.dataset.rows_after_cleaning))} l="URLs after cleaning (UCI PhiUSIIL)" />
        <Fact v={int(Number(d.dataset.registrable_domains))} l="distinct registrable domains" />
        <Fact v={`${int(d.split.development_urls)} / ${int(d.split.test_urls)}`} l="development / locked test URLs" />
        <Fact v={String(d.split.shared_domains_dev_test)} l="domains shared between the two splits" />
      </div>

      <Panel title="The format shortcut" intro={<>Rule tested: “{d.format_shortcut.rule}”.</>}>
        <div className="grid gap-6 md:grid-cols-3">
          <Fact v={pct(d.format_shortcut.rule_accuracy_test, 2)} l="test accuracy of that one rule, with no model at all" />
          <Fact v={pct(st.R1.legit_flagged_phishing_after_adding_slash, 0)} l={`of ${int(st.R1.legit_homepages_tested)} legitimate homepages flagged by R1 after adding “/” (before: ${pct(st.R1.legit_flagged_phishing_before, 2)})`} />
          <Fact v={st.R2.max_abs_change_any.toFixed(3)} l="largest change in any R2 probability when the URL format was altered" />
        </div>
      </Panel>

      <Panel title="Selected models on the locked test set" intro="95% confidence intervals from a bootstrap that resamples whole domains.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-muted"><tr className="border-b border-line">
              <th className="py-2 pr-4 font-medium">Metric</th>
              <th className="py-2 pr-4 font-medium">R2: {r2.model}<span className="block font-normal">{r2.representation}, served by PhishGuard</span></th>
              <th className="py-2 font-medium">R1: {r1.model}<span className="block font-normal">{r1.representation}, comparison only</span></th>
            </tr></thead>
            <tbody>
              {METRICS.map(([k, label]) => (
                <tr key={k} className="border-b border-line/60 last:border-0">
                  <th scope="row" className="py-2 pr-4 font-normal">{label}</th>
                  <td className="py-2 pr-4 font-mono">{ci(r2.test_metrics[k])}</td>
                  <td className="py-2 font-mono text-muted">{ci(r1.test_metrics[k])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="ROC-AUC of every model family" intro="Same test set, two representations. Full-URL scores cluster near 1 for every algorithm, which points at the data rather than the algorithm.">
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={auc} margin={{ top: 8, right: 8, bottom: 8, left: 0 }} barGap={2} barCategoryGap="22%">
              <CartesianGrid vertical={false} />
              <XAxis dataKey="model" axisLine={false} tickLine={false} interval={0} tick={{ fontSize: 11 }} />
              <YAxis domain={[0.5, 1]} ticks={[0.5, 0.6, 0.7, 0.8, 0.9, 1]} axisLine={false} tickLine={false} width={36} />
              <Tooltip cursor={{ fill: "var(--raised)" }} contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12 }}
                formatter={(v: unknown) => Number(v).toFixed(3)} />
              <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v: string) => <span style={{ color: "var(--ink)" }}>{v}</span>} />
              <Bar dataKey="R2" name="R2 host-normalised" fill="var(--series-a)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="R1" name="R1 full-URL" fill="var(--series-b)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="What each R2 risk tier meant on the test set">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted"><tr className="border-b border-line">
              <th className="py-2 font-medium">Tier</th><th className="py-2 text-right font-medium">Share of URLs</th><th className="py-2 text-right font-medium">Actually phishing</th>
            </tr></thead>
            <tbody>
              {d.risk_tiers_test.R2.map((t) => (
                <tr key={t.tier} className="border-b border-line/60 last:border-0">
                  <td className={`py-2 ${t.tier === "HIGH" ? "text-danger" : t.tier === "MEDIUM" ? "text-warn" : "text-safe"}`}>{t.tier === "LOWER" ? "Legitimate (lower risk)" : t.tier === "MEDIUM" ? "Suspicious" : "Phishing (high risk)"}</td>
                  <td className="py-2 text-right font-mono">{pct(t.share_of_urls)}</td>
                  <td className="py-2 text-right font-mono">{t.phishing_rate === null ? "–" : pct(t.phishing_rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted">Thresholds: review from {d.thresholds.R2.t_low.toFixed(3)}, high risk from {d.thresholds.R2.t_high.toFixed(3)}. Most test URLs fall in the suspicious band, so the model often asks for a manual check.</p>
        </Panel>
        <Panel title="Where the model is weaker">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted"><tr className="border-b border-line">
              <th className="py-2 font-medium">Test URLs</th><th className="py-2 text-right font-medium">Count</th><th className="py-2 text-right font-medium">ROC-AUC</th>
            </tr></thead>
            <tbody>
              {strata.map(([k, s]) => (
                <tr key={k} className="border-b border-line/60 last:border-0">
                  <td className="py-2 pr-2">{k.charAt(0).toUpperCase() + k.slice(1)}</td>
                  <td className="py-2 text-right font-mono">{int(s.urls)}</td>
                  <td className="py-2 text-right font-mono">{s.roc_auc.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted">A plain domain such as example.com gives the model very little to read, so its ranking ability drops to about 0.64 there.</p>
        </Panel>
      </div>

      <Panel title="Sri Lanka" intro={d.sri_lanka.independent_performance + "."}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Fact v={String(d.sri_lanka.phiusiil_lk_urls)} l={`.lk URLs in PhiUSIIL, of which ${d.sri_lanka.phiusiil_lk_phishing} phishing`} />
          <Fact v={int(d.sri_lanka.activedns_domains)} l=".lk domains from ActiveDNS scored (unlabelled)" />
          <Fact v={pct(d.sri_lanka.activedns_R2_tier_shares.HIGH, 1)} l="of those placed in the high-risk tier by R2" />
        </div>
        <p className="mt-4 text-sm text-muted">The Sri Lankan examples on the Demo page show how the model behaves, not how accurate it is on Sri Lankan sites.</p>
      </Panel>
    </div>
  );
}

const ci = (m?: { value: number; ci_low: number; ci_high: number }) => (m ? `${m.value.toFixed(3)} (${m.ci_low.toFixed(3)}–${m.ci_high.toFixed(3)})` : "–");

function Fact({ v, l }: { v: string; l: string }) {
  return (
    <div>
      <div className="font-mono text-2xl text-ink">{v}</div>
      <div className="mt-1 text-sm text-muted">{l}</div>
    </div>
  );
}
