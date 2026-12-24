"use client";

import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string | null;
}

class PortalErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Unexpected rendering error.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-6">
          <div className="max-w-md w-full rounded-lg border border-red-500/30 bg-red-500/10 p-4 space-y-2 text-sm">
            <div className="font-semibold text-red-300">Portal Error</div>
            <div className="text-red-200">{this.state.message}</div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function OrbitProvider({ children }: { children: React.ReactNode }) {
  return <PortalErrorBoundary>{children}</PortalErrorBoundary>;
}
