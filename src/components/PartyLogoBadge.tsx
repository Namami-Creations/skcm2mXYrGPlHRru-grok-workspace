/**
 * Bespoke, crisp inline SVG political party emblems & coalition logos
 * for Indian national & state political parties (zero external hotlinks).
 */
function resolvePartyKey(party?: string): string {
  if (!party) return "DEFAULT";
  const upper = party.toUpperCase();
  if (upper.includes("BJP") || upper.includes("BHARATIYA JANATA")) return "BJP";
  if (upper.includes("INC") || upper.includes("CONGRESS")) return "INC";
  if (upper.includes("SAMAJWADI") || /\bSP\b/.test(upper)) return "SP";
  if (upper.includes("TVK") || upper.includes("TAMILAGA")) return "TVK";
  if (upper.includes("AAP") || upper.includes("AAM AADMI")) return "AAP";
  if (upper.includes("TDP") || upper.includes("TELUGU DESAM")) return "TDP";
  if (upper.includes("YSRCP") || upper.includes("YSR")) return "YSRCP";
  if (upper.includes("JMM") || upper.includes("JHARKHAND")) return "JMM";
  if (upper.includes("JKNC") || upper.includes("NATIONAL CONFERENCE")) return "JKNC";
  if (upper.includes("AITC") || upper.includes("TMC") || upper.includes("TRINAMOOL")) return "AITC";
  if (upper.includes("AIADMK")) return "AIADMK";
  if (upper.includes("DMK")) return "DMK";
  if (upper.includes("RJD") || upper.includes("RASHTRIYA JANATA")) return "RJD";
  if (upper.includes("JD(U)") || upper.includes("JDU") || upper.includes("JANATA DAL")) return "JDU";
  if (upper.includes("SHIV SENA") || upper.includes("SHS")) return "SHS";
  if (upper.includes("NCP")) return "NCP";
  if (upper.includes("BJD") || upper.includes("BIJU")) return "BJD";
  if (upper.includes("BRS") || upper.includes("BHARAT RASHTRA")) return "BRS";
  if (upper.includes("CPI") || upper.includes("LDF") || upper.includes("LEFT")) return "LEFT";
  if (upper.includes("BSP")) return "BSP";
  if (upper.includes("NDA")) return "NDA";
  if (upper.includes("INDIA")) return "INDIA";
  if (upper.includes("NPP")) return "NPP";
  if (upper.includes("ZPM")) return "ZPM";
  if (upper.includes("NDPP")) return "NDPP";
  if (upper.includes("SKM")) return "SKM";
  if (upper.includes("AINRC")) return "AINRC";
  return "DEFAULT";
}

export function PartyLogoBadge({
  party,
  color = "#0284c7",
  size = "sm",
  showLabel = false,
}: {
  party?: string;
  color?: string;
  size?: "xs" | "sm" | "md";
  showLabel?: boolean;
}) {
  const key = resolvePartyKey(party);
  const iconDim = size === "xs" ? "size-3.5" : size === "md" ? "size-5" : "size-4";
  const boxDim = size === "xs" ? "size-4" : size === "md" ? "size-6" : "size-5";

  const renderGlyph = () => {
    switch (key) {
      case "BJP":
        // Stylized Lotus Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true">
            <path
              d="M12 3.5 C14 7 14.2 10.5 12 14 C9.8 10.5 10 7 12 3.5 Z"
              fill="currentColor"
            />
            <path
              d="M12 14 C14.8 11.2 17.8 9 19.2 6.8 C19.5 10.8 17.2 14 13.8 15.5 Z"
              fill="currentColor"
              opacity="0.92"
            />
            <path
              d="M12 14 C9.2 11.2 6.2 9 4.8 6.8 C4.5 10.8 6.8 14 10.2 15.5 Z"
              fill="currentColor"
              opacity="0.92"
            />
            <path
              d="M4.2 14.5 C7.2 15 9.8 16 12 18.2 C14.2 16 16.8 15 19.8 14.5 C18.2 18 15.4 19.5 12 19.8 C8.6 19.5 5.8 18 4.2 14.5 Z"
              fill="currentColor"
              opacity="0.82"
            />
          </svg>
        );
      case "INC":
        // Stylized Open Hand Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true">
            <path
              d="M7.5 12.2 V6.2 a1.1 1.1 0 1 1 2.2 0 V10.8 V4.8 a1.1 1.1 0 1 1 2.2 0 V10.5 V5.2 a1.1 1.1 0 1 1 2.2 0 V11 V7.4 a1.1 1.1 0 1 1 2.2 0 V14.2 c0 3.2 -2.2 5.6 -5.3 5.6 c-2.8 0 -4.8 -1.8 -5.7 -4.2 l-1.5 -3.4 a1.1 1.1 0 1 1 2 -0.9 l1.7 2.5 Z"
              fill="currentColor"
            />
          </svg>
        );
      case "SP":
        // Stylized Bicycle Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="6.2" cy="16.2" r="3.4" />
            <circle cx="17.8" cy="16.2" r="3.4" />
            <path d="M6.2 16.2 L10.6 10.5 H15.8 L17.8 16.2 M10.6 10.5 L12.4 16.2 H6.2 M9.4 8.2 H11.8 M15.2 8.2 H17.4" />
          </svg>
        );
      case "TVK":
        // Stylized Twin-Star Victory Crest Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true">
            <path
              d="M12 3.2 L13.8 7.8 L18.7 8.1 L14.9 11.2 L16.1 16 L12 13.4 L7.9 16 L9.1 11.2 L5.3 8.1 L10.2 7.8 Z"
              fill="#facc15"
            />
            <path
              d="M5 18.2 Q12 15.8 19 18.2 L17.6 20.4 Q12 18.6 6.4 20.4 Z"
              fill="currentColor"
            />
          </svg>
        );
      case "AAP":
        // Stylized Broom Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true">
            <path
              d="M17.5 4.2 L19.6 6.3 L12.8 13.1 L10.7 11 Z"
              fill="currentColor"
            />
            <path
              d="M10.4 11.4 L13 14 L8.6 20 L4.2 15.6 Z"
              fill="currentColor"
              opacity="0.92"
            />
            <path
              d="M6.8 18.2 L8.8 15.2 M8.4 19.2 L10.4 16.2"
              stroke="#ffffff"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </svg>
        );
      case "TDP":
        // Stylized Wheel Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="12" r="7.5" />
            <circle cx="12" cy="12" r="2.2" fill="currentColor" />
            <path d="M12 4.5 V19.5 M4.5 12 H19.5 M6.7 6.7 L17.3 17.3 M17.3 6.7 L6.7 17.3" />
          </svg>
        );
      case "YSRCP":
        // Stylized Fan Blades Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true">
            <circle cx="12" cy="12" r="2.2" fill="currentColor" />
            <path d="M12 9.8 C10.2 6.8 10.8 4 12 4 C13.2 4 13.8 6.8 12 9.8 Z" fill="currentColor" />
            <path d="M14 13.2 C17 13.2 19.2 15.2 18.5 16.5 C17.8 17.6 15 16.6 14 13.2 Z" fill="currentColor" />
            <path d="M10 13.2 C7 13.2 4.8 15.2 5.5 16.5 C6.2 17.6 9 16.6 10 13.2 Z" fill="currentColor" />
          </svg>
        );
      case "JMM":
      case "SHS":
        // Stylized Bow & Arrow Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7.5 4.5 C14.5 7 14.5 17 7.5 19.5" />
            <line x1="7.5" y1="4.5" x2="7.5" y2="19.5" strokeWidth="1.2" />
            <line x1="5" y1="12" x2="19.2" y2="12" />
            <path d="M16.2 9.2 L19.2 12 L16.2 14.8" />
          </svg>
        );
      case "RJD":
        // Stylized Lantern Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 5.5 H15 M12 3.5 V5.5" />
            <rect x="7.8" y="8" width="8.4" height="9" rx="2.5" />
            <path d="M12 10.5 C13.2 11.8 13.2 13.8 12 14.8 C10.8 13.8 10.8 11.8 12 10.5 Z" fill="#facc15" stroke="none" />
            <path d="M7 19.5 H17" />
          </svg>
        );
      case "JDU":
        // Stylized Arrow Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="4.5" y1="12" x2="19.5" y2="12" />
            <polyline points="14.5 7 19.5 12 14.5 17" />
            <polyline points="4.5 9.5 7.5 12 4.5 14.5" />
          </svg>
        );
      case "NCP":
        // Stylized Clock Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12.5" r="7" />
            <path d="M12 8.5 V12.5 L15 14.2 M9.5 4 H14.5" />
          </svg>
        );
      case "DMK":
        // Rising Sun over Peaks
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true">
            <path d="M6.5 15.5 A5.5 5.5 0 0 1 17.5 15.5 Z" fill="#facc15" />
            <path d="M3 18.5 L8.5 12 L12.5 16.5 L16 12.5 L21 18.5 Z" fill="currentColor" />
          </svg>
        );
      case "AIADMK":
      case "AITC":
        // Twin Leaves Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true">
            <path d="M12 19 C12 13 8 9 5 7 C5.5 12 7.8 15.5 12 19 Z" fill="currentColor" />
            <path d="M12 19 C12 13 16 9 19 7 C18.5 12 16.2 15.5 12 19 Z" fill="currentColor" opacity="0.85" />
            <circle cx="8.2" cy="7.2" r="1.8" fill="currentColor" />
            <circle cx="15.8" cy="7.2" r="1.8" fill="currentColor" />
          </svg>
        );
      case "BJD":
        // Stylized Conch Spiral Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
            <path d="M12 12 C12 10.5 13.5 10 14.5 11 C16 12.5 15 15.5 12.5 16 C9.5 16.5 7 14 7.2 10.8 C7.5 7 11 4.8 15 5.5 C18.5 6.2 19.5 10 18.5 14" />
          </svg>
        );
      case "BRS":
        // Stylized Transit Wheel/Car Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4.5 14.5 L6.5 9.5 H17.5 L19.5 14.5 V17.5 H4.5 Z" />
            <circle cx="8" cy="17.5" r="1.6" fill="currentColor" />
            <circle cx="16" cy="17.5" r="1.6" fill="currentColor" />
          </svg>
        );
      case "LEFT":
        // Five-Pointed Red/White Star Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true">
            <path
              d="M12 3.8 L14.3 9.2 L20 9.6 L15.6 13.3 L17 19 L12 15.9 L7 19 L8.4 13.3 L4 9.6 L9.7 9.2 Z"
              fill="currentColor"
            />
          </svg>
        );
      case "BSP":
        // Stylized Crest & Crown Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true">
            <path
              d="M5 16.5 V9.5 C5 7.5 7 6.5 9.5 6.5 H14.5 C17.5 6.5 19 8.5 19 11.5 V16.5 H16 V13.5 H11.5 V16.5 H8.5 V12.5 H6.5 V16.5 Z"
              fill="currentColor"
            />
          </svg>
        );
      case "NDA":
      case "INDIA":
        // Coalition Shield Star Emblem
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true">
            <path
              d="M12 3.2 L19 6.2 V12.4 C19 16.6 15.9 19.6 12 20.8 C8.1 19.6 5 16.6 5 12.4 V6.2 Z"
              fill="currentColor"
              opacity="0.22"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="M12 7.5 L13.2 10.6 L16.5 10.8 L13.9 12.9 L14.8 16.1 L12 14.3 L9.2 16.1 L10.1 12.9 L7.5 10.8 L10.8 10.6 Z"
              fill="currentColor"
            />
          </svg>
        );
      default:
        // Civic Pillar / Ballot Crest
        return (
          <svg viewBox="0 0 24 24" className={iconDim} aria-hidden="true">
            <path
              d="M4.5 9.5 L12 4.5 L19.5 9.5 H4.5 Z M6.5 11.5 H9 V17 H6.5 Z M10.8 11.5 H13.2 V17 H10.8 Z M15 11.5 H17.5 V17 H15 Z M4.5 18.5 H19.5 V20 H4.5 Z"
              fill="currentColor"
            />
          </svg>
        );
    }
  };

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-flex ${boxDim} shrink-0 items-center justify-center rounded-md text-white shadow-2xs`}
        style={{ backgroundColor: color }}
        title={party ?? key}
      >
        {renderGlyph()}
      </span>
      {showLabel && party && (
        <span className="truncate font-mono text-[10px] font-bold" style={{ color }}>
          {party}
        </span>
      )}
    </span>
  );
}
