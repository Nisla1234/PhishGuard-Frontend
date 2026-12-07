/** Browser storage can be missing or full; every access is guarded. */
export function read<T>(key: string, fallback: T, store: "local" | "session" = "local"): T {
  try {
    const s = (store === "local" ? localStorage : sessionStorage).getItem(key);
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function write(key: string, value: unknown, store: "local" | "session" = "local") {
  try {
    (store === "local" ? localStorage : sessionStorage).setItem(key, JSON.stringify(value));
  } catch { /* storage unavailable: keep working in memory */ }
}
export function remove(key: string, store: "local" | "session" = "local") {
  try { (store === "local" ? localStorage : sessionStorage).removeItem(key); } catch { /* ignore */ }
}
