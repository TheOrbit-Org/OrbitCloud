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
import { CheckCircle2, KeyRound, Loader2 } from "lucide-react";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() || "";
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const statusQuery = useQuery({
    queryKey: ["auth-status"],
    queryFn: ({ signal }) => orbitApi.auth.status(signal),
    retry: false,
  });

  const centralIssuer = statusQuery.data?.centralAuthIssuer || "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!token) {
      setError("Reset token is missing from the link.");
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
    if (!centralIssuer) return;

    setSubmitting(true);
    try {
      await centralAuthApi.confirmPasswordReset(centralIssuer, token, password);
      setDone(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <div className="mx-auto flex w-full flex-col justify-center space-y-4">
        <div className="text-center space-y-2">
          {done ? (
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
          ) : (
            <KeyRound className="w-10 h-10 text-indigo-400 mx-auto" />
          )}
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {done ? "Password Updated" : "Choose New Password"}
          </h1>
        </div>

        {done ? (
          <a
            href="/api/v1/auth/oidc/login"
            className="inline-flex w-full h-11 items-center justify-center rounded-md bg-white text-black font-semibold hover:bg-zinc-200 transition"
          >
            Sign In to Orbit Cloud
          </a>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-md bg-destructive/15 p-3 text-sm text-red-300 border border-destructive/30">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="new-password" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                New Password
              </Label>
              <Input
                id="new-password"
                type="password"
                required
                minLength={10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 10 characters"
                className="bg-black/50 border-white/10 text-white h-11"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Confirm New Password
              </Label>
              <Input
                id="confirm-password"
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                className="bg-black/50 border-white/10 text-white h-11"
              />
            </div>
            <Button type="submit" disabled={submitting || !centralIssuer} className="w-full h-11 bg-white text-black hover:bg-zinc-200 font-semibold">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Update Password"}
            </Button>
            <div className="text-center text-xs text-muted-foreground">
              <Link href="/login" className="hover:text-white">
                Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </div>
    </AuthLayout>
  );
}

export default function ResetPasswordPage() {
  return (
    <React.Suspense fallback={<AuthLayout><div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-zinc-500" /></div></AuthLayout>}>
      <ResetPasswordContent />
    </React.Suspense>
  );
}
