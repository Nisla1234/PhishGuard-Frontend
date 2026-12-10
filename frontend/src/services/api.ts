import type { ExampleGroup, Health, PredictResponse, ResearchSummary } from "../types";

/** Resolve the API base URL, falling back to same-origin /api and ignoring foreign loopback URLs (e.g. baked-in 127.0.0.1:8000). */
function resolveApiBase(): string {
  const configured = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "").trim().replace(/\/+$/, "");
  if (!configured) return "/api";
  if (typeof window !== "undefined") {
    try {
      const target = new URL(configured, window.location.origin);
      const isLoopbackTarget =
        target.hostname === "127.0.0.1" ||
        target.hostname === "localhost" ||
        target.hostname === "[::1]";
      if (isLoopbackTarget && target.origin !== window.location.origin) {
        return "/api";
      }
    } catch {
      return "/api";
    }
  }
  return configured;
}

const BASE = resolveApiBase();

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
  const url = `${BASE}${path}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, {
      credentials: "same-origin",
      ...init,
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch (e) {
    clearTimeout(timer);
    if ((e as Error).name === "AbortError") {
      throw new ApiError(`The analysis server at ${url} did not answer in time. Try again in a minute.`, "timeout");
    }
    const reason = e instanceof Error && e.message ? ` (${e.message})` : "";
    console.error(`[PhishGuard API] Request to ${url} failed:`, e);
    throw new ApiError(
      `Can't reach the analysis server at ${url}${reason}. Check your connection or backend server status.`,
      "network",
    );
  }
  clearTimeout(timer);
  const contentType = res.headers.get("content-type") ?? "";
  if (!res.ok) {
    let detail = `The server returned HTTP ${res.status} from ${url}.`;
    try {
      if (contentType.includes("application/json")) {
        const body = await res.json();
        if (typeof body?.detail === "string") detail = body.detail;
      }
    } catch { /* keep default */ }
    if (res.status === 429) detail = "Too many checks in a short time. Wait a minute and try again.";
    console.error(`[PhishGuard API] HTTP ${res.status} from ${url}: ${detail}`);
    throw new ApiError(detail, "http", res.status);
  }
  if (!contentType.includes("application/json")) {
    console.error(`[PhishGuard API] Unexpected non-JSON response (${contentType || "unknown"}) from ${url}`);
    throw new ApiError(
      `The analysis endpoint (${url}) returned ${contentType || "non-JSON content"} instead of a model prediction.`,
      "http",
      res.status,
    );
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<Health>("/health", undefined, 75_000),
  predict: (url: string) => request<PredictResponse>("/predict", { method: "POST", body: JSON.stringify({ url, include_comparison: true, include_explanation: true }) }),
  examples: () => request<ExampleGroup[]>("/examples"),
  researchSummary: () => request<ResearchSummary>("/research-summary"),
};
