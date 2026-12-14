"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { centralAuthApi, getErrorMessage, orbitApi } from "@/lib/orbit-api";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() || "";

  const statusQuery = useQuery({
    queryKey: ["auth-status"],
    queryFn: ({ signal }) => orbitApi.auth.status(signal),
    retry: false,
  });

  const issuer = statusQuery.data?.centralAuthIssuer || "";
  const verifyQuery = useQuery({
    queryKey: ["verify-email", issuer, token],
    queryFn: () => centralAuthApi.verifyEmail(issuer, token),
    enabled: Boolean(issuer && token),
    retry: false,
  });

  let state: "loading" | "success" | "error" = "loading";
  let message = "Verifying your Orbit email address...";

  if (statusQuery.isError) {
    state = "error";
    message = getErrorMessage(statusQuery.error);
  } else if (!statusQuery.isLoading) {
    if (!token) {
      state = "error";
      message = "Missing verification token.";
    } else if (!issuer) {
      state = "error";
      message = "Central Auth issuer is not configured for this node.";
    } else if (verifyQuery.isSuccess) {
      state = "success";
      message = verifyQuery.data?.message || "Email verified. You may now sign in.";
    } else if (verifyQuery.isError) {
      state = "error";
      message = getErrorMessage(verifyQuery.error);
    }
  }

  return (
    <AuthLayout>
      <div className="mx-auto flex w-full flex-col items-center text-center space-y-4">
        {state === "loading" ? (
          <Loader2 className="w-10 h-10 animate-spin text-indigo-400" />
        ) : state === "success" ? (
          <CheckCircle2 className="w-11 h-11 text-emerald-400" />
        ) : (
          <AlertTriangle className="w-11 h-11 text-amber-400" />
        )}

        <h1 className="text-2xl font-bold tracking-tight text-white">
          {state === "loading"
            ? "Verifying Email"
            : state === "success"
              ? "Email Verified"
              : "Verification Failed"}
        </h1>
        <p className="text-sm text-muted-foreground">{message}</p>

        {state === "success" ? (
          <a
            href="/api/v1/auth/oidc/login"
            className="inline-flex w-full h-11 items-center justify-center rounded-md bg-white text-black font-semibold hover:bg-zinc-200 transition"
          >
            Continue to Orbit Cloud
          </a>
        ) : state === "error" ? (
          <Link
            href="/login"
            className="inline-flex w-full h-11 items-center justify-center rounded-md border border-white/15 text-white font-semibold hover:bg-white/10 transition"
          >
            Back to Sign In
          </Link>
        ) : null}
      </div>
    </AuthLayout>
  );
}

export default function VerifyEmailPage() {
  return (
    <React.Suspense
      fallback={
        <AuthLayout>
          <div className="flex justify-center py-8">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
          </div>
        </AuthLayout>
      }
    >
      <VerifyEmailContent />
    </React.Suspense>
  );
}
