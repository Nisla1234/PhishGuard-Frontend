import { Info, TriangleAlert } from "lucide-react";
import type { Observation } from "../types";

export function Observations({ items }: { items: Observation[] }) {
  return (
    <div>
      <ul className="space-y-2">
        {items.map((o) => (
          <li key={o.code} className="flex gap-3 text-sm">
            {o.severity === "warning" ? <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-label="Warning" /> : <Info className="mt-0.5 size-4 shrink-0 text-muted" aria-label="Note" />}
            <span className="text-ink/90">{o.text}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">These describe the URL text. They are not the model's reasons; the SHAP chart shows those.</p>
    </div>
  );
}
