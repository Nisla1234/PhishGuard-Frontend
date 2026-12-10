import type { ExampleGroup, Health, PredictResponse, ResearchSummary } from "../types";

/** The API address defaults to /api (same-origin Express server) when VITE_API_BASE_URL is not set. */
const BASE = (((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "").trim() || "/api").replace(/\/+$/, "");

export class ApiError extends Error {
  status?: number;
  kind: "config" | "network" | "timeout" | "http";
  constructor(message: string, kind: ApiError["kind"], status?: number) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

export const apiConfigured = BASE.length > 0;
export const apiBase = BASE;

async function request<T>(path: string, init?: RequestInit, timeoutMs = 75_000): Promise<T> {
  if (!BASE) throw new ApiError("The API address is not configured. Set VITE_API_BASE_URL and rebuild the site.", "config");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, signal: ctrl.signal, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  } catch (e) {
    clearTimeout(timer);
    if ((e as Error).name === "AbortError") throw new ApiError("The analysis server did not answer in time. Try again in a minute.", "timeout");
    throw new ApiError("Can't reach the analysis server. Check your connection, or start the backend if you are running locally.", "network");
  }
  clearTimeout(timer);
  if (!res.ok) {
    let detail = `The server returned an error (${res.status}).`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch { /* keep default */ }
    if (res.status === 429) detail = "Too many checks in a short time. Wait a minute and try again.";
    throw new ApiError(detail, "http", res.status);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<Health>("/health", undefined, 75_000),
  predict: (url: string) => request<PredictResponse>("/predict", { method: "POST", body: JSON.stringify({ url, include_comparison: true, include_explanation: true }) }),
  examples: () => request<ExampleGroup[]>("/examples"),
  researchSummary: () => request<ResearchSummary>("/research-summary"),
};
