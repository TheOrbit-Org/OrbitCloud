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
import { KeyRound, Loader2 } from "lucide-react";

function ForgotPasswordContent() {
  const searchParams = useSearchParams();
  const tx = searchParams.get("tx")?.trim() || "";
  const [email, setEmail] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [sentMessage, setSentMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const statusQuery = useQuery({
    queryKey: ["auth-status"],
    queryFn: ({ signal }) => orbitApi.auth.status(signal),
    retry: false,
  });

  const centralIssuer = statusQuery.data?.centralAuthIssuer || "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!centralIssuer) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await centralAuthApi.requestPasswordReset(centralIssuer, email.trim(), tx || undefined);
      setSentMessage(res.message);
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
          <KeyRound className="w-10 h-10 text-indigo-400 mx-auto" />
          <h1 className="text-2xl font-bold tracking-tight text-white">Reset Password</h1>
          <p className="text-sm text-muted-foreground">
            Enter your Orbit account email for password reset instructions.
          </p>
        </div>

        {sentMessage ? (
          <div className="space-y-4">
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">
              {sentMessage}
            </div>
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
              <Label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Orbit Email
              </Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="bg-black/50 border-white/10 text-white h-11"
              />
            </div>
            <Button type="submit" disabled={submitting || !centralIssuer} className="w-full h-11 bg-white text-black hover:bg-zinc-200 font-semibold">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Send Reset Link"}
            </Button>
            <div className="text-center text-xs text-muted-foreground">
              <Link href={tx ? `/login?tx=${encodeURIComponent(tx)}` : "/login"} className="hover:text-white">
                Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </div>
    </AuthLayout>
  );
}

export default function ForgotPasswordPage() {
  return (
    <React.Suspense fallback={<AuthLayout><div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-zinc-500" /></div></AuthLayout>}>
      <ForgotPasswordContent />
    </React.Suspense>
  );
}
