import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Menu, Moon, Sun, X } from "lucide-react";
import { api, apiConfigured } from "../services/api";
import { useTheme } from "../lib/theme";
import type { Health } from "../types";

const NAV = [
  { to: "/analyze", label: "Analyze" },
  { to: "/analysis", label: "Risk analysis" },
  { to: "/analytics", label: "Dashboard" },
  { to: "/how-it-works", label: "How it works" },
  { to: "/research", label: "Research" },
  { to: "/demo", label: "Demo" },
];

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-tight text-ink">
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <path d="M16 4 6.5 7.7v7.2c0 5.9 4 10.9 9.5 12.4 5.5-1.5 9.5-6.5 9.5-12.4V7.7L16 4Z" fill="none" stroke="var(--blue)" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M11 16h3.2M17.2 16h3.8" stroke="var(--ink)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <span className="text-lg">PhishGuard</span>
    </Link>
  );
}

function ApiStatus() {
  const [h, setH] = useState<Health | null>(null);
  const [state, setState] = useState<"checking" | "ok" | "down">("checking");
  useEffect(() => {
    if (!apiConfigured) { setState("down"); return; }
    api.health().then((x) => { setH(x); setState(x.status === "ok" ? "ok" : "down"); }).catch(() => setState("down"));
  }, []);
  const label = state === "ok" ? (h?.integrity_verified ? "Model online, verified" : "Model online") : state === "checking" ? "Connecting to model" : "Model offline";
  const dot = state === "ok" ? "bg-safe" : state === "checking" ? "bg-warn animate-pulse" : "bg-danger";
  return (
    <span className="hidden items-center gap-2 text-xs text-muted xl:flex" title={h ? `${h.model_name}, version ${h.model_version}, ${h.feature_count} inputs` : undefined}>
      <span className={`size-2 rounded-full ${dot}`} aria-hidden />{label}
    </span>
  );
}

export function Layout() {
  const [theme, toggle] = useTheme();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm ${isActive ? "bg-raised text-ink" : "text-muted hover:text-ink"}`;

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-blue focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
      <header className="sticky top-0 z-40 border-b border-line/70 bg-base/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} className={link}>{n.label}</NavLink>)}
          </nav>
          <div className="flex items-center gap-3">
            <ApiStatus />
            <button onClick={toggle} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}>
              {theme === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}
            </button>
            <button onClick={() => setOpen((o) => !o)} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink lg:hidden" aria-expanded={open} aria-controls="mobile-nav" aria-label="Menu">
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        {open && (
          <nav id="mobile-nav" className="border-t border-line px-4 py-3 lg:hidden" aria-label="Main">
            <div className="grid gap-1">
              {NAV.map((n) => <NavLink key={n.to} to={n.to} className={link}>{n.label}</NavLink>)}
            </div>
          </nav>
        )}
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-line/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted sm:px-6 md:flex-row md:items-center md:justify-between">
          <p>PhishGuard: final-year research project, South Eastern University of Sri Lanka.</p>
          <p>Predictions are statistical estimates from URL text. A low score never guarantees a site is safe.</p>
        </div>
      </footer>
    </div>
  );
}
