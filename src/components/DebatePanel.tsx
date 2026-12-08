import { useState } from "react";
import { Award, Flame, MessageSquare, ShieldCheck, Trophy } from "lucide-react";
import { CivicIntegrityGauge } from "@/components/CivicIntegrityGauge";
import { RecognitionBadgeStrip } from "@/components/RecognitionBadges";
import type { DebatePost, LeaderboardEntry, Outcome, UserProfile } from "@/lib/types";

export function DebatePanel({
  marketId,
  outcomes,
  debates,
  leaderboard,
  token,
  user,
  onPosted,
}: {
  marketId: string;
  outcomes: Outcome[];
  debates: DebatePost[];
  leaderboard: LeaderboardEntry[];
  token: string;
  user?: UserProfile | null;
  onPosted: () => void;
}) {
  const [outcomeId, setOutcomeId] = useState(outcomes[0]?.id ?? "");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitPost(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    try {
      await fetch("/api/debate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          marketId,
          token,
          outcomeId: outcomeId || outcomes[0]?.id,
          body,
        }),
      });
      setBody("");
      onPosted();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Left: Debate Rationales */}
      <div className="space-y-3 rounded-lg border border-line bg-surface p-4 lg:col-span-7">
        <div className="flex items-center justify-between border-b border-line pb-2.5">
          <div className="flex items-center gap-2">
            <MessageSquare className="size-4 text-primary" />
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-fg">
              Verified Forecaster Rationales ({debates.length})
            </h3>
          </div>
          <span className="font-mono text-[10px] text-muted">Accuracy-Badged Calls</span>
        </div>

        <form onSubmit={submitPost} className="space-y-2 rounded-lg border border-line bg-bg p-3">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <span className="text-muted">Backing:</span>
            <select
              value={outcomeId || outcomes[0]?.id}
              onChange={(e) => setOutcomeId(e.target.value)}
              className="rounded-md border border-line bg-surface px-2 py-1 text-fg outline-none focus:border-primary"
            >
              {outcomes.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            placeholder="Share your data-backed rationale (no hype or spam)..."
            className="w-full rounded-md border border-line bg-surface p-2 text-xs text-fg outline-none placeholder:text-muted focus:border-primary"
          />
          <button
            type="submit"
            disabled={busy || !body.trim()}
            className="rounded-md bg-primary px-3.5 py-1.5 font-mono text-xs font-bold text-white hover:brightness-110 disabled:opacity-40"
          >
            {busy ? "Posting..." : "Post Rationale"}
          </button>
        </form>

        <div className="space-y-2.5">
          {debates.map((d) => {
            const target = outcomes.find((o) => o.id === d.outcomeId);
            return (
              <div key={d.id} className="rounded-lg border border-line/80 bg-bg/70 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-fg">@{d.handle}</span>
                    {d.tier === "verified" && <ShieldCheck className="size-3.5 text-primary" />}
                    <span className="text-[10px] font-semibold text-primary">· {d.badge}</span>
                  </div>
                  <span
                    className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: `${target?.color ?? "#0d9488"}22`,
                      color: target?.color ?? "#0d9488",
                    }}
                  >
                    {target?.label ?? d.outcomeId}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-fg/90">{d.body}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Database-Backed Calibration, Civic Integrity & Skill Index */}
      <div className="rounded-lg border border-line bg-surface p-4 lg:col-span-5">
        <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
          <div className="flex items-center gap-2">
            <Trophy className="size-4 text-gold" />
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-fg">
              Live Brier & Civic Integrity Index
            </h3>
          </div>
          <span className="font-mono text-[10px] text-muted">Integrity Ring (0-100)</span>
        </div>
        <p className="mt-2 text-xs text-muted">
          Ranked by verified Brier calibration, Skill Rating, and Civic Integrity (vote consistency, longevity &amp; early-consensus accuracy).
        </p>

        {user && (() => {
          const myIdx = leaderboard.findIndex(
            (e) => e.handle.toLowerCase() === user.handle.toLowerCase(),
          );
          const nextAbove =
            myIdx > 0
              ? leaderboard[myIdx - 1]
              : myIdx === -1
                ? leaderboard[leaderboard.length - 1]
                : null;
          const ptsGap = nextAbove ? Math.max(1, nextAbove.rep - user.rep) : 0;

          return (
            <div className="mt-3 rounded-lg border border-primary/40 bg-bg/90 p-3 font-mono text-xs">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <CivicIntegrityGauge integrity={user.civicIntegrity} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-bold text-fg">
                        @{user.handle}{" "}
                        <span className="text-[10px] font-normal text-muted">({user.city})</span>
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted tabular-nums">
                      <span className="font-semibold text-fg">
                        {myIdx >= 0 ? `Rank #${myIdx + 1}` : "Unranked"}
                      </span>
                      <span>·</span>
                      <span>
                        Integrity{" "}
                        <strong className="text-primary">{user.civicIntegrity?.score ?? 65}</strong>
                      </span>
                      <span>·</span>
                      <span>Skill {user.rep}</span>
                    </div>
                  </div>
                </div>
                <span className="flex shrink-0 items-center gap-1 font-bold text-accent">
                  <Flame className="size-3.5" /> {user.streakDays}d
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-muted tabular-nums">
                <span>Brier {user.avgBrier.toFixed(3)}</span>
                <span>·</span>
                <span className="text-primary">{user.accuracyPct.toFixed(1)}% Acc</span>
                {user.civicIntegrity && (
                  <>
                    <span>·</span>
                    <span>
                      Cons {user.civicIntegrity.voteConsistencyPct}% · Long{" "}
                      {user.civicIntegrity.participationLongevityPct}% · Early{" "}
                      {user.civicIntegrity.earlyConsensusAccuracyPct}%
                    </span>
                  </>
                )}
              </div>
              {user.badges && user.badges.length > 0 && (
                <div className="mt-1.5">
                  <RecognitionBadgeStrip badges={user.badges} maxVisible={3} />
                </div>
              )}
              {nextAbove && (
                <p className="mt-1.5 border-t border-line/70 pt-1.5 text-[10px] text-primary tabular-nums">
                  Next Target: <strong>+{ptsGap} Skill pts</strong> to pass @{nextAbove.handle} ({nextAbove.league})
                </p>
              )}
            </div>
          );
        })()}

        <div className="mt-3 space-y-2">
          {leaderboard.map((entry, idx) => (
            <div
              key={entry.handle}
              className="flex items-center justify-between gap-2.5 rounded-lg border border-line/70 bg-bg/80 p-2.5 font-mono text-xs"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="w-5 text-center font-bold text-gold tabular-nums">
                    #{idx + 1}
                  </span>
                  <CivicIntegrityGauge integrity={entry.civicIntegrity} size="sm" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-bold text-fg">@{entry.handle}</span>
                    {entry.tier === "verified" ? (
                      <ShieldCheck className="size-3.5 shrink-0 text-primary" />
                    ) : (
                      <Award className="size-3.5 shrink-0 text-primary" />
                    )}
                  </div>
                  {entry.badges && entry.badges.length > 0 ? (
                    <div className="mt-0.5">
                      <RecognitionBadgeStrip badges={entry.badges} maxVisible={2} />
                    </div>
                  ) : (
                    <p className="mt-0.5 truncate text-[10px] text-primary">{entry.badge}</p>
                  )}
                  <p className="mt-0.5 text-[10px] text-muted">
                    {entry.league} · {entry.callsCount} calls ({entry.settledCount} verified)
                  </p>
                </div>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className="font-bold text-fg">Brier {entry.avgBrier.toFixed(3)}</p>
                <p className="text-[10px] text-primary">{entry.accuracyPct.toFixed(1)}% Acc</p>
                <p className="text-[10px] text-muted">Skill {entry.rep}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
