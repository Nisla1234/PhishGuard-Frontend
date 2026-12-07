import { useRef } from "react";
import { ClipboardPaste, Loader2, Search, X } from "lucide-react";
import { useToast } from "../state/Toast";

export function UrlInput({ value, onChange, onSubmit, loading, error }: {
  value: string; onChange: (v: string) => void; onSubmit: () => void; loading: boolean; error: string | null;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      onChange(t.trim());
      ref.current?.focus();
    } catch {
      toast("Your browser blocked clipboard access. Paste with Ctrl+V instead.", "error");
    }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} noValidate>
      <label htmlFor="url" className="mb-2 block text-sm text-muted">Web address to check</label>
      <div className={`flex flex-col gap-2 rounded-2xl border bg-surface p-2 sm:flex-row sm:items-center ${error ? "border-danger" : "border-line focus-within:border-blue"}`}>
        <div className="flex min-w-0 flex-1 items-center">
          <input
            id="url" ref={ref} value={value} onChange={(e) => onChange(e.target.value)}
            placeholder="https://www.example.com/login" autoComplete="off" spellCheck={false} inputMode="url"
            aria-invalid={!!error} aria-describedby={error ? "url-error" : "url-help"}
            className="min-w-0 flex-1 bg-transparent px-3 py-2.5 font-mono text-base text-ink placeholder:text-muted/60 focus:outline-none"
          />
          {value && (
            <button type="button" onClick={() => { onChange(""); ref.current?.focus(); }} className="rounded-md p-2 text-muted hover:text-ink" aria-label="Clear URL">
              <X className="size-4" />
            </button>
          )}
          <button type="button" onClick={paste} className="rounded-md p-2 text-muted hover:text-ink" aria-label="Paste from clipboard" title="Paste">
            <ClipboardPaste className="size-4" />
          </button>
        </div>
        <button type="submit" disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue px-5 py-2.5 font-medium text-white hover:brightness-110 disabled:opacity-70">
          {loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
          {loading ? "Analysing" : "Analyze URL"}
        </button>
      </div>
      {error ? (
        <p id="url-error" role="alert" className="mt-2 text-sm text-danger">{error}</p>
      ) : (
        <p id="url-help" className="mt-2 text-sm text-muted">The address is read as text only. PhishGuard never opens the website, looks up its DNS or downloads its pages.</p>
      )}
    </form>
  );
}
