export type Verdict = "PHISHING" | "SUSPICIOUS" | "LEGITIMATE";
export type RiskLevel = "HIGH" | "MEDIUM" | "LOW";

export interface Thresholds { t_low: number; t_high: number; decision_threshold: number }
export interface Anatomy {
  scheme: string; www: string; subdomain: string; name: string; suffix: string; path: string;
  is_ip: boolean; host_core: string; registrable_domain: string;
}
export interface Observation { code: string; text: string; severity: "info" | "notice" | "warning" }
export interface Contribution { feature: string; value: number; contribution: number }
export interface Explanation { method: string; base_value: number; unit: string; contributions: Contribution[] }
export interface ModelScore {
  representation: string; model_name: string; prediction: "PHISHING" | "LEGITIMATE"; prediction_label: 0 | 1;
  phishing_probability: number; legitimate_probability: number; confidence: number;
  risk_level: RiskLevel; risk_category: string; recommended_action: string; features: Record<string, number>;
}
export interface PredictResponse {
  url: string; canonical_url: string; verdict: Verdict; headline: string; message: string;
  prediction: "PHISHING" | "LEGITIMATE"; prediction_label: 0 | 1; label_convention: string;
  phishing_probability: number; legitimate_probability: number; confidence: number; confidence_definition: string;
  probability_type: string; risk_level: RiskLevel; risk_category: string; recommended_action: string;
  thresholds: Thresholds; threshold_policy: string; features: Record<string, number>; anatomy: Anatomy;
  observations: Observation[]; explanation: Explanation | null; comparison: ModelScore | null;
  model_name: string; model_version: string; analysis_timestamp: string; processing_ms: number; disclaimer: string;
}
export interface Health {
  status: string; model_loaded: boolean; model_name: string; model_version: string; feature_count: number;
  comparison_model_loaded: boolean; integrity_verified: boolean; explanations_available: boolean;
}
export interface ExampleGroup { group: string; label: "legitimate" | "phishing" | null; source: string; urls: string[] }

export interface HistoryEntry {
  id: string; url: string; domain: string; verdict: Verdict; p: number; risk_level: RiskLevel;
  r1_prediction?: string; r1_p?: number; at: string; ms: number;
}

/* /research-summary — only the parts the UI reads */
export interface MetricCI { value: number; ci_low: number; ci_high: number }
export interface ResearchSummary {
  _note: string;
  dataset: Record<string, number | string>;
  split: { development_urls: number; test_urls: number; shared_domains_dev_test: number };
  format_shortcut: {
    rule: string; rule_accuracy_full_data: number; rule_accuracy_test: number;
    stress_test: Record<"R1" | "R2", Record<string, number>>;
  };
  selected_models: Record<"R1" | "R2", { model: string; representation: string; test_metrics: Record<string, MetricCI> }>;
  stratified_R2: Record<string, { urls: number; phishing: number; phishing_share: number; roc_auc: number; pr_auc: number; "recall_at_0.5": number; "fp_rate_at_0.5": number }>;
  risk_tiers_test: Record<"R1" | "R2", { tier: string; urls: number; share_of_urls: number; phishing_rate: number | null; share_of_all_phishing: number; share_of_all_legitimate: number }[]>;
  thresholds: Record<"R1" | "R2", { t_low: number; t_high: number }>;
  all_models_test: { representation: string; model: string; accuracy: number; recall: number; specificity: number; mcc: number; roc_auc: number; pr_auc: number; FP: number; FN: number }[];
  sri_lanka: { phiusiil_lk_urls: number; phiusiil_lk_phishing: number; activedns_domains: number; activedns_R2_tier_shares: Record<string, number>; independent_performance: string };
}
