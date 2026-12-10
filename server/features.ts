import net from "node:net";
import { parse as parseTld } from "tldts";

export const FEATURE_EXTRACTOR_VERSION = "1.0.0";
export const MAX_URL_LENGTH = Number(process.env.PHISHGUARD_MAX_URL_LENGTH || "2048");

export const SUSPICIOUS_KEYWORDS = [
  "login",
  "signin",
  "verify",
  "account",
  "update",
  "secure",
  "banking",
  "confirm",
  "password",
  "webscr",
  "ebayisapi",
  "otp",
  "wallet",
  "support",
  "billing",
] as const;

export const SPECIAL_CHARS = new Set("@?=&%!~*+$#;,");

export const R1_FEATURES = [
  "url_length",
  "hostname_length",
  "path_length",
  "query_length",
  "tld_length",
  "subdomain_count",
  "path_depth",
  "query_param_count",
  "dot_count",
  "hyphen_count",
  "underscore_count",
  "slash_count",
  "special_char_count",
  "digit_count",
  "digit_ratio",
  "letter_ratio",
  "hostname_url_ratio",
  "url_entropy",
  "is_https",
  "has_ip_address",
  "has_at_symbol",
  "has_double_slash_redirect",
  "has_punycode",
  "suspicious_keyword_count",
] as const;

export const R2_FEATURES = [
  "core_length",
  "label_count",
  "subdomain_count",
  "hyphen_count",
  "digit_count",
  "digit_ratio",
  "max_label_length",
  "mean_label_length",
  "core_entropy",
  "max_consonant_run",
  "vowel_ratio",
  "has_ip_address",
  "has_punycode",
  "suspicious_keyword_count",
] as const;

export class InvalidURL extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidURL";
  }
}

const SCHEME_PREFIX_RE = /^([a-zA-Z][a-zA-Z0-9+.\-]*):\/\//;
const OTHER_SCHEME_RE = /^(javascript|data|file|ftp|mailto|blob|about|vbscript|chrome|tel|sms):/i;
const HOST_RE = /^[\p{L}\p{N}_.\-]+$/u;
const OBFUSCATED_IPV4_RE = /^(0x[0-9a-f]+|\d+)(\.(0x[0-9a-f]+|\d+)){0,3}$/;

export interface ParsedUrl {
  scheme: string;
  netloc: string;
  host: string;
  path: string;
  query: string;
  fragment: string;
}

export interface DomainParts {
  subdomain: string;
  domain: string;
  suffix: string;
  registrable: string;
}

export interface Anatomy {
  scheme: string;
  www: string;
  subdomain: string;
  name: string;
  suffix: string;
  path: string;
  is_ip: boolean;
  host_core: string;
  registrable_domain: string;
}

export interface Observation {
  code: string;
  text: string;
  severity: "info" | "notice" | "warning";
}

export function canonicalizeUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let u = raw.trim();
  if (!u) return null;
  if (/\s/.test(u)) {
    u = u.replace(/ /g, "%20");
  }
  if (!SCHEME_PREFIX_RE.test(u)) {
    u = "http://" + u;
  }
  const idx = u.indexOf("://");
  const scheme = u.slice(0, idx);
  const rest = u.slice(idx + 3);
  const m = /[/?#]/.exec(rest);
  const authority = m ? rest.slice(0, m.index) : rest;
  const tail = m ? rest.slice(m.index) : "";
  return `${scheme.toLowerCase()}://${authority.toLowerCase()}${tail}`;
}

function fallbackSplit(u: string) {
  const idx = u.indexOf("://");
  const scheme = idx >= 0 ? u.slice(0, idx) : "";
  const rest = idx >= 0 ? u.slice(idx + 3) : u;
  const m = /[/?#]/.exec(rest);
  const netloc = m ? rest.slice(0, m.index) : rest;
  let path = m ? rest.slice(m.index) : "";
  let query = "";
  let frag = "";
  const hashIdx = path.indexOf("#");
  if (hashIdx >= 0) {
    frag = path.slice(hashIdx + 1);
    path = path.slice(0, hashIdx);
  }
  const qIdx = path.indexOf("?");
  if (qIdx >= 0) {
    query = path.slice(qIdx + 1);
    path = path.slice(0, qIdx);
  }
  return { scheme, netloc, path, query, frag };
}

export function parseUrl(u: string): ParsedUrl {
  let scheme = "";
  let netloc = "";
  let path = "";
  let query = "";
  let frag = "";
  try {
    const parsed = new URL(u);
    scheme = parsed.protocol.replace(/:$/, "");
    // Reconstruct raw netloc from original URL string so percent/case/userinfo matches urlsplit
    const afterScheme = u.includes("://") ? u.slice(u.indexOf("://") + 3) : u;
    const m = /[/?#]/.exec(afterScheme);
    netloc = m ? afterScheme.slice(0, m.index) : afterScheme;
    const fb = fallbackSplit(u);
    path = fb.path;
    query = fb.query;
    frag = fb.frag;
  } catch {
    const fb = fallbackSplit(u);
    scheme = fb.scheme;
    netloc = fb.netloc;
    path = fb.path;
    query = fb.query;
    frag = fb.frag;
  }
  const atIdx = netloc.lastIndexOf("@");
  let host = atIdx >= 0 ? netloc.slice(atIdx + 1) : netloc;
  if (host.startsWith("[")) {
    const close = host.indexOf("]");
    host = close >= 0 ? host.slice(1, close) : host.slice(1);
  } else {
    const colon = host.indexOf(":");
    if (colon >= 0) host = host.slice(0, colon);
  }
  host = host.replace(/^\.+|\.+$/g, "").toLowerCase();
  return {
    scheme: scheme.toLowerCase(),
    netloc,
    host,
    path,
    query,
    fragment: frag,
  };
}

export function isIp(host: string): boolean {
  if (!host) return false;
  if (net.isIP(host) !== 0) return true;
  return OBFUSCATED_IPV4_RE.test(host);
}

export function splitDomain(host: string): DomainParts {
  if (!host || isIp(host)) {
    return { subdomain: "", domain: host, suffix: "", registrable: host };
  }
  const t = parseTld(host, { allowPrivateDomains: false });
  return {
    subdomain: t.subdomain ?? "",
    domain: t.domainWithoutSuffix ?? "",
    suffix: t.publicSuffix ?? "",
    registrable: t.domain || host,
  };
}

export function validateUrl(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new InvalidURL("Enter a URL as text.");
  }
  const u = raw.trim();
  if (!u) {
    throw new InvalidURL("Enter a URL to analyse.");
  }
  if (u.length > MAX_URL_LENGTH) {
    throw new InvalidURL(
      `This URL is longer than ${MAX_URL_LENGTH} characters, the maximum PhishGuard accepts.`,
    );
  }
  for (let i = 0; i < u.length; i++) {
    const code = u.charCodeAt(i);
    if (code < 32 || code === 127 || /\s/.test(u[i])) {
      throw new InvalidURL(
        "URLs cannot contain spaces or control characters. Check that you pasted a single URL.",
      );
    }
  }
  const m = SCHEME_PREFIX_RE.exec(u);
  if (m && m[1].toLowerCase() !== "http" && m[1].toLowerCase() !== "https") {
    throw new InvalidURL("Only http:// and https:// web addresses can be analysed.");
  }
  if (!m && OTHER_SCHEME_RE.test(u)) {
    throw new InvalidURL("Only http:// and https:// web addresses can be analysed.");
  }
  const cu = canonicalizeUrl(u);
  if (cu === null) {
    throw new InvalidURL("This does not look like a web address.");
  }
  const host = parseUrl(cu).host;
  if (!host || !HOST_RE.test(host) || host.includes("..")) {
    throw new InvalidURL("The web address has no valid host name (for example, example.com).");
  }
  if (!host.includes(".") && !isIp(host)) {
    throw new InvalidURL(
      "Include the full domain, for example example.com rather than just example.",
    );
  }
  return u;
}

export function shannonEntropy(s: string): number {
  if (!s) return 0.0;
  const counts = new Map<string, number>();
  for (const ch of s) {
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  const n = s.length;
  let sum = 0.0;
  let comp = 0.0;
  for (const cnt of counts.values()) {
    const p = cnt / n;
    const x = p * Math.log2(p);
    const t = sum + x;
    comp += Math.abs(sum) >= Math.abs(x) ? sum - t + x : x - t + sum;
    sum = t;
  }
  return -(sum + comp);
}

function isAlpha(ch: string): boolean {
  return /\p{L}/u.test(ch);
}

function isAsciiAlpha(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function maxConsonantRun(s: string): number {
  let best = 0;
  let cur = 0;
  for (const ch of s) {
    if (isAlpha(ch) && !"aeiou".includes(ch)) {
      cur += 1;
      if (cur > best) best = cur;
    } else {
      cur = 0;
    }
  }
  return best;
}

function kwCount(s: string): number {
  const lower = s.toLowerCase();
  let total = 0;
  for (const k of SUSPICIOUS_KEYWORDS) {
    let pos = 0;
    while (true) {
      const found = lower.indexOf(k, pos);
      if (found === -1) break;
      total += 1;
      pos = found + k.length;
    }
  }
  return total;
}

function countChar(s: string, target: string): number {
  let count = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === target) count += 1;
  }
  return count;
}

export function hostCore(rawUrl: string): string {
  const u = canonicalizeUrl(rawUrl);
  if (u === null) {
    throw new InvalidURL(`Unusable URL: ${rawUrl}`);
  }
  let host = parseUrl(u).host;
  if (host.startsWith("www.")) {
    host = host.slice(4);
  }
  if (isIp(host)) return host;
  const d = splitDomain(host);
  const core =
    d.suffix && host.endsWith("." + d.suffix)
      ? host.slice(0, -(d.suffix.length + 1))
      : host;
  return core || host;
}

export function extractR1(rawUrl: string): Record<string, number> {
  const u = canonicalizeUrl(rawUrl);
  if (u === null) throw new InvalidURL(`Unusable URL: ${rawUrl}`);
  const p = parseUrl(u);
  const d = splitDomain(p.host);
  const host = p.host;
  const path = p.path;
  const query = p.query;
  const L = u.length;
  const afterScheme = u.split("://", 2)[1] ?? "";
  const sub = d.subdomain;

  let digits = 0;
  let asciiLetters = 0;
  let specials = 0;
  for (const ch of u) {
    if (isDigit(ch)) digits += 1;
    if (isAsciiAlpha(ch)) asciiLetters += 1;
    if (SPECIAL_CHARS.has(ch)) specials += 1;
  }

  const pathSegs = path.split("/").filter((s) => s.length > 0);
  const queryParams = query ? query.split(/[&;]/).filter((kv) => kv.length > 0) : [];

  return {
    url_length: L,
    hostname_length: host.length,
    path_length: path.length,
    query_length: query.length,
    tld_length: d.suffix.length,
    subdomain_count: !sub ? 0 : countChar(sub, ".") + 1,
    path_depth: pathSegs.length,
    query_param_count: queryParams.length,
    dot_count: countChar(u, "."),
    hyphen_count: countChar(u, "-"),
    underscore_count: countChar(u, "_"),
    slash_count: countChar(u, "/"),
    special_char_count: specials,
    digit_count: digits,
    digit_ratio: digits / Math.max(L, 1),
    letter_ratio: asciiLetters / Math.max(L, 1),
    hostname_url_ratio: host.length / Math.max(L, 1),
    url_entropy: shannonEntropy(u),
    is_https: p.scheme === "https" ? 1 : 0,
    has_ip_address: isIp(host) ? 1 : 0,
    has_at_symbol: u.includes("@") ? 1 : 0,
    has_double_slash_redirect: afterScheme.includes("//") ? 1 : 0,
    has_punycode: host.includes("xn--") ? 1 : 0,
    suspicious_keyword_count: kwCount(u),
  };
}

export function extractR2(rawUrl: string): Record<string, number> {
  const core = hostCore(rawUrl);
  const ip = isIp(core);
  const labels = !ip ? core.split(".").filter((lab) => lab.length > 0) : [core];
  const letters: string[] = [];
  let digits = 0;
  for (const ch of core) {
    if (isAlpha(ch)) letters.push(ch);
    if (isDigit(ch)) digits += 1;
  }
  const n = Math.max(core.length, 1);
  const labelLengths = labels.map((l) => l.length);
  const maxLabelLen = labelLengths.length ? Math.max(...labelLengths) : 0;
  const meanLabelLen = labelLengths.length
    ? labelLengths.reduce((a, b) => a + b, 0) / labelLengths.length
    : 0.0;
  const vowelCount = letters.filter((ch) => "aeiou".includes(ch)).length;

  return {
    core_length: core.length,
    label_count: labels.length,
    subdomain_count: ip ? 0 : Math.max(labels.length - 1, 0),
    hyphen_count: countChar(core, "-"),
    digit_count: digits,
    digit_ratio: digits / n,
    max_label_length: maxLabelLen,
    mean_label_length: meanLabelLen,
    core_entropy: shannonEntropy(core),
    max_consonant_run: maxConsonantRun(core),
    vowel_ratio: letters.length ? vowelCount / letters.length : 0.0,
    has_ip_address: ip ? 1 : 0,
    has_punycode: core.includes("xn--") ? 1 : 0,
    suspicious_keyword_count: kwCount(core),
  };
}

export function urlAnatomy(url: string): Anatomy {
  const cu = canonicalizeUrl(url)!;
  const p = parseUrl(cu);
  const host = p.host;
  const www = host.startsWith("www.");
  const bare = www ? host.slice(4) : host;
  const bareIsIp = isIp(bare);
  const d = splitDomain(bare);
  const sub = !bareIsIp ? d.subdomain : "";
  const rest = cu.split("://", 2)[1] ?? "";
  const afterHost = rest.toLowerCase().startsWith(p.netloc.toLowerCase())
    ? rest.slice(p.netloc.length)
    : "";
  return {
    scheme: p.scheme,
    www: www ? "www." : "",
    subdomain: sub,
    name: d.suffix ? d.domain : bare,
    suffix: d.suffix,
    path: afterHost,
    is_ip: bareIsIp,
    host_core: hostCore(url),
    registrable_domain: d.registrable,
  };
}

export function buildObservations(
  url: string,
  anatomy: Anatomy,
  r1: Record<string, number>,
  r2: Record<string, number>,
): Observation[] {
  const obs: Observation[] = [];
  if (anatomy.is_ip) {
    obs.push({
      code: "ip_host",
      severity: "warning",
      text: "The host is a raw IP address instead of a domain name.",
    });
  }
  if (r2.has_punycode) {
    obs.push({
      code: "punycode",
      severity: "warning",
      text: "The host uses punycode (xn--), which can disguise look-alike characters.",
    });
  }
  if (r1.has_at_symbol) {
    obs.push({
      code: "at_symbol",
      severity: "warning",
      text: "The URL contains '@'. Browsers ignore everything before it, which can hide the real host.",
    });
  }
  const nSub = Math.trunc(r2.subdomain_count ?? 0);
  if (nSub >= 3) {
    obs.push({
      code: "deep_subdomains",
      severity: "warning",
      text: `The host has ${nSub} subdomain levels in front of the registered name.`,
    });
  } else if (nSub >= 1) {
    obs.push({
      code: "subdomain",
      severity: "notice",
      text: `The host has ${nSub} subdomain level${nSub > 1 ? "s" : ""} in front of the registered name (${anatomy.registrable_domain}). Free hosting services use this pattern, but so do many organisations.`,
    });
  }
  const lower = url.toLowerCase();
  const words = SUSPICIOUS_KEYWORDS.filter((k) => lower.includes(k)).sort();
  if (words.length) {
    obs.push({
      code: "keywords",
      severity: "notice",
      text: `Contains action words often used in phishing: ${words.join(", ")}.`,
    });
  }
  if (Math.trunc(r2.digit_count ?? 0) >= 5) {
    obs.push({
      code: "digits",
      severity: "notice",
      text: `The host name contains ${Math.trunc(r2.digit_count)} digits.`,
    });
  }
  if (Math.trunc(r2.hyphen_count ?? 0) >= 2) {
    obs.push({
      code: "hyphens",
      severity: "notice",
      text: `The host name contains ${Math.trunc(r2.hyphen_count)} hyphens.`,
    });
  }
  if ((r2.core_length ?? 0) >= 30) {
    obs.push({
      code: "long_host",
      severity: "notice",
      text: `The host name is long (${Math.trunc(r2.core_length)} characters without www. and the suffix).`,
    });
  }
  if (anatomy.scheme === "http") {
    obs.push({
      code: "no_https",
      severity: "info",
      text: "The link does not use HTTPS. HTTPS alone never proves a site is genuine.",
    });
  }
  if (!obs.length) {
    obs.push({
      code: "none",
      severity: "info",
      text: "No notable structural characteristics were observed in this URL.",
    });
  }
  return obs;
}
