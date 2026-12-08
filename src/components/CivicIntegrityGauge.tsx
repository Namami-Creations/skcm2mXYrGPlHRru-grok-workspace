import { ShieldCheck } from "lucide-react";
import type { CivicIntegrityMetrics } from "@/lib/types";

const DEFAULT_INTEGRITY: CivicIntegrityMetrics = {
  score: 65,
  tier: "Steady",
  voteConsistencyPct: 68,
  participationLongevityPct: 52,
  earlyConsensusAccuracyPct: 72,
};

function tierVisuals(tier: CivicIntegrityMetrics["tier"]) {
  switch (tier) {
    case "Exemplary":
      return {
        stroke: "#0d9488",
        textClass: "text-teal-700 dark:text-teal-300",
        barBg: "#0d9488",
      };
    case "Trusted":
      return {
        stroke: "#0284c7",
        textClass: "text-primary",
        barBg: "#0284c7",
      };
    case "Steady":
      return {
        stroke: "#ca8a04",
        textClass: "text-gold",
        barBg: "#ca8a04",
      };
    default:
      return {
        stroke: "#64748b",
        textClass: "text-muted",
        barBg: "#64748b",
      };
  }
}

export function CivicIntegrityGauge({
  integrity,
  size = "sm",
  showLabel = false,
}: {
  integrity?: CivicIntegrityMetrics | null;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
}) {
  const m = integrity ?? DEFAULT_INTEGRITY;
  const clamped = Math.max(0, Math.min(100, Math.round(m.score)));
  const vis = tierVisuals(m.tier);

  const dims =
    size === "lg"
      ? { px: 64, strokeWidth: 5, text: "text-base" }
      : size === "md"
        ? { px: 46, strokeWidth: 4.5, text: "text-xs" }
        : { px: 36, strokeWidth: 4, text: "text-[10px]" };

  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  const tooltip = `Civic Integrity: ${clamped}/100 (${m.tier}) — Vote Consistency ${m.voteConsistencyPct}%, Participation Longevity ${m.participationLongevityPct}%, Early-Consensus Accuracy ${m.earlyConsensusAccuracyPct}%`;

  return (
    <div
      className="inline-flex shrink-0 items-center gap-2"
      title={tooltip}
      role="img"
      aria-label={tooltip}
    >
      <div
        className="relative inline-flex shrink-0 items-center justify-center"
        style={{ width: dims.px, height: dims.px }}
      >
        <svg
          viewBox="0 0 44 44"
          className="size-full -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="22"
            cy="22"
            r={radius}
            fill="none"
            stroke="var(--color-track)"
            strokeOpacity="0.45"
            strokeWidth={dims.strokeWidth}
          />
          <circle
            cx="22"
            cy="22"
            r={radius}
            fill="none"
            stroke={vis.stroke}
            strokeWidth={dims.strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-700 ease-out"
          />
        </svg>
        <span
          className={`absolute font-mono font-extrabold tabular-nums leading-none ${dims.text} ${vis.textClass}`}
        >
          {clamped}
        </span>
      </div>
      {showLabel && (
        <div className="min-w-0 font-mono leading-tight">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted">
            Integrity
          </div>
          <div className={`text-[11px] font-bold ${vis.textClass}`}>{m.tier}</div>
        </div>
      )}
    </div>
  );
}

export function CivicIntegrityBreakdownCard({
  integrity,
  verified,
}: {
  integrity?: CivicIntegrityMetrics | null;
  verified: boolean;
}) {
  const m = integrity ?? DEFAULT_INTEGRITY;
  const vis = tierVisuals(m.tier);

  const pillars = [
    {
      label: "Vote Consistency",
      weight: "35%",
      value: m.voteConsistencyPct,
      hint: "Steady conviction & calibrated certainty",
    },
    {
      label: "Participation Longevity",
      weight: "30%",
      value: m.participationLongevityPct,
      hint: "Account tenure, streak & multi-poll breadth",
    },
    {
      label: "Early-Consensus Accuracy",
      weight: "35%",
      value: m.earlyConsensusAccuracyPct,
      hint: "Early-call alignment & Brier skill",
    },
  ];

  return (
    <div className="rounded-lg border border-line bg-bg/75 p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <CivicIntegrityGauge integrity={m} size="lg" />
          <div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
              <ShieldCheck className="size-3.5 text-primary" />
              <span>Civic Integrity Score</span>
            </div>
            <p className={`mt-0.5 font-mono text-sm font-extrabold ${vis.textClass}`}>
              {m.score}/100 · {m.tier}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">
              {verified
                ? "Verified 1.0x human identity · Cross-device unified"
                : "Guest session · Verify via OTP to unlock 1.0x weight & longevity boost"}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-2 border-t border-line/70 pt-2.5">
        {pillars.map((p) => (
          <div key={p.label} className="space-y-1 font-mono text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-fg">
                {p.label}{" "}
                <span className="text-[10px] font-normal text-muted">({p.weight})</span>
              </span>
              <span className="font-bold tabular-nums text-fg">{p.value}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-track/55">
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{ width: `${Math.max(6, p.value)}%`, backgroundColor: vis.barBg }}
              />
            </div>
            <p className="font-sans text-[10px] text-muted">{p.hint}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
