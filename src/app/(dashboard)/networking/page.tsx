"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getErrorMessage,
  orbitApi,
  type CloudflareAccount,
  type CloudflareZone,
} from "@/lib/orbit-api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  KeyRound,
  Loader2,
  Network,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from "lucide-react";

export default function CloudflareAndTunnelPage() {
  const queryClient = useQueryClient();

  const [tokenInput, setTokenInput] = React.useState("");
  const [connectNotice, setConnectNotice] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [selectedAccountId, setSelectedAccountId] = React.useState("");
  const [selectedZoneId, setSelectedZoneId] = React.useState("");
  const [selectNotice, setSelectNotice] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [tunnelName, setTunnelName] = React.useState("orbit-pc");
  const [tunnelNotice, setTunnelNotice] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const statusQuery = useQuery({
    queryKey: ["cloudflare-status"],
    queryFn: ({ signal }) => orbitApi.cloudflare.status(signal),
    refetchInterval: 10000,
  });

  const isConnected = Boolean(statusQuery.data?.connected);

  const accountsQuery = useQuery({
    queryKey: ["cloudflare-accounts"],
    queryFn: ({ signal }) => orbitApi.cloudflare.accounts(signal),
    enabled: isConnected,
  });

  const zonesQuery = useQuery({
    queryKey: ["cloudflare-zones"],
    queryFn: ({ signal }) => orbitApi.cloudflare.zones(signal),
    enabled: isConnected,
  });

  const tunnelStatusQuery = useQuery({
    queryKey: ["cloudflare-tunnel-status"],
    queryFn: ({ signal }) => orbitApi.cloudflare.tunnelStatus(signal),
    refetchInterval: 5000,
  });

  const tunnelLogsQuery = useQuery({
    queryKey: ["cloudflare-tunnel-logs"],
    queryFn: ({ signal }) => orbitApi.cloudflare.tunnelLogs(signal),
    refetchInterval: 5000,
  });

  const accounts: CloudflareAccount[] =
    accountsQuery.data?.accounts || accountsQuery.data?.data || [];
  const zones: CloudflareZone[] =
    zonesQuery.data?.zones || zonesQuery.data?.data || [];

  const effectiveAccountId =
    selectedAccountId ||
    statusQuery.data?.accountId ||
    statusQuery.data?.selectedAccount?.id ||
    "";
  const effectiveZoneId =
    selectedZoneId ||
    statusQuery.data?.zoneId ||
    statusQuery.data?.selectedZone?.id ||
    "";

  const connectMutation = useMutation({
    mutationFn: (token: string) => orbitApi.cloudflare.connect(token),
    onSuccess: async () => {
      setTokenInput("");
      setConnectNotice({
        type: "success",
        text: "Cloudflare API token verified and stored encrypted on the server.",
      });
      await queryClient.invalidateQueries({ queryKey: ["cloudflare-status"] });
      await queryClient.invalidateQueries({ queryKey: ["cloudflare-accounts"] });
      await queryClient.invalidateQueries({ queryKey: ["cloudflare-zones"] });
    },
    onError: (err) => {
      setConnectNotice({ type: "error", text: getErrorMessage(err) });
    },
  });

  const selectMutation = useMutation({
    mutationFn: (payload: { accountId: string; zoneId: string }) =>
      orbitApi.cloudflare.select(payload),
    onSuccess: async () => {
      setSelectNotice({
        type: "success",
        text: "Cloudflare account and DNS zone saved.",
      });
      await queryClient.invalidateQueries({ queryKey: ["cloudflare-status"] });
    },
    onError: (err) => {
      setSelectNotice({ type: "error", text: getErrorMessage(err) });
    },
  });

  const createTunnelMutation = useMutation({
    mutationFn: (name: string) => orbitApi.cloudflare.createTunnel(name),
    onSuccess: async () => {
      setTunnelNotice({
        type: "success",
        text: "Tunnel created and cloudflared supervisor updated.",
      });
      await queryClient.invalidateQueries({
        queryKey: ["cloudflare-tunnel-status"],
      });
      await queryClient.invalidateQueries({
        queryKey: ["cloudflare-tunnel-logs"],
      });
      await queryClient.invalidateQueries({ queryKey: ["cloudflare-status"] });
    },
    onError: (err) => {
      setTunnelNotice({ type: "error", text: getErrorMessage(err) });
    },
  });

  const handleConnect = (e: React.FormEvent) => {
    e.preventDefault();
    setConnectNotice(null);
    const trimmed = tokenInput.trim();
    if (!trimmed) {
      setConnectNotice({
        type: "error",
        text: "Enter a Cloudflare API token.",
      });
      return;
    }
    connectMutation.mutate(trimmed);
  };

  const handleSelect = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectNotice(null);
    if (!effectiveAccountId || !effectiveZoneId) {
      setSelectNotice({
        type: "error",
        text: "Select both an account and a DNS zone.",
      });
      return;
    }
    selectMutation.mutate({
      accountId: effectiveAccountId,
      zoneId: effectiveZoneId,
    });
  };

  const handleCreateTunnel = (e: React.FormEvent) => {
    e.preventDefault();
    setTunnelNotice(null);
    const trimmed = tunnelName.trim();
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,62}$/.test(trimmed)) {
      setTunnelNotice({
        type: "error",
        text: "Tunnel name must be 2–63 alphanumeric, hyphen, or underscore characters.",
      });
      return;
    }
    createTunnelMutation.mutate(trimmed);
  };

  const tunnel = tunnelStatusQuery.data;
  const tunnelLogs =
    tunnelLogsQuery.data?.logs || tunnelLogsQuery.data?.data || [];
  const tunnelConnected = Boolean(
    tunnel?.connected || tunnel?.state === "CONNECTED" || tunnel?.status === "CONNECTED"
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <Network className="w-8 h-8 text-primary" />
            Cloudflare &amp; Tunnel
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Verify your Cloudflare API token, choose an account/zone, and
            supervise the local cloudflared tunnel.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            statusQuery.refetch();
            tunnelStatusQuery.refetch();
            tunnelLogsQuery.refetch();
          }}
          className="gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Status
        </Button>
      </div>

      {/* Step 1: Token Connect */}
      <Card className="glass border-border/60">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-primary" />
                1. Cloudflare API Token
              </CardTitle>
              <CardDescription>
                Requires Account Read, Zone Read, Zone DNS Edit, and Cloudflare
                Tunnel Edit. Token is verified by the backend, encrypted at
                rest, and never stored in the browser or returned after save.
              </CardDescription>
            </div>
            {statusQuery.isLoading ? (
              <Badge variant="outline">Checking...</Badge>
            ) : statusQuery.isError ? (
              <Badge variant="outline" className="border-red-500/40 text-red-300">
                Error
              </Badge>
            ) : isConnected ? (
              <Badge
                variant="outline"
                className="border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              >
                Connected
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground">
                Not connected
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {statusQuery.isError && (
            <div className="p-3 rounded-md border border-red-500/30 bg-red-500/10 text-xs text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{getErrorMessage(statusQuery.error)}</span>
            </div>
          )}

          <form onSubmit={handleConnect} className="flex flex-col sm:flex-row gap-2">
            <Input
              type="password"
              autoComplete="off"
              placeholder={
                isConnected
                  ? "Enter a new token to rotate (stored token is never shown)"
                  : "Paste Cloudflare API token"
              }
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              disabled={connectMutation.isPending}
              className="font-mono text-xs bg-black/40 border-white/10"
            />
            <Button
              type="submit"
              disabled={connectMutation.isPending}
              className="gap-1.5 shrink-0"
            >
              {connectMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  Verify &amp; Save
                </>
              )}
            </Button>
          </form>

          {connectNotice && (
            <div
              className={`p-3 rounded-md border text-xs ${
                connectNotice.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-red-500/30 bg-red-500/10 text-red-300"
              }`}
            >
              {connectNotice.text}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Step 2: Account & Zone Selection */}
      <Card className="glass border-border/60">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Cloud className="w-4 h-4 text-primary" />
            2. Account &amp; DNS Zone
          </CardTitle>
          <CardDescription>
            Choose the real Cloudflare account and zone returned for your token.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!isConnected ? (
            <div className="text-sm text-muted-foreground">
              Connect a verified Cloudflare API token first to load accounts and
              zones.
            </div>
          ) : accountsQuery.isLoading || zonesQuery.isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
              Fetching accounts and zones from Cloudflare...
            </div>
          ) : accountsQuery.isError || zonesQuery.isError ? (
            <div className="p-3 rounded-md border border-red-500/30 bg-red-500/10 text-xs text-red-300">
              {getErrorMessage(accountsQuery.error || zonesQuery.error)}
            </div>
          ) : (
            <form onSubmit={handleSelect} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cf-account">Cloudflare Account</Label>
                  <select
                    id="cf-account"
                    value={effectiveAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    className="w-full h-10 rounded-md bg-black/50 border border-white/10 px-3 text-sm text-foreground"
                  >
                    <option value="">Select account...</option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cf-zone">DNS Zone</Label>
                  <select
                    id="cf-zone"
                    value={effectiveZoneId}
                    onChange={(e) => setSelectedZoneId(e.target.value)}
                    className="w-full h-10 rounded-md bg-black/50 border border-white/10 px-3 text-sm text-foreground"
                  >
                    <option value="">Select zone...</option>
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name} {z.status ? `(${z.status})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(statusQuery.data?.zoneName || statusQuery.data?.accountName) && (
                <div className="text-xs font-mono text-muted-foreground flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Active selection:{" "}
                  {statusQuery.data.accountName || statusQuery.data.accountId} /{" "}
                  {statusQuery.data.zoneName || statusQuery.data.zoneId}
                </div>
              )}

              {selectNotice && (
                <div
                  className={`p-3 rounded-md border text-xs ${
                    selectNotice.type === "success"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-red-500/30 bg-red-500/10 text-red-300"
                  }`}
                >
                  {selectNotice.text}
                </div>
              )}

              <Button type="submit" disabled={selectMutation.isPending}>
                {selectMutation.isPending ? "Saving..." : "Save Account & Zone"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Step 3: Tunnel & cloudflared Supervisor */}
      <Card className="glass border-border/60">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Terminal className="w-4 h-4 text-primary" />
                3. Tunnel &amp; cloudflared Supervisor
              </CardTitle>
              <CardDescription>
                Real tunnel connection status and cloudflared process logs.
              </CardDescription>
            </div>
            {tunnelStatusQuery.isLoading ? (
              <Badge variant="outline">Checking...</Badge>
            ) : tunnelStatusQuery.isError ? (
              <Badge variant="outline" className="border-red-500/40 text-red-300">
                Status Error
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className={`font-mono text-xs ${
                  tunnelConnected
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-amber-500/40 bg-amber-500/15 text-amber-300"
                }`}
              >
                {tunnel?.state ||
                  tunnel?.status ||
                  (tunnelConnected ? "CONNECTED" : "DISCONNECTED")}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {tunnelStatusQuery.isError ? (
            <div className="p-3 rounded-md border border-red-500/30 bg-red-500/10 text-xs text-red-300">
              {getErrorMessage(tunnelStatusQuery.error)}
            </div>
          ) : tunnel ? (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 font-mono text-xs">
              <div className="p-3 rounded-md border border-border/50 bg-black/30">
                <div className="text-muted-foreground">Tunnel</div>
                <div className="text-foreground font-semibold mt-0.5 truncate">
                  {tunnel.tunnelName || tunnel.tunnelId || "Not created"}
                </div>
              </div>
              <div className="p-3 rounded-md border border-border/50 bg-black/30">
                <div className="text-muted-foreground">Process</div>
                <div className="text-foreground font-semibold mt-0.5">
                  {tunnel.running === undefined
                    ? "Unknown"
                    : tunnel.running
                      ? "Running"
                      : "Stopped"}
                </div>
              </div>
              <div className="p-3 rounded-md border border-border/50 bg-black/30">
                <div className="text-muted-foreground">Connections</div>
                <div className="text-foreground font-semibold mt-0.5">
                  {tunnel.connectionCount ?? tunnel.connections ?? 0}
                </div>
              </div>
              <div className="p-3 rounded-md border border-border/50 bg-black/30">
                <div className="text-muted-foreground">Last Updated</div>
                <div className="text-foreground font-semibold mt-0.5">
                  {tunnelStatusQuery.dataUpdatedAt
                    ? new Date(
                        tunnelStatusQuery.dataUpdatedAt
                      ).toLocaleTimeString()
                    : "—"}
                </div>
              </div>
            </div>
          ) : null}

          {tunnel?.lastError && (
            <div className="p-3 rounded-md border border-red-500/30 bg-red-500/10 text-xs text-red-300">
              {tunnel.lastError}
            </div>
          )}

          <form
            onSubmit={handleCreateTunnel}
            className="flex flex-col sm:flex-row gap-2"
          >
            <Input
              placeholder="orbit-pc"
              value={tunnelName}
              onChange={(e) => setTunnelName(e.target.value)}
              disabled={!isConnected || createTunnelMutation.isPending}
              className="font-mono text-xs bg-black/40 border-white/10 max-w-xs"
            />
            <Button
              type="submit"
              disabled={!isConnected || createTunnelMutation.isPending}
              className="gap-1.5"
            >
              {createTunnelMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Provisioning Tunnel...
                </>
              ) : (
                "Create / Ensure Tunnel"
              )}
            </Button>
          </form>

          {tunnelNotice && (
            <div
              className={`p-3 rounded-md border text-xs ${
                tunnelNotice.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-red-500/30 bg-red-500/10 text-red-300"
              }`}
            >
              {tunnelNotice.text}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>cloudflared Supervisor Logs</span>
              {tunnelLogsQuery.dataUpdatedAt > 0 && (
                <span className="font-mono">
                  Updated:{" "}
                  {new Date(tunnelLogsQuery.dataUpdatedAt).toLocaleTimeString()}
                </span>
              )}
            </div>
            <div className="rounded-md border border-border/60 bg-black p-3 font-mono text-xs text-zinc-300 max-h-64 overflow-y-auto whitespace-pre-wrap break-all">
              {tunnelLogsQuery.isLoading ? (
                <span className="text-muted-foreground">Loading tunnel logs...</span>
              ) : tunnelLogsQuery.isError ? (
                <span className="text-red-300">
                  {getErrorMessage(tunnelLogsQuery.error)}
                </span>
              ) : tunnelLogs.length === 0 ? (
                <span className="text-muted-foreground">
                  No cloudflared log lines recorded yet.
                </span>
              ) : (
                tunnelLogs.map((entry, idx) => {
                  const line =
                    typeof entry === "string"
                      ? entry
                      : `${entry.ts ? `[${entry.ts}] ` : ""}${entry.line || entry.message || ""}`;
                  return <div key={idx}>{line}</div>;
                })
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
