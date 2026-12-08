import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowBigUp,
  CheckCircle2,
  Flame,
  Loader2,
  MessageSquarePlus,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { getDeviceIntegritySignal, solveAskIndiaPow } from "@/lib/pow";
import type { AskIndiaQuestion, CategoryId, Language } from "@/lib/types";

const ASK_CATEGORIES: Array<{ id: CategoryId; label: string; labelHi: string }> = [
  { id: "elections", label: "Politics & Elections", labelHi: "राजनीति व चुनाव" },
  { id: "states", label: "States & Civic", labelHi: "राज्य व नागरिक मुद्दे" },
  { id: "economy", label: "Economy & RBI", labelHi: "अर्थव्यवस्था" },
  { id: "cricket", label: "Cricket & Sports", labelHi: "क्रिकेट व खेल" },
  { id: "academic", label: "Education & Youth", labelHi: "शिक्षा व युवा" },
  { id: "world", label: "World & Diplomacy", labelHi: "विश्व व कूटनीति" },
];

function formatRelativeAge(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function AskIndiaPanel({
  token,
  lang,
  onCountChange,
}: {
  token: string;
  lang: Language;
  onCountChange?: (count: number) => void;
}) {
  const [questions, setQuestions] = useState<AskIndiaQuestion[]>([]);
  const [threshold, setThreshold] = useState<number>(25);
  const [loading, setLoading] = useState<boolean>(true);
  const [filterMode, setFilterMode] = useState<"all" | "top">("all");
  const [showComposer, setShowComposer] = useState<boolean>(false);

  const [questionText, setQuestionText] = useState("");
  const [category, setCategory] = useState<CategoryId>("elections");
  const [optionsText, setOptionsText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [votingId, setVotingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadQuestions = useCallback(async () => {
    try {
      const res = await fetch(`/api/ask-india?token=${encodeURIComponent(token)}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        threshold?: number;
        questions?: AskIndiaQuestion[];
      };
      if (Array.isArray(data.questions)) {
        setQuestions(data.questions);
        onCountChange?.(data.questions.length);
      }
      if (typeof data.threshold === "number") {
        setThreshold(data.threshold);
      }
    } finally {
      setLoading(false);
    }
  }, [token, onCountChange]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const topRequestedCount = useMemo(
    () => questions.filter((q) => q.isTopRequested).length,
    [questions],
  );

  const visibleQuestions = useMemo(
    () => (filterMode === "top" ? questions.filter((q) => q.isTopRequested) : questions),
    [questions, filterMode],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const trimmed = questionText.trim();
    if (trimmed.length < 12) {
      setFeedback({
        type: "err",
        text:
          lang === "hi"
            ? "कृपया कम से कम 12 अक्षरों का स्पष्ट प्रश्न लिखें।"
            : "Please enter a clear poll question (at least 12 characters).",
      });
      return;
    }

    const parsedOptions = optionsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);

    setSubmitting(true);
    try {
      const [pow, deviceSignal] = await Promise.all([
        solveAskIndiaPow(token, "create"),
        getDeviceIntegritySignal(),
      ]);
      const res = await fetch("/api/ask-india", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          question: trimmed,
          category,
          options: parsedOptions.length >= 2 ? parsedOptions : undefined,
          nonce: pow.nonce,
          deviceSignal,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        questions?: AskIndiaQuestion[];
      };
      if (!res.ok || !data.ok) {
        setFeedback({
          type: "err",
          text: data.error ?? "Unable to submit poll question.",
        });
        return;
      }

      if (Array.isArray(data.questions)) {
        setQuestions(data.questions);
        onCountChange?.(data.questions.length);
      }
      setQuestionText("");
      setOptionsText("");
      setShowComposer(false);
      setFilterMode("all");
      setFeedback({
        type: "ok",
        text:
          lang === "hi"
            ? `प्रश्न लाइव है! ${threshold}+ वोट पर 'Top Requested' बैज मिलेगा।`
            : `Submitted! Reach ${threshold}+ community votes to earn the Top Requested badge.`,
      });
    } catch {
      setFeedback({
        type: "err",
        text: "Network error while submitting your question.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleVote(q: AskIndiaQuestion) {
    if (votingId) return;
    setVotingId(q.id);
    setFeedback(null);
    try {
      const [pow, deviceSignal] = await Promise.all([
        solveAskIndiaPow(token, q.id),
        getDeviceIntegritySignal(),
      ]);
      const res = await fetch("/api/ask-india/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          questionId: q.id,
          nonce: pow.nonce,
          deviceSignal,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        question?: AskIndiaQuestion | null;
        questions?: AskIndiaQuestion[];
      };
      if (!res.ok || !data.ok) {
        setFeedback({ type: "err", text: data.error ?? "Unable to register vote." });
        return;
      }
      if (Array.isArray(data.questions)) {
        setQuestions(data.questions);
        onCountChange?.(data.questions.length);
      }
      if (data.question && !q.isTopRequested && data.question.isTopRequested) {
        setFeedback({
          type: "ok",
          text:
            lang === "hi"
              ? "यह प्रश्न अब 'Top Requested' बन गया है!"
              : "Milestone unlocked — this question just earned the Top Requested badge!",
        });
      }
    } finally {
      setVotingId(null);
    }
  }

  return (
    <div className="space-y-2.5" aria-label="Ask India community poll requests">
      {/* Header Banner + Submit Trigger */}
      <div className="rounded-lg border border-primary/30 bg-bg/85 p-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-fg">
              <Sparkles className="size-3.5 text-primary" />
              <span>{lang === "hi" ? "आस्क इंडिया · जनमत अनुरोध" : "Ask India · Community Queue"}</span>
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-muted">
              {lang === "hi"
                ? `अपना पोल सवाल जोड़ें। ${threshold}+ वोट पाने पर 'Top Requested' बैज मिलता है।`
                : `Submit custom poll questions for community vote. ${threshold}+ votes unlock Top Requested.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowComposer((prev) => !prev);
              setFeedback(null);
            }}
            aria-expanded={showComposer}
            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 font-mono text-[10px] font-bold text-white shadow-2xs transition-all hover:brightness-110 active:scale-[0.98]"
          >
            {showComposer ? <X className="size-3" /> : <Plus className="size-3" />}
            <span>{showComposer ? (lang === "hi" ? "बंद करें" : "Close") : lang === "hi" ? "सवाल पूछें" : "Ask"}</span>
          </button>
        </div>

        {/* Inline Custom Poll Question Submission Form */}
        {showComposer && (
          <form
            onSubmit={handleSubmit}
            className="mt-2.5 space-y-2 border-t border-line/80 pt-2.5"
          >
            <div>
              <label
                htmlFor="ask-india-question-input"
                className="block font-mono text-[10px] font-bold uppercase text-muted"
              >
                {lang === "hi" ? "आपका पोल प्रश्न *" : "Your Poll Question *"}
              </label>
              <textarea
                id="ask-india-question-input"
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value.slice(0, 160))}
                rows={2}
                required
                minLength={12}
                maxLength={160}
                placeholder={
                  lang === "hi"
                    ? "उदा: क्या भारत में 4-दिन का कार्य सप्ताह लागू होना चाहिए?"
                    : "e.g. Should India introduce EV charging mandates on all national highways by 2028?"
                }
                className="mt-1 w-full resize-none rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs text-fg outline-none placeholder:text-muted focus:border-primary"
              />
              <div className="mt-0.5 flex justify-between font-mono text-[9px] text-muted">
                <span>Min 12 chars</span>
                <span className="tabular-nums">{questionText.length}/160</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <div>
                <label
                  htmlFor="ask-india-category-select"
                  className="block font-mono text-[10px] font-bold uppercase text-muted"
                >
                  {lang === "hi" ? "श्रेणी" : "Category"}
                </label>
                <select
                  id="ask-india-category-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CategoryId)}
                  className="mt-1 w-full rounded-md border border-line bg-surface px-2 py-1.5 font-mono text-[11px] text-fg outline-none focus:border-primary"
                >
                  {ASK_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === "hi" ? c.labelHi : c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ask-india-options-input"
                  className="block font-mono text-[10px] font-bold uppercase text-muted"
                >
                  {lang === "hi" ? "विकल्प (वैकल्पिक, कॉमा से अलग)" : "Poll Choices (optional, comma-separated)"}
                </label>
                <input
                  id="ask-india-options-input"
                  type="text"
                  value={optionsText}
                  onChange={(e) => setOptionsText(e.target.value.slice(0, 140))}
                  placeholder="Yes, No, Undecided"
                  className="mt-1 w-full rounded-md border border-line bg-surface px-2.5 py-1.5 font-mono text-[11px] text-fg outline-none placeholder:text-muted focus:border-primary"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-8 w-full items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-1.5 font-mono text-[11px] font-bold text-white transition-all hover:brightness-110 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <MessageSquarePlus className="size-3.5" />
              )}
              <span>
                {submitting
                  ? lang === "hi"
                    ? "सबमिट हो रहा है..."
                    : "Submitting..."
                  : lang === "hi"
                    ? "समुदाय वोट के लिए सबमिट करें"
                    : "Submit Poll Question"}
              </span>
            </button>
          </form>
        )}

        {/* Filter Bar: All vs Top Requested */}
        <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-md border border-line bg-surface/80 p-0.5 font-mono text-[10px]">
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            className={`rounded px-2 py-1 font-semibold transition-colors ${
              filterMode === "all" ? "bg-primary text-white" : "text-muted hover:text-fg"
            }`}
          >
            {lang === "hi" ? "सभी प्रश्न" : "All Requests"} ({questions.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("top")}
            className={`inline-flex items-center justify-center gap-1 rounded px-2 py-1 font-semibold transition-colors ${
              filterMode === "top" ? "bg-gold text-white" : "text-muted hover:text-fg"
            }`}
          >
            <Flame className="size-3 shrink-0" />
            <span>Top Requested ({topRequestedCount})</span>
          </button>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mt-2 flex items-start gap-1.5 rounded-md border px-2 py-1.5 font-mono text-[10px] leading-snug ${
              feedback.type === "ok"
                ? "border-primary/40 bg-primary/10 text-fg"
                : "border-crimson/40 bg-crimson/10 text-crimson"
            }`}
          >
            {feedback.type === "ok" && <CheckCircle2 className="mt-0.5 size-3 shrink-0 text-primary" />}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Community Question List */}
      <div className="space-y-2">
        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-lg border border-line bg-surface p-5 font-mono text-xs text-muted">
            <Loader2 className="size-3.5 animate-spin text-primary" />
            <span>Loading Ask India queue…</span>
          </div>
        ) : visibleQuestions.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line bg-surface p-4 text-center font-mono text-xs text-muted">
            {filterMode === "top"
              ? `No requests have reached ${threshold}+ votes yet. Upvote your favorites!`
              : "Be the first to submit a custom poll question for India."}
          </div>
        ) : (
          visibleQuestions.map((q) => {
            const pctToThreshold = Math.min(100, Math.round((q.votes / Math.max(1, q.threshold)) * 100));
            const remaining = Math.max(0, q.threshold - q.votes);
            const isVoting = votingId === q.id;
            return (
              <article
                key={q.id}
                className={`rounded-lg border p-2.5 transition-colors ${
                  q.isTopRequested
                    ? "border-gold/60 bg-surface-elevated"
                    : "border-line bg-surface hover:border-primary/50"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono text-[10px]">
                  <span className="uppercase text-muted">{q.category}</span>
                  {q.isTopRequested ? (
                    <span
                      className="inline-flex items-center gap-1 rounded border border-gold/60 bg-gold/15 px-1.5 py-0.5 font-bold text-gold"
                      title={`Reached ${q.threshold}+ community votes`}
                    >
                      <Flame className="size-2.5 shrink-0 fill-current" />
                      <span>Top Requested</span>
                    </span>
                  ) : (
                    <span className="text-[9px] text-muted tabular-nums">
                      {remaining} more for Top Requested
                    </span>
                  )}
                </div>

                <h3 className="mt-1.5 text-xs font-bold leading-snug text-fg">{q.question}</h3>

                {/* Proposed Options Preview */}
                {q.options.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1 font-mono text-[9px]">
                    {q.options.map((opt) => (
                      <span
                        key={opt}
                        className="rounded border border-line/80 bg-bg px-1.5 py-0.5 text-muted"
                      >
                        {opt}
                      </span>
                    ))}
                  </div>
                )}

                {/* Progress Bar toward Top Requested Threshold */}
                {!q.isTopRequested && (
                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-track">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-300"
                      style={{ width: `${Math.max(6, pctToThreshold)}%` }}
                    />
                  </div>
                )}

                {/* Footer: Author + Upvote Button */}
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-line/60 pt-1.5 font-mono text-[10px]">
                  <span className="truncate text-muted">
                    @{q.authorHandle} · {q.authorCity} · {formatRelativeAge(q.createdAt)}
                  </span>

                  <button
                    type="button"
                    disabled={isVoting}
                    onClick={() => void handleToggleVote(q)}
                    aria-pressed={q.myVoted}
                    aria-label={q.myVoted ? `Remove vote for ${q.question}` : `Vote for ${q.question}`}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 font-bold tabular-nums transition-colors ${
                      q.myVoted
                        ? "border-primary bg-primary text-white shadow-2xs"
                        : "border-line bg-bg text-fg hover:border-primary hover:text-primary"
                    }`}
                  >
                    <ArrowBigUp className={`size-3.5 ${q.myVoted ? "fill-current" : ""}`} />
                    <span>{q.votes}</span>
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
