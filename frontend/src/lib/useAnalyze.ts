import { useCallback, useRef, useState } from "react";
import { api, ApiError } from "../services/api";
import { useAppState } from "../state/AppState";
import type { PredictResponse } from "../types";

export const MAX_URL_LENGTH = 2048;

/** Quick checks for obvious typing mistakes. The server repeats every check; this never predicts anything. */
export function precheck(raw: string): string | null {
  const u = raw.trim();
  if (!u) return "Enter a URL to analyse.";
  if (u.length > MAX_URL_LENGTH) return `This URL is longer than ${MAX_URL_LENGTH} characters, the maximum PhishGuard accepts.`;
  if (/\s/.test(u)) return "A URL cannot contain spaces. Check for a line break or a space in the middle.";
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(u)?.[1]?.toLowerCase();
  if (scheme && !["http", "https"].includes(scheme) && !/^[^/]+:\d+/.test(u)) return "Only web addresses starting with http:// or https:// can be analysed.";
  return null;
}

export function useAnalyze() {
  const { setCurrent } = useAppState();
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictResponse | null>(null);
  const seq = useRef(0);

  const analyze = useCallback(async (raw: string) => {
    const problem = precheck(raw);
    if (problem) { setError(problem); return null; }
    const id = ++seq.current;
    setLoading(true); setError(null); setSlow(false);
    const slowTimer = setTimeout(() => setSlow(true), 4000);
    try {
      const r = await api.predict(raw.trim());
      if (id !== seq.current) return null;
      setResult(r);
      setCurrent(r);
      return r;
    } catch (e) {
      if (id === seq.current) setError(e instanceof ApiError ? e.message : "Something went wrong while analysing the URL. Try again.");
      return null;
    } finally {
      clearTimeout(slowTimer);
      if (id === seq.current) { setLoading(false); setSlow(false); }
    }
  }, [setCurrent]);

  return { analyze, loading, slow, error, setError, result, setResult };
}
