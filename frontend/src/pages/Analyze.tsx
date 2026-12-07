import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertOctagon, ArrowRight } from "lucide-react";
import { UrlInput } from "../components/UrlInput";
import { useAnalyze } from "../lib/useAnalyze";
import { ResultSkeleton } from "../components/Skeleton";
import { VerdictPanel } from "../components/VerdictPanel";
import { AnatomyStrip } from "../components/AnatomyStrip";
import { ShapChart } from "../components/ShapChart";
import { ComparisonPanel } from "../components/ComparisonPanel";
import { ResultActions } from "../components/ResultActions";
import { Panel } from "../components/Section";
import { ExampleList } from "../components/ExampleList";
import { useAppState } from "../state/AppState";

export default function Analyze() {
  const [params, setParams] = useSearchParams();
  const { current } = useAppState();
  const [url, setUrl] = useState(params.get("url") ?? "");
  const { analyze, loading, slow, error, setError, result } = useAnalyze();
  const ran = useRef(false);
  const shown = result ?? (params.get("url") ? null : current);

  useEffect(() => {
    const q = params.get("url");
    if (q && !ran.current) {
      ran.current = true;
      analyze(q);
    }
  }, [params, analyze]);

  const run = (u = url) => {
    setUrl(u);
    setParams(u ? { url: u } : {}, { replace: true });
    analyze(u);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Analyze a URL</h1>
      <div className="mt-6 max-w-3xl">
        <UrlInput value={url} onChange={(v) => { setUrl(v); if (error) setError(null); }} onSubmit={() => run()} loading={loading} error={error && !loading ? error : null} />
      </div>

      <div className="mt-10">
        {loading ? (
          <ResultSkeleton slow={slow} />
        ) : shown ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 break-all font-mono text-sm text-muted">{shown.url}</p>
              <ResultActions r={shown} />
            </div>
            <VerdictPanel r={shown} />
            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="What the model read" intro={<>Registrable domain <span className="font-mono text-ink">{shown.anatomy.registrable_domain || "none"}</span>; host core <span className="font-mono text-ink">{shown.anatomy.host_core}</span>.</>}>
                <AnatomyStrip anatomy={shown.anatomy} />
              </Panel>
              <Panel title="Why the model scored it this way" intro="The inputs that moved this score most, measured with SHAP.">
                {shown.explanation ? <ShapChart explanation={shown.explanation} limit={5} /> : <p className="text-sm text-muted">Explanations are switched off on this server.</p>}
              </Panel>
            </div>
            <ComparisonPanel r={shown} />
            <Link to="/analysis" className="inline-flex items-center gap-2 rounded-xl border border-line px-5 py-3 font-medium hover:border-blue/70">
              Open the full risk analysis <ArrowRight className="size-4" />
            </Link>
          </div>
        ) : error ? null : (
          <EmptyState onPick={run} />
        )}
        {error && !loading && !shown && (
          <div className="mt-2 flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-sm">
            <AlertOctagon className="mt-0.5 size-4 shrink-0 text-danger" />
            <div>
              <p className="text-ink">No result yet.</p>
              <p className="text-muted">Fix the address above and press Analyze URL, or pick one of the examples on the Demo page.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState({ onPick }: { onPick: (u: string) => void }) {
  return (
    <div className="rounded-2xl border border-dashed border-line p-6">
      <h2 className="text-lg font-semibold">Nothing analysed yet</h2>
      <p className="mt-1 text-sm text-muted">Paste a link above, or start with a URL whose label is known from the research test set.</p>
      <div className="mt-5">
        <ExampleList onPick={onPick} compact />
      </div>
    </div>
  );
}
