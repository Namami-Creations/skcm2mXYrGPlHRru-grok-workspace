export type ForecasterMilestoneKind = "vote_milestone" | "rep_milestone" | "level_up";

export type ForecasterMilestoneAlert = {
  id: string;
  milestoneKey: string;
  kind: ForecasterMilestoneKind;
  title: string;
  message: string;
  levelAfter: number;
  levelTitle: string;
  createdAt: number;
};

export type ForecasterLevelTier = {
  level: number;
  title: string;
  minVotes: number;
  minRep: number;
};

export const FORECASTER_LEVELS: ForecasterLevelTier[] = [
  { level: 1, title: "Civic Observer", minVotes: 0, minRep: 0 },
  { level: 2, title: "Active Forecaster", minVotes: 1, minRep: 1000 },
  { level: 3, title: "Sharp Predictor", minVotes: 3, minRep: 1015 },
  { level: 4, title: "Senior Analyst", minVotes: 5, minRep: 1040 },
  { level: 5, title: "Ground Oracle", minVotes: 10, minRep: 1080 },
  { level: 6, title: "Master Superforecaster", minVotes: 20, minRep: 1150 },
];

export const VOTE_COUNT_MILESTONES: Array<{ count: number; label: string }> = [
  { count: 1, label: "First Verified Forecast" },
  { count: 3, label: "Consistent Forecaster (3 Polls)" },
  { count: 5, label: "Multi-Market Analyst (5 Polls)" },
  { count: 10, label: "Veteran Predictor (10 Polls)" },
  { count: 20, label: "Oracle Centurion (20 Polls)" },
];

export const REP_THRESHOLDS: Array<{ rep: number; label: string }> = [
  { rep: 1010, label: "Rising Skill Rating (1,010+)" },
  { rep: 1050, label: "Calibrated Tier (1,050+)" },
  { rep: 1100, label: "Elite Forecaster Tier (1,100+)" },
  { rep: 1200, label: "Grandmaster Rating (1,200+)" },
];

export type ForecasterProgress = {
  level: number;
  title: string;
  voteCount: number;
  rep: number;
  nextLevel: ForecasterLevelTier | null;
  progressPct: number;
  nextGoalText: string;
  unlockedMilestones: string[];
};

export function computeForecasterProgress(params: {
  voteCount: number;
  rep: number;
}): ForecasterProgress {
  const voteCount = Math.max(0, Math.floor(params.voteCount));
  const rep = Math.max(0, Math.round(params.rep));

  let current = FORECASTER_LEVELS[0];
  for (const tier of FORECASTER_LEVELS) {
    if (voteCount >= tier.minVotes && rep >= tier.minRep) {
      current = tier;
    } else if (
      tier.level >= 2 &&
      (voteCount >= tier.minVotes + 2 || (tier.minRep > 1000 && rep >= tier.minRep + 25))
    ) {
      // Allow strong early participation or high reputation alone to advance tier
      current = tier;
    }
  }

  const nextLevel = FORECASTER_LEVELS.find((t) => t.level === current.level + 1) ?? null;

  let progressPct = 100;
  let nextGoalText = "Top forecaster tier reached";
  if (nextLevel) {
    const voteSpan = Math.max(1, nextLevel.minVotes - current.minVotes);
    const voteProg = Math.min(1, Math.max(0, (voteCount - current.minVotes) / voteSpan));
    const repSpan = Math.max(1, nextLevel.minRep - current.minRep);
    const repProg =
      nextLevel.minRep <= current.minRep
        ? 1
        : Math.min(1, Math.max(0, (rep - current.minRep) / repSpan));
    progressPct = Math.round(Math.max(voteProg, (voteProg + repProg) / 2) * 100);

    const remainingVotes = Math.max(0, nextLevel.minVotes - voteCount);
    const remainingRep = Math.max(0, nextLevel.minRep - rep);
    const needs: string[] = [];
    if (remainingVotes > 0) needs.push(`${remainingVotes} more forecast${remainingVotes === 1 ? "" : "s"}`);
    if (remainingRep > 0) needs.push(`+${remainingRep} skill rating`);
    nextGoalText =
      needs.length > 0
        ? `${needs.join(" & ")} to Level ${nextLevel.level} (${nextLevel.title})`
        : `Ready for Level ${nextLevel.level} (${nextLevel.title})`;
  }

  const unlockedMilestones: string[] = [];
  for (const m of VOTE_COUNT_MILESTONES) {
    if (voteCount >= m.count) unlockedMilestones.push(m.label);
  }
  for (const r of REP_THRESHOLDS) {
    if (rep >= r.rep) unlockedMilestones.push(r.label);
  }

  return {
    level: current.level,
    title: current.title,
    voteCount,
    rep,
    nextLevel,
    progressPct,
    nextGoalText,
    unlockedMilestones,
  };
}

export type ForecasterMilestoneSnapshot = {
  voteCount: number;
  rep: number;
  level: number;
};

const LEVEL_UP_STORAGE_PREFIX = "oracle_arena_level_up_v1:";

export type StoredLevelUpFlag = {
  level: number;
  title: string;
  reason: string;
  achievedAt: number;
  acknowledged: boolean;
};

export function readStoredLevelUpFlag(token: string): StoredLevelUpFlag | null {
  if (typeof window === "undefined" || !token) return null;
  try {
    const raw = window.localStorage.getItem(`${LEVEL_UP_STORAGE_PREFIX}${token}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredLevelUpFlag;
    return typeof parsed?.level === "number" ? parsed : null;
  } catch {
    return null;
  }
}

export function writeStoredLevelUpFlag(token: string, flag: StoredLevelUpFlag): void {
  if (typeof window === "undefined" || !token) return;
  try {
    window.localStorage.setItem(`${LEVEL_UP_STORAGE_PREFIX}${token}`, JSON.stringify(flag));
  } catch {
    // Ignore storage quota
  }
}

/**
 * Compares previous vs current user participation (vote count & skill reputation)
 * and emits Forecaster Milestone / Level Up toast alerts when thresholds are crossed.
 */
export function detectForecasterMilestones(params: {
  prev: ForecasterMilestoneSnapshot | null;
  nextVoteCount: number;
  nextRep: number;
  seenKeys: Set<string>;
}): {
  nextSnapshot: ForecasterMilestoneSnapshot;
  alerts: ForecasterMilestoneAlert[];
  leveledUp: boolean;
  progress: ForecasterProgress;
} {
  const { prev, nextVoteCount, nextRep, seenKeys } = params;
  const progress = computeForecasterProgress({ voteCount: nextVoteCount, rep: nextRep });
  const nextSnapshot: ForecasterMilestoneSnapshot = {
    voteCount: nextVoteCount,
    rep: nextRep,
    level: progress.level,
  };

  if (!prev) {
    return { nextSnapshot, alerts: [], leveledUp: false, progress };
  }

  const alerts: ForecasterMilestoneAlert[] = [];
  const now = Date.now();
  let leveledUp = false;

  // 1. Level Up threshold crossed
  if (progress.level > prev.level) {
    const key = `forecaster:level:${progress.level}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      leveledUp = true;
      alerts.push({
        id: `${key}-${now}`,
        milestoneKey: key,
        kind: "level_up",
        title: `Level Up — Level ${progress.level}`,
        message: `You reached ${progress.title} (${nextVoteCount} forecast${nextVoteCount === 1 ? "" : "s"} · ${nextRep} Skill Rating).`,
        levelAfter: progress.level,
        levelTitle: progress.title,
        createdAt: now,
      });
    }
  }

  // 2. Specific Vote Count threshold crossed
  if (nextVoteCount > prev.voteCount) {
    const crossedVote = [...VOTE_COUNT_MILESTONES]
      .reverse()
      .find((m) => prev.voteCount < m.count && nextVoteCount >= m.count);
    if (crossedVote && !leveledUp) {
      const key = `forecaster:votes:${crossedVote.count}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        leveledUp = true;
        alerts.push({
          id: `${key}-${now}`,
          milestoneKey: key,
          kind: "vote_milestone",
          title: "Forecaster Milestone Reached",
          message: `Unlocked "${crossedVote.label}" — Level ${progress.level} (${progress.title}).`,
          levelAfter: progress.level,
          levelTitle: progress.title,
          createdAt: now,
        });
      }
    }
  }

  // 3. Reputation / Skill Rating threshold crossed
  if (nextRep > prev.rep) {
    const crossedRep = [...REP_THRESHOLDS]
      .reverse()
      .find((r) => prev.rep < r.rep && nextRep >= r.rep);
    if (crossedRep) {
      const key = `forecaster:rep:${crossedRep.rep}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        leveledUp = true;
        alerts.push({
          id: `${key}-${now}`,
          milestoneKey: key,
          kind: "rep_milestone",
          title: "Reputation Milestone Reached",
          message: `${crossedRep.label} achieved! Your calibration skill rating is now ${nextRep}.`,
          levelAfter: progress.level,
          levelTitle: progress.title,
          createdAt: now,
        });
      }
    }
  }

  return { nextSnapshot, alerts, leveledUp, progress };
}
