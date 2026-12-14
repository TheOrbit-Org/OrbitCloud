"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { centralAuthApi, getErrorMessage, orbitApi } from "@/lib/orbit-api";
import { ArrowRight, CheckCircle2, Loader2, UserPlus } from "lucide-react";

function RegisterContent() {
  const searchParams = useSearchParams();
  const tx = searchParams.get("tx")?.trim() || "";
  const [displayName, setDisplayName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [registered, setRegistered] = React.useState(false);

  const statusQuery = useQuery({
    queryKey: ["auth-status"],
    queryFn: ({ signal }) => orbitApi.auth.status(signal),
    retry: false,
  });

  const isCentralMode = statusQuery.data?.authMode === "central";
  const centralIssuer = statusQuery.data?.centralAuthIssuer || "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isCentralMode || !centralIssuer) {
      setError("Central registration is only enabled when Orbit Cloud runs in central auth mode.");
      return;
    }
    if (password.length < 10) {
      setError("Password must be at least 10 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await centralAuthApi.register(centralIssuer, {
        email: email.trim(),
        password,
        display_name: displayName.trim() || undefined,
        tx: tx || undefined,
      });
      setRegistered(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!centralIssuer || !email.trim()) return;
    setResending(true);
    setNotice(null);
    try {
      const res = await centralAuthApi.resendVerification(centralIssuer, email.trim(), tx || undefined);
      setNotice(res.message);
    } catch (err) {
      setNotice(getErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout>
      <div className="mx-auto flex w-full flex-col justify-center">
        <div className="flex flex-col space-y-2 text-center mb-6">
          {registered ? (
            <CheckCircle2 className="w-11 h-11 text-emerald-400 mx-auto mb-1" />
          ) : (
            <UserPlus className="w-11 h-11 text-indigo-400 mx-auto mb-1" />
          )}
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {registered ? "Verify your email" : "Create Orbit Account"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {registered
              ? `Check ${email} for your verification link before signing in.`
              : "One Orbit identity gives access to Orbit Cloud and Observatory."}
          </p>
        </div>

        {statusQuery.isLoading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
          </div>
        ) : registered ? (
          <div className="space-y-4">
            <Button
              type="button"
              variant="outline"
              disabled={resending}
              onClick={() => void handleResend()}
              className="w-full h-11"
            >
              {resending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Resend verification email"}
            </Button>
            {notice && <p className="text-xs text-center text-muted-foreground">{notice}</p>}
            <Link
              href={tx ? `/login?tx=${encodeURIComponent(tx)}` : "/login"}
              className="inline-flex w-full h-11 items-center justify-center rounded-md bg-white text-black font-semibold hover:bg-zinc-200 transition"
            >
              Back to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-md bg-destructive/15 p-3 text-sm text-red-300 border border-destructive/30">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Display Name
              </Label>
              <Input
                id="name"
                type="text"
                placeholder="Alex Orbit"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="bg-black/50 border-white/10 text-white h-11"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Email
              </Label>
              <Input
                id="email"
                type="email"
                required
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-black/50 border-white/10 text-white h-11"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Password
              </Label>
              <Input
                id="password"
                type="password"
                required
                minLength={10}
                placeholder="At least 10 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="bg-black/50 border-white/10 text-white h-11"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirm" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Confirm Password
              </Label>
              <Input
                id="confirm"
                type="password"
                required
                placeholder="Repeat password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="bg-black/50 border-white/10 text-white h-11"
              />
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className="w-full h-11 bg-white hover:bg-zinc-200 text-black font-semibold"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  Create Account
                  <ArrowRight className="ml-2 w-4 h-4" />
                </>
              )}
            </Button>

            <div className="pt-1 text-center text-xs text-muted-foreground">
              Already have an Orbit account?{" "}
              <Link
                href={tx ? `/login?tx=${encodeURIComponent(tx)}` : "/login"}
                className="font-semibold text-white hover:underline"
              >
                Sign in
              </Link>
            </div>
          </form>
        )}
      </div>
    </AuthLayout>
  );
}

export default function RegisterPage() {
  return (
    <React.Suspense fallback={<AuthLayout><div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-zinc-500" /></div></AuthLayout>}>
      <RegisterContent />
    </React.Suspense>
  );
}
