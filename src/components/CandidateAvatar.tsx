import { PartyLogoBadge } from "@/components/PartyLogoBadge";
import type { Outcome } from "@/lib/types";

type PortraitSpec = {
  bgFrom: string;
  bgTo: string;
  skin: string;
  hair: string;
  attire: string;
  accent: string;
  hasBeard?: "full-white" | "trimmed-salt" | "stubble" | "mustache";
  hasGlasses?: boolean;
  hasTilak?: boolean;
  hasCap?: boolean;
  hasScarf?: boolean;
  initials: string;
  partyShort: string;
};

const PM_PORTRAITS: Record<string, PortraitSpec> = {
  "pm-modi": {
    bgFrom: "#fff7ed",
    bgTo: "#fed7aa",
    skin: "#d8a47f",
    hair: "#f1f5f9",
    attire: "#f97316",
    accent: "#ffffff",
    hasBeard: "full-white",
    hasGlasses: true,
    initials: "NM",
    partyShort: "BJP",
  },
  "pm-rahul": {
    bgFrom: "#f0f9ff",
    bgTo: "#bae6fd",
    skin: "#dfa984",
    hair: "#334155",
    attire: "#ffffff",
    accent: "#0284c7",
    hasBeard: "trimmed-salt",
    initials: "RG",
    partyShort: "INC",
  },
  "pm-yogi": {
    bgFrom: "#fff7ed",
    bgTo: "#fdba74",
    skin: "#d7a07a",
    hair: "#d7a07a",
    attire: "#ea580c",
    accent: "#fb923c",
    hasTilak: true,
    initials: "YA",
    partyShort: "BJP",
  },
  "pm-akhilesh": {
    bgFrom: "#fff1f2",
    bgTo: "#fecdd3",
    skin: "#d9a27c",
    hair: "#1e293b",
    attire: "#f8fafc",
    accent: "#e11d48",
    hasCap: true,
    initials: "AY",
    partyShort: "SP",
  },
  "pm-vijay": {
    bgFrom: "#fff1f2",
    bgTo: "#fda4af",
    skin: "#cfa07e",
    hair: "#1e293b",
    attire: "#9f1239",
    accent: "#facc15",
    hasBeard: "stubble",
    initials: "JV",
    partyShort: "TVK",
  },
  "pm-kejriwal": {
    bgFrom: "#f0fdfa",
    bgTo: "#99f6e4",
    skin: "#dba783",
    hair: "#1e293b",
    attire: "#0f766e",
    accent: "#14b8a6",
    hasBeard: "mustache",
    hasGlasses: true,
    hasScarf: true,
    initials: "AK",
    partyShort: "AAP",
  },
  "pm-himanta": {
    bgFrom: "#fefce8",
    bgTo: "#fed7aa",
    skin: "#d69f7a",
    hair: "#1e293b",
    attire: "#f8fafc",
    accent: "#f97316",
    hasScarf: true,
    initials: "HS",
    partyShort: "BJP",
  },
  "pm-gadkari": {
    bgFrom: "#fff7ed",
    bgTo: "#fde68a",
    skin: "#dba681",
    hair: "#cbd5e1",
    attire: "#f8fafc",
    accent: "#f97316",
    hasGlasses: true,
    initials: "NG",
    partyShort: "BJP",
  },
  "pm-mamata": {
    bgFrom: "#f0fdf4",
    bgTo: "#bbf7d0",
    skin: "#dfa985",
    hair: "#1e293b",
    attire: "#ffffff",
    accent: "#16a34a",
    hasScarf: true,
    initials: "MB",
    partyShort: "AITC",
  },
};

export function CandidateAvatar({
  outcome,
  size = "md",
}: {
  outcome: Pick<Outcome, "id" | "label" | "color" | "party" | "avatarId">;
  size?: "sm" | "md" | "lg";
}) {
  const dim = size === "sm" ? "size-9" : size === "lg" ? "size-14" : "size-11";
  const spec = outcome.avatarId ? PM_PORTRAITS[outcome.avatarId] : undefined;

  if (!spec) {
    return (
      <PartyLogoBadge
        party={outcome.party ?? outcome.label}
        color={outcome.color}
        size={size === "lg" ? "md" : "sm"}
      />
    );
  }

  const gradId = `cand-bg-${outcome.avatarId}`;

  return (
    <div className={`relative ${dim} shrink-0`}>
      <svg
        viewBox="0 0 64 64"
        role="img"
        aria-label={`${outcome.label} (${outcome.party ?? spec.partyShort}) portrait`}
        className="size-full rounded-full shadow-xs"
        style={{ border: `2px solid ${outcome.color}` }}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={spec.bgFrom} />
            <stop offset="100%" stopColor={spec.bgTo} />
          </linearGradient>
        </defs>

        {/* Studio backdrop */}
        <circle cx="32" cy="32" r="32" fill={`url(#${gradId})`} />

        {/* Shoulders / Kurta / Jacket */}
        <path
          d="M10 62 C12 48 21 43 32 43 C43 43 52 48 54 62 Z"
          fill={spec.attire}
        />
        {/* Inner kurta placket / collar */}
        <path d="M27 43 L32 54 L37 43 Z" fill={spec.accent} opacity="0.9" />

        {/* Optional muffler / Assamese gamosa / scarf */}
        {spec.hasScarf && (
          <path
            d="M22 44 Q32 49 42 44 L44 52 Q32 56 20 52 Z"
            fill={spec.accent}
            opacity="0.92"
          />
        )}

        {/* Neck */}
        <rect x="27.5" y="36" width="9" height="9" rx="3" fill={spec.skin} />

        {/* Head */}
        <ellipse cx="32" cy="26.5" rx="11.5" ry="13" fill={spec.skin} />

        {/* Hair / Top of head */}
        {spec.hair !== spec.skin && (
          <path
            d="M20.5 25 C20.5 15 26 12.5 32 12.5 C38 12.5 43.5 15 43.5 25 C42 20 38 18 32 18 C26 18 22 20 20.5 25 Z"
            fill={spec.hair}
          />
        )}

        {/* Optional SP Red Cap */}
        {spec.hasCap && (
          <path
            d="M20.5 21 C22 13 27 11 32 11 C37 11 42 13 43.5 21 Z"
            fill="#e11d48"
          />
        )}

        {/* Optional Forehead Tilak */}
        {spec.hasTilak && (
          <rect x="31.1" y="18.2" width="1.8" height="5.2" rx="0.9" fill="#dc2626" />
        )}

        {/* Eyes & Eyebrows */}
        <circle cx="27.8" cy="26.5" r="1.2" fill="#0f172a" />
        <circle cx="36.2" cy="26.5" r="1.2" fill="#0f172a" />
        <path
          d="M25.4 24 Q27.8 23.1 30 24 M34 24 Q36.2 23.1 38.6 24"
          stroke="#1e293b"
          strokeWidth="1.1"
          fill="none"
          strokeLinecap="round"
        />

        {/* Optional Glasses */}
        {spec.hasGlasses && (
          <g stroke="#334155" strokeWidth="1.15" fill="none">
            <rect x="24.5" y="24.4" width="6.2" height="4.4" rx="1.6" />
            <rect x="33.3" y="24.4" width="6.2" height="4.4" rx="1.6" />
            <line x1="30.7" y1="26.4" x2="33.3" y2="26.4" />
          </g>
        )}

        {/* Beard / Mustache */}
        {spec.hasBeard === "full-white" && (
          <path
            d="M21 29 C21 37.5 26 40.5 32 40.5 C38 40.5 43 37.5 43 29 C41 33 37.5 34.5 32 34.5 C26.5 34.5 23 33 21 29 Z"
            fill="#f1f5f9"
          />
        )}
        {spec.hasBeard === "trimmed-salt" && (
          <path
            d="M22 30.5 C22.5 37 26.8 39.5 32 39.5 C37.2 39.5 41.5 37 42 30.5 C40 33.8 36.8 35.2 32 35.2 C27.2 35.2 24 33.8 22 30.5 Z"
            fill="#475569"
            opacity="0.88"
          />
        )}
        {spec.hasBeard === "stubble" && (
          <path
            d="M22.5 31.5 C23.2 36.8 27 39 32 39 C37 39 40.8 36.8 41.5 31.5 C39.5 34.2 36.5 35.5 32 35.5 C27.5 35.5 24.5 34.2 22.5 31.5 Z"
            fill="#334155"
            opacity="0.6"
          />
        )}
        {spec.hasBeard === "mustache" && (
          <path
            d="M28 32.5 Q32 30.8 36 32.5"
            stroke="#1e293b"
            strokeWidth="1.8"
            fill="none"
            strokeLinecap="round"
          />
        )}

        {/* Smile */}
        <path
          d="M29 34 Q32 35.8 35 34"
          stroke={spec.hasBeard === "full-white" ? "#94a3b8" : "#7c2d12"}
          strokeWidth="1.15"
          fill="none"
          strokeLinecap="round"
        />
      </svg>

      {/* Party Logo Emblem Corner Badge */}
      <span className="absolute -right-1 -bottom-1 rounded-md ring-2 ring-surface">
        <PartyLogoBadge
          party={outcome.party ?? spec.partyShort}
          color={outcome.color}
          size="xs"
        />
      </span>
    </div>
  );
}
