import { Mail, ShieldCheck, Smartphone, X } from "lucide-react";
import { useState } from "react";
import { CITY_TO_STATE } from "@/lib/forecastMath";
import type { UserProfile } from "@/lib/types";

const CITIES = Object.keys(CITY_TO_STATE);

export function VerifyModal({
  user,
  onClose,
  onVerified,
  onOpenAccountSignIn,
}: {
  user: UserProfile;
  onClose: () => void;
  onVerified: (updated: UserProfile) => void;
  onOpenAccountSignIn?: () => void;
}) {
  const [phone, setPhone] = useState("");
  const [handle, setHandle] = useState(user.handle);
  const [city, setCity] = useState(user.city || "Lucknow");
  const [otpSent, setOtpSent] = useState(false);
  const [sandboxOtp, setSandboxOtp] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function requestOtp() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: user.token, phone }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.reason || "Could not send OTP.");
        return;
      }
      setOtpSent(true);
      setSandboxOtp(typeof data.sandboxOtp === "string" ? data.sandboxOtp : null);
    } catch {
      setError("Network error sending OTP.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: user.token, code, handle, city }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.reason || "Invalid OTP.");
        return;
      }
      onVerified(data.user);
      onClose();
    } catch {
      setError("Network error verifying OTP.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-primary/40 bg-surface p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2 text-sm font-bold text-fg">
            <ShieldCheck className="size-4 text-primary" />
            Unlock 1.0x Verified Weight
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification modal"
            className="rounded p-1 text-muted hover:text-fg"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-muted">
          Guest calls carry <strong className="text-fg">0.25x weight</strong> to stop automated bots. Sign in with your email account (zero phone number required) or verify a +91 number to unlock{" "}
          <strong className="text-primary">1.0x full weight</strong> and cross-device portfolio sync.
        </p>

        {onOpenAccountSignIn && (
          <div className="mt-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAccountSignIn();
              }}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white transition-transform hover:brightness-110 active:scale-[0.98]"
            >
              <Mail className="size-4" />
              Continue with Email Account (1.0x + Cross-Device Sync)
            </button>
          </div>
        )}

        <div className="mt-4 space-y-3 border-t border-line pt-3 font-mono text-xs">
          <p className="text-[11px] font-semibold text-muted">Or verify with Indian mobile OTP (+91)</p>
          <div>
            <label className="block text-[10px] uppercase text-muted">Public Handle</label>
            <input
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 text-fg outline-none focus:border-primary"
              placeholder="e.g. Lucknow_Analyst"
            />
          </div>

          <div>
            <label className="block text-[10px] uppercase text-muted">City / State Hub</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1 w-full rounded-md border border-line bg-bg px-3 py-2 text-fg outline-none focus:border-primary"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c} ({CITY_TO_STATE[c]})
                </option>
              ))}
            </select>
          </div>

          {!otpSent ? (
            <div>
              <label className="block text-[10px] uppercase text-muted">Mobile Number (+91)</label>
              <div className="mt-1 flex gap-2">
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  className="flex-1 rounded-md border border-line bg-bg px-3 py-2 text-fg outline-none focus:border-primary"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void requestOtp()}
                  className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 font-bold text-white hover:brightness-110 disabled:opacity-50"
                >
                  <Smartphone className="size-3.5" />
                  Send OTP
                </button>
              </div>
            </div>
          ) : (
            <div>
              {sandboxOtp && (
                <p className="mb-2 rounded-md border border-cyan/40 bg-cyan/10 px-2.5 py-1.5 text-[11px] text-cyan">
                  Local Sandbox OTP (no SMS gateway configured): <strong>{sandboxOtp}</strong>
                </p>
              )}
              <label className="block text-[10px] uppercase text-muted">Enter 6-Digit OTP</label>
              <div className="mt-1 flex gap-2">
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="6-digit code"
                  className="flex-1 rounded-md border border-line bg-bg px-3 py-2 text-fg outline-none focus:border-primary"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void verifyOtp()}
                  className="rounded-md bg-primary px-4 py-2 font-bold text-white hover:brightness-110 disabled:opacity-50"
                >
                  Verify 1.0x
                </button>
              </div>
            </div>
          )}

          {error && <p className="text-[11px] text-crimson">{error}</p>}
        </div>
      </div>
    </div>
  );
}
