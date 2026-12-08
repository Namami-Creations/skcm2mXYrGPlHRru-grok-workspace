import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, PlusCircle, Send, X } from "lucide-react";
import { solveProposalPow } from "@/lib/pow";
import type { CategoryId, MarketProposal } from "@/lib/types";

const CATEGORIES: Array<{ id: CategoryId; label: string }> = [
  { id: "elections", label: "Politics & National Polls" },
  { id: "states", label: "State CM Polls" },
  { id: "economy", label: "Economy & RBI" },
  { id: "cricket", label: "Cricket" },
  { id: "football", label: "Football & Sports" },
  { id: "shares", label: "Markets & Crypto" },
  { id: "academic", label: "Academic & Education" },
  { id: "world", label: "World & Wars" },
];

export function ProposeMarketModal({
  token,
  onClose,
  onSubmitted,
}: {
  token: string;
  onClose: () => void;
  onSubmitted?: () => void;
}) {
  const [category, setCategory] = useState<CategoryId>("economy");
  const [question, setQuestion] = useState("");
  const [blurb, setBlurb] = useState("");
  const [resolutionOracle, setResolutionOracle] = useState("Official PIB / RBI / ECI Release");
  const [resolutionRule, setResolutionRule] = useState("");
  const [optionsText, setOptionsText] = useState("Yes, No");
  const [closesInDays, setClosesInDays] = useState(30);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [proposals, setProposals] = useState<MarketProposal[]>([]);

  const loadProposals = useCallback(async () => {
    const res = await fetch("/api/proposals");
    if (res.ok) {
      const data = await res.json();
      setProposals(data.proposals ?? []);
    }
  }, []);

  useEffect(() => {
    void loadProposals();
  }, [loadProposals]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const options = optionsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (question.trim().length < 12) {
      setFeedback({ ok: false, msg: "Question must be at least 12 characters." });
      return;
    }
    if (options.length < 2 || options.length > 4) {
      setFeedback({ ok: false, msg: "Provide between 2 and 4 comma-separated outcomes." });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const pow = await solveProposalPow(token);
      const res = await fetch("/api/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          category,
          question: question.trim(),
          blurb: blurb.trim(),
          resolutionOracle: resolutionOracle.trim(),
          resolutionRule: resolutionRule.trim(),
          options,
          closesInDays,
          nonce: pow.nonce,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({ ok: false, msg: data.reason || "Could not submit proposal." });
        return;
      }
      setFeedback({
        ok: true,
        msg: "Proposal submitted to the moderation queue. Admins can approve it live from Pro Desk.",
      });
      setQuestion("");
      setBlurb("");
      setResolutionRule("");
      await loadProposals();
      onSubmitted?.();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-line bg-surface p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <PlusCircle className="size-4 text-primary" />
            <h2 className="text-sm font-bold text-fg">Propose a New Forecast Market</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close propose market modal"
            className="rounded-md p-1 text-muted hover:bg-bg hover:text-fg"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="mt-2.5 text-xs text-muted">
          Every poll requires an unambiguous public verification source so forecasts can be Brier-scored transparently once the official result is published. Submissions pass 12-bit SHA-256 anti-spam verification.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[10px] uppercase text-muted">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryId)}
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 font-mono text-fg outline-none focus:border-primary"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-muted">
                Closes In (Days)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={closesInDays}
                onChange={(e) => setClosesInDays(Number(e.target.value) || 30)}
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 font-mono text-fg outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10px] uppercase text-muted">
              Forecast Question
            </label>
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. Will India's Q3 FY27 GDP growth exceed 7.0% YoY?"
              className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 text-fg outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] uppercase text-muted">
              Context / Blurb
            </label>
            <input
              value={blurb}
              onChange={(e) => setBlurb(e.target.value)}
              placeholder="Key factors forecasters should weigh..."
              className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 text-fg outline-none focus:border-primary"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[10px] uppercase text-muted">
                Resolution Oracle Source
              </label>
              <input
                value={resolutionOracle}
                onChange={(e) => setResolutionOracle(e.target.value)}
                placeholder="e.g. MoSPI Press Release / ECI"
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 font-mono text-fg outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-muted">
                Outcomes (2–4, Comma-Separated)
              </label>
              <input
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
                placeholder="Above 7.0%, 6.5% - 7.0%, Below 6.5%"
                className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 font-mono text-fg outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10px] uppercase text-muted">
              Resolution Criteria (Edge-Case Rule)
            </label>
            <input
              value={resolutionRule}
              onChange={(e) => setResolutionRule(e.target.value)}
              placeholder="Resolves strictly to the first official estimate published by the designated oracle."
              className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 text-fg outline-none focus:border-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 font-mono text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
            >
              <Send className="size-3.5" />
              {submitting ? "Solving 12-bit PoW..." : "Submit Proposal"}
            </button>
            {feedback && (
              <span
                className={`font-mono text-[11px] font-semibold ${
                  feedback.ok ? "text-primary" : "text-crimson"
                }`}
              >
                {feedback.msg}
              </span>
            )}
          </div>
        </form>

        {/* Recent Community Proposals */}
        <div className="mt-5 border-t border-line pt-4">
          <div className="flex items-center justify-between font-mono text-[11px]">
            <span className="font-bold uppercase text-fg">
              Community Proposal Queue ({proposals.length})
            </span>
            <span className="text-muted">Reviewed in Pro Desk</span>
          </div>

          <div className="mt-2.5 space-y-2">
            {proposals.length === 0 ? (
              <p className="rounded-md border border-line bg-bg/60 p-3 font-mono text-[11px] text-muted">
                No proposals in queue yet. Be the first to propose a forecast market above.
              </p>
            ) : (
              proposals.slice(0, 6).map((p) => (
                <div
                  key={p.id}
                  className="rounded-md border border-line bg-bg/60 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span className="uppercase text-muted">
                      {p.category} · by @{p.proposerHandle}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-bold uppercase ${
                        p.status === "approved"
                          ? "text-primary"
                          : p.status === "rejected"
                            ? "text-crimson"
                            : "text-gold"
                      }`}
                    >
                      {p.status === "approved" ? (
                        <CheckCircle2 className="size-3" />
                      ) : (
                        <Clock className="size-3" />
                      )}
                      {p.status}
                    </span>
                  </div>
                  <p className="mt-1 font-semibold text-fg">{p.question}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-muted">
                    Options: {p.options.join(" · ")} | Oracle: {p.resolutionOracle}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
