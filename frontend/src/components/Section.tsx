import type { ReactNode } from "react";

export function Panel({ title, intro, children, className = "" }: { title: string; intro?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-line bg-surface p-5 sm:p-6 ${className}`}>
      <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
      {intro && <p className="prose-measure mt-1 text-sm text-muted">{intro}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-8 sm:mb-10">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      {children && <div className="prose-measure mt-3 text-muted">{children}</div>}
    </header>
  );
}

export function ResearchNotice() {
  return (
    <p className="rounded-xl border border-violet/50 bg-violet/10 px-4 py-3 text-sm text-ink">
      Research results from the dissertation's locked test set (47,074 URLs). They describe the model, not this website's traffic, and are not live statistics.
    </p>
  );
}
