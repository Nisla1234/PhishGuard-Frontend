import { Bar, BarChart, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Explanation } from "../types";
import { featureName } from "../lib/features";
import { num } from "../lib/format";

/**
 * Diverging bars: SHAP contribution of each input to the log-odds of phishing.
 * Direction is shown by colour, by side of the zero line and by the signed value, never colour alone.
 */
export function ShapChart({ explanation, limit = 8 }: { explanation: Explanation; limit?: number }) {
  const narrow = typeof window !== "undefined" && window.innerWidth < 640;
  const rows = explanation.contributions
    .filter((c) => Math.abs(c.contribution) > 1e-6)
    .slice(0, limit)
    .map((c) => ({ ...c, name: featureName(c.feature) }));
  const max = Math.ceil(Math.max(0.5, ...rows.map((r) => Math.abs(r.contribution))) * 2) / 2;
  const ticks = [-max, -max / 2, 0, max / 2, max];
  if (!rows.length) return <p className="text-sm text-muted">Every input sat at its baseline for this URL.</p>;
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm bg-series-b" />Pushes towards phishing (+)</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm bg-series-a" />Pushes towards legitimate (−)</span>
      </div>
      <div style={{ height: rows.length * 34 + 30 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ left: 4, right: 52, top: 4, bottom: 4 }} barCategoryGap={8}>
            <XAxis type="number" domain={[-max, max]} ticks={ticks} tickFormatter={(v: number) => (v > 0 ? `+${v}` : String(v))} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" width={narrow ? 112 : 170} tick={{ fontSize: narrow ? 11 : 12 }} axisLine={false} tickLine={false} />
            <ReferenceLine x={0} stroke="var(--muted)" />
            <Tooltip
              cursor={{ fill: "var(--raised)" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as (typeof rows)[number];
                return (
                  <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg">
                    <div className="font-medium text-ink">{d.name}</div>
                    <div className="text-muted">Value <span className="font-mono text-ink">{num(d.value)}</span></div>
                    <div className="text-muted">Contribution <span className="font-mono text-ink">{d.contribution >= 0 ? "+" : ""}{d.contribution.toFixed(3)}</span> log-odds</div>
                  </div>
                );
              }}
            />
            <Bar dataKey="contribution" radius={4} isAnimationActive={false}>
              <LabelList dataKey="contribution" content={(props: unknown) => {
                const { x, y, width, height, value } = props as { x: number; y: number; width: number; height: number; value: number };
                const left = Math.min(x, x + width), right = Math.max(x, x + width);
                const pos = value >= 0;
                return (
                  <text x={pos ? right + 5 : left - 5} y={y + height / 2} dy={4} textAnchor={pos ? "start" : "end"} fontSize={11} fill="var(--ink)" fontFamily="var(--font-mono)">
                    {`${pos ? "+" : ""}${value.toFixed(2)}`}
                  </text>
                );
              }} />
              {rows.map((r) => <Cell key={r.feature} fill={r.contribution >= 0 ? "var(--series-b)" : "var(--series-a)"} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-muted">
        {explanation.method}. Units: {explanation.unit}. Starting point (average log-odds) {explanation.base_value.toFixed(3)}.
      </p>
    </div>
  );
}
