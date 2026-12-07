import { useEffect, useState } from "react";
import { read, write } from "./storage";

export type Theme = "dark" | "light";
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme as Theme) || read<Theme>("phishguard.theme", "dark"));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const toggle = () =>
    setTheme((t) => {
      const next = t === "dark" ? "light" : "dark";
      try { localStorage.setItem("phishguard.theme", next); } catch { write("phishguard.theme", next); }
      return next;
    });
  return [theme, toggle];
}

/** Read a CSS custom property so charts follow the active theme. */
export const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
