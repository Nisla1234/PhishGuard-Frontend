import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { HistoryEntry, PredictResponse } from "../types";
import { read, remove, write } from "../lib/storage";

const HISTORY_KEY = "phishguard.history.v1";
const CURRENT_KEY = "phishguard.current.v1";
const MAX_HISTORY = 100;

interface AppState {
  current: PredictResponse | null;
  setCurrent: (r: PredictResponse) => void;
  history: HistoryEntry[];
  removeEntry: (id: string) => void;
  clearHistory: () => void;
}

const Ctx = createContext<AppState | null>(null);

const toEntry = (r: PredictResponse): HistoryEntry => ({
  id: `${r.analysis_timestamp}-${Math.random().toString(36).slice(2, 8)}`,
  url: r.url,
  domain: r.anatomy.registrable_domain,
  verdict: r.verdict,
  p: r.phishing_probability,
  risk_level: r.risk_level,
  r1_prediction: r.comparison?.prediction,
  r1_p: r.comparison?.phishing_probability,
  at: new Date().toISOString(),
  ms: r.processing_ms,
});

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [current, setCur] = useState<PredictResponse | null>(() => read<PredictResponse | null>(CURRENT_KEY, null, "session"));
  const [history, setHistory] = useState<HistoryEntry[]>(() => read<HistoryEntry[]>(HISTORY_KEY, []));

  const setCurrent = useCallback((r: PredictResponse) => {
    setCur(r);
    write(CURRENT_KEY, r, "session");
    setHistory((h) => {
      const next = [toEntry(r), ...h].slice(0, MAX_HISTORY);
      write(HISTORY_KEY, next);
      return next;
    });
  }, []);

  const removeEntry = useCallback((id: string) => {
    setHistory((h) => {
      const next = h.filter((e) => e.id !== id);
      write(HISTORY_KEY, next);
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    remove(HISTORY_KEY);
  }, []);

  const value = useMemo(() => ({ current, setCurrent, history, removeEntry, clearHistory }), [current, setCurrent, history, removeEntry, clearHistory]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppState() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAppState must be used inside AppStateProvider");
  return v;
}
