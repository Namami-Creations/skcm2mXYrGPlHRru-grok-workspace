import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Settings,
  Shield,
  SlidersHorizontal,
  Trash2,
  User,
  UserPlus,
  X,
} from "lucide-react";
import {
  getNeonAuthClient,
  getNeonBearerToken,
  type NeonAuthSessionUser,
} from "@/lib/neonClient";
import type { AgeBand, Language, LocaleType, UiMode, UserProfile } from "@/lib/types";

export type AccountModalInitialView =
  | "signin"
  | "signup"
  | "reset"
  | "profile"
  | "security"
  | "preferences"
  | "privacy";

const AGE_BANDS: AgeBand[] = ["18-24", "25-39", "40-59", "60+"];
const LOCALE_OPTIONS: Array<{ value: LocaleType; label: string }> = [
  { value: "urban", label: "Urban / Metro" },
  { value: "semi-urban", label: "Semi-Urban / Tier-2" },
  { value: "rural", label: "Rural" },
];

export function NeonAccountModal({
  user,
  localProfile,
  voterToken,
  initialView = "signin",
  lang,
  theme,
  mode,
  onLangChange,
  onThemeChange,
  onModeChange,
  onOpenShortcuts,
  onOpenPrivacyPolicy,
  onUserChange,
  onLocalProfileUpdated,
  onAccountDeleted,
  onClose,
}: {
  user: NeonAuthSessionUser | null;
  localProfile: UserProfile | null;
  voterToken: string;
  initialView?: AccountModalInitialView;
  lang: Language;
  theme: "light" | "dark";
  mode: UiMode;
  onLangChange: (next: Language) => void;
  onThemeChange: (next: "light" | "dark") => void;
  onModeChange: (next: UiMode) => void;
  onOpenShortcuts: () => void;
  onOpenPrivacyPolicy: () => void;
  onUserChange: (user: NeonAuthSessionUser | null) => void;
  onLocalProfileUpdated: (updated: UserProfile) => void;
  onAccountDeleted: () => void;
  onClose: () => void;
}) {
  const isSettingsTab = (v: AccountModalInitialView) =>
    v === "profile" || v === "security" || v === "preferences" || v === "privacy";

  const [authTab, setAuthTab] = useState<"signin" | "signup" | "reset">(
    initialView === "signup" || initialView === "reset" ? initialView : "signin",
  );
  const [settingsTab, setSettingsTab] = useState<"profile" | "security" | "preferences" | "privacy">(
    isSettingsTab(initialView) ? initialView : "profile",
  );
  const [guestSettingsOpen, setGuestSettingsOpen] = useState(
    !user && (initialView === "preferences" || initialView === "privacy"),
  );

  // Auth forms
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Profile settings
  const [profileName, setProfileName] = useState(user?.name ?? "");
  const [city, setCity] = useState(localProfile?.city ?? "Lucknow");
  const [ageBand, setAgeBand] = useState<AgeBand>(localProfile?.ageBand ?? "25-39");
  const [localeType, setLocaleType] = useState<LocaleType>(localProfile?.localeType ?? "urban");

  // Security settings
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [verifiedSub, setVerifiedSub] = useState<string | null>(null);

  // Privacy & deletion
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [exporting, setExporting] = useState(false);

  // Feedback
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setProfileName(user?.name ?? "");
  }, [user]);

  useEffect(() => {
    if (localProfile) {
      setCity(localProfile.city || "Lucknow");
      setAgeBand(localProfile.ageBand || "25-39");
      setLocaleType(localProfile.localeType || "urban");
    }
  }, [localProfile]);

  function clearFeedback() {
    setError(null);
    setNotice(null);
  }

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    clearFeedback();
    const client = await getNeonAuthClient();
    if (!client) {
      setError("Authentication service is currently unavailable.");
      return;
    }

    setBusy(true);
    try {
      if (authTab === "reset") {
        const res = await client.requestPasswordReset({
          email: email.trim(),
          redirectTo: window.location.origin,
        });
        if (res.error) {
          setError(res.error.message || "Could not send password reset link.");
          return;
        }
        setNotice("If an account matches that email, a password reset link has been sent.");
        return;
      }

      if (authTab === "signup") {
        if (password.length < 8) {
          setError("Password must be at least 8 characters long.");
          return;
        }
        const res = await client.signUp.email({
          email: email.trim(),
          password,
          name: name.trim() || email.trim().split("@")[0],
        });
        if (res.error) {
          setError(res.error.message || "Could not create account.");
          return;
        }
        const sessionRes = await client.getSession();
        const u = sessionRes.data?.user;
        if (u) {
          onUserChange({ id: u.id, email: u.email, name: u.name });
          setGuestSettingsOpen(false);
          setSettingsTab("profile");
          setNotice("Account created and signed in.");
        } else {
          setNotice("Account created. Please sign in with your email and password.");
          setAuthTab("signin");
        }
        setPassword("");
        return;
      }

      const res = await client.signIn.email({
        email: email.trim(),
        password,
      });
      if (res.error) {
        setError(res.error.message || "Invalid email or password.");
        return;
      }
      const sessionRes = await client.getSession();
      const u = sessionRes.data?.user;
      if (u) {
        onUserChange({ id: u.id, email: u.email, name: u.name });
        setGuestSettingsOpen(false);
        setSettingsTab("profile");
        setNotice("Signed in.");
      }
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      if (user && profileName.trim() && profileName.trim() !== user.name) {
        const client = await getNeonAuthClient();
        if (client) {
          const upd = await client.updateUser({ name: profileName.trim() });
          if (upd.error) {
            setError(upd.error.message || "Could not update display name.");
            return;
          }
          onUserChange({ ...user, name: profileName.trim() });
        }
      }

      const res = await fetch("/api/profile/demographics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: voterToken,
          city: city.trim() || "Lucknow",
          ageBand,
          localeType,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.reason || "Could not save forecasting profile.");
        return;
      }
      if (data.profile?.user) {
        onLocalProfileUpdated(data.profile.user as UserProfile);
      }
      setNotice("Profile settings saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    clearFeedback();
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    const client = await getNeonAuthClient();
    if (!client) {
      setError("Authentication service unavailable.");
      return;
    }
    setBusy(true);
    try {
      const res = await client.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: revokeOthers,
      });
      if (res.error) {
        setError(res.error.message || "Could not change password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setNotice(
        revokeOthers
          ? "Password updated and all other sessions signed out."
          : "Password updated.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change password.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeOtherSessions() {
    clearFeedback();
    const client = await getNeonAuthClient();
    if (!client) return;
    setBusy(true);
    try {
      const res = await client.revokeOtherSessions();
      if (res.error) {
        setError(res.error.message || "Could not sign out other devices.");
        return;
      }
      setNotice("Signed out all other active devices.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifySessionToken() {
    clearFeedback();
    setBusy(true);
    try {
      const jwt = await getNeonBearerToken();
      if (!jwt) {
        setError("No active session token available.");
        return;
      }
      const res = await fetch("/api/neon/auth/me", {
        headers: { Authorization: `Bearer ${jwt}` },
      });
      const data = await res.json();
      if (!res.ok || !data.authenticated) {
        setError(data.error || "Session verification failed.");
        return;
      }
      setVerifiedSub(data.user?.sub ?? null);
      setNotice("Session cryptographically verified against Neon Auth JWKS.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    clearFeedback();
    const client = await getNeonAuthClient();
    setBusy(true);
    try {
      if (client) await client.signOut();
      onUserChange(null);
      setVerifiedSub(null);
      setGuestSettingsOpen(false);
      setAuthTab("signin");
      setNotice("Signed out cleanly.");
    } finally {
      setBusy(false);
    }
  }

  async function handleExportMyData() {
    clearFeedback();
    setExporting(true);
    try {
      const jwt = user ? await getNeonBearerToken() : null;
      const res = await fetch(`/api/account/export?token=${encodeURIComponent(voterToken)}`, {
        headers: jwt ? { Authorization: `Bearer ${jwt}` } : undefined,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not export your data.");
        return;
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `oracle-arena-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice("Downloaded your complete personal data archive (JSON).");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    clearFeedback();
    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") {
      setError("Please type DELETE in capital letters to confirm.");
      return;
    }
    setBusy(true);
    try {
      const jwt = user ? await getNeonBearerToken() : null;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (jwt) headers.Authorization = `Bearer ${jwt}`;

      const res = await fetch("/api/account", {
        method: "DELETE",
        headers,
        body: JSON.stringify({
          confirmText: "DELETE",
          token: voterToken,
          deleteCloudAccount: Boolean(user),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Account deletion failed.");
        return;
      }
      const client = await getNeonAuthClient();
      if (client && user) {
        await client.signOut().catch(() => {});
      }
      setDeleteConfirmText("");
      onAccountDeleted();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account deletion failed.");
    } finally {
      setBusy(false);
    }
  }

  const showingSettings = Boolean(user) || guestSettingsOpen;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={showingSettings ? "Account Settings" : "Sign In or Create Account"}
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
      >
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold tracking-tight text-fg sm:text-lg">
              {showingSettings
                ? "Account & Preferences"
                : authTab === "signup"
                  ? "Create Forecaster Account"
                  : authTab === "reset"
                    ? "Reset Your Password"
                    : "Sign In"}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {user
                ? `${user.name} · ${user.email}`
                : showingSettings
                  ? "Manage local preferences, data export, or sign in to sync across devices."
                  : "Sync your civic forecasts, Brier track record, and research archives across devices."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-2 text-muted transition-colors hover:bg-bg hover:text-fg focus-visible:outline-2 focus-visible:outline-primary"
            aria-label="Close account modal"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {!showingSettings ? (
            <div className="mx-auto max-w-md space-y-5">
              {/* Auth Mode Segmented Tabs */}
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-line bg-bg p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab("signin");
                    clearFeedback();
                  }}
                  className={`rounded-md py-2 transition-colors whitespace-nowrap ${
                    authTab === "signin"
                      ? "bg-surface text-fg shadow-xs"
                      : "text-muted hover:text-fg"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab("signup");
                    clearFeedback();
                  }}
                  className={`rounded-md py-2 transition-colors whitespace-nowrap ${
                    authTab === "signup"
                      ? "bg-surface text-fg shadow-xs"
                      : "text-muted hover:text-fg"
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab("reset");
                    clearFeedback();
                  }}
                  className={`rounded-md py-2 transition-colors whitespace-nowrap ${
                    authTab === "reset"
                      ? "bg-surface text-fg shadow-xs"
                      : "text-muted hover:text-fg"
                  }`}
                >
                  Forgot Password
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                {authTab === "signup" && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-fg">
                      Full Name or Handle
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav Sharma"
                      required
                      maxLength={60}
                      className="w-full rounded-lg border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-primary"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-fg">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    autoComplete="email"
                    className="w-full rounded-lg border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-primary"
                  />
                </div>

                {authTab !== "reset" && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-semibold text-fg">Password</label>
                      {authTab === "signin" && (
                        <button
                          type="button"
                          onClick={() => {
                            setAuthTab("reset");
                            clearFeedback();
                          }}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={authTab === "signup" ? "Minimum 8 characters" : "Enter your password"}
                        minLength={8}
                        required
                        autoComplete={authTab === "signup" ? "new-password" : "current-password"}
                        className="w-full rounded-lg border border-line bg-bg px-3.5 py-2.5 pr-10 text-sm text-fg outline-none focus:border-primary"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute inset-y-0 right-2.5 flex items-center text-muted hover:text-fg"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-60"
                >
                  {authTab === "signup" ? (
                    <>
                      <UserPlus className="size-4" />
                      {busy ? "Creating account…" : "Create Account"}
                    </>
                  ) : authTab === "reset" ? (
                    <>
                      <KeyRound className="size-4" />
                      {busy ? "Sending link…" : "Send Password Reset Link"}
                    </>
                  ) : (
                    <>
                      <LogIn className="size-4" />
                      {busy ? "Signing in…" : "Sign In"}
                    </>
                  )}
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-muted">
                <button
                  type="button"
                  onClick={() => {
                    setGuestSettingsOpen(true);
                    setSettingsTab("preferences");
                    clearFeedback();
                  }}
                  className="inline-flex items-center gap-1.5 font-semibold text-fg hover:text-primary"
                >
                  <Settings className="size-3.5" />
                  App Preferences & Local Data
                </button>
                <button
                  type="button"
                  onClick={onOpenPrivacyPolicy}
                  className="hover:text-fg hover:underline"
                >
                  Privacy Policy
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Settings Section Navigation */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-line bg-bg p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsTab("profile");
                      clearFeedback();
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors whitespace-nowrap ${
                      settingsTab === "profile"
                        ? "bg-surface text-fg shadow-xs"
                        : "text-muted hover:text-fg"
                    }`}
                  >
                    <User className="size-3.5" />
                    Profile
                  </button>
                  {user && (
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsTab("security");
                        clearFeedback();
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors whitespace-nowrap ${
                        settingsTab === "security"
                          ? "bg-surface text-fg shadow-xs"
                          : "text-muted hover:text-fg"
                      }`}
                    >
                      <Lock className="size-3.5" />
                      Security
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsTab("preferences");
                      clearFeedback();
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors whitespace-nowrap ${
                      settingsTab === "preferences"
                        ? "bg-surface text-fg shadow-xs"
                        : "text-muted hover:text-fg"
                    }`}
                  >
                    <SlidersHorizontal className="size-3.5" />
                    Preferences
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsTab("privacy");
                      clearFeedback();
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors whitespace-nowrap ${
                      settingsTab === "privacy"
                        ? "bg-surface text-fg shadow-xs"
                        : "text-muted hover:text-fg"
                    }`}
                  >
                    <Shield className="size-3.5" />
                    Privacy & Data
                  </button>
                </div>

                {user ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSignOut()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-bg px-3 py-1.5 text-xs font-semibold text-fg transition-colors hover:border-rose-500/60 hover:text-rose-600 disabled:opacity-50"
                  >
                    <LogOut className="size-3.5" />
                    Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setGuestSettingsOpen(false);
                      setAuthTab("signin");
                      clearFeedback();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110"
                  >
                    <LogIn className="size-3.5" />
                    Sign In / Create Account
                  </button>
                )}
              </div>

              {/* TAB 1: PROFILE */}
              {settingsTab === "profile" && (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    {user && (
                      <>
                        <div>
                          <label className="mb-1.5 block text-xs font-semibold text-fg">
                            Display Name
                          </label>
                          <input
                            type="text"
                            value={profileName}
                            onChange={(e) => setProfileName(e.target.value)}
                            maxLength={60}
                            required
                            className="w-full rounded-lg border border-line bg-bg px-3.5 py-2 text-sm text-fg outline-none focus:border-primary"
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-xs font-semibold text-fg">
                            Account Email
                          </label>
                          <input
                            type="email"
                            value={user.email}
                            disabled
                            className="w-full rounded-lg border border-line bg-bg/60 px-3.5 py-2 text-sm text-muted"
                          />
                        </div>
                      </>
                    )}

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-fg">
                        Forecasting City (India MRP Strata)
                      </label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g. Lucknow, Bengaluru, Mumbai"
                        maxLength={32}
                        className="w-full rounded-lg border border-line bg-bg px-3.5 py-2 text-sm text-fg outline-none focus:border-primary"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-fg">
                        Age Cohort
                      </label>
                      <select
                        value={ageBand}
                        onChange={(e) => setAgeBand(e.target.value as AgeBand)}
                        className="w-full rounded-lg border border-line bg-bg px-3.5 py-2 text-sm text-fg outline-none focus:border-primary"
                      >
                        {AGE_BANDS.map((band) => (
                          <option key={band} value={band}>
                            {band} years
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-fg">
                        Settlement Type
                      </label>
                      <select
                        value={localeType}
                        onChange={(e) => setLocaleType(e.target.value as LocaleType)}
                        className="w-full rounded-lg border border-line bg-bg px-3.5 py-2 text-sm text-fg outline-none focus:border-primary"
                      >
                        {LOCALE_OPTIONS.map((loc) => (
                          <option key={loc.value} value={loc.value}>
                            {loc.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-fg">
                        Forecaster Calibration Standing
                      </label>
                      <div className="flex h-[38px] items-center gap-2 rounded-lg border border-line bg-bg/60 px-3.5 font-mono text-xs text-muted tabular-nums">
                        <span>Skill {localProfile?.rep ?? 1000}</span>
                        <span aria-hidden="true">·</span>
                        <span>{(localProfile?.accuracyPct ?? 72).toFixed(1)}% accuracy</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
                    >
                      {busy ? "Saving…" : "Save Profile"}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 2: SECURITY (SIGNED-IN ONLY) */}
              {settingsTab === "security" && user && (
                <div className="space-y-6">
                  <form onSubmit={handleChangePassword} className="space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-fg">Change Password</h3>
                      <p className="mt-0.5 text-xs text-muted">
                        Choose a strong password of at least 8 characters.
                      </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-fg">
                          Current Password
                        </label>
                        <input
                          type="password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          required
                          autoComplete="current-password"
                          className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-primary"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-fg">
                          New Password
                        </label>
                        <input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          minLength={8}
                          required
                          autoComplete="new-password"
                          className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-primary"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-fg">
                          Confirm New Password
                        </label>
                        <input
                          type="password"
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          minLength={8}
                          required
                          autoComplete="new-password"
                          className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-primary"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-muted">
                      <input
                        type="checkbox"
                        checked={revokeOthers}
                        onChange={(e) => setRevokeOthers(e.target.checked)}
                        className="rounded border-line accent-primary"
                      />
                      Sign out all other devices after changing password
                    </label>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
                      >
                        {busy ? "Updating…" : "Update Password"}
                      </button>
                    </div>
                  </form>

                  <div className="border-t border-line pt-5">
                    <h3 className="text-sm font-bold text-fg">Active Sessions & Verification</h3>
                    <p className="mt-0.5 text-xs text-muted">
                      Verify your cryptographic session signature or revoke access on other browsers.
                    </p>
                    {verifiedSub && (
                      <p className="mt-2 font-mono text-xs text-emerald-700 dark:text-emerald-400">
                        Verified Account Subject: {verifiedSub}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleVerifySessionToken()}
                        className="rounded-lg border border-line bg-bg px-3.5 py-2 text-xs font-semibold text-fg hover:border-primary disabled:opacity-50"
                      >
                        Verify Session Token
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRevokeOtherSessions()}
                        className="rounded-lg border border-line bg-bg px-3.5 py-2 text-xs font-semibold text-fg hover:border-primary disabled:opacity-50"
                      >
                        Sign Out All Other Devices
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: PREFERENCES */}
              {settingsTab === "preferences" && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                    <div>
                      <div className="text-sm font-semibold text-fg">Display Language</div>
                      <div className="text-xs text-muted">
                        Switch interface labels and market questions between English and Hindi.
                      </div>
                    </div>
                    <div className="flex items-center gap-1 rounded-lg border border-line bg-bg p-1 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => onLangChange("en")}
                        className={`rounded-md px-3 py-1.5 ${
                          lang === "en" ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg"
                        }`}
                      >
                        English
                      </button>
                      <button
                        type="button"
                        onClick={() => onLangChange("hi")}
                        className={`rounded-md px-3 py-1.5 ${
                          lang === "hi" ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg"
                        }`}
                      >
                        हिन्दी
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                    <div>
                      <div className="text-sm font-semibold text-fg">Color Theme</div>
                      <div className="text-xs text-muted">
                        Choose light daylight contrast or low-glare dark mode.
                      </div>
                    </div>
                    <div className="flex items-center gap-1 rounded-lg border border-line bg-bg p-1 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => onThemeChange("light")}
                        className={`rounded-md px-3 py-1.5 ${
                          theme === "light" ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg"
                        }`}
                      >
                        Light
                      </button>
                      <button
                        type="button"
                        onClick={() => onThemeChange("dark")}
                        className={`rounded-md px-3 py-1.5 ${
                          theme === "dark" ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg"
                        }`}
                      >
                        Dark
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                    <div>
                      <div className="text-sm font-semibold text-fg">Workspace Mode</div>
                      <div className="text-xs text-muted">
                        Choose between Civic Arena cards or Pro Terminal analytics.
                      </div>
                    </div>
                    <div className="flex items-center gap-1 rounded-lg border border-line bg-bg p-1 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => onModeChange("arena")}
                        className={`rounded-md px-3 py-1.5 ${
                          mode === "arena" ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg"
                        }`}
                      >
                        Arena
                      </button>
                      <button
                        type="button"
                        onClick={() => onModeChange("terminal")}
                        className={`rounded-md px-3 py-1.5 ${
                          mode === "terminal" ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg"
                        }`}
                      >
                        Pro Terminal
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-fg">Keyboard Navigation</div>
                      <div className="text-xs text-muted">
                        View all single-key navigation shortcuts (1-6, J/K, /, E, T, ?).
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenShortcuts();
                      }}
                      className="rounded-lg border border-line bg-bg px-3.5 py-2 text-xs font-semibold text-fg hover:border-primary"
                    >
                      Open Shortcuts
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 4: PRIVACY, DATA EXPORT & ACCOUNT DELETION */}
              {settingsTab === "privacy" && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
                    <div>
                      <h3 className="text-sm font-bold text-fg">Download Your Data</h3>
                      <p className="mt-0.5 text-xs text-muted">
                        Export a machine-readable JSON archive of your account info, forecast history,
                        calibration scores, and cloud research snapshots.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={exporting}
                      onClick={() => void handleExportMyData()}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-bg px-4 py-2 text-xs font-semibold text-fg hover:border-primary disabled:opacity-50"
                    >
                      <Download className="size-3.5" />
                      {exporting ? "Preparing…" : "Export JSON"}
                    </button>
                  </div>

                  <form
                    onSubmit={handleDeleteAccount}
                    className="space-y-3 rounded-xl border border-rose-500/35 bg-rose-500/5 p-4"
                  >
                    <div className="flex items-start gap-2.5">
                      <Trash2 className="mt-0.5 size-4 shrink-0 text-rose-600" />
                      <div>
                        <h3 className="text-sm font-bold text-rose-700 dark:text-rose-400">
                          {user ? "Permanently Delete Account" : "Erase Local Forecaster Profile"}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-muted">
                          {user
                            ? "This permanently deletes your Neon Auth credentials, active sessions, and local forecast profile, and anonymizes cloud activity logs. This action cannot be undone."
                            : "This permanently erases your local anonymous forecaster profile, ballot history, and group memberships from the database and resets your browser session."}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={deleteConfirmText}
                        onChange={(e) => setDeleteConfirmText(e.target.value)}
                        placeholder="Type DELETE to confirm"
                        aria-label="Type DELETE to confirm account deletion"
                        className="flex-1 rounded-lg border border-rose-500/40 bg-surface px-3 py-2 font-mono text-xs text-fg outline-none focus:border-rose-600"
                      />
                      <button
                        type="submit"
                        disabled={busy || deleteConfirmText.trim().toUpperCase() !== "DELETE"}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Trash2 className="size-3.5" />
                        {busy
                          ? "Deleting…"
                          : user
                            ? "Delete Account Permanently"
                            : "Erase Local Data"}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
