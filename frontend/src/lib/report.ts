import type { PredictResponse } from "../types";
import { featureName } from "./features";
import { num, pct, prob } from "./format";

const fileStem = (r: PredictResponse) =>
  `phishguard-${(r.anatomy.registrable_domain || "url").replace(/[^a-z0-9.-]/gi, "_")}-${r.analysis_timestamp.replace(/[:+]/g, "").slice(0, 15)}`;

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function downloadJSON(r: PredictResponse) {
  save(new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }), `${fileStem(r)}.json`);
}

export function summaryText(r: PredictResponse) {
  const lines = [
    `PhishGuard result for ${r.url}`,
    `Verdict: ${r.headline} (${r.risk_category})`,
    `Phishing probability: ${pct(r.phishing_probability)} (calibrated, ${r.model_name})`,
    `Thresholds: review from ${prob(r.thresholds.t_low)}, high risk from ${prob(r.thresholds.t_high)}`,
  ];
  if (r.comparison) lines.push(`Full-URL research model (R1): ${r.comparison.prediction}, ${pct(r.comparison.phishing_probability)}`);
  lines.push(r.disclaimer);
  return lines.join("\n");
}

export async function downloadPDF(r: PredictResponse) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 48;
  let y = M;

  const ensure = (h: number) => {
    if (y + h > H - M) { doc.addPage(); y = M; }
  };
  const text = (s: string, size = 10.5, style: "normal" | "bold" = "normal", color: [number, number, number] = [20, 24, 40]) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(s, W - 2 * M) as string[];
    ensure(lines.length * size * 1.35);
    doc.text(lines, M, y + size);
    y += lines.length * size * 1.35 + 4;
  };
  const heading = (s: string) => { y += 10; text(s, 13, "bold"); };
  const row = (k: string, v: string) => {
    ensure(16);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(90, 98, 125);
    doc.text(k, M, y + 10);
    doc.setTextColor(20, 24, 40);
    doc.text(v, M + 200, y + 10);
    y += 16;
  };

  const tone: Record<string, [number, number, number]> = { PHISHING: [198, 40, 40], SUSPICIOUS: [168, 95, 0], LEGITIMATE: [21, 128, 61] };

  text("PhishGuard URL risk report", 18, "bold");
  text(`Generated ${new Date(r.analysis_timestamp).toLocaleString()} by model ${r.model_name}, version ${r.model_version}`, 9, "normal", [90, 98, 125]);
  y += 6;
  text("URL analysed (as text; the website was not visited)", 9, "normal", [90, 98, 125]);
  text(r.url, 11);
  y += 4;
  text(r.headline, 16, "bold", tone[r.verdict]);
  text(r.message);

  heading("Prediction");
  row("Phishing probability (calibrated)", pct(r.phishing_probability, 2));
  row("Legitimate probability", pct(r.legitimate_probability, 2));
  row("Confidence in predicted class", pct(r.confidence, 2));
  row("Binary prediction (0.5 cut-off)", `${r.prediction} (label ${r.prediction_label})`);
  row("Risk category", r.risk_category);
  row("Recommended action", r.recommended_action);
  row("Review threshold / high-risk threshold", `${prob(r.thresholds.t_low)} / ${prob(r.thresholds.t_high)}`);
  text(r.threshold_policy, 9, "normal", [90, 98, 125]);
  text(r.label_convention, 9, "normal", [90, 98, 125]);

  heading("What the main model read");
  const a = r.anatomy;
  row("Registrable domain", a.registrable_domain || "(none)");
  row("Host core (model input)", a.host_core);
  text("Scheme, 'www.', the path and the public suffix are removed before the main model sees the URL.", 9, "normal", [90, 98, 125]);

  heading("Features (host-normalised model, 14 inputs)");
  const contrib = new Map(r.explanation?.contributions.map((c) => [c.feature, c.contribution]) ?? []);
  for (const [k, v] of Object.entries(r.features)) {
    const c = contrib.get(k);
    row(featureName(k), `${num(v)}${c !== undefined ? `     SHAP ${c >= 0 ? "+" : ""}${c.toFixed(3)}` : ""}`);
  }
  if (r.explanation) text(`SHAP values: ${r.explanation.method}; ${r.explanation.unit}. Base value ${r.explanation.base_value.toFixed(3)}.`, 9, "normal", [90, 98, 125]);

  if (r.observations.length) {
    heading("Observations about the URL text");
    r.observations.forEach((o) => text(`- ${o.text}`, 10));
    text("Observations describe the URL. They are not the model's reasons.", 9, "normal", [90, 98, 125]);
  }

  if (r.comparison) {
    heading("Comparison: full-URL research model (R1)");
    row("Model", r.comparison.model_name);
    row("Prediction", `${r.comparison.prediction}, phishing probability ${pct(r.comparison.phishing_probability, 2)}`);
    text("R1 scored about 0.997 ROC-AUC on the research test set, but most of that came from a dataset artefact: legitimate URLs in PhiUSIIL are bare 'https://www.' homepages. A trailing slash alone can flip its answer, which is why it is shown for comparison only.", 9, "normal", [90, 98, 125]);
  }

  heading("Disclaimer");
  text(r.disclaimer);
  doc.save(`${fileStem(r)}.pdf`);
}
