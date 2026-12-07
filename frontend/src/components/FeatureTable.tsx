import type { Contribution } from "../types";
import { FEATURE_INFO, featureName } from "../lib/features";
import { num } from "../lib/format";

export function FeatureTable({ features, contributions, caption }: { features: Record<string, number>; contributions?: Contribution[]; caption: string }) {
  const c = new Map(contributions?.map((x) => [x.feature, x.contribution]) ?? []);
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[520px] text-left text-sm">
        <caption className="border-b border-line bg-raised px-4 py-2.5 text-left text-xs text-muted">{caption}</caption>
        <thead className="text-xs text-muted">
          <tr className="border-b border-line">
            <th scope="col" className="px-4 py-2 font-medium">Input</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Value</th>
            {contributions && <th scope="col" className="px-4 py-2 text-right font-medium">SHAP</th>}
            <th scope="col" className="hidden px-4 py-2 font-medium md:table-cell">Definition</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(features).map(([k, v]) => {
            const s = c.get(k);
            return (
              <tr key={k} className="border-b border-line/60 last:border-0">
                <th scope="row" className="px-4 py-2 font-normal text-ink">
                  {featureName(k)}
                  <span className="block font-mono text-[11px] text-muted">{k}</span>
                </th>
                <td className="px-4 py-2 text-right font-mono text-ink">{num(v)}</td>
                {contributions && (
                  <td className={`px-4 py-2 text-right font-mono ${s === undefined || Math.abs(s) < 0.005 ? "text-muted" : s > 0 ? "text-series-b" : "text-series-a"}`}>
                    {s === undefined ? "–" : `${s >= 0 ? "+" : ""}${s.toFixed(3)}`}
                  </td>
                )}
                <td className="hidden px-4 py-2 text-muted md:table-cell">{FEATURE_INFO[k]?.what}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
