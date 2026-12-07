import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import { Download, RotateCw, Trash2, X } from "lucide-react";
import { useAppState } from "../state/AppState";
import { PageHeader, Panel } from "../components/Section";
import { defang, pct, shortTime, verdictTone } from "../lib/format";
import type { HistoryEntry, Verdict } from "../types";
import { useToast } from "../state/Toast";

// Thresholds travel with every result; the most recent result supplies them for the chart bands.
export default function Analytics() {
  const { history, clearHistory, removeEntry, current } = useAppState();
  const nav = useNavigate();
  const toast = useToast();
  const t = current?.thresholds;

  const stats = useMemo(() => {
    const by: Record<Verdict, number> = { PHISHING: 0, SUSPICIOUS: 0, LEGITIMATE: 0 };
    history.forEach((h) => { by[h.verdict] += 1; });
    const n = history.length;
    const disagree = history.filter((h) => h.r1_prediction && (h.r1_prediction === "PHISHING") !== (h.p >= 0.5)).length;
    const avgMs = n ? history.reduce((s, h) => s + h.ms, 0) / n : 0;
    return { by, n, disagree, avgMs };
  }, [history]);

  const points = [...history].reverse().map((h, i) => ({ ...h, i: i + 1 }));
  const exportHistory = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(history, null, 2)], { type: "application/json" }));
    a.download = "phishguard-session-history.json";
    a.click();
    toast("Session history downloaded");
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <PageHeader title="Security dashboard">
        Your checks in this browser. Nothing here is sent anywhere or shared between visitors; the history lives in this
        browser's storage until you clear it.
      </PageHeader>

      {stats.n === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-8">
          <h2 className="text-lg font-semibold">No checks yet</h2>
          <p className="mt-1 text-muted">Each URL you analyse is added here, with its verdict and score.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/analyze" className="rounded-xl bg-blue px-5 py-3 font-medium text-white hover:brightness-110">Analyze a URL</Link>
            <Link to="/demo" className="rounded-xl border border-line px-5 py-3 font-medium hover:border-blue/70">Run the demo set</Link>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <Stat label="URLs checked" value={String(stats.n)} />
            {(["PHISHING", "SUSPICIOUS", "LEGITIMATE"] as Verdict[]).map((v) => (
              <Stat key={v} label={verdictTone[v].label} value={String(stats.by[v])} tone={verdictTone[v].text} sub={pct(stats.by[v] / stats.n, 0)} />
            ))}
            <Stat label="Models disagree" value={String(stats.disagree)} sub="main vs full-URL" />
          </div>

          <Panel title="Scores in the order you checked them" intro="Each dot is one check. The bands are the published review and high-risk thresholds.">
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                  <CartesianGrid vertical={false} />
                  {t && <ReferenceArea y1={0} y2={t.t_low} fill="var(--green)" fillOpacity={0.07} />}
                  {t && <ReferenceArea y1={t.t_low} y2={t.t_high} fill="var(--amber)" fillOpacity={0.07} />}
                  {t && <ReferenceArea y1={t.t_high} y2={1} fill="var(--red)" fillOpacity={0.07} />}
                  {t && <ReferenceLine y={t.t_low} stroke="var(--amber)" strokeDasharray="4 4" />}
                  {t && <ReferenceLine y={t.t_high} stroke="var(--red)" strokeDasharray="4 4" />}
                  <XAxis dataKey="i" type="number" name="Check" allowDecimals={false} domain={[0, "dataMax + 1"]} axisLine={false} tickLine={false} />
                  <YAxis dataKey="p" type="number" name="Phishing probability" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} axisLine={false} tickLine={false} width={40} />
                  <Tooltip cursor={{ strokeDasharray: "3 3", stroke: "var(--muted)" }} content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload as HistoryEntry & { i: number };
                    return (
                      <div className="max-w-xs rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg">
                        <div className="break-all font-mono text-ink">{d.verdict === "PHISHING" ? defang(d.url) : d.url}</div>
                        <div className={verdictTone[d.verdict].text}>{verdictTone[d.verdict].label}, {pct(d.p)}</div>
                      </div>
                    );
                  }} />
                  <Scatter data={points} fill="var(--blue)" stroke="var(--surface)" strokeWidth={2} isAnimationActive={false} shape={(props: unknown) => {
                    const { cx, cy, payload } = props as { cx: number; cy: number; payload: HistoryEntry };
                    const fill = payload.verdict === "PHISHING" ? "var(--red)" : payload.verdict === "SUSPICIOUS" ? "var(--amber)" : "var(--green)";
                    return <circle cx={cx} cy={cy} r={6} fill={fill} stroke="var(--surface)" strokeWidth={2} />;
                  }} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-muted">Average processing time {stats.avgMs.toFixed(0)} ms per check, measured on the server.</p>
          </Panel>

          <section className="rounded-2xl border border-line bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5">
              <h3 className="text-lg font-semibold">History</h3>
              <div className="flex gap-2">
                <button onClick={exportHistory} className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm hover:border-blue/70"><Download className="size-4" />Export</button>
                <button onClick={() => { clearHistory(); toast("History cleared"); }} className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm hover:border-danger"><Trash2 className="size-4" />Clear history</button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr className="border-b border-line">
                    <th className="px-5 py-2 font-medium">Time</th><th className="px-5 py-2 font-medium">URL</th>
                    <th className="px-5 py-2 font-medium">Verdict</th><th className="px-5 py-2 text-right font-medium">Main model</th>
                    <th className="px-5 py-2 text-right font-medium">Full-URL model</th><th className="px-5 py-2"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.id} className="border-b border-line/60 last:border-0">
                      <td className="px-5 py-2.5 font-mono text-xs text-muted">{shortTime(h.at)}</td>
                      <td className="max-w-[320px] break-all px-5 py-2.5 font-mono text-xs">{h.verdict === "PHISHING" ? defang(h.url) : h.url}</td>
                      <td className={`px-5 py-2.5 ${verdictTone[h.verdict].text}`}>{verdictTone[h.verdict].label}</td>
                      <td className="px-5 py-2.5 text-right font-mono">{pct(h.p)}</td>
                      <td className="px-5 py-2.5 text-right font-mono text-muted">{h.r1_p !== undefined ? pct(h.r1_p) : "–"}</td>
                      <td className="px-5 py-2.5 text-right">
                        <button onClick={() => nav(`/analyze?url=${encodeURIComponent(h.url)}`)} className="rounded p-1.5 text-muted hover:text-ink" aria-label="Analyse again" title="Analyse again"><RotateCw className="size-4" /></button>
                        <button onClick={() => removeEntry(h.id)} className="rounded p-1.5 text-muted hover:text-danger" aria-label="Remove from history" title="Remove"><X className="size-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      <section className="mt-10 rounded-2xl border border-violet/40 bg-violet/5 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Looking for model accuracy?</h2>
        <p className="prose-measure mt-1 text-sm text-muted">
          The dashboard above only counts your own checks. How well the model performs was measured once, on the dissertation's
          locked test set, and is reported separately.
        </p>
        <Link to="/research" className="mt-3 inline-block text-sm text-blue hover:underline">Open the research results</Link>
      </section>
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="text-sm text-muted">{label}</div>
      <div className={`mt-1 font-mono text-3xl ${tone ?? "text-ink"}`}>{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}
