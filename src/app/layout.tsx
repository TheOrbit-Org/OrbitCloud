import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { ReactQueryProvider } from "@/modules/core/providers/ReactQueryProvider";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { OrbitProvider } from "@/components/providers/OrbitProvider";

export const metadata: Metadata = {
  title: "Orbit Cloud Portal",
  description: "Self-hosted mini-PaaS control plane",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Reading headers opts into dynamic rendering so Next.js injects the per-request CSP nonce.
  await headers();

  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased">
        <OrbitProvider>
          <ReactQueryProvider>
            <TooltipProvider>
              {children}
              <Toaster />
            </TooltipProvider>
          </ReactQueryProvider>
        </OrbitProvider>
      </body>
    </html>
  );
}
