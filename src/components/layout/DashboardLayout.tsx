"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/authStore";
import {
  isPublicBrowserHostname,
  registerUnauthorizedHandler,
} from "@/lib/orbit-api";

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { phase, authStatus, error, bootstrap, clearSession } = useAuthStore();

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      clearSession();
      router.replace("/login");
    });
  }, [clearSession, router]);

  useEffect(() => {
    const controller = new AbortController();
    bootstrap(controller.signal);
    return () => controller.abort();
  }, [bootstrap]);

  useEffect(() => {
    if (phase === "UNAUTHENTICATED") {
      if (authStatus?.authMode === "central") {
        window.location.href = authStatus.oidcLoginUrl || "/api/v1/auth/oidc/login";
      } else {
        router.replace("/login");
      }
    }
  }, [phase, router, authStatus]);

  if (phase === "LOADING" || phase === "UNAUTHENTICATED") {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <div className="text-sm font-medium text-muted-foreground">
            {phase === "UNAUTHENTICATED"
              ? "Redirecting to login..."
              : "Verifying local session..."}
          </div>
        </div>
      </div>
    );
  }

  if (phase === "ERROR") {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background text-foreground p-6">
        <div className="max-w-md w-full rounded-xl border border-red-500/30 bg-red-500/10 p-6 space-y-4">
          <div className="flex items-center gap-2 text-red-400 font-semibold">
            <AlertTriangle className="w-5 h-5" />
            Unable to verify Orbit session
          </div>
          <p className="text-sm text-red-200">{error}</p>
          <div className="flex gap-2">
            <Button onClick={() => bootstrap()} className="gap-2">
              <RefreshCw className="w-4 h-4" />
              Retry
            </Button>
            <Button variant="outline" onClick={() => router.replace("/login")}>
              Go to Login
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const browserPublic =
    typeof window !== "undefined" &&
    isPublicBrowserHostname(window.location.hostname);
  const showPublicWarning =
    authStatus?.authMode !== "central" &&
    Boolean(authStatus?.publicHostWarning || browserPublic);

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      <div className="flex-1 flex flex-col relative overflow-hidden">
        <Header />
        {showPublicWarning && (
          <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-2 text-xs text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Security Warning:</strong> Portal accessed via a public
              hostname. Keep the Orbit Admin UI/API bound to localhost or your
              private LAN only—never expose it through a public tunnel.
            </span>
          </div>
        )}
        <main className="flex-1 overflow-y-auto custom-scrollbar p-6 relative">
          <div className="max-w-7xl mx-auto h-full">{children}</div>
        </main>
      </div>
    </div>
  );
}
