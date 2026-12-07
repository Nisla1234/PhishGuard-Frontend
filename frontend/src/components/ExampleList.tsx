import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { api, ApiError } from "../services/api";
import type { ExampleGroup } from "../types";
import { defang } from "../lib/format";

/** Example URLs come from the API. Phishing examples are shown defanged and are never links. */
export function useExamples() {
  const [groups, setGroups] = useState<ExampleGroup[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.examples().then(setGroups).catch((e) => setError(e instanceof ApiError ? e.message : "Examples could not be loaded."));
  }, []);
  return { groups, error };
}

const labelText = (l: ExampleGroup["label"]) =>
  l === "phishing" ? "Labelled phishing" : l === "legitimate" ? "Labelled legitimate" : "No dataset label";

export function ExampleList({ onPick, compact }: { onPick: (u: string) => void; compact?: boolean }) {
  const { groups, error } = useExamples();
  if (error) return <p className="text-sm text-muted">{error}</p>;
  if (!groups) return <div className="grid gap-3 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-28" />)}</div>;
  const list = compact ? groups.filter((g) => g.label !== null || g.group.startsWith("Sri")) : groups;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {list.map((g) => (
        <div key={g.group} className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-medium text-ink">{g.group}</h3>
          </div>
          <p className={`mt-0.5 text-xs ${g.label === "phishing" ? "text-danger" : g.label === "legitimate" ? "text-safe" : "text-muted"}`}>
            {g.source.startsWith("No dataset label") ? g.source : `${labelText(g.label)}. ${g.source}`}
          </p>
          <ul className="mt-3 space-y-1">
            {g.urls.slice(0, compact ? 3 : undefined).map((u) => (
              <li key={u}>
                <button onClick={() => onPick(u)} className="group flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-raised"
                  aria-label={`Analyse ${g.label === "phishing" ? defang(u) : u}`}>
                  <Play className="size-3.5 shrink-0 text-muted group-hover:text-blue" aria-hidden />
                  <span className="min-w-0 break-all font-mono text-xs text-ink/90">{g.label === "phishing" ? defang(u) : u}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
