import { BookOpen, Cpu, Scale, ShieldCheck, Smartphone, Users, X } from "lucide-react";

export function TrustMethodologyModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" />
            <h2 className="text-base font-bold text-fg">
              Honest Voting Architecture &amp; Civic Integrity Methodology
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close methodology modal"
            className="rounded-md p-1 text-muted hover:bg-bg hover:text-fg"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs leading-relaxed text-muted">
          <div className="rounded-lg border border-primary/35 bg-primary/5 p-3">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-primary">
              <Users className="size-4" />
              1. 3 Users on One Wi-Fi / IP vs. 1 User on 3 Devices
            </div>
            <p className="mt-1.5 text-fg/90">
              In India, families share home Wi-Fi, students share hostel routers, and Jio/Airtel mobile
              networks place thousands of real citizens behind a single Carrier-Grade NAT IP. A naive
              &ldquo;1 vote per IP&rdquo; rule blocks real voters while failing to stop one person with 3
              devices on mobile data. Instead, every ballot passes a <strong>3-Factor Integrity Shield</strong>{" "}
              using irreversible, server-salted HMAC hashes (zero raw IPs or raw device strings are ever stored):
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-fg/90">
              <li>
                <strong>Per-User Identity Unification (Stops 1 Person on 2–3 Devices):</strong> Verified
                accounts (OTP phone hash or signed-in account) bind to a single human identity. Voting from a
                phone, tablet, and laptop updates your <strong>one unified ballot</strong> instead of counting
                3 times.
              </li>
              <li>
                <strong>Per-Device Anti-Incognito Lock (Stops Cookie-Clearing &amp; Multi-Tab Stuffing):</strong>{" "}
                A privacy-safe browser/device entropy digest prevents opening Incognito or clearing storage
                to cast extra guest ballots from the same phone or PC. A second verified family member
                sharing the same home device can still vote via OTP (capped at 3 verified humans/device).
              </li>
              <li>
                <strong>Per-IP Household &amp; CGNAT Harmonic Dampening (Protects 3 Real Users on 1 IP):</strong>{" "}
                Up to <strong>3 distinct verified humans</strong> on the same IP retain full{" "}
                <strong>1.0x</strong> weight. Unverified guests on the same IP use smooth harmonic decay
                (0.25x → 0.18x → 0.14x, max 3 guests/IP/poll) before requiring verification, neutralizing
                Wi-Fi bot farms without locking out real households.
              </li>
            </ul>
          </div>

          <div className="rounded-lg border border-line bg-bg/70 p-3">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-fg">
              <Smartphone className="size-4 text-primary" />
              2. Hardware Integrity Hash (Web Crypto) &amp; Optional WebAuthn Passkeys
            </div>
            <p className="mt-1">
              Each browser generates a non-extractable <strong>ECDSA P-256</strong> keypair and a
              persistent, 24-hour rotating device token stored in <strong>IndexedDB</strong>. Every
              poll submission is cryptographically signed with a{" "}
              <strong>Hardware Integrity Hash</strong> and cross-verified against IP clustering on
              the backend to distinguish real shared-Wi-Fi households from automated bots. Voters
              can also enable the optional <strong>Verified Human (Passkey)</strong> toggle in their
              User Profile using the <strong>Web Authentication API (WebAuthn)</strong> to bind
              votes directly to a physical biometric authenticator or security key—with zero private
              or biometric data stored.
            </p>
          </div>

          <div className="rounded-lg border border-line bg-bg/70 p-3">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-fg">
              <Scale className="size-4 text-primary" />
              3. Civic Integrity Score (0–100 Circular Gauge)
            </div>
            <p className="mt-1">
              Each forecaster&apos;s Civic Integrity score weighs three auditable pillars:{" "}
              <strong>Vote Consistency (35%)</strong> (steady conviction &amp; calibrated certainty without
              flip-flop churn), <strong>Participation Longevity (30%)</strong> (account tenure, active streak
              &amp; multi-poll breadth), and <strong>Early-Consensus Accuracy (35%)</strong> (early-call
              alignment with consensus &amp; Brier calibration).
            </p>
          </div>

          <div className="rounded-lg border border-line bg-bg/70 p-3">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-fg">
              <Cpu className="size-4 text-accent" />
              4. Brier Calibration, MRP Census Balancing &amp; Zero-PII Privacy
            </div>
            <p className="mt-1">
              Polls report three transparent layers: Raw Crowd, Superforecasters (top Brier accuracy), and
              MRP Census-Balanced (re-weighted across urban/semi-urban/rural strata). Public opinions are
              strictly non-monetary civic forecasts, and all election polls respect ECI Section 126 quiet windows.
            </p>
          </div>

          <div className="rounded-lg border border-line bg-bg/70 p-3">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-fg">
              <BookOpen className="size-4 text-gold" />
              5. Open Auditability
            </div>
            <p className="mt-1">
              Any researcher or citizen can inspect live integrity metrics, blocked bot/duplicate attempts,
              and export full timestamped consensus histories as CSV from the Pro Desk.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
