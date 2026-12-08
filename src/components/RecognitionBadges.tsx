import { Award, CheckCircle2, Flame, Lock, Sunrise, Trophy } from "lucide-react";

type BadgeVisual = {
  label: string;
  description: string;
  colorClass: string;
  Icon: typeof Trophy;
};

const RECOGNITION_CATALOG: Record<string, BadgeVisual> = {
  "Top Forecaster": {
    label: "Top Forecaster",
    description: "Earned by reaching 78%+ calibration accuracy, 1080+ Skill Rating, or Top 3 rank.",
    colorClass: "text-gold",
    Icon: Trophy,
  },
  "Early Bird": {
    label: "Early Bird",
    description: "Earned by casting an early forecast more than 24 hours before poll close.",
    colorClass: "text-cyan",
    Icon: Sunrise,
  },
  "3-Day Streak": {
    label: "3-Day Streak",
    description: "Active forecasting streak of 3 or more consecutive days.",
    colorClass: "text-accent",
    Icon: Flame,
  },
  "7-Day Oracle": {
    label: "7-Day Oracle",
    description: "Active forecasting streak of 7 or more consecutive days.",
    colorClass: "text-accent",
    Icon: Flame,
  },
  "Active Reviser": {
    label: "Active Reviser",
    description: "Updated a forecast as new information emerged.",
    colorClass: "text-primary",
    Icon: Award,
  },
  "Civic Voter": {
    label: "Civic Voter",
    description: "Recorded a verified civic poll ballot.",
    colorClass: "text-primary",
    Icon: Award,
  },
};

function getBadgeVisual(name: string): BadgeVisual {
  const normalized = name === "Early Forecaster" ? "Early Bird" : name;
  return (
    RECOGNITION_CATALOG[normalized] ?? {
      label: normalized,
      description: "Community forecasting recognition milestone.",
      colorClass: "text-primary",
      Icon: Award,
    }
  );
}

/**
 * Clean, unboxed typographic recognition strip for Leaderboard rows and compact headers.
 */
export function RecognitionBadgeStrip({
  badges,
  maxVisible = 3,
}: {
  badges?: string[];
  maxVisible?: number;
}) {
  if (!badges || badges.length === 0) return null;

  // Prioritize signature recognition badges first
  const priorityOrder = ["Top Forecaster", "Early Bird", "7-Day Oracle", "3-Day Streak"];
  const unique = Array.from(
    new Set(badges.map((b) => (b === "Early Forecaster" ? "Early Bird" : b))),
  ).sort((a, b) => {
    const ia = priorityOrder.indexOf(a);
    const ib = priorityOrder.indexOf(b);
    if (ia === -1 && ib === -1) return 0;
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });

  const shown = unique.slice(0, maxVisible);

  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[10px]">
      {shown.map((name, idx) => {
        const meta = getBadgeVisual(name);
        const Icon = meta.Icon;
        return (
          <span key={name} className="inline-flex items-center gap-1" title={meta.description}>
            {idx > 0 && (
              <span aria-hidden="true" className="mr-1 text-line">
                ·
              </span>
            )}
            <Icon className={`size-3 shrink-0 ${meta.colorClass}`} />
            <span className={`font-bold ${meta.colorClass}`}>{meta.label}</span>
          </span>
        );
      })}
    </div>
  );
}

/**
 * Full recognition section for the User Profile Drawer showing Top Forecaster & Early Bird
 * earned state + clear unlock criteria to incentivize high-quality, early contributions.
 */
export function RecognitionShowcase({
  badges,
  accuracyPct,
  rep,
}: {
  badges: string[];
  accuracyPct: number;
  rep: number;
}) {
  const normalizedSet = new Set(
    badges.map((b) => (b === "Early Forecaster" ? "Early Bird" : b)),
  );
  const featured: Array<{
    key: "Top Forecaster" | "Early Bird";
    hint: string;
  }> = [
    {
      key: "Top Forecaster",
      hint: `Reach 78% accuracy (now ${accuracyPct.toFixed(1)}%) or 1080 Skill Rating (now ${rep}).`,
    },
    {
      key: "Early Bird",
      hint: "Cast a forecast on any open poll more than 24h before it closes.",
    },
  ];

  const extraBadges = Array.from(normalizedSet).filter(
    (b) => b !== "Top Forecaster" && b !== "Early Bird" && b !== "New Forecaster",
  );

  return (
    <div className="rounded-lg border border-line bg-bg/70 p-3">
      <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-fg">
          Forecaster Recognition
        </span>
        <span className="font-mono text-[10px] text-muted tabular-nums">
          {Array.from(normalizedSet).filter((b) => b !== "New Forecaster").length} earned
        </span>
      </div>

      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
        {featured.map(({ key, hint }) => {
          const meta = RECOGNITION_CATALOG[key];
          const Icon = meta.Icon;
          const earned = normalizedSet.has(key);
          return (
            <div
              key={key}
              className={`rounded-md border p-2.5 transition-colors ${
                earned
                  ? "border-primary/40 bg-surface"
                  : "border-dashed border-line bg-surface/50 opacity-80"
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className={`inline-flex items-center gap-1.5 font-mono text-xs font-bold ${earned ? meta.colorClass : "text-muted"}`}>
                  <Icon className="size-3.5 shrink-0" />
                  {meta.label}
                </span>
                {earned ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-primary">
                    <CheckCircle2 className="size-3" /> Earned
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-muted">
                    <Lock className="size-3" /> Locked
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-muted">
                {earned ? meta.description : hint}
              </p>
            </div>
          );
        })}
      </div>

      {extraBadges.length > 0 && (
        <div className="mt-2.5 border-t border-line/70 pt-2">
          <RecognitionBadgeStrip badges={extraBadges} maxVisible={6} />
        </div>
      )}
    </div>
  );
}
