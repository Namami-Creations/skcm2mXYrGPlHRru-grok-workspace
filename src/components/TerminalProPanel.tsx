import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Database,
  Download,
  Gavel,
  Inbox,
  Keyboard,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  PlusCircle,
  Scale,
  ShieldCheck,
  Terminal,
  XCircle,
} from "lucide-react";
import type { AdminAuthStatus, ChartTimeframe, MarketProposal, MarketSummary } from "@/lib/types";
import { NeonWorkspaceSection } from "@/components/NeonWorkspaceSection";

export function TerminalProPanel({
  market,
  timeframe,
  sseLogs,
  adminToken,
  onAdminTokenChange,
  onCampaignCreated,
  onMarketUpdated,
  onOpenShortcuts,
}: {
  market: MarketSummary;
  timeframe: ChartTimeframe;
  sseLogs: string[];
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
  onCampaignCreated: (newMarketId: string) => void;
  onMarketUpdated: () => void;
  onOpenShortcuts?: () => void;
}) {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [passcode, setPasscode] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Settlement Desk
  const [winnerId, setWinnerId] = useState(market.outcomes[0]?.id ?? "");
  const [settlementNote, setSettlementNote] = useState("");
  const [settling, setSettling] = useState(false);
  const [settleMsg, setSettleMsg] = useState<string | null>(null);

  // Proposal Moderation Queue
  const [proposals, setProposals] = useState<MarketProposal[]>([]);
  const [moderatingId, setModeratingId] = useState<string | null>(null);

  // Sponsored Studio
  const [brandName, setBrandName] = useState("");
  const [question, setQuestion] = useState("");
  const [region, setRegion] = useState("Tier-2 UP Cities");
  const [optionsText, setOptionsText] = useState("Option A, Option B, Option C");
  const [creating, setCreating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [togglingBlackout, setTogglingBlackout] = useState(false);

  useEffect(() => {
    setWinnerId(market.outcomes[0]?.id ?? "");
    setSettleMsg(null);
  }, [market.id, market.outcomes]);

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (adminToken) h.Authorization = `Bearer ${adminToken}`;
    return h;
  }, [adminToken]);

  const loadAdminStatus = useCallback(async () => {
    const res = await fetch("/api/admin/status", {
      headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : undefined,
    });
    if (res.ok) {
      const data = (await res.json()) as AdminAuthStatus;
      setAuthStatus(data);
    }
  }, [adminToken]);

  const loadProposals = useCallback(async () => {
    const res = await fetch("/api/proposals");
    if (res.ok) {
      const data = await res.json();
      setProposals(data.proposals ?? []);
    }
  }, []);

  useEffect(() => {
    void loadAdminStatus();
    void loadProposals();
  }, [loadAdminStatus, loadProposals]);

  async function handleAdminAuth(e: React.FormEvent) {
    e.preventDefault();
    if (!passcode.trim()) return;
    setAuthBusy(true);
    setAuthError(null);
    const endpoint = authStatus && !authStatus.claimed ? "/api/admin/claim" : "/api/admin/login";
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAuthError(data.reason || "Authentication failed.");
        return;
      }
      onAdminTokenChange(data.adminToken);
      setPasscode("");
      await loadAdminStatus();
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleAdminLogout() {
    if (adminToken) {
      await fetch("/api/admin/logout", {
        method: "POST",
        headers: authHeaders(),
      }).catch(() => {});
    }
    onAdminTokenChange(null);
    await loadAdminStatus();
  }

  async function toggleBlackout() {
    if (!adminToken) return;
    setTogglingBlackout(true);
    try {
      const res = await fetch(`/api/markets/${encodeURIComponent(market.id)}/blackout`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ active: !market.blackoutActive }),
      });
      if (res.ok) onMarketUpdated();
    } finally {
      setTogglingBlackout(false);
    }
  }

  async function handleSettle(e: React.FormEvent) {
    e.preventDefault();
    if (!adminToken || !winnerId || settling) return;
    setSettling(true);
    setSettleMsg(null);
    try {
      const res = await fetch(`/api/markets/${encodeURIComponent(market.id)}/settle`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          winningOutcomeId: winnerId,
          settlementNote:
            settlementNote.trim() || `Verified via ${market.resolutionOracle}.`,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setSettleMsg(data.reason || "Outcome verification failed.");
        return;
      }
      setSettleMsg(
        `Outcome verified as "${data.winningOutcome}"! Graded Brier scores & Skill Ratings for ${data.settledBallots ?? 0} forecasters.`,
      );
      setSettlementNote("");
      onMarketUpdated();
    } finally {
      setSettling(false);
    }
  }

  async function moderateProposal(id: string, action: "approve" | "reject") {
    if (!adminToken) return;
    setModeratingId(id);
    try {
      const res = await fetch(`/api/proposals/${encodeURIComponent(id)}/${action}`, {
        method: "POST",
        headers: authHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        await loadProposals();
        if (action === "approve" && data.marketId) {
          onCampaignCreated(data.marketId);
        }
      }
    } finally {
      setModeratingId(null);
    }
  }

  async function launchCampaign(e: React.FormEvent) {
    e.preventDefault();
    if (!adminToken) return;
    const opts = optionsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!brandName.trim() || !question.trim() || opts.length < 2) return;
    setCreating(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/sponsored", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          brandName,
          question,
          targetRegion: region,
          options: opts,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setStatusMsg(`Published live Ask India campaign (${data.marketId}).`);
        setBrandName("");
        setQuestion("");
        onCampaignCreated(data.marketId);
      } else {
        setStatusMsg(data.reason || "Could not publish campaign.");
      }
    } finally {
      setCreating(false);
    }
  }

  const isAdmin = Boolean(adminToken && authStatus?.authenticated);
  const pendingProposals = proposals.filter((p) => p.status === "pending");

  return (
    <div className="space-y-4">
      {/* Pro Terminal Keyboard Navigation Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-surface px-3.5 py-2 font-mono text-[11px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
          <span className="inline-flex items-center gap-1.5 font-bold uppercase text-primary">
            <Keyboard className="size-3.5" />
            Pro Hotkeys
          </span>
          <span>
            <kbd className="rounded border border-line bg-bg px-1 py-0.5 text-[10px] font-bold text-fg">1–6</kbd> Tabs
          </span>
          <span>
            <kbd className="rounded border border-line bg-bg px-1 py-0.5 text-[10px] font-bold text-fg">J/K</kbd> Markets
          </span>
          <span>
            <kbd className="rounded border border-line bg-bg px-1 py-0.5 text-[10px] font-bold text-fg">/</kbd> Search
          </span>
          <span>
            <kbd className="rounded border border-line bg-bg px-1 py-0.5 text-[10px] font-bold text-fg">E</kbd> Export CSV
          </span>
          <span>
            <kbd className="rounded border border-line bg-bg px-1 py-0.5 text-[10px] font-bold text-fg">T</kbd> Mode
          </span>
          <span>
            <kbd className="rounded border border-line bg-bg px-1 py-0.5 text-[10px] font-bold text-fg">Esc</kbd> Close
          </span>
        </div>
        {onOpenShortcuts && (
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="rounded border border-line bg-bg px-2 py-0.5 text-[10px] font-bold text-fg hover:border-primary hover:text-primary"
          >
            All Shortcuts (?)
          </button>
        )}
      </div>

      {/* 1. Weighted Consensus Depth & Live SSE Telemetry */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-line bg-surface p-4 font-mono text-xs">
          <div className="flex items-center justify-between border-b border-line pb-2">
            <span className="flex items-center gap-1.5 font-bold uppercase text-primary">
              <Database className="size-4" />
              Weighted Consensus Depth
            </span>
            <span className="text-[10px] text-muted">
              {market.blackoutMasked ? "ECI Masked" : `${market.totalRawVotes} raw ballots`}
            </span>
          </div>

          <div className="mt-3 space-y-2">
            {market.outcomes.map((o) => (
              <div key={o.id} className="rounded-md border border-line/70 bg-bg p-2.5">
                <div className="flex justify-between">
                  <span className="font-semibold text-fg">{o.label}</span>
                  <span className="font-bold tabular-nums text-primary">
                    {market.blackoutMasked ? "Masked" : `${o.pct.toFixed(1)}%`}
                  </span>
                </div>
                {!market.blackoutMasked && (
                  <div className="mt-1 flex flex-wrap justify-between gap-2 text-[10px] text-muted tabular-nums">
                    <span>Raw: {o.rawVotes}</span>
                    <span>Weighted: {o.weightedVotes}</span>
                    <span className="text-cyan">Top 5%: {o.superPct.toFixed(1)}%</span>
                    <span className="text-primary">MRP: {o.balancedPct.toFixed(1)}%</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-line bg-surface p-4 font-mono text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
            <span className="flex items-center gap-1.5 font-bold uppercase text-cyan">
              <Terminal className="size-4" />
              Sub-Second SSE Data Wire
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {!market.blackoutMasked && (
                <>
                  <a
                    href={`/api/export/${encodeURIComponent(market.id)}?format=csv&dataset=history&tf=${encodeURIComponent(timeframe)}`}
                    className="flex items-center gap-1 rounded-md border border-primary/50 bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary hover:bg-primary/20"
                    title={`Download ${timeframe} historical consensus time-series CSV`}
                  >
                    <Download className="size-3" />
                    History CSV ({timeframe})
                  </a>
                  <a
                    href={`/api/export/${encodeURIComponent(market.id)}?format=csv&dataset=cities`}
                    className="flex items-center gap-1 rounded-md border border-line bg-bg px-2 py-0.5 text-[10px] font-bold text-fg hover:border-primary"
                    title="Download city-level breakdown CSV"
                  >
                    City CSV
                  </a>
                  <a
                    href={`/api/export/${encodeURIComponent(market.id)}?format=json&tf=${encodeURIComponent(timeframe)}`}
                    className="flex items-center gap-1 rounded-md border border-line bg-bg px-2 py-0.5 text-[10px] font-bold text-fg hover:border-primary"
                  >
                    JSON
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="mt-3 h-48 overflow-y-auto rounded-md border border-line bg-bg p-2.5 text-[11px] leading-relaxed text-fg">
            <p className="text-muted">Connected to EventSource /api/stream</p>
            {sseLogs.length === 0 ? (
              <p className="mt-1 text-muted">
                Waiting for live ballot, reaction, or outcome verification events...
              </p>
            ) : (
              sseLogs.map((log, i) => (
                <p key={i} className="mt-1 break-all">
                  {log}
                </p>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 2. Admin Governance & Settlement Gate */}
      <div className="rounded-lg border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div className="flex items-center gap-2">
            {isAdmin ? (
              <ShieldCheck className="size-4 text-primary" />
            ) : (
              <Lock className="size-4 text-accent" />
            )}
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-fg">
              Admin Governance, Outcome Verification & Moderation Desk
            </h3>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => void handleAdminLogout()}
              className="flex items-center gap-1 rounded-md border border-line bg-bg px-2.5 py-1 font-mono text-[11px] text-muted hover:border-crimson hover:text-crimson"
            >
              <LogOut className="size-3" />
              Lock Desk
            </button>
          )}
        </div>

        {!isAdmin ? (
          <form onSubmit={handleAdminAuth} className="mt-3 max-w-md space-y-2.5 text-xs">
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-fg">
              <KeyRound className="size-3.5 text-primary" />
              {authStatus && !authStatus.claimed
                ? "First-Run Setup: Claim Admin Passcode"
                : "Sign In with Admin Passcode"}
            </div>
            <p className="text-muted">
              {authStatus && !authStatus.claimed
                ? "Set an operator passcode (min 6 chars) to lock down official outcome verification, ECI Section 126 blackout toggles, proposal approvals, and sponsored polls."
                : "Admin credentials are required to verify official outcomes, moderate community proposals, or toggle ECI Section 126 blackouts."}
            </p>
            <div className="flex gap-2">
              <input
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder={
                  authStatus && !authStatus.claimed
                    ? "Create admin passcode (min 6 chars)"
                    : "Enter admin passcode"
                }
                className="flex-1 rounded-md border border-line bg-bg px-3 py-2 font-mono text-xs text-fg outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={authBusy || passcode.trim().length < 6}
                className="rounded-md bg-primary px-4 py-2 font-mono text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
              >
                {authBusy
                  ? "Verifying..."
                  : authStatus && !authStatus.claimed
                    ? "Claim Admin"
                    : "Unlock"}
              </button>
            </div>
            {authError && <p className="font-mono text-[11px] text-crimson">{authError}</p>}
          </form>
        ) : (
          <div className="mt-4 space-y-5">
            {/* Row A: Market Settlement + ECI Sec 126 Blackout Control */}
            <div className="grid gap-4 lg:grid-cols-2">
              {/* Settlement Desk */}
              <form
                onSubmit={handleSettle}
                className="space-y-3 rounded-lg border border-primary/35 bg-bg/70 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between font-mono">
                  <span className="flex items-center gap-1.5 font-bold uppercase text-primary">
                    <Gavel className="size-3.5" />
                    Official Outcome Verification
                  </span>
                  <span className="text-[10px] uppercase text-muted">
                    {market.status === "settled" ? "verified" : "open"}
                  </span>
                </div>

                {market.status === "settled" ? (
                  <div className="rounded-md border border-primary/30 bg-surface p-2.5 text-muted">
                    Official outcome has been verified:{" "}
                    <strong className="text-fg">
                      {market.outcomes.find((o) => o.id === market.winningOutcomeId)?.label ??
                        market.winningOutcomeId}
                    </strong>
                    .
                  </div>
                ) : (
                  <>
                    <p className="text-muted">
                      Fact-check closure records the official public result, grades academic Brier accuracy scores, and updates non-monetary Elo Skill Ratings (zero payouts, zero trading).
                    </p>
                    <div>
                      <label className="block font-mono text-[10px] uppercase text-muted">
                        Official Result ({market.resolutionOracle})
                      </label>
                      <select
                        value={winnerId}
                        onChange={(e) => setWinnerId(e.target.value)}
                        className="mt-1 w-full rounded-md border border-line bg-surface px-2.5 py-2 font-mono text-fg outline-none focus:border-primary"
                      >
                        {market.outcomes.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase text-muted">
                        Official Source Note
                      </label>
                      <input
                        value={settlementNote}
                        onChange={(e) => setSettlementNote(e.target.value)}
                        placeholder={`Confirmed via ${market.resolutionOracle}`}
                        className="mt-1 w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-fg outline-none focus:border-primary"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={settling}
                      className="flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 font-mono text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                    >
                      <Gavel className="size-3.5" />
                      {settling ? "Verifying & Grading..." : "Verify Official Outcome & Grade Brier"}
                    </button>
                  </>
                )}
                {settleMsg && (
                  <p className="font-mono text-[11px] font-semibold text-primary">{settleMsg}</p>
                )}
              </form>

              {/* ECI Section 126 Compliance Toggle */}
              <div className="flex flex-col justify-between space-y-3 rounded-lg border border-line bg-bg/70 p-3.5 text-xs">
                <div className="space-y-2">
                  <div className="flex items-center justify-between font-mono">
                    <span className="flex items-center gap-1.5 font-bold uppercase text-fg">
                      <Scale className="size-3.5 text-gold" />
                      ECI Section 126 Quiet Window
                    </span>
                    <span
                      className={`font-bold uppercase ${
                        market.blackoutActive ? "text-crimson" : "text-primary"
                      }`}
                    >
                      {market.blackoutActive ? "MASKED ON" : "OPEN"}
                    </span>
                  </div>
                  <p className="text-muted">
                    Enabling Section 126 Blackout server-side masks vote shares, probability curves, city breakdowns, CSV exports, and ballot submissions for this market until lifted.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={togglingBlackout}
                  onClick={() => void toggleBlackout()}
                  className={`flex items-center justify-center gap-1.5 rounded-md border px-3.5 py-2 font-mono text-xs font-bold transition-colors ${
                    market.blackoutActive
                      ? "border-primary bg-primary text-white hover:brightness-110"
                      : "border-crimson bg-crimson/15 text-crimson hover:bg-crimson hover:text-white"
                  }`}
                >
                  <Scale className="size-3.5" />
                  {togglingBlackout
                    ? "Updating..."
                    : market.blackoutActive
                      ? "Lift ECI Section 126 Blackout"
                      : "Activate ECI Section 126 Blackout"}
                </button>
              </div>
            </div>

            {/* Row B: Community Proposal Moderation Queue */}
            <div className="rounded-lg border border-line bg-bg/70 p-3.5">
              <div className="flex items-center justify-between border-b border-line pb-2 font-mono text-xs">
                <span className="flex items-center gap-1.5 font-bold uppercase text-fg">
                  <Inbox className="size-3.5 text-primary" />
                  Community Market Proposals ({pendingProposals.length} pending)
                </span>
              </div>

              {pendingProposals.length === 0 ? (
                <p className="mt-2.5 font-mono text-[11px] text-muted">
                  No pending community market proposals right now.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {pendingProposals.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-surface p-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[10px] uppercase text-muted">
                          {p.category} · by @{p.proposerHandle} · Oracle: {p.resolutionOracle}
                        </p>
                        <p className="mt-0.5 font-bold text-fg">{p.question}</p>
                        <p className="mt-0.5 font-mono text-[10px] text-muted">
                          Options: {p.options.join(" · ")}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <button
                          type="button"
                          disabled={moderatingId === p.id}
                          onClick={() => void moderateProposal(p.id, "approve")}
                          className="flex items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 font-bold text-white hover:brightness-110 disabled:opacity-50"
                        >
                          <CheckCircle2 className="size-3.5" />
                          Approve Live
                        </button>
                        <button
                          type="button"
                          disabled={moderatingId === p.id}
                          onClick={() => void moderateProposal(p.id, "reject")}
                          className="flex items-center gap-1 rounded-md border border-crimson/50 bg-crimson/10 px-2.5 py-1.5 font-bold text-crimson hover:bg-crimson hover:text-white disabled:opacity-50"
                        >
                          <XCircle className="size-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Row C: Ask India Sponsored Pulse Studio */}
            <div className="rounded-lg border border-accent/40 bg-bg/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                <div className="flex items-center gap-2">
                  <Megaphone className="size-4 text-accent" />
                  <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-fg">
                    &ldquo;Ask India&rdquo; Sponsored Pulse Studio
                  </h4>
                </div>
                <span className="font-mono text-[10px] text-muted">
                  Geo-fenced consumer & policy research with instant CSV/JSON export
                </span>
              </div>

              <form onSubmit={launchCampaign} className="mt-3 grid gap-3 font-mono text-xs sm:grid-cols-2">
                <div>
                  <label className="block text-[10px] uppercase text-muted">
                    Sponsor Brand / Media House
                  </label>
                  <input
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="e.g. Bharat EV Insights"
                    className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 text-fg outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase text-muted">
                    Target Region / Cohort
                  </label>
                  <input
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    placeholder="e.g. Tier-2 UP Cities"
                    className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 text-fg outline-none focus:border-accent"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] uppercase text-muted">Sponsored Question</label>
                  <input
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="e.g. Which broadband fiber provider gives best uptime in Lucknow & Kanpur?"
                    className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 text-fg outline-none focus:border-accent"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] uppercase text-muted">
                    Options (Comma Separated)
                  </label>
                  <input
                    value={optionsText}
                    onChange={(e) => setOptionsText(e.target.value)}
                    className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 text-fg outline-none focus:border-accent"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                  <button
                    type="submit"
                    disabled={creating}
                    className="flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 font-bold text-white hover:brightness-110 disabled:opacity-50"
                  >
                    <PlusCircle className="size-4" />
                    {creating ? "Publishing..." : "Publish Sponsored Poll"}
                  </button>
                  {statusMsg && <span className="text-primary">{statusMsg}</span>}
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Neon Cloud Services Workspace (Realtime Postgres Stream, Object Storage Archive, AI Gateway, Edge Functions) */}
      <NeonWorkspaceSection market={market} timeframe={timeframe} />
    </div>
  );
}
