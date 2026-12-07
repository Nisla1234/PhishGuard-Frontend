import { useState } from "react";
import { Copy, FileDown, FileJson, Link2 } from "lucide-react";
import type { PredictResponse } from "../types";
import { downloadJSON, downloadPDF, summaryText } from "../lib/report";
import { useToast } from "../state/Toast";

export function ResultActions({ r }: { r: PredictResponse }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const copy = async (text: string, done: string) => {
    try { await navigator.clipboard.writeText(text); toast(done); } catch { toast("Your browser blocked clipboard access. Select the text and copy it manually.", "error"); }
  };
  const btn = "inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink hover:border-blue/70 disabled:opacity-50";
  return (
    <div className="flex flex-wrap gap-2">
      <button className={btn} onClick={() => copy(r.url, "URL copied")}><Link2 className="size-4" />Copy URL</button>
      <button className={btn} onClick={() => copy(summaryText(r), "Result copied")}><Copy className="size-4" />Copy result</button>
      <button className={btn} onClick={() => { downloadJSON(r); toast("JSON report downloaded"); }}><FileJson className="size-4" />Download JSON</button>
      <button className={btn} disabled={busy} onClick={async () => {
        setBusy(true);
        try { await downloadPDF(r); toast("PDF report downloaded"); } catch { toast("The PDF could not be created. Download the JSON report instead.", "error"); } finally { setBusy(false); }
      }}><FileDown className="size-4" />{busy ? "Creating PDF" : "Download PDF"}</button>
    </div>
  );
}
