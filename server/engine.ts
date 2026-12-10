import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  buildObservations,
  canonicalizeUrl,
  extractR1,
  extractR2,
  R1_FEATURES,
  R2_FEATURES,
  urlAnatomy,
  validateUrl,
} from "./features.ts";

export interface ExampleGroup {
  group: string;
  label: "legitimate" | "phishing" | null;
  source: string;
  urls: string[];
}

export const EXAMPLES: ExampleGroup[] = [
  {
    group: "Labelled legitimate (PhiUSIIL locked test set)",
    label: "legitimate",
    source: "PhiUSIIL test set",
    urls: [
      "https://www.gateshead.gov.uk",
      "https://www.dailyherald.com",
      "https://www.kuka.com",
      "https://www.oxy.com",
    ],
  },
  {
    group: "Labelled phishing (PhiUSIIL locked test set)",
    label: "phishing",
    source: "PhiUSIIL test set",
    urls: [
      "http://homebankiggaliciaar.atsnx.com/",
      "https://panelonllne--hxmgaiciatest.repl.co",
      "http://oakhillvillagepa-access.ml/secure/document/authentication/",
      "https://attsupporttt.boxmode.io/",
      "http://cg65794.tw1.ru/pagomente/recibir_paquete.php",
    ],
  },
  {
    group: "Sri Lankan government and institutions",
    label: null,
    source: "No dataset label: illustration only",
    urls: [
      "https://www.gov.lk/",
      "https://www.cbsl.gov.lk/",
      "https://www.seusl.ac.lk/",
    ],
  },
  {
    group: "Shortcut demonstration (same site, different format)",
    label: null,
    source: "Compare the main model with the full-URL research model",
    urls: [
      "https://www.seusl.ac.lk",
      "https://www.seusl.ac.lk/",
      "https://www.google.com",
      "https://www.google.com/",
    ],
  },
];

// SHA-256 of the artifacts produced by the executed research notebook.
const EXPECTED_SHA256: Record<string, string> = {
  "phishguard_R2_bundle.joblib":
    "1e58addfa77fc1fe2b0406ee6f03e5211d089999619c75ffe877d7471e561b53",
  "phishguard_R1_bundle.joblib":
    "36b9fbec90ac606f006370f607b1e08a1503962731f41ea01b8370b0049c3676",
  "phishguard_features.py":
    "c7edb8f14e24257e3194f825257bb07fade04ba502d2018368dfab00dba4ebcf",
  "phishguard_inference.py":
    "d5dba1a87165983503ba5b6fe99b53343f9353450350a37b3b1568fcee53f6cb",
};

const RISK_ACTIONS = {
  HIGH: ["HIGH RISK", "DO NOT PROCEED"],
  MEDIUM: ["MEDIUM / UNCERTAIN RISK", "CAUTION — VERIFY INDEPENDENTLY"],
  LOWER: [
    "LOWER MODEL-ASSESSED RISK",
    "LOWER MODEL-ASSESSED RISK — PROCEED ONLY IF YOU INDEPENDENTLY TRUST THE SITE",
  ],
} as const;

const VERDICT_TEXT = {
  HIGH: [
    "PHISHING",
    "Phishing website detected",
    "Do not proceed to this website. The machine learning model classified this URL as likely phishing.",
  ],
  MEDIUM: [
    "SUSPICIOUS",
    "Suspicious — review recommended",
    "The model cannot confidently tell from the URL alone. Verify the website independently before you enter any personal or payment information.",
  ],
  LOW: [
    "LEGITIMATE",
    "Legitimate URL",
    "No strong phishing indicators were detected by the trained model. Always verify the website independently before sharing sensitive information.",
  ],
} as const;

const TIER_TO_LEVEL = {
  HIGH: "HIGH",
  MEDIUM: "MEDIUM",
  LOWER: "LOW",
} as const;

const MODEL_NAMES = {
  R2: "HistGradientBoosting (host-normalised, Platt-calibrated)",
  R1: "Random Forest (full-URL, isotonic-calibrated)",
} as const;

const DISCLAIMER =
  "This is a statistical estimate from the URL text only. The website was NOT visited. A lower score is never a guarantee that a website is safe.";

// R2 node tuple: [val, cnt, feat, num_thr, left, right, is_leaf]
type R2Node = [number, number, number, number, number, number, number];
// R1 node tuple: [left, right, feat, thr, v1]
type R1Node = [number, number, number, number, number];

interface R2Bundle {
  features: string[];
  t_low: number;
  t_high: number;
  decision_threshold: number;
  positive_class: number;
  score_kind: string;
  calibration_method: string;
  trained_on: string;
  model_params: Record<string, unknown>;
  versions: Record<string, string>;
  baseline: number;
  calibrator: { coef: number; intercept: number };
  trees: R2Node[][];
}

interface R1Bundle {
  features: string[];
  t_low: number;
  t_high: number;
  decision_threshold: number;
  positive_class: number;
  score_kind: string;
  calibration_method: string;
  trained_on: string;
  model_params: Record<string, unknown>;
  calibrator: { x: number[]; y: number[] };
  trees: R1Node[][];
}

const ROOT_DIR = process.cwd();
const MODEL_DIR = path.resolve(ROOT_DIR, process.env.PHISHGUARD_MODEL_DIR || "backend/models");
const ML_DIR = path.resolve(ROOT_DIR, "backend/app/ml");

function sha256File(filePath: string): string {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function interpIsotonic(xArr: number[], yArr: number[], x: number): number {
  if (x <= xArr[0]) return yArr[0];
  const n = xArr.length;
  if (x >= xArr[n - 1]) return yArr[n - 1];
  let lo = 0;
  let hi = n - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >>> 1;
    if (xArr[mid] <= x) lo = mid;
    else hi = mid;
  }
  const x0 = xArr[lo];
  const x1 = xArr[lo + 1];
  if (x1 === x0) return yArr[lo];
  return yArr[lo] + ((x - x0) / (x1 - x0)) * (yArr[lo + 1] - yArr[lo]);
}

// Path-dependent Tree SHAP (Lundberg et al., 2020 Algorithm 2)
interface ShapPathEl {
  d: number;
  z: number;
  o: number;
  w: number;
}

function treeShapOneTree(nodes: R2Node[], x: number[], phi: number[]) {
  function extend(m: ShapPathEl[], uDepth: number, pz: number, po: number, fi: number): ShapPathEl[] {
    const res = m.map((e) => ({ ...e }));
    res[uDepth] = { d: fi, z: pz, o: po, w: uDepth === 0 ? 1 : 0 };
    for (let i = uDepth - 1; i >= 0; i--) {
      res[i + 1].w += (po * res[i].w * (i + 1)) / (uDepth + 1);
      res[i].w = (pz * res[i].w * (uDepth - i)) / (uDepth + 1);
    }
    return res;
  }

  function unwind(m: ShapPathEl[], uDepth: number, i: number): ShapPathEl[] {
    const res = m.map((e) => ({ ...e }));
    const o = res[i].o;
    const z = res[i].z;
    let n = res[uDepth].w;
    if (o !== 0) {
      for (let j = uDepth - 1; j >= 0; j--) {
        const t = res[j].w;
        res[j].w = (n * (uDepth + 1)) / (o * (j + 1));
        n = t - res[j].w * z * ((uDepth - j) / (uDepth + 1));
      }
    } else {
      for (let j = uDepth - 1; j >= 0; j--) {
        res[j].w = (res[j].w * (uDepth + 1)) / (z * (uDepth - j));
      }
    }
    for (let j = i; j < uDepth; j++) {
      res[j].d = res[j + 1].d;
      res[j].z = res[j + 1].z;
      res[j].o = res[j + 1].o;
    }
    res.pop();
    return res;
  }

  function unwoundSum(m: ShapPathEl[], uDepth: number, i: number): number {
    const o = m[i].o;
    const z = m[i].z;
    let total = 0;
    if (o !== 0) {
      let n = m[uDepth].w;
      for (let j = uDepth - 1; j >= 0; j--) {
        const w = (n * (uDepth + 1)) / (o * (j + 1));
        total += w;
        n = m[j].w - w * z * ((uDepth - j) / (uDepth + 1));
      }
    } else {
      for (let j = uDepth - 1; j >= 0; j--) {
        total += (m[j].w * (uDepth + 1)) / (z * (uDepth - j));
      }
    }
    return total;
  }

  function recurse(j: number, m: ShapPathEl[], uDepth: number, pz: number, po: number, pi: number) {
    m = extend(m, uDepth, pz, po, pi);
    const node = nodes[j];
    if (node[6] === 1) {
      for (let i = 1; i <= uDepth; i++) {
        phi[m[i].d] += unwoundSum(m, uDepth, i) * (m[i].o - m[i].z) * node[0];
      }
      return;
    }
    const feat = node[2];
    const thr = node[3];
    const goL = x[feat] <= thr;
    const h = goL ? node[4] : node[5];
    const c = goL ? node[5] : node[4];
    let iz = 1;
    let io = 1;
    let nxtDepth = uDepth;
    const k = m.findIndex((e, idx) => idx >= 1 && idx <= uDepth && e.d === feat);
    if (k >= 1) {
      iz = m[k].z;
      io = m[k].o;
      m = unwind(m, uDepth, k);
      nxtDepth -= 1;
    }
    recurse(h, m, nxtDepth + 1, iz * (nodes[h][1] / node[1]), io, feat);
    recurse(c, m, nxtDepth + 1, iz * (nodes[c][1] / node[1]), 0, feat);
  }

  recurse(0, [], 0, 1, 1, -1);
}

export class PhishGuardEngine {
  readonly r2: R2Bundle;
  readonly r1: R1Bundle;
  readonly researchSummary: Record<string, unknown>;
  readonly integrity: Record<string, boolean> = {};
  readonly integrityVerified: boolean;
  readonly r2BaseValue: number;
  readonly modelVersion = "1.0.0";

  constructor() {
    const files: Record<string, string> = {
      "phishguard_R2_bundle.joblib": path.join(MODEL_DIR, "phishguard_R2_bundle.joblib"),
      "phishguard_R1_bundle.joblib": path.join(MODEL_DIR, "phishguard_R1_bundle.joblib"),
      "phishguard_features.py": path.join(ML_DIR, "phishguard_features.py"),
      "phishguard_inference.py": path.join(ML_DIR, "phishguard_inference.py"),
    };
    for (const [name, fp] of Object.entries(files)) {
      this.integrity[name] = fs.existsSync(fp) && sha256File(fp) === EXPECTED_SHA256[name];
    }
    for (const must of [
      "phishguard_R2_bundle.joblib",
      "phishguard_features.py",
      "phishguard_inference.py",
    ]) {
      if (!this.integrity[must]) {
        throw new Error(`Model integrity check failed for ${must}; refusing to serve predictions.`);
      }
    }
    this.integrityVerified = Object.values(this.integrity).every(Boolean);

    this.researchSummary = JSON.parse(
      fs.readFileSync(path.join(MODEL_DIR, "research_summary.json"), "utf-8"),
    ) as Record<string, unknown>;

    const loaderScript = path.resolve(ROOT_DIR, "server/load_bundles.py");
    const rawJson = execFileSync("python3", [loaderScript, MODEL_DIR], {
      maxBuffer: 64 * 1024 * 1024,
      encoding: "utf-8",
    });
    const parsed = JSON.parse(rawJson) as { R2: R2Bundle; R1: R1Bundle };
    this.r2 = parsed.R2;
    this.r1 = parsed.R1;

    // Validate exact feature ordering and positive class mapping
    if (JSON.stringify(this.r2.features) !== JSON.stringify([...R2_FEATURES])) {
      throw new Error("R2 feature order mismatch between bundle and extractor");
    }
    if (JSON.stringify(this.r1.features) !== JSON.stringify([...R1_FEATURES])) {
      throw new Error("R1 feature order mismatch between bundle and extractor");
    }
    if (this.r2.positive_class !== 1 || this.r1.positive_class !== 1) {
      throw new Error("Positive class must be 1 (phishing)");
    }

    // Precompute R2 SHAP expected base value (baseline + sum of weighted leaf means)
    let base = this.r2.baseline;
    for (const nodes of this.r2.trees) {
      let leafWeightedSum = 0;
      for (const n of nodes) {
        if (n[6] === 1) leafWeightedSum += n[0] * n[1];
      }
      base += leafWeightedSum / nodes[0][1];
    }
    this.r2BaseValue = base;
  }

  private scoreR2(url: string): { prob: number; features: Record<string, number>; vec: number[] } {
    const features = extractR2(url);
    const vec = R2_FEATURES.map((k) => features[k]);
    let raw = this.r2.baseline;
    for (const nodes of this.r2.trees) {
      let idx = 0;
      while (nodes[idx][6] === 0) {
        idx = vec[nodes[idx][2]] <= nodes[idx][3] ? nodes[idx][4] : nodes[idx][5];
      }
      raw += nodes[idx][0];
    }
    const pRaw = Math.min(Math.max(1 / (1 + Math.exp(-raw)), 1e-6), 1 - 1e-6);
    const logit = Math.log(pRaw / (1 - pRaw));
    const z = this.r2.calibrator.coef * logit + this.r2.calibrator.intercept;
    const prob = 1 / (1 + Math.exp(-z));
    return { prob, features, vec };
  }

  private explainR2(features: Record<string, number>, vec: number[]) {
    const phi = new Array<number>(R2_FEATURES.length).fill(0);
    for (const nodes of this.r2.trees) {
      treeShapOneTree(nodes, vec, phi);
    }
    const contributions = R2_FEATURES.map((f, idx) => ({
      feature: f,
      value: features[f],
      contribution: phi[idx],
    })).sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

    return {
      method: "SHAP TreeExplainer (exact, tree path-dependent)",
      base_value: this.r2BaseValue,
      unit: "log-odds of phishing, before Platt calibration (positive pushes towards phishing)",
      contributions,
    };
  }

  private scoreR1(url: string): { prob: number; features: Record<string, number> } {
    const features = extractR1(url);
    const vec = R1_FEATURES.map((k) => Math.fround(features[k]));
    let sum = 0;
    for (const nodes of this.r1.trees) {
      let idx = 0;
      while (nodes[idx][0] !== -1) {
        idx =
          vec[nodes[idx][2]] <= Math.fround(nodes[idx][3]) ? nodes[idx][0] : nodes[idx][1];
      }
      sum += nodes[idx][4];
    }
    const rawProb = sum / this.r1.trees.length;
    const prob = interpIsotonic(this.r1.calibrator.x, this.r1.calibrator.y, rawProb);
    return { prob, features };
  }

  private formatScore(rep: "R1" | "R2", prob: number, features: Record<string, number>) {
    const meta = rep === "R2" ? this.r2 : this.r1;
    const tier: "HIGH" | "MEDIUM" | "LOWER" =
      prob >= meta.t_high ? "HIGH" : prob >= meta.t_low ? "MEDIUM" : "LOWER";
    const pred = prob >= meta.decision_threshold ? "PHISHING" : "LEGITIMATE";
    const [category, action] = RISK_ACTIONS[tier];
    return {
      representation: rep,
      model_name: MODEL_NAMES[rep],
      prediction: pred as "PHISHING" | "LEGITIMATE",
      prediction_label: (pred === "PHISHING" ? 0 : 1) as 0 | 1,
      phishing_probability: prob,
      legitimate_probability: 1.0 - prob,
      confidence: Math.max(prob, 1.0 - prob),
      risk_level: TIER_TO_LEVEL[tier],
      risk_category: category,
      recommended_action: action,
      features,
    };
  }

  predict(rawUrl: string, includeComparison = true, includeExplanation = true) {
    const t0 = performance.now();
    const url = validateUrl(rawUrl);
    const anatomy = urlAnatomy(url);
    const r2 = this.scoreR2(url);
    const r1 = this.scoreR1(url);
    const main = this.formatScore("R2", r2.prob, r2.features);
    const comp = includeComparison ? this.formatScore("R1", r1.prob, r1.features) : null;
    const [verdict, headline, message] = VERDICT_TEXT[main.risk_level];
    const observations = buildObservations(url, anatomy, r1.features, r2.features);
    const explanation = includeExplanation ? this.explainR2(r2.features, r2.vec) : null;
    const processingMs = Number((performance.now() - t0).toFixed(2));

    return {
      url,
      canonical_url: canonicalizeUrl(url)!,
      verdict,
      headline,
      message,
      prediction: main.prediction,
      prediction_label: main.prediction_label,
      label_convention:
        "PhiUSIIL convention: 0 = phishing, 1 = legitimate (the model internally scores class 1 = phishing)",
      phishing_probability: main.phishing_probability,
      legitimate_probability: main.legitimate_probability,
      confidence: main.confidence,
      confidence_definition:
        "Calibrated probability of the predicted class. It describes the model's estimate for URLs like this one in the research data, not a guarantee about this website.",
      probability_type: this.r2.score_kind,
      risk_level: main.risk_level,
      risk_category: main.risk_category,
      recommended_action: main.recommended_action,
      thresholds: {
        t_low: Number(this.r2.t_low),
        t_high: Number(this.r2.t_high),
        decision_threshold: Number(this.r2.decision_threshold),
      },
      threshold_policy: `Chosen on development data only. HIGH: probability ≥ ${this.r2.t_high.toFixed(3)}, the lowest level at which at least 95% of development URLs were phishing. LOW: probability < ${this.r2.t_low.toFixed(3)}, the highest level below which at most 5% of development phishing fell. MEDIUM: in between.`,
      features: main.features,
      anatomy,
      observations,
      explanation,
      comparison: comp,
      model_name: MODEL_NAMES.R2,
      model_version: this.modelVersion,
      analysis_timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00"),
      processing_ms: Math.max(processingMs, 0.5),
      disclaimer: DISCLAIMER,
    };
  }

  health() {
    return {
      status: "ok",
      model_loaded: true,
      model_name: "HistGradientBoosting (R2, host-normalised)",
      model_version: this.modelVersion,
      feature_count: this.r2.features.length,
      comparison_model_loaded: true,
      integrity_verified: this.integrityVerified,
      explanations_available: true,
    };
  }

  modelInfo() {
    return {
      primary: {
        representation: "R2",
        model_name: MODEL_NAMES.R2,
        features: this.r2.features,
        calibration: this.r2.calibration_method,
        t_low: this.r2.t_low,
        t_high: this.r2.t_high,
        trained_on: this.r2.trained_on,
        params: this.r2.model_params,
      },
      comparison: {
        representation: "R1",
        model_name: MODEL_NAMES.R1,
        features: this.r1.features,
      },
      model_version: this.modelVersion,
      integrity: this.integrity,
      library_versions: this.r2.versions,
    };
  }
}
