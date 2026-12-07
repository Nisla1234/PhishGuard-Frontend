import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Play } from "lucide-react";
import { api, ApiError } from "../services/api";
import { PageHeader } from "../components/Section";
import { ExampleList, useExamples } from "../components/ExampleList";
import { defang, pct, verdictTone } from "../lib/format";
import type { PredictResponse } from "../types";
import { useToast } from "../state/Toast";

type Row = { url: string; label: string | null; r?: PredictResponse; error?: string };

export default function Demo() {
  const nav = useNavigate();
  const { groups } = useExamples();
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [running, setRunning] = useState(false);

  const runAll = async () => {
    if (!groups) return;
    const list: Row[] = groups.flatMap((g) => g.urls.map((url) => ({ url, label: g.label })));
    setRows(list);
    setRunning(true);
    for (let i = 0; i < list.length; i++) {
      try {
        const r = await api.predict(list[i].url);
        list[i] = { ...list[i], r };
      } catch (e) {
        list[i] = { ...list[i], error: e instanceof ApiError ? e.message : "Failed" };
      }
      setRows([...list]);
    }
    setRunning(false);
    toast(`Checked ${list.length} example URLs`);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <PageHeader title="Demonstration">
        Labelled examples come from the research's locked test set, so their true label is known. The Sri Lankan and shortcut
        examples carry no dataset label; they show behaviour, not accuracy. Phishing addresses are written as hxxp and [.] so they
        cannot be clicked.
      </PageHeader>

      <ExampleList onPick={(u) => nav(`/analyze?url=${encodeURIComponent(u)}`)} />

      <section className="mt-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Run every example</h2>
            <p className="mt-1 text-muted">Sends each URL to the live model and compares the two models side by side.</p>
          </div>
          <button onClick={runAll} disabled={!groups || running} className="inline-flex items-center gap-2 rounded-xl bg-blue px-5 py-3 font-medium text-white hover:brightness-110 disabled:opacity-60">
            {running ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}{running ? "Running" : "Run all examples"}
          </button>
        </div>
        {rows && (
          <div className="mt-6 overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-raised text-xs text-muted"><tr>
                <th className="px-4 py-2.5 font-medium">URL</th><th className="px-4 py-2.5 font-medium">Dataset label</th>
                <th className="px-4 py-2.5 font-medium">PhishGuard verdict</th><th className="px-4 py-2.5 text-right font-medium">Main model</th>
                <th className="px-4 py-2.5 text-right font-medium">Full-URL model</th>
              </tr></thead>
              <tbody>
                {rows.map((row, i) => {
                  const r = row.r;
                  return (
                    <tr key={`${i}-${row.url}`} className="border-t border-line/60">
                      <td className="max-w-[300px] break-all px-4 py-2.5 font-mono text-xs">{row.label === "phishing" ? defang(row.url) : row.url}</td>
                      <td className={`px-4 py-2.5 ${row.label === "phishing" ? "text-danger" : row.label === "legitimate" ? "text-safe" : "text-muted"}`}>{row.label ?? "none"}</td>
                      <td className={`px-4 py-2.5 ${r ? verdictTone[r.verdict].text : "text-muted"}`}>{r ? verdictTone[r.verdict].label : row.error ?? "…"}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{r ? pct(r.phishing_probability) : ""}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-muted">{r?.comparison ? `${r.comparison.prediction === "PHISHING" ? "Phishing" : "Legitimate"} ${pct(r.comparison.phishing_probability)}` : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-4 text-sm text-muted">
          Look at the shortcut rows: the full-URL model flips when only a trailing slash changes, while the main model gives the same
          score. Disagreements with a dataset label are real model errors and are left visible on purpose.
        </p>
      </section>
    </div>
  );
}
