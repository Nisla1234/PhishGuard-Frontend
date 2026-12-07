import type { Anatomy } from "../types";

type Part = { key: string; label: string; text: string; read: boolean };

/**
 * The signature element: the URL split into the parts the parser sees.
 * In "main" mode the parts the host-normalised model ignores are dimmed and struck through.
 */
export function AnatomyStrip({ anatomy, mode = "main", compact = false }: { anatomy: Anatomy; mode?: "main" | "full"; compact?: boolean }) {
  const full = mode === "full";
  const parts: Part[] = [
    { key: "scheme", label: "scheme", text: anatomy.scheme ? `${anatomy.scheme}://` : "", read: full },
    { key: "www", label: "www", text: anatomy.www, read: full },
    { key: "subdomain", label: "subdomain", text: anatomy.subdomain ? `${anatomy.subdomain}.` : "", read: true },
    { key: "name", label: anatomy.is_ip ? "IP address" : "name", text: anatomy.name, read: true },
    { key: "suffix", label: "suffix", text: anatomy.suffix ? `.${anatomy.suffix}` : "", read: full },
    { key: "path", label: "path", text: anatomy.path, read: full },
  ].filter((p) => p.text);

  return (
    <figure className="min-w-0">
      <div className={`flex flex-wrap items-stretch gap-y-3 pb-1 font-mono ${compact ? "text-sm" : "text-base sm:text-lg"}`}>
        {parts.map((p) => (
          <div key={p.key} className="flex min-w-0 flex-col">
            <span
              className={`break-all border-b-2 px-0.5 pb-1 ${
                p.read
                  ? p.key === "name" || p.key === "subdomain"
                    ? "border-blue text-ink"
                    : "border-violet text-ink"
                  : "border-dashed border-line text-muted/60 line-through decoration-muted/40"
              }`}
            >
              {p.text}
            </span>
            {!compact && (
              // Labels never widen a segment, so the URL stays on one line where it fits.
              <span className="relative mt-1 h-4">
                <span className={`absolute left-0.5 whitespace-nowrap text-xs ${p.read ? "text-muted" : "text-muted/60"}`}>
                  {p.text.replace(/[.:/]/g, "").length >= 3 || p.key === "path" || p.key === "www" ? p.label : ""}
                </span>
              </span>
            )}
          </div>
        ))}
      </div>
      {!compact && (
        <figcaption className="mt-3 text-xs text-muted">
          {full
            ? "The full-URL research model reads every character, including the scheme, 'www.' and any trailing slash."
            : "Struck-through parts are removed before the main model reads the URL. It only sees the host core."}
        </figcaption>
      )}
    </figure>
  );
}
