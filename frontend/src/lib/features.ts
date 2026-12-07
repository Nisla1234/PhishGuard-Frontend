/** Plain-language names for the model inputs. Definitions follow phishguard_features.py exactly. */
export const FEATURE_INFO: Record<string, { name: string; what: string }> = {
  // R2 — host core (scheme, www., port, path and public suffix removed)
  core_length: { name: "Host core length", what: "Characters in the host core, e.g. 'seusl' in www.seusl.ac.lk." },
  label_count: { name: "Labels in host core", what: "Dot-separated parts of the host core." },
  subdomain_count: { name: "Subdomains", what: "Labels in front of the registered name." },
  hyphen_count: { name: "Hyphens", what: "Number of '-' characters." },
  digit_count: { name: "Digits", what: "Number of 0–9 characters." },
  digit_ratio: { name: "Digit share", what: "Digits divided by length." },
  max_label_length: { name: "Longest label", what: "Length of the longest dot-separated part." },
  mean_label_length: { name: "Average label length", what: "Mean length of the dot-separated parts." },
  core_entropy: { name: "Character entropy", what: "Shannon entropy of the host core in bits; random-looking names score higher." },
  max_consonant_run: { name: "Longest consonant run", what: "Most consonants in a row, a sign of generated names." },
  vowel_ratio: { name: "Vowel share", what: "Vowels divided by letters." },
  has_ip_address: { name: "IP address as host", what: "1 if the host is a numeric IP address." },
  has_punycode: { name: "Punycode", what: "1 if the host contains 'xn--' (internationalised, possibly look-alike, name)." },
  suspicious_keyword_count: { name: "Lure words", what: "Occurrences of words such as login, verify, secure, account, update." },
  // R1 — whole URL
  url_length: { name: "URL length", what: "Characters in the whole URL." },
  hostname_length: { name: "Hostname length", what: "Characters in the hostname." },
  path_length: { name: "Path length", what: "Characters after the host, before '?'." },
  query_length: { name: "Query length", what: "Characters after '?'." },
  tld_length: { name: "Suffix length", what: "Characters in the public suffix, e.g. 'ac.lk' = 5." },
  path_depth: { name: "Path depth", what: "Number of non-empty path segments." },
  query_param_count: { name: "Query parameters", what: "Number of key=value pairs." },
  dot_count: { name: "Dots", what: "Number of '.' in the URL." },
  underscore_count: { name: "Underscores", what: "Number of '_' in the URL." },
  slash_count: { name: "Slashes", what: "Number of '/' in the URL, including those in 'https://'." },
  special_char_count: { name: "Special characters", what: "Count of @ ? = & % ! ~ * + $ # ; ," },
  letter_ratio: { name: "Letter share", what: "ASCII letters divided by URL length." },
  hostname_url_ratio: { name: "Host share of URL", what: "Hostname length divided by URL length." },
  url_entropy: { name: "URL entropy", what: "Shannon entropy of the whole URL in bits." },
  is_https: { name: "HTTPS", what: "1 if the scheme is https." },
  has_at_symbol: { name: "'@' symbol", what: "1 if the URL contains '@'." },
  has_double_slash_redirect: { name: "'//' after scheme", what: "1 if '//' appears after 'scheme://'." },
};

export const featureName = (k: string) => FEATURE_INFO[k]?.name ?? k;
