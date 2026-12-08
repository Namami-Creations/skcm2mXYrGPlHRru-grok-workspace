import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  HelpCircle,
  Info,
  Mail,
  Search,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { getNeonBearerToken, type NeonAuthSessionUser } from "@/lib/neonClient";

export type SiteInfoPage = "help" | "about" | "privacy" | "terms" | "contact";

interface FaqItem {
  id: string;
  topic: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: "create-account",
    topic: "Account",
    question: "How do I create an account or sign in across devices?",
    answer:
      "Click Sign In in the top bar and switch to Create Account. Enter your display name, email address, and a password of at least 8 characters. Your account is managed by Neon Auth so your session persists across refreshes and devices.",
  },
  {
    id: "forgot-password",
    topic: "Account",
    question: "What if I forget my password or need to change it?",
    answer:
      "Use the Forgot Password tab in the Sign In dialog to request a reset link for your registered email. If you are already signed in, open Account Settings → Security to update your password and sign out all other active devices.",
  },
  {
    id: "delete-account",
    topic: "Privacy",
    question: "How can I export my data or permanently delete my account?",
    answer:
      "Open Account Settings → Privacy & Data. You can download a complete JSON archive of your profile, forecasts, and cloud snapshots at any time, or type DELETE to permanently erase your account, sessions, and local profile under India's DPDP Act right to erasure.",
  },
  {
    id: "zero-staking",
    topic: "Forecasting",
    question: "Does this platform involve real-money betting or staking?",
    answer:
      "No. Bharat Poll / Oracle Arena is a strictly non-monetary civic forecasting and opinion calibration platform. There is zero real-money wagering, zero deposits, and zero financial payouts. Forecasters are graded purely by Brier calibration accuracy.",
  },
  {
    id: "pow-otp",
    topic: "Integrity",
    question: "Why is there a brief anti-spam check and optional OTP verification?",
    answer:
      "Every forecast and wall post completes a lightweight 12-bit SHA-256 Proof-of-Work challenge in your browser (~40 ms) to stop automated bot farms. Optional phone OTP verification upgrades your forecast weight from 0.25x (anonymous) to 1.0x (verified citizen) without exposing your number.",
  },
  {
    id: "section-126",
    topic: "Compliance",
    question: "Why are election market percentages sometimes masked?",
    answer:
      "During the 48-hour quiet period before polling closes, election forecasts automatically enter Section 126 blackout mode in line with Election Commission of India guidelines. Live tallies remain masked until the quiet window ends.",
  },
  {
    id: "csv-shortcuts",
    topic: "Research",
    question: "How do I export historical consensus data or use keyboard shortcuts?",
    answer:
      "Press E anywhere (or use the Export CSV button on any market chart or Pro Terminal) to download timestamped UTC/IST historical consensus data. Press ? or click the bottom-right ? button on desktop to see all single-key shortcuts (1-6, J/K, /, E, T, Esc).",
  },
];

const NAV_ITEMS: Array<{ id: SiteInfoPage; label: string; icon: typeof HelpCircle }> = [
  { id: "help", label: "Help & FAQ", icon: HelpCircle },
  { id: "about", label: "About", icon: Info },
  { id: "privacy", label: "Privacy Policy", icon: ShieldCheck },
  { id: "terms", label: "Terms & Guidelines", icon: FileText },
  { id: "contact", label: "Contact & Support", icon: Mail },
];

export function SiteInfoModal({
  initialPage = "help",
  neonUser,
  onOpenAccountPrivacy,
  onOpenShortcuts,
  onClose,
}: {
  initialPage?: SiteInfoPage;
  neonUser: NeonAuthSessionUser | null;
  onOpenAccountPrivacy: () => void;
  onOpenShortcuts: () => void;
  onClose: () => void;
}) {
  const [page, setPage] = useState<SiteInfoPage>(initialPage);
  const [faqQuery, setFaqQuery] = useState("");
  const [openFaqId, setOpenFaqId] = useState<string>("create-account");

  // Contact form state
  const [category, setCategory] = useState<"help" | "bug" | "privacy" | "grievance" | "feedback">("help");
  const [contactEmail, setContactEmail] = useState(neonUser?.email ?? "");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [ticketConfirmation, setTicketConfirmation] = useState<string | null>(null);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return FAQ_ITEMS;
    return FAQ_ITEMS.filter(
      (item) =>
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q),
    );
  }, [faqQuery]);

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    setContactError(null);
    setTicketConfirmation(null);
    setSending(true);
    try {
      const jwt = neonUser ? await getNeonBearerToken() : null;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (jwt) headers.Authorization = `Bearer ${jwt}`;
      const res = await fetch("/api/support/contact", {
        method: "POST",
        headers,
        body: JSON.stringify({
          category,
          email: contactEmail.trim(),
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setContactError(data.error || "Could not submit your message.");
        return;
      }
      setTicketConfirmation(data.ticketId);
      setSubject("");
      setMessage("");
    } catch (err) {
      setContactError(err instanceof Error ? err.message : "Network error while sending.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Help, About, Privacy and Support"
        className="flex h-[84dvh] max-h-[760px] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <h2 className="text-base font-bold tracking-tight text-fg sm:text-lg">
              {NAV_ITEMS.find((n) => n.id === page)?.label ?? "Information"}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Oracle Arena · Bharat Civic Forecasting & Calibration Platform
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-muted transition-colors hover:bg-bg hover:text-fg focus-visible:outline-2 focus-visible:outline-primary"
            aria-label="Close information dialog"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Two-Pane Layout */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Sidebar Navigation */}
          <nav
            aria-label="Information sections"
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-line bg-bg/50 p-3 md:w-56 md:flex-col md:border-r md:border-b-0"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPage(item.id)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? "bg-surface text-fg shadow-xs ring-1 ring-line"
                      : "text-muted hover:bg-surface/60 hover:text-fg"
                  }`}
                >
                  <Icon className={`size-4 shrink-0 ${active ? "text-primary" : "text-muted"}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Content Area */}
          <div className="flex-1 overflow-y-auto p-6">
            {/* HELP & FAQ */}
            {page === "help" && (
              <div className="space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                    <input
                      type="search"
                      value={faqQuery}
                      onChange={(e) => setFaqQuery(e.target.value)}
                      placeholder="Search help topics (password, deletion, CSV, Brier score)…"
                      className="w-full rounded-lg border border-line bg-bg py-2 pr-3 pl-9 text-sm text-fg outline-none focus:border-primary"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenShortcuts();
                    }}
                    className="shrink-0 rounded-lg border border-line bg-bg px-3.5 py-2 text-xs font-semibold text-fg hover:border-primary"
                  >
                    Keyboard Shortcuts (?)
                  </button>
                </div>

                {filteredFaqs.length === 0 ? (
                  <p className="rounded-lg border border-line bg-bg p-4 text-xs text-muted">
                    No matching help topics found. Try a different keyword or reach out via Contact &
                    Support.
                  </p>
                ) : (
                  <div className="divide-y divide-line rounded-xl border border-line bg-bg/40">
                    {filteredFaqs.map((item) => {
                      const isOpen = openFaqId === item.id;
                      return (
                        <div key={item.id} className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => setOpenFaqId(isOpen ? "" : item.id)}
                            className="flex w-full items-center justify-between gap-3 text-left"
                          >
                            <div>
                              <span className="text-[11px] font-medium text-muted">
                                {item.topic}
                              </span>
                              <div className="mt-0.5 text-sm font-semibold text-fg">
                                {item.question}
                              </div>
                            </div>
                            {isOpen ? (
                              <ChevronUp className="size-4 shrink-0 text-muted" />
                            ) : (
                              <ChevronDown className="size-4 shrink-0 text-muted" />
                            )}
                          </button>
                          {isOpen && (
                            <p className="mt-2.5 text-sm leading-relaxed text-muted">
                              {item.answer}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-muted">
                  <span>Still need assistance or spotted an issue?</span>
                  <button
                    type="button"
                    onClick={() => setPage("contact")}
                    className="font-semibold text-primary hover:underline"
                  >
                    Contact Support →
                  </button>
                </div>
              </div>
            )}

            {/* ABOUT */}
            {page === "about" && (
              <div className="max-w-2xl space-y-6 text-sm leading-relaxed text-fg/85">
                <div>
                  <h3 className="text-base font-bold text-fg">
                    Civic Forecasting Built for Calibration, Not Wagering
                  </h3>
                  <p className="mt-2 text-muted">
                    Oracle Arena (Bharat Poll) is a public civic forecasting and sentiment research
                    workspace focused on Indian elections, economy, RBI policy, cricket, and markets.
                    Instead of real-money trading or betting, participants submit probability
                    forecasts and are evaluated strictly on statistical accuracy using proper Brier
                    scoring.
                  </p>
                </div>

                <div className="grid gap-4 border-y border-line py-5 sm:grid-cols-3">
                  <div>
                    <div className="font-mono text-xs font-semibold text-primary">01. Accuracy First</div>
                    <p className="mt-1 text-xs text-muted">
                      Proper Brier calibration rewards honest probability estimates and surfaces
                      consistently accurate Superforecasters.
                    </p>
                  </div>
                  <div>
                    <div className="font-mono text-xs font-semibold text-primary">02. Anti-Sybil Guard</div>
                    <p className="mt-1 text-xs text-muted">
                      12-bit SHA-256 Proof-of-Work, brigade anomaly alerts, and optional OTP
                      verification protect consensus integrity.
                    </p>
                  </div>
                  <div>
                    <div className="font-mono text-xs font-semibold text-primary">03. Civic Compliance</div>
                    <p className="mt-1 text-xs text-muted">
                      Zero monetary staking, ECI Section 126 quiet-window masking, and open CSV/JSON
                      research exports for journalists and analysts.
                    </p>
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-fg">How Consensus Is Calculated</h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">
                    Verified citizens carry 1.0x weight while unverified anonymous tokens carry 0.25x
                    weight. Multilevel Regression & Poststratification (MRP) adjusts raw city and
                    demographic samples against urban, semi-urban, and rural strata to reduce metro
                    sampling skew.
                  </p>
                </div>
              </div>
            )}

            {/* PRIVACY POLICY */}
            {page === "privacy" && (
              <div className="max-w-2xl space-y-5 text-sm leading-relaxed text-muted">
                <div className="text-xs text-muted">
                  Effective Date: November 2026 · Aligned with India&apos;s Digital Personal Data
                  Protection (DPDP) Act, 2023
                </div>

                <section className="space-y-1.5">
                  <h3 className="text-sm font-bold text-fg">1. Data We Collect</h3>
                  <p className="text-xs leading-relaxed">
                    You may browse and cast anonymous forecasts using a random browser-stored voter
                    token without providing personal details. If you create an optional account via
                    Neon Auth, we store your display name, email address, and salted password hash.
                    If you verify via phone OTP, only a masked suffix (e.g., +91-XXXXXX1234) is
                    retained for deduplication.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-sm font-bold text-fg">2. How We Use Your Data</h3>
                  <p className="text-xs leading-relaxed">
                    Data is used strictly to compute aggregated probability curves, prevent bot
                    brigading, grade your personal Brier calibration history, and save optional
                    research snapshots you request. We never sell personal data or load third-party
                    ad-tracking pixels.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-sm font-bold text-fg">3. Your Rights: Access, Export & Erasure</h3>
                  <p className="text-xs leading-relaxed">
                    Under the DPDP Act, you have the right to inspect, download, correct, and
                    permanently erase your personal data at any time without emailing support.
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAccountPrivacy();
                      }}
                      className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
                    >
                      Open Privacy, Export & Account Deletion Settings
                    </button>
                  </div>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-sm font-bold text-fg">4. Security & Storage</h3>
                  <p className="text-xs leading-relaxed">
                    Account credentials and live cloud records are stored over TLS on Neon Postgres
                    in the Asia-Pacific (ap-southeast-1) region, with cryptographic JWKS session
                    verification and private signed URLs for archived snapshots.
                  </p>
                </section>
              </div>
            )}

            {/* TERMS & COMMUNITY GUIDELINES */}
            {page === "terms" && (
              <div className="max-w-2xl space-y-5 text-xs leading-relaxed text-muted">
                <section className="space-y-1.5">
                  <h3 className="text-sm font-bold text-fg">1. Non-Monetary Civic Forecasting Only</h3>
                  <p>
                    Oracle Arena is strictly an educational, journalistic, and civic forecasting
                    platform. Skill ratings and Brier accuracy scores carry zero monetary value,
                    cannot be purchased or redeemed for cash, and do not constitute gambling,
                    betting, or financial derivatives.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-sm font-bold text-fg">2. Community Standards & Anti-Manipulation</h3>
                  <p>
                    Automated multi-account brigading, hate speech, incitement to violence,
                    doxxing, and coordinated spam slogans are strictly prohibited and subject to
                    automated rate limits, Proof-of-Work throttling, and content removal.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-sm font-bold text-fg">3. Election Quiet Windows</h3>
                  <p>
                    Users agree to respect statutory election silence windows under Section 126 of
                    the Representation of the People Act, 1951. Masked election forecasts must not
                    be misrepresented as official exit polls.
                  </p>
                </section>

                <section className="space-y-1.5">
                  <h3 className="text-sm font-bold text-fg">4. Research Data & Attribution</h3>
                  <p>
                    Exported historical consensus CSV/JSON datasets may be cited for journalism and
                    academic analysis with attribution to Oracle Arena / Bharat Poll and a note that
                    figures reflect crowd-calibrated forecasts rather than official outcomes.
                  </p>
                </section>
              </div>
            )}

            {/* CONTACT & SUPPORT / GRIEVANCE */}
            {page === "contact" && (
              <div className="max-w-xl space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-fg">Send a Message or Grievance Request</h3>
                  <p className="mt-1 text-xs text-muted">
                    Report a bug, submit a DPDP privacy or grievance request, or share feedback.
                    Submissions are logged directly to our Neon support queue with a tracking ID.
                  </p>
                </div>

                {contactError && (
                  <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                    {contactError}
                  </div>
                )}

                {ticketConfirmation && (
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-3 text-xs text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                    <div>
                      <div className="font-semibold">Request received.</div>
                      <div className="mt-0.5 font-mono">Reference ID: {ticketConfirmation}</div>
                    </div>
                  </div>
                )}

                <form onSubmit={handleContactSubmit} className="space-y-3.5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-fg">Category</label>
                      <select
                        value={category}
                        onChange={(e) =>
                          setCategory(
                            e.target.value as "help" | "bug" | "privacy" | "grievance" | "feedback",
                          )
                        }
                        className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-primary"
                      >
                        <option value="help">General Help & Account</option>
                        <option value="bug">Bug Report</option>
                        <option value="privacy">Privacy / DPDP Request</option>
                        <option value="grievance">Grievance Redressal</option>
                        <option value="feedback">Product Feedback</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-fg">Your Email</label>
                      <input
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="you@example.com"
                        required
                        className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-primary"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-fg">Subject</label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Brief summary of your question or request"
                      required
                      minLength={3}
                      maxLength={160}
                      className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-fg">Message</label>
                    <textarea
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Share relevant details (market ID, steps to reproduce, or privacy request)…"
                      required
                      minLength={10}
                      maxLength={2000}
                      rows={4}
                      className="w-full resize-y rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-primary"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
                  >
                    <Send className="size-3.5" />
                    {sending ? "Submitting…" : "Submit Request"}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
