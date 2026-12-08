import { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpCircle,
  Award,
  Bookmark,
  ShieldCheck,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";
import type { ForecasterMilestoneAlert } from "@/lib/forecasterMilestones";
import type { WatchlistMilestoneAlert } from "@/lib/watchlistNotifications";
import type { Language } from "@/lib/types";

function WatchlistToastItem({
  alert,
  lang,
  onInspect,
  onDismiss,
}: {
  alert: WatchlistMilestoneAlert;
  lang: Language;
  onInspect: (marketId: string, alertId: string) => void;
  onDismiss: (alertId: string) => void;
}) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => onDismiss(alert.id), 7500);
    return () => window.clearTimeout(timer);
  }, [alert.id, paused, onDismiss]);

  const meta =
    alert.kind === "outcome_flip"
      ? { Icon: ArrowLeftRight, accentClass: "text-accent" }
      : alert.kind === "verified_threshold"
        ? { Icon: ShieldCheck, accentClass: "text-primary" }
        : alert.kind === "settled"
          ? { Icon: Trophy, accentClass: "text-gold" }
          : { Icon: TrendingUp, accentClass: "text-cyan" };

  const Icon = meta.Icon;

  return (
    <div
      role="status"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="animate-tooltip-enter pointer-events-auto rounded-lg border border-line bg-surface p-3.5 shadow-lg"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold">
            <Icon className={`size-3.5 shrink-0 ${meta.accentClass}`} />
            <span className={meta.accentClass}>{alert.title}</span>
            <span className="text-muted" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-muted">
              <Bookmark className="size-3 fill-current text-primary" />
              {lang === "hi" ? "वॉचलिस्ट" : "Watchlist"}
            </span>
          </div>

          <p className="mt-1 line-clamp-1 text-xs font-bold text-fg">{alert.marketQuestion}</p>
          <p className="mt-0.5 text-xs leading-snug text-muted tabular-nums">{alert.message}</p>

          <div className="mt-2.5 flex items-center gap-3 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => onInspect(alert.marketId, alert.id)}
              className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
            >
              <span>{lang === "hi" ? "पोल खोलें" : "View Poll"}</span>
              <ArrowRight className="size-3" />
            </button>
            <button
              type="button"
              onClick={() => onDismiss(alert.id)}
              className="text-muted hover:text-fg"
            >
              {lang === "hi" ? "बंद करें" : "Dismiss"}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onDismiss(alert.id)}
          aria-label="Dismiss watchlist notification"
          className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-bg hover:text-fg"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

function ForecasterMilestoneToastItem({
  alert,
  lang,
  onOpenProfile,
  onDismiss,
}: {
  alert: ForecasterMilestoneAlert;
  lang: Language;
  onOpenProfile: (alertId: string) => void;
  onDismiss: (alertId: string) => void;
}) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => onDismiss(alert.id), 8500);
    return () => window.clearTimeout(timer);
  }, [alert.id, paused, onDismiss]);

  const Icon =
    alert.kind === "level_up"
      ? ArrowUpCircle
      : alert.kind === "rep_milestone"
        ? Trophy
        : Award;

  return (
    <div
      role="status"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="animate-tooltip-enter pointer-events-auto rounded-lg border border-primary/50 bg-surface p-3.5 shadow-lg"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold">
            <Icon className="size-3.5 shrink-0 text-primary" />
            <span className="text-primary">{alert.title}</span>
            <span className="text-muted" aria-hidden="true">
              ·
            </span>
            <span className="font-semibold text-gold">Level {alert.levelAfter}</span>
          </div>

          <p className="mt-1 text-xs font-bold text-fg">{alert.levelTitle}</p>
          <p className="mt-0.5 text-xs leading-snug text-muted tabular-nums">{alert.message}</p>

          <div className="mt-2.5 flex items-center gap-3 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => onOpenProfile(alert.id)}
              className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
            >
              <span>{lang === "hi" ? "प्रोफ़ाइल देखें" : "Open Profile"}</span>
              <ArrowRight className="size-3" />
            </button>
            <button
              type="button"
              onClick={() => onDismiss(alert.id)}
              className="text-muted hover:text-fg"
            >
              {lang === "hi" ? "बंद करें" : "Dismiss"}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onDismiss(alert.id)}
          aria-label="Dismiss milestone notification"
          className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-bg hover:text-fg"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

export function WatchlistToastStack({
  alerts,
  milestoneAlerts = [],
  lang,
  onInspectMarket,
  onDismiss,
  onOpenProfile,
  onDismissMilestone,
}: {
  alerts: WatchlistMilestoneAlert[];
  milestoneAlerts?: ForecasterMilestoneAlert[];
  lang: Language;
  onInspectMarket: (marketId: string, alertId: string) => void;
  onDismiss: (alertId: string) => void;
  onOpenProfile?: (alertId: string) => void;
  onDismissMilestone?: (alertId: string) => void;
}) {
  if (alerts.length === 0 && milestoneAlerts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Milestone notifications"
      className="pointer-events-none fixed right-3 bottom-20 left-3 z-50 flex flex-col gap-2 sm:right-5 sm:bottom-20 sm:left-auto sm:w-96"
    >
      {milestoneAlerts.slice(0, 2).map((alert) => (
        <ForecasterMilestoneToastItem
          key={alert.id}
          alert={alert}
          lang={lang}
          onOpenProfile={(id) => onOpenProfile?.(id)}
          onDismiss={(id) => onDismissMilestone?.(id)}
        />
      ))}
      {alerts.slice(0, 2).map((alert) => (
        <WatchlistToastItem
          key={alert.id}
          alert={alert}
          lang={lang}
          onInspect={onInspectMarket}
          onDismiss={onDismiss}
        />
      ))}
    </div>
  );
}
