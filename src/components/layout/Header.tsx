"use client";

import { useUIStore } from "@/modules/core/store/ui";
import { Menu, LogOut, User as UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuthStore } from "@/stores/authStore";
import { orbitApi } from "@/lib/orbit-api";
import { useRouter, usePathname } from "next/navigation";

export function Header() {
  const toggleSidebar = useUIStore((state) => state.toggleSidebar);
  const { user, authStatus, clearSession } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();
  const isCentral = authStatus?.authMode === "central";

  const handleLogout = async () => {
    try {
      await orbitApi.auth.logout();
    } catch {
      // ignore
    } finally {
      clearSession();
      router.replace(isCentral ? "/login?sso=none" : "/login");
    }
  };

  const handleCentralLogout = () => {
    clearSession();
    window.location.href = authStatus?.oidcLogoutUrl || "/api/v1/auth/oidc/logout";
  };

  const currentSection =
    pathname === "/"
      ? "Overview"
      : pathname
          .split("/")
          .filter(Boolean)[0]
          ?.replace(/-/g, " ")
          .replace(/\b\w/g, (l) => l.toUpperCase()) || "Dashboard";

  return (
    <header className="h-14 glass border-b border-border flex items-center justify-between px-4 sticky top-0 z-10 backdrop-blur-md bg-background/50">
      <div className="flex items-center gap-4">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={toggleSidebar}
          aria-label="Toggle navigation menu"
        >
          <Menu className="w-5 h-5" />
        </Button>
        <div className="hidden md:flex text-sm text-muted-foreground items-center gap-2">
          <span>orbit</span>
          <span className="text-border">/</span>
          <span className="text-foreground font-medium">{currentSection}</span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="User account menu"
            className="flex items-center justify-center w-9 h-9 relative text-muted-foreground hover:text-foreground rounded-full hover:bg-accent transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <UserIcon className="w-5 h-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-56 bg-popover border-border/50 shadow-xl"
          >
            <div className="flex items-center justify-start gap-2 p-2">
              <div className="flex flex-col space-y-1 leading-none">
                <p className="font-medium text-sm text-foreground">
                  {user?.email || user?.username || "Not signed in"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {user
                    ? isCentral
                      ? "Central SSO Session"
                      : "Local Mode Session"
                    : "Unauthenticated"}
                </p>
              </div>
            </div>
            <DropdownMenuSeparator className="bg-border/50" />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer"
              onClick={handleLogout}
            >
              <LogOut className="mr-2 h-4 w-4" />
              <span>Log out</span>
            </DropdownMenuItem>
            {isCentral && (
              <DropdownMenuItem
                className="text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer"
                onClick={handleCentralLogout}
              >
                <LogOut className="mr-2 h-4 w-4" />
                <span>Sign out everywhere</span>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
