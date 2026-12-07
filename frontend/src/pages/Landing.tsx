import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { EyeOff, Gauge, Microscope } from "lucide-react";

const DEMO = [
  { text: "https://", label: "scheme", kept: false },
  { text: "www.", label: "www", kept: false },
  { text: "seusl", label: "host core", kept: true },
  { text: ".ac.lk", label: "suffix", kept: false },
  { text: "/", label: "path", kept: false },
];

/** The hero's single orchestrated moment: a URL is laid out, then the parts the model ignores fall away. */
function HeroAnatomy() {
  const reduce = useReducedMotion();
  return (
    <div className="rounded-2xl border border-line bg-surface/80 p-5 shadow-2xl shadow-black/20 backdrop-blur sm:p-7">
      <p className="text-sm text-muted">What the model reads from a URL</p>
      <div className="mt-5 flex flex-wrap items-end font-mono text-2xl sm:text-3xl">
        {DEMO.map((s, i) => (
          <div key={s.label} className="flex flex-col">
            <motion.span
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={reduce ? undefined : { opacity: s.kept ? 1 : [0, 1, 1, 0.35], y: 0 }}
              transition={{ duration: s.kept ? 0.4 : 1.8, delay: 0.25 + i * 0.12, times: s.kept ? undefined : [0, 0.2, 0.65, 1] }}
              className={`border-b-2 px-0.5 pb-1 ${s.kept ? "border-blue text-ink" : "border-dashed border-line text-muted line-through decoration-muted/50"}`}
              style={reduce && !s.kept ? { opacity: 0.35 } : undefined}
            >
              {s.text}
            </motion.span>
            <span className="relative mt-1.5 h-4">
              <span className={`absolute left-0.5 whitespace-nowrap text-xs ${s.kept ? "text-blue" : "text-muted/70"}`}>{s.label}</span>
            </span>
          </div>
        ))}
      </div>
      <p className="mt-6 text-sm text-muted">
        Fourteen measurements of <span className="font-mono text-ink">seusl</span> go to the model: length, labels, digits,
        hyphens, entropy, consonant runs, lure words. The scheme, <span className="font-mono">www.</span>, suffix and path are
        dropped, so the way a link is written cannot sway the answer.
      </p>
    </div>
  );
}

export default function Landing() {
  const [url, setUrl] = useState("");
  const nav = useNavigate();
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-24">
          <div>
            <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.4rem]">
              Protect Your Digital World with Intelligent URL Detection
            </h1>
            <p className="prose-measure mt-5 text-lg text-muted">
              Paste a link and PhishGuard estimates its phishing risk from the address alone. The website is never visited, so
              checking a suspicious link is safe.
            </p>
            <form
              className="mt-8 flex max-w-xl flex-col gap-2 sm:flex-row"
              onSubmit={(e) => { e.preventDefault(); nav(url.trim() ? `/analyze?url=${encodeURIComponent(url.trim())}` : "/analyze"); }}
            >
              <label htmlFor="hero-url" className="sr-only">URL to analyse</label>
              <input id="hero-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Paste a link to check"
                spellCheck={false} autoComplete="off"
                className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-4 py-3 font-mono text-ink placeholder:text-muted/60 focus:border-blue focus:outline-none" />
              <button type="submit" className="rounded-xl bg-blue px-5 py-3 font-medium text-white hover:brightness-110">Analyze a URL</button>
            </form>
            <div className="mt-4">
              <Link to="/analytics" className="inline-flex rounded-xl border border-line px-5 py-3 font-medium text-ink hover:border-blue/70">
                Explore Security Dashboard
              </Link>
            </div>
          </div>
          <HeroAnatomy />
        </div>
      </section>

      <section className="border-t border-line/70">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-3">
          <div>
            <Gauge className="size-6 text-blue" aria-hidden />
            <h2 className="mt-3 text-xl font-semibold">Three answers, not two</h2>
            <p className="mt-2 text-muted">
              Below a probability of 0.182 the result is <span className="text-safe">legitimate</span>. From 0.676 it is
              <span className="text-danger"> phishing</span>. In between, PhishGuard says <span className="text-warn">suspicious</span> and
              asks you to check the site yourself. Both cut-offs were fixed on development data before testing.
            </p>
          </div>
          <div>
            <Microscope className="size-6 text-violet" aria-hidden />
            <h2 className="mt-3 text-xl font-semibold">Honest about its accuracy</h2>
            <p className="mt-2 text-muted">
              A full-URL model scored 0.997 ROC-AUC in the research, but a one-line rule about <span className="font-mono">https://www.</span> was
              already right 99.7% of the time. The model used here ignores that pattern and scores 0.844 on the same test set:
              lower, and earned from the domain name itself.
            </p>
            <Link to="/research" className="mt-3 inline-block text-sm text-blue hover:underline">Read the research results</Link>
          </div>
          <div>
            <EyeOff className="size-6 text-muted" aria-hidden />
            <h2 className="mt-3 text-xl font-semibold">Nothing is fetched</h2>
            <p className="mt-2 text-muted">
              No page download, no DNS lookup, no reputation service. That keeps checks private and instant, and it also means a
              clean-looking address on a compromised site will not be caught.
            </p>
            <Link to="/how-it-works" className="mt-3 inline-block text-sm text-blue hover:underline">See how a check works</Link>
          </div>
        </div>
      </section>
    </>
  );
}
