import { PageHeader } from "../components/Section";
import { AnatomyStrip } from "../components/AnatomyStrip";

const STEPS = [
  { title: "Check the text", body: "The address must be a web address (http or https), at most 2,048 characters, with no spaces and a valid host. Anything else is refused with a reason. If no scheme is given, http:// is assumed, as in the research." },
  { title: "Split the address", body: "The host is lower-cased and split with an offline copy of the Public Suffix List into subdomain, registered name and suffix (for example ac.lk). No network lookup happens." },
  { title: "Reduce to the host core", body: "The scheme, a leading www., the port, the path, the query and the public suffix are removed. What remains (for www.seusl.ac.lk/, just 'seusl') is all the main model sees." },
  { title: "Measure 14 features", body: "Length, number of labels and subdomains, hyphens, digits and their share, longest and average label, character entropy, longest consonant run, vowel share, IP-address host, punycode, and lure words such as login or verify." },
  { title: "Score with the trained model", body: "A HistGradientBoosting classifier trained on 188,296 development URLs from the PhiUSIIL dataset produces a raw score. The model file is checked against its SHA-256 fingerprint when the server starts." },
  { title: "Calibrate the probability", body: "Platt scaling, fitted on out-of-fold development predictions, turns the raw score into a probability. Its calibration was then checked once on the locked test set." },
  { title: "Assign a risk tier", body: "Below 0.182: legitimate. From 0.676: phishing. In between: suspicious, review recommended. Both thresholds were fixed on development data before the test set was opened." },
  { title: "Explain the score", body: "SHAP TreeExplainer splits the model's raw log-odds into one contribution per feature, so you can see which measurements pushed the score up or down." },
];

const EXAMPLE = { scheme: "https", www: "www.", subdomain: "", name: "seusl", suffix: "ac.lk", path: "/", is_ip: false, host_core: "seusl", registrable_domain: "seusl.ac.lk" };

export default function HowItWorks() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <PageHeader title="How a check works">
        Every step runs on the PhishGuard server using the same feature code as the research notebook. Your browser only sends
        the address and draws the result; it never makes a prediction itself.
      </PageHeader>

      <ol className="relative grid gap-x-10 gap-y-8 md:grid-cols-2">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line font-mono text-sm text-blue">{i + 1}</span>
            <div>
              <h2 className="font-semibold">{s.title}</h2>
              <p className="mt-1 text-muted">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <section className="mt-16 grid gap-8 lg:grid-cols-[1fr_1fr] lg:items-start">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Why the format of a link is ignored</h2>
          <div className="prose-measure mt-3 space-y-3 text-muted">
            <p>
              In the PhiUSIIL dataset almost every legitimate URL was collected as a bare homepage starting with
              <span className="font-mono text-ink"> https://www.</span>, while phishing URLs come in every shape. A model that reads the
              whole URL can score 0.997 just by learning that pattern.
            </p>
            <p>
              The research tested this directly: adding a trailing slash to 26,970 legitimate homepages made the full-URL model call
              every one of them phishing. The same change moved the host-normalised model by exactly zero.
            </p>
            <p>That is why PhishGuard serves the host-normalised model and keeps the full-URL model only as a visible comparison.</p>
          </div>
        </div>
        <div className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <AnatomyStrip anatomy={EXAMPLE} />
          <div className="border-t border-line pt-4"><AnatomyStrip anatomy={EXAMPLE} mode="full" /></div>
        </div>
      </section>

      <section className="mt-16">
        <h2 className="text-2xl font-semibold tracking-tight">What PhishGuard never does</h2>
        <ul className="prose-measure mt-4 space-y-2 text-muted">
          <li>It never opens, downloads or renders the website.</li>
          <li>It never looks up DNS, WHOIS, certificates or any reputation service.</li>
          <li>It keeps no record of full URLs on the server: its log holds only the registrable domain, the verdict and the timing. The dashboard history stays in your browser.</li>
          <li>It never overrides the model: there is no allow-list or block-list. Every verdict is the model's own score.</li>
        </ul>
        <p className="prose-measure mt-4 text-muted">
          The flip side: a phishing page hosted on a clean-looking domain, or on a hacked legitimate site, will look ordinary from
          its address alone. Use the result as one signal among several.
        </p>
      </section>
    </div>
  );
}
