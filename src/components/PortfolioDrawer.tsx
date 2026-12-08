import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpCircle,
  CheckCircle2,
  Cpu,
  Fingerprint,
  Flame,
  KeyRound,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Target,
  TrendingUp,
  X,
} from "lucide-react";
import {
  RecognitionBadgeStrip,
  RecognitionShowcase,
} from "@/components/RecognitionBadges";
import { CivicIntegrityBreakdownCard } from "@/components/CivicIntegrityGauge";
import {
  computeForecasterProgress,
  type StoredLevelUpFlag,
} from "@/lib/forecasterMilestones";
import {
  getHardwareDeviceStatus,
  rotateHardwareTokenNow,
  type HardwareDeviceStatus,
} from "@/lib/hardwareIntegrity";
import {
  disablePasskeyForUser,
  isWebAuthnSupported,
  registerPasskeyForUser,
} from "@/lib/webauthnClient";
import { CITY_TO_STATE } from "@/lib/forecastMath";
import type { AgeBand, LocaleType, ProfilePortfolioResponse, UserProfile } from "@/lib/types";

const CITIES = Object.keys(CITY_TO_STATE);
const AGE_BANDS: AgeBand[] = ["18-24", "25-39", "40-59", "60+"];
const LOCALES: Array<{ id: LocaleType; label: string }> = [
  { id: "urban", label: "Urban Metro" },
  { id: "semi-urban", label: "Semi-Urban / Tier-2" },
  { id: "rural", label: "Rural / Block" },
];

export function PortfolioDrawer({
  token,
  levelUpFlag,
  onAcknowledgeLevelUp,
  onClose,
  onSelectMarket,
  onProfileUpdated,
}: {
  token: string;
  levelUpFlag?: StoredLevelUpFlag | null;
  onAcknowledgeLevelUp?: () => void;
  onClose: () => void;
  onSelectMarket: (marketId: string) => void;
  onProfileUpdated: (user: UserProfile) => void;
}) {
  const [data, setData] = useState<ProfilePortfolioResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"calls" | "calibration" | "profile">("calls");

  const [city, setCity] = useState("Lucknow");
  const [ageBand, setAgeBand] = useState<AgeBand>("25-39");
  const [localeType, setLocaleType] = useState<LocaleType>("urban");
  const [savingDemo, setSavingDemo] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const [hwStatus, setHwStatus] = useState<HardwareDeviceStatus | null>(null);
  const [rotatingHw, setRotatingHw] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyMsg, setPasskeyMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const webAuthnAvailable = isWebAuthnSupported();

  const loadPortfolio = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/profile?token=${encodeURIComponent(token)}`);
      if (res.ok) {
        const json = (await res.json()) as ProfilePortfolioResponse;
        setData(json);
        setCity(json.user.city || "Lucknow");
        setAgeBand(json.user.ageBand || "25-39");
        setLocaleType(json.user.localeType || "urban");
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadPortfolio();
    void getHardwareDeviceStatus().then(setHwStatus).catch(() => setHwStatus(null));
  }, [loadPortfolio]);

  async function handleToggleVerifiedHumanPasskey() {
    if (!data || passkeyBusy) return;
    setPasskeyBusy(true);
    setPasskeyMsg(null);
    try {
      if (data.user.webauthnVerified) {
        const res = await disablePasskeyForUser(token);
        if (!res.ok) {
          setPasskeyMsg({ tone: "error", text: res.error || "Could not disable passkey." });
          return;
        }
        if (res.user) onProfileUpdated(res.user);
        setPasskeyMsg({
          tone: "ok",
          text: "Passkey verification disabled. Hardware Integrity Hash signing remains active.",
        });
        await loadPortfolio();
      } else {
        const res = await registerPasskeyForUser(token);
        if (!res.ok) {
          setPasskeyMsg({
            tone: "error",
            text: res.error || "Passkey enrollment was not completed.",
          });
          return;
        }
        if (res.user) onProfileUpdated(res.user);
        setPasskeyMsg({
          tone: "ok",
          text: `${res.deviceLabel || "Device Passkey"} bound! Every vote is now cryptographically tied to this physical device (1.0x Verified Human).`,
        });
        await loadPortfolio();
      }
    } finally {
      setPasskeyBusy(false);
    }
  }

  async function handleRotateHardwareToken() {
    if (rotatingHw) return;
    setRotatingHw(true);
    try {
      const next = await rotateHardwareTokenNow();
      setHwStatus(next);
    } finally {
      setRotatingHw(false);
    }
  }

  async function saveDemographics(e: React.FormEvent) {
    e.preventDefault();
    setSavingDemo(true);
    setSaveMsg(null);
    try {
      const res = await fetch("/api/profile/demographics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, city, ageBand, localeType }),
      });
      const json = await res.json();
      if (res.ok && json.ok && json.user) {
        onProfileUpdated(json.user);
        setSaveMsg("Saved! Your demographic stratum now updates MRP Balanced weighting.");
        await loadPortfolio();
      }
    } finally {
      setSavingDemo(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-line bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <Target className="size-4 text-primary" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-fg">Forecaster Track Record & Calibration</h2>
                {levelUpFlag && (
                  <span
                    title={levelUpFlag.reason}
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-primary"
                  >
                    <ArrowUpCircle className="size-3.5 shrink-0" />
                    <span>Level Up</span>
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-muted">
                <span>
                  {data ? `@${data.user.handle} · ${data.user.badge}` : "Loading calibration profile..."}
                </span>
                {data && data.user.badges.length > 0 && (
                  <RecognitionBadgeStrip badges={data.user.badges} maxVisible={2} />
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close portfolio drawer"
            className="rounded-md p-1.5 text-muted hover:bg-bg hover:text-fg"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading && !data ? (
            <div className="py-12 text-center font-mono text-xs text-muted">
              Loading portfolio history...
            </div>
          ) : data ? (
            <div className="space-y-4">
              {/* KPI Strip (Non-Monetary Academic Accuracy & Elo Skill Rating) */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-line bg-bg/70 p-2.5">
                  <p className="font-mono text-[10px] uppercase text-muted">Skill Rating</p>
                  <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-fg">
                    {data.user.rep}
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-bg/70 p-2.5">
                  <p className="font-mono text-[10px] uppercase text-muted">Avg Brier</p>
                  <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-primary">
                    {data.stats.avgBrier.toFixed(3)}
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-bg/70 p-2.5">
                  <p className="font-mono text-[10px] uppercase text-muted">Accuracy</p>
                  <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-fg">
                    {data.user.accuracyPct.toFixed(1)}%
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-bg/70 p-2.5">
                  <p className="font-mono text-[10px] uppercase text-muted">Skill Δ</p>
                  <p
                    className={`mt-0.5 font-mono text-base font-bold tabular-nums ${
                      data.stats.totalSkillDelta >= 0 ? "text-primary" : "text-crimson"
                    }`}
                  >
                    {data.stats.totalSkillDelta >= 0 ? "+" : ""}
                    {data.stats.totalSkillDelta}
                  </p>
                </div>
              </div>

              {/* Streak & Trust Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-bg/60 px-3 py-2 font-mono text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-bold text-accent">
                    <Flame className="size-3.5" /> {data.user.streakDays}d Streak
                  </span>
                  <span className="text-muted">·</span>
                  <span className="inline-flex items-center gap-1 text-fg">
                    {data.user.tier === "verified" ? (
                      <ShieldCheck className="size-3.5 text-primary" />
                    ) : null}
                    {data.user.tier === "verified" ? "1.0x Verified" : "0.25x Guest"}
                  </span>
                  <span className="text-muted">·</span>
                  <span className="text-muted">
                    {data.stats.openCalls} open · {data.stats.settledCalls} settled
                  </span>
                </div>
              </div>

              {/* Civic Integrity Score & 3-Pillar Breakdown */}
              <CivicIntegrityBreakdownCard
                integrity={data.user.civicIntegrity}
                verified={data.user.tier === "verified"}
              />

              {/* Optional Verified Human (WebAuthn Passkey) Toggle & Hardware Integrity Hash */}
              <div className="space-y-3 rounded-lg border border-primary/35 bg-bg/80 p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-fg">
                      <Fingerprint className="size-4 shrink-0 text-primary" />
                      <span>Verified Human (Passkey)</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted">
                      Optional WebAuthn passkey binds every vote to your physical device&apos;s
                      biometrics or security key (1.0x weight) — zero private or biometric data
                      ever leaves your device.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(data.user.webauthnVerified)}
                    aria-label="Toggle Verified Human Passkey verification"
                    disabled={passkeyBusy || !webAuthnAvailable}
                    onClick={() => void handleToggleVerifiedHumanPasskey()}
                    className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-50 ${
                      data.user.webauthnVerified
                        ? "border-primary bg-primary"
                        : "border-line bg-track/70"
                    }`}
                  >
                    <span
                      className={`inline-block size-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        data.user.webauthnVerified ? "translate-x-5.5" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2 font-mono text-[10px]">
                  <span
                    className={`inline-flex items-center gap-1 font-bold ${
                      data.user.webauthnVerified ? "text-primary" : "text-muted"
                    }`}
                  >
                    <KeyRound className="size-3" />
                    {data.user.webauthnVerified
                      ? `Active · ${data.user.webauthnCredentialCount || 1} Passkey Bound (1.0x)`
                      : webAuthnAvailable
                        ? "Off · Toggle ON to enroll device passkey"
                        : "WebAuthn unavailable in this browser"}
                  </span>
                  {passkeyBusy && <span className="text-primary">Waiting for authenticator…</span>}
                </div>

                {passkeyMsg && (
                  <p
                    className={`rounded-md border px-2.5 py-1.5 text-[11px] leading-snug ${
                      passkeyMsg.tone === "ok"
                        ? "border-primary/40 bg-primary/10 text-fg"
                        : "border-crimson/40 bg-crimson/10 text-crimson"
                    }`}
                  >
                    {passkeyMsg.text}
                  </p>
                )}

                {/* Device-Specific Hardware Integrity Hash Status (Web Crypto ECDSA + IndexedDB) */}
                {hwStatus && (
                  <div className="rounded-md border border-line/80 bg-surface/75 p-2.5 font-mono text-[10px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-fg">
                        <Cpu className="size-3.5 text-primary" />
                        Hardware Integrity Hash
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleRotateHardwareToken()}
                        disabled={rotatingHw || !hwStatus.supported}
                        className="inline-flex items-center gap-1 rounded border border-line bg-bg px-1.5 py-0.5 text-[10px] font-semibold text-primary hover:border-primary disabled:opacity-50"
                        title="Rotate the 24-hour device integrity token in IndexedDB"
                      >
                        <RefreshCw className={`size-2.5 ${rotatingHw ? "animate-spin" : ""}`} />
                        Rotate Token
                      </button>
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-muted tabular-nums">
                      <div>
                        Key:{" "}
                        <strong className="text-fg">
                          ECDSA P-256 ({hwStatus.publicKeyThumbprint})
                        </strong>
                      </div>
                      <div>
                        Vault:{" "}
                        <strong className="text-fg">
                          {hwStatus.storageBacked === "indexeddb" ? "IndexedDB Locked" : "Session"}
                        </strong>
                      </div>
                      <div>
                        Device ID: <strong className="text-fg">{hwStatus.deviceIdPreview}</strong>
                      </div>
                      <div>
                        Rotating ID:{" "}
                        <strong className="text-primary">
                          {hwStatus.rotatingIdPreview} (#{hwStatus.rotationCounter})
                        </strong>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Forecaster Milestones & Level Up Progression */}
              {(() => {
                const progress = computeForecasterProgress({
                  voteCount: data.calls.length,
                  rep: data.user.rep,
                });
                const isNewLevelUp = Boolean(levelUpFlag && !levelUpFlag.acknowledged);
                return (
                  <div className="rounded-lg border border-line bg-bg/70 p-3 font-mono">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-fg">
                          Level {progress.level} · {progress.title}
                        </span>
                        {levelUpFlag && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-primary">
                            <ArrowUpCircle className="size-3.5 shrink-0" />
                            <span>Level Up</span>
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-muted tabular-nums">
                        {progress.voteCount} forecast{progress.voteCount === 1 ? "" : "s"} ·{" "}
                        {progress.rep} rep
                      </span>
                    </div>

                    {isNewLevelUp && levelUpFlag && (
                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-line/70 pt-2 text-[11px]">
                        <span className="text-fg">{levelUpFlag.reason}</span>
                        {onAcknowledgeLevelUp && (
                          <button
                            type="button"
                            onClick={onAcknowledgeLevelUp}
                            className="shrink-0 font-bold text-primary hover:underline"
                          >
                            Got it
                          </button>
                        )}
                      </div>
                    )}

                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-track">
                      <div
                        className="h-full rounded-full bg-primary transition-[width] duration-500"
                        style={{ width: `${Math.max(6, progress.progressPct)}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted">
                      <span>{progress.nextGoalText}</span>
                      <span className="font-semibold text-fg tabular-nums">
                        {progress.progressPct}%
                      </span>
                    </div>

                    {progress.unlockedMilestones.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line/60 pt-2 text-[10px] text-muted">
                        <span className="font-bold uppercase text-fg">Unlocked:</span>
                        {progress.unlockedMilestones.slice(-3).map((m, idx) => (
                          <span key={m} className="inline-flex items-center gap-1 text-primary">
                            {idx > 0 && <span className="text-muted">·</span>}
                            <span>{m}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Recognition Badges Showcase (Top Forecaster, Early Bird, Streaks) */}
              <RecognitionShowcase
                badges={data.user.badges}
                accuracyPct={data.user.accuracyPct}
                rep={data.user.rep}
              />

              {/* Sub-Navigation */}
              <div className="flex rounded-lg border border-line bg-bg p-1 font-mono text-xs">
                {(
                  [
                    ["calls", `Forecasts (${data.calls.length})`],
                    ["calibration", "Calibration Curve"],
                    ["profile", "MRP Strata"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`flex-1 rounded-md py-1.5 font-semibold transition-colors ${
                      tab === id
                        ? "bg-primary text-white"
                        : "text-muted hover:text-fg"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Tab 1: Open & Verified Forecasts */}
              {tab === "calls" && (
                <div className="space-y-2.5">
                  {data.calls.length === 0 ? (
                    <div className="rounded-lg border border-line bg-bg/60 p-6 text-center text-xs text-muted">
                      No forecasts recorded yet. Pick any contender tile on the main board to log your first calibrated call.
                    </div>
                  ) : (
                    data.calls.map((c) => {
                      const won = c.status === "settled" && c.winningOutcomeId === c.outcomeId;
                      return (
                        <button
                          key={`${c.marketId}-${c.createdAt}`}
                          type="button"
                          onClick={() => {
                            onSelectMarket(c.marketId);
                            onClose();
                          }}
                          className="w-full rounded-lg border border-line bg-bg/60 p-3 text-left transition-colors hover:border-primary/60"
                        >
                          <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                            <span className="uppercase text-muted">
                              {c.category} · {c.status === "settled" ? "Verified" : "Open"}
                            </span>
                            {c.status === "settled" ? (
                              <span
                                className={`font-bold tabular-nums ${
                                  won ? "text-primary" : "text-crimson"
                                }`}
                              >
                                {won ? "ACCURATE" : "MISS"} · Brier {(c.settledBrier ?? 0).toFixed(3)} ·{" "}
                                Skill Δ {(c.skillDelta ?? 0) >= 0 ? "+" : ""}
                                {c.skillDelta ?? 0}
                              </span>
                            ) : (
                              <span className="font-semibold text-primary tabular-nums">
                                Crowd {c.currentMarketPct.toFixed(1)}%
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs font-semibold leading-snug text-fg">
                            {c.question}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                            <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: c.outcomeColor }}>
                              <span
                                className="size-2 rounded-full"
                                style={{ backgroundColor: c.outcomeColor }}
                              />
                              {c.outcomeLabel}
                            </span>
                            <span className="text-muted tabular-nums">
                              Certainty {c.confidencePct}%
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {/* Tab 2: Visual Calibration Curve */}
              {tab === "calibration" && (
                <div className="space-y-3 rounded-lg border border-line bg-bg/70 p-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-fg">
                      <TrendingUp className="size-4 text-primary" />
                      Stated Confidence vs Actual Hit Rate
                    </div>
                    <span className="font-mono text-[10px] text-muted">Lower Brier = Better</span>
                  </div>
                  <p className="text-xs text-muted">
                    Perfect calibration tracks the diagonal: when you assign 80% confidence, your forecasts should resolve YES roughly 80% of the time.
                  </p>

                  <div className="space-y-3 pt-1">
                    {data.calibrationCurve.map((b) => (
                      <div key={b.label} className="space-y-1 font-mono text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-fg">{b.label} Confidence</span>
                          <span className="tabular-nums text-muted">
                            {b.actualHitPct === null
                              ? `${b.count} settled (pending)`
                              : `Actual ${b.actualHitPct}% vs Target ${b.predictedAvgPct}% (n=${b.count})`}
                          </span>
                        </div>
                        <div className="relative h-3 w-full overflow-hidden rounded-full bg-track">
                          {/* Target calibration tick */}
                          <div
                            className="absolute top-0 bottom-0 z-10 w-0.5 bg-fg/70"
                            style={{ left: `${b.predictedAvgPct}%` }}
                            title={`Perfect calibration target: ${b.predictedAvgPct}%`}
                          />
                          {b.actualHitPct !== null && (
                            <div
                              className="h-full rounded-full bg-primary transition-all duration-500"
                              style={{ width: `${Math.max(4, b.actualHitPct)}%` }}
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 3: Demographic Strata for MRP Post-Stratification */}
              {tab === "profile" && (
                <form
                  onSubmit={saveDemographics}
                  className="space-y-3 rounded-lg border border-line bg-bg/70 p-3.5 text-xs"
                >
                  <div className="flex items-center gap-1.5 font-bold text-fg">
                    <MapPin className="size-4 text-primary" />
                    Demographic Stratum (MRP Post-Stratification)
                  </div>
                  <p className="text-muted">
                    Optional self-reported stratum used strictly to compute the Census-balanced MRP consensus layer so urban tech voters don&apos;t drown out semi-urban and rural India.
                  </p>

                  <div>
                    <label className="block font-mono text-[10px] uppercase text-muted">
                      City / Hub
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs text-fg outline-none focus:border-primary"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c} ({CITY_TO_STATE[c]})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block font-mono text-[10px] uppercase text-muted">
                        Age Band
                      </label>
                      <select
                        value={ageBand}
                        onChange={(e) => setAgeBand(e.target.value as AgeBand)}
                        className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs text-fg outline-none focus:border-primary"
                      >
                        {AGE_BANDS.map((ab) => (
                          <option key={ab} value={ab}>
                            {ab} years
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase text-muted">
                        Locality Tier
                      </label>
                      <select
                        value={localeType}
                        onChange={(e) => setLocaleType(e.target.value as LocaleType)}
                        className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs text-fg outline-none focus:border-primary"
                      >
                        {LOCALES.map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingDemo}
                    className="flex w-full items-center justify-center gap-1.5 rounded-md bg-primary py-2 font-mono text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                  >
                    <CheckCircle2 className="size-3.5" />
                    {savingDemo ? "Saving Strata..." : "Save Demographic Stratum"}
                  </button>

                  {saveMsg && (
                    <p className="font-mono text-[11px] font-semibold text-primary">{saveMsg}</p>
                  )}
                </form>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
