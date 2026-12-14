"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuthStore } from "@/stores/authStore";
import {
  centralAuthApi,
  getErrorMessage,
  isPublicBrowserHostname,
  orbitApi,
  OrbitApiError,
} from "@/lib/orbit-api";
import {
  AlertTriangle,
  ArrowRight,
  Eye,
  EyeOff,
  Fingerprint,
  Loader2,
  RefreshCw,
  Shield,
  UserPlus,
} from "lucide-react";

const OIDC_ERROR_MESSAGES: Record<string, string> = {
  provider_denied: "External sign-in was cancelled. Try again or use email and password.",
  account_exists_link_required:
    "An Orbit account already exists for that email. Sign in with your password first, then link your provider.",
  account_unavailable: "This Orbit account is currently unavailable.",
  oidc_state_missing: "Sign-in session expired. Please try again.",
  oidc_state_invalid: "Sign-in state verification failed. Please try again.",
  oidc_state_expired: "Sign-in session expired. Please try again.",
  oidc_state_mismatch: "Sign-in state mismatch. Please try again.",
};

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSession, setAuthStatus, clearSession } = useAuthStore();

  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = React.useState<number>(0);

  const rawTx = searchParams.get("tx")?.trim() || "";
  const ssoFlag = searchParams.get("sso")?.trim() || "";
  const urlError = searchParams.get("error")?.trim() || "";
  const urlErrorMessage = urlError
    ? OIDC_ERROR_MESSAGES[urlError] || "Unable to complete sign in. Please try again."
    : null;
  const displayError = error || urlErrorMessage;

  const statusQuery = useQuery({
    queryKey: ["auth-status"],
    queryFn: ({ signal }) => orbitApi.auth.status(signal),
    retry: false,
  });

  const meQuery = useQuery({
    queryKey: ["auth-me-probe"],
    queryFn: ({ signal }) => orbitApi.auth.me(signal, true),
    enabled: Boolean(statusQuery.data && !statusQuery.data.needsSetup),
    retry: false,
  });

  const isCentralMode = statusQuery.data?.authMode === "central";
  const centralIssuer = statusQuery.data?.centralAuthIssuer || "";

  const txQuery = useQuery({
    queryKey: ["central-tx", centralIssuer, rawTx],
    queryFn: () => centralAuthApi.describeTransaction(centralIssuer, rawTx),
    enabled: Boolean(isCentralMode && centralIssuer && rawTx && !meQuery.data),
    retry: false,
  });

  const tx = txQuery.isError ? "" : rawTx;
  const txInfo = txQuery.data ?? null;

  React.useEffect(() => {
    if (statusQuery.data) {
      setAuthStatus(statusQuery.data);
    }
  }, [statusQuery.data, setAuthStatus]);

  React.useEffect(() => {
    if (meQuery.data) {
      setSession(meQuery.data);
      router.replace("/");
    } else if (meQuery.error instanceof OrbitApiError && meQuery.error.status === 401) {
      clearSession();
    }
  }, [meQuery.data, meQuery.error, clearSession, router, setSession]);

  React.useEffect(() => {
    if (!statusQuery.data || !isCentralMode || meQuery.isLoading || meQuery.data) return;
    if (rawTx && txQuery.isLoading) return;
    if (!tx && !displayError && ssoFlag !== "none") {
      window.location.assign(statusQuery.data?.oidcLoginUrl || "/api/v1/auth/oidc/login");
    }
  }, [
    statusQuery.data,
    isCentralMode,
    meQuery.isLoading,
    meQuery.data,
    rawTx,
    txQuery.isLoading,
    tx,
    displayError,
    ssoFlag,
  ]);

  const statusLoading =
    statusQuery.isLoading ||
    (isCentralMode && (meQuery.isLoading || (Boolean(rawTx) && txQuery.isLoading)));
  const statusError = statusQuery.isError ? getErrorMessage(statusQuery.error) : null;
  const needsSetup = Boolean(!isCentralMode && statusQuery.data?.needsSetup);
  const browserPublic =
    typeof window !== "undefined" &&
    isPublicBrowserHostname(window.location.hostname);
  const publicWarning = Boolean(
    !isCentralMode && (statusQuery.data?.publicHostWarning || browserPublic)
  );

  React.useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutSeconds > 0) return;
    setError(null);

    if (isCentralMode) {
      if (!tx || !centralIssuer) {
        window.location.assign(statusQuery.data?.oidcLoginUrl || "/api/v1/auth/oidc/login");
        return;
      }
      const trimmedEmail = username.trim();
      if (!trimmedEmail || !password) {
        setError("Email and password are required.");
        return;
      }
      setIsSubmitting(true);
      try {
        const res = await centralAuthApi.transactionLogin(centralIssuer, {
          tx,
          email: trimmedEmail,
          password,
        });
        window.location.assign(res.continue_url);
      } catch (err) {
        setError(getErrorMessage(err));
        setIsSubmitting(false);
      }
      return;
    }

    const trimmedUser = username.trim();
    if (!trimmedUser) {
      setError("Username is required.");
      return;
    }

    if (needsSetup) {
      if (password.length < 10) {
        setError("Admin password must be at least 10 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const session = needsSetup
        ? await orbitApi.auth.setup({ username: trimmedUser, password })
        : await orbitApi.auth.login({ username: trimmedUser, password });

      setSession(session);
      router.replace("/");
    } catch (err) {
      if (err instanceof OrbitApiError && err.status === 429) {
        const retrySec = err.retryAfterSeconds ?? 60;
        setLockoutSeconds(retrySec);
        setError(
          `${err.reason || "Too many attempts."} Try again in ${retrySec}s.`
        );
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <div className="mx-auto flex w-full flex-col justify-center">
        <div className="flex flex-col space-y-2 text-center mb-6">
          {needsSetup ? (
            <UserPlus className="w-11 h-11 text-indigo-400 mx-auto mb-1" />
          ) : (
            <Fingerprint className="w-11 h-11 text-indigo-400 mx-auto mb-1" />
          )}
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {needsSetup ? "Initial Admin Setup" : "Sign in to Orbit Cloud"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isCentralMode
              ? "Sign in with your Orbit identity to access Orbit Cloud."
              : needsSetup
                ? "Create the local administrator account for this Orbit node."
                : "Local-mode authentication via HttpOnly session cookie."}
          </p>
        </div>

        {publicWarning && (
          <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong>Public hostname warning:</strong> This portal is accessed
              from a public hostname. Keep the admin portal bound to localhost or
              your private LAN only.
            </div>
          </div>
        )}

        {statusLoading ? (
          <div className="py-10 flex flex-col items-center gap-3 text-sm text-muted-foreground">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
            <span>{isCentralMode ? "Connecting to Orbit Central Auth..." : "Checking Orbit node status..."}</span>
          </div>
        ) : statusError ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
              {statusError}
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => void statusQuery.refetch()}
              className="w-full gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Retry Connection
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {displayError && (
              <div className="rounded-md bg-destructive/15 p-3 text-sm text-red-300 border border-destructive/30">
                {displayError}
                {lockoutSeconds > 0 && (
                  <div className="mt-1 font-mono text-xs text-amber-300">
                    Locked out: retry available in {lockoutSeconds}s
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label
                htmlFor="username"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                {isCentralMode ? "Orbit Email" : "Admin Username"}
              </Label>
              <Input
                id="username"
                type={isCentralMode ? "email" : "text"}
                placeholder={isCentralMode ? "you@company.com" : "admin"}
                autoComplete={isCentralMode ? "email" : "username"}
                disabled={isSubmitting || lockoutSeconds > 0}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="bg-black/50 border-white/10 text-white h-11"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="password"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Password
                </Label>
                {isCentralMode && (
                  <Link
                    href={tx ? `/forgot-password?tx=${encodeURIComponent(tx)}` : "/forgot-password"}
                    className="text-xs text-indigo-300 hover:text-indigo-200"
                  >
                    Forgot password?
                  </Link>
                )}
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••••••"
                  autoComplete={needsSetup ? "new-password" : "current-password"}
                  disabled={isSubmitting || lockoutSeconds > 0}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="bg-black/50 border-white/10 text-white h-11 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {needsSetup && (
              <div className="space-y-2">
                <Label
                  htmlFor="confirm-password"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Confirm Password
                </Label>
                <Input
                  id="confirm-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••••••"
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="bg-black/50 border-white/10 text-white h-11"
                />
              </div>
            )}

            <Button
              type="submit"
              disabled={isSubmitting || lockoutSeconds > 0}
              className="w-full h-11 bg-white hover:bg-zinc-200 text-black font-semibold"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : lockoutSeconds > 0 ? (
                `Locked (${lockoutSeconds}s)`
              ) : (
                <>
                  {needsSetup ? "Create Admin Account" : isCentralMode && !tx ? "Continue with Orbit" : "Sign In"}
                  <ArrowRight className="ml-2 w-4 h-4" />
                </>
              )}
            </Button>

            {isCentralMode && (
              <>
                {txInfo && txInfo.providers.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted-foreground">
                      <span className="h-px flex-1 bg-white/10" />
                      <span>Or continue with</span>
                      <span className="h-px flex-1 bg-white/10" />
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {txInfo.providers.map((provider) => (
                        <a
                          key={provider.provider}
                          href={provider.start_url}
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-white/15 bg-black/40 px-4 text-xs font-semibold text-white hover:bg-white/10 transition"
                        >
                          {provider.provider === "github" ? (
                            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                              <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.11.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.02 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.16 1.18a10.95 10.95 0 0 1 5.76 0c2.19-1.49 3.16-1.18 3.16-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.67.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                            </svg>
                          ) : (
                            <span className="grid h-4 w-4 place-items-center rounded-full bg-white text-[10px] font-bold text-black">
                              G
                            </span>
                          )}
                          {provider.label}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-2 text-center text-xs text-muted-foreground">
                  New to Orbit?{" "}
                  <Link
                    href={tx ? `/register?tx=${encodeURIComponent(tx)}` : "/register"}
                    className="font-semibold text-white hover:underline"
                  >
                    Create Orbit account
                  </Link>
                </div>
              </>
            )}

            <div className="pt-2 text-center">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-900/60 border border-white/5 text-xs text-zinc-400">
                <Shield className="w-3.5 h-3.5" />
                {isCentralMode ? "Orbit Central SSO + HttpOnly Session" : "Local-only HttpOnly Session"}
              </div>
            </div>
          </form>
        )}
      </div>
    </AuthLayout>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <AuthLayout>
          <div className="py-10 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
          </div>
        </AuthLayout>
      }
    >
      <LoginContent />
    </React.Suspense>
  );
}
