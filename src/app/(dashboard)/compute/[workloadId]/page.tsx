"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getErrorMessage,
  orbitApi,
  type WorkloadLogEvent,
  type WorkloadStatus,
} from "@/lib/orbit-api";
import { DomainAttachSection } from "@/components/domains/DomainAttachSection";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Square,
  Terminal,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";

type LifecycleAction = "start" | "stop" | "restart" | "deploy" | "delete";

interface RenderedLogLine {
  id: string;
  stream: string;
  line: string;
  ts: string;
}

const MAX_LOG_LINES = 1000;
const ENV_KEY_REGEX = /^[A-Za-z_][A-Za-z0-9_]*$/;

function StatusBadge({ status }: { status: WorkloadStatus }) {
  const styles: Record<WorkloadStatus, string> = {
    RUNNING: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    BUILDING: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    STARTING: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    FAILED: "bg-red-500/15 text-red-400 border-red-500/30",
    STOPPED: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
  };
  return (
    <Badge variant="outline" className={`font-mono text-xs ${styles[status]}`}>
      {status}
    </Badge>
  );
}

export default function WorkloadDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const workloadId = String(params?.workloadId || "");

  const [confirmAction, setConfirmAction] = React.useState<LifecycleAction | null>(
    null
  );
  const [actionMessage, setActionMessage] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // SSE Logs state
  const [logs, setLogs] = React.useState<RenderedLogLine[]>([]);
  const [streamStatus, setStreamStatus] = React.useState<
    "connecting" | "connected" | "disconnected"
  >("connecting");
  const [streamError, setStreamError] = React.useState<string | null>(null);
  const [lastLogAt, setLastLogAt] = React.useState<string | null>(null);
  const [streamEpoch, setStreamEpoch] = React.useState(0);
  const [searchLog, setSearchLog] = React.useState("");
  const [autoScroll, setAutoScroll] = React.useState(true);
  const [copiedLogs, setCopiedLogs] = React.useState(false);
  const logContainerRef = React.useRef<HTMLDivElement | null>(null);

  // Env vars state
  const [newEnvKey, setNewEnvKey] = React.useState("");
  const [newEnvValue, setNewEnvValue] = React.useState("");
  const [envNotice, setEnvNotice] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [deleteEnvKey, setDeleteEnvKey] = React.useState<string | null>(null);

  const {
    data: workloadRes,
    isLoading,
    isError,
    error,
    dataUpdatedAt,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["workload", workloadId],
    queryFn: ({ signal }) => orbitApi.workloads.get(workloadId, signal),
    enabled: Boolean(workloadId),
    refetchInterval: (query) => {
      const status = query.state.data?.workload?.status;
      return status === "BUILDING" || status === "STARTING" ? 2500 : 10000;
    },
  });

  const workload = workloadRes?.workload;

  const {
    data: envRes,
    isLoading: envLoading,
    isError: envIsError,
    error: envError,
    refetch: refetchEnv,
  } = useQuery({
    queryKey: ["workload-env", workloadId],
    queryFn: ({ signal }) => orbitApi.workloads.getEnv(workloadId, signal),
    enabled: Boolean(workloadId),
  });

  // Live SSE log subscription
  React.useEffect(() => {
    if (!workloadId) return;

    const url = orbitApi.workloads.getLogsStreamUrl(workloadId);
    const source = new EventSource(url, { withCredentials: true });

    source.onopen = () => {
      setStreamStatus("connected");
      setStreamError(null);
    };

    const handleLogEvent = (event: MessageEvent) => {
      try {
        const parsed = JSON.parse(event.data) as WorkloadLogEvent;
        const entry: RenderedLogLine = {
          id: `${parsed.ts}-${Math.random().toString(36).slice(2, 9)}`,
          stream: parsed.stream || "system",
          line: String(parsed.line ?? ""),
          ts: parsed.ts || new Date().toISOString(),
        };
        setLastLogAt(entry.ts);
        setLogs((prev) => {
          const next = [...prev, entry];
          return next.length > MAX_LOG_LINES
            ? next.slice(next.length - MAX_LOG_LINES)
            : next;
        });
      } catch {
        // Ignore malformed frame
      }
    };

    source.addEventListener("log", handleLogEvent as EventListener);
    source.onmessage = handleLogEvent;

    source.onerror = () => {
      setStreamStatus("disconnected");
      setStreamError(
        "Log stream disconnected. EventSource will retry or click Reconnect."
      );
    };

    return () => {
      source.removeEventListener("log", handleLogEvent as EventListener);
      source.close();
    };
  }, [workloadId, streamEpoch]);

  React.useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const lifecycleMutation = useMutation({
    mutationFn: async (action: LifecycleAction) => {
      if (action === "start") return orbitApi.workloads.start(workloadId);
      if (action === "stop") return orbitApi.workloads.stop(workloadId);
      if (action === "restart") return orbitApi.workloads.restart(workloadId);
      if (action === "deploy") return orbitApi.workloads.deploy(workloadId);
      return orbitApi.workloads.delete(workloadId);
    },
    onSuccess: async (_res, action) => {
      setConfirmAction(null);
      if (action === "delete") {
        await queryClient.invalidateQueries({ queryKey: ["workloads"] });
        router.replace("/compute");
        return;
      }
      setActionMessage({
        type: "success",
        text: `Action "${action}" executed.`,
      });
      await queryClient.invalidateQueries({
        queryKey: ["workload", workloadId],
      });
      await queryClient.invalidateQueries({ queryKey: ["workloads"] });
    },
    onError: (err) => {
      setConfirmAction(null);
      setActionMessage({ type: "error", text: getErrorMessage(err) });
    },
  });

  const probeMutation = useMutation({
    mutationFn: () => orbitApi.workloads.probe(workloadId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["workload", workloadId],
      });
    },
    onError: (err) => {
      setActionMessage({ type: "error", text: getErrorMessage(err) });
    },
  });

  const setEnvMutation = useMutation({
    mutationFn: ({ key, value }: { key: string; value: string }) =>
      orbitApi.workloads.setEnv(workloadId, { key, value }),
    onSuccess: async (_res, vars) => {
      setNewEnvKey("");
      setNewEnvValue("");
      setEnvNotice({
        type: "success",
        text: `Saved encrypted variable "${vars.key}" (value is write-only).`,
      });
      await refetchEnv();
    },
    onError: (err) => {
      setEnvNotice({ type: "error", text: getErrorMessage(err) });
    },
  });

  const deleteEnvMutation = useMutation({
    mutationFn: (key: string) => orbitApi.workloads.deleteEnv(workloadId, key),
    onSuccess: async (_res, key) => {
      setDeleteEnvKey(null);
      setEnvNotice({
        type: "success",
        text: `Deleted environment variable "${key}".`,
      });
      await refetchEnv();
    },
    onError: (err) => {
      setDeleteEnvKey(null);
      setEnvNotice({ type: "error", text: getErrorMessage(err) });
    },
  });

  const handleAddEnv = (e: React.FormEvent) => {
    e.preventDefault();
    setEnvNotice(null);
    const k = newEnvKey.trim();
    if (!ENV_KEY_REGEX.test(k)) {
      setEnvNotice({
        type: "error",
        text: "Key must match ^[A-Za-z_][A-Za-z0-9_]*$.",
      });
      return;
    }
    setEnvMutation.mutate({ key: k, value: newEnvValue });
  };

  const filteredLogs = React.useMemo(() => {
    const q = searchLog.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.line.toLowerCase().includes(q) ||
        l.stream.toLowerCase().includes(q)
    );
  }, [logs, searchLog]);

  const copyAllLogs = async () => {
    const text = logs.map((l) => `${l.ts} [${l.stream}] ${l.line}`).join("\n");
    await navigator.clipboard.writeText(text);
    setCopiedLogs(true);
    setTimeout(() => setCopiedLogs(false), 2000);
  };

  const actionCopy: Record<
    LifecycleAction,
    { title: string; body: string; cta: string; destructive?: boolean }
  > = {
    start: {
      title: "Start container?",
      body: "Starts the workload container and runs a local HTTP probe before marking RUNNING.",
      cta: "Start",
    },
    stop: {
      title: "Stop container?",
      body: "Terminates the running container immediately. Both local and public tunnel requests will fail until started again.",
      cta: "Stop",
      destructive: true,
    },
    restart: {
      title: "Restart container?",
      body: "Restarts the container with current limits and encrypted environment variables. Active connections will drop briefly.",
      cta: "Restart",
    },
    deploy: {
      title: "Rebuild & redeploy workload?",
      body: "Pulls/rebuilds the image and replaces the running container. Existing traffic may drop during cutover.",
      cta: "Redeploy",
    },
    delete: {
      title: "Permanently delete workload?",
      body: "Stops and deletes the container, removes build directories, clears encrypted env vars, and detaches domains. This cannot be undone.",
      cta: "Delete Permanently",
      destructive: true,
    },
  };

  if (isLoading) {
    return (
      <div className="py-16 flex flex-col items-center gap-3 text-muted-foreground">
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
        <span className="text-sm">Loading workload details...</span>
      </div>
    );
  }

  if (isError || !workload) {
    return (
      <div className="space-y-4 max-w-2xl mx-auto py-8">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push("/compute")}
          className="gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Workloads
        </Button>
        <div className="p-4 rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 space-y-3">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-5 h-5 text-red-400" />
            Failed to load workload
          </div>
          <p className="text-sm">{getErrorMessage(error)}</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const localReady = Boolean(workload.localProbe?.ok && workload.localUrl);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push("/compute")}
          className="text-muted-foreground hover:text-foreground gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Workloads
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={
              workload.status === "RUNNING" || workload.status === "BUILDING"
            }
            onClick={() => setConfirmAction("start")}
            className="gap-1.5"
          >
            <Play className="w-3.5 h-3.5 text-emerald-400" />
            Start
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={workload.status === "STOPPED"}
            onClick={() => setConfirmAction("stop")}
            className="gap-1.5"
          >
            <Square className="w-3.5 h-3.5 text-amber-400" />
            Stop
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setConfirmAction("restart")}
            className="gap-1.5"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Restart
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setConfirmAction("deploy")}
            className="gap-1.5"
          >
            Redeploy
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => setConfirmAction("delete")}
            className="gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </Button>
        </div>
      </div>

      {actionMessage && (
        <div
          className={`p-3 rounded-lg border text-sm flex items-center justify-between ${
            actionMessage.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-red-500/10 border-red-500/30 text-red-300"
          }`}
        >
          <span>{actionMessage.text}</span>
          <button
            type="button"
            className="text-xs underline"
            onClick={() => setActionMessage(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header & Real Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight text-foreground">
              {workload.name}
            </h1>
            <StatusBadge status={workload.status} />
          </div>
          <p className="text-xs font-mono text-muted-foreground mt-1">
            ID: {workload.id} · Stack: {workload.stack || "detecting"} · Source:{" "}
            {workload.source.type === "git"
              ? `${workload.source.gitUrl} (${workload.source.branch || "main"})`
              : `zip upload (${workload.source.fileCount ?? 0} files, ${workload.source.folderCount ?? 0} folders)`}
          </p>
          {dataUpdatedAt > 0 && (
            <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
              Last updated: {new Date(dataUpdatedAt).toLocaleTimeString()}
            </p>
          )}
        </div>
      </div>

      {workload.statusReason && (
        <div
          className={`rounded-lg border p-3 text-sm ${
            workload.status === "FAILED"
              ? "border-red-500/40 bg-red-500/10 text-red-200"
              : "border-border/60 bg-card/40 text-muted-foreground"
          }`}
        >
          <span className="font-semibold">Status reason: </span>
          {workload.statusReason}
        </div>
      )}

      {/* Failure Logs on FAILED */}
      {workload.status === "FAILED" && workload.failureLogs.length > 0 && (
        <Card className="border-red-500/40 bg-red-950/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400" />
              Failure Output (last {workload.failureLogs.length} lines)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="p-3 rounded bg-black/80 text-xs font-mono text-red-200 overflow-x-auto max-h-72 whitespace-pre-wrap break-all">
              {workload.failureLogs.join("\n")}
            </pre>
          </CardContent>
        </Card>
      )}

      {/* Local URL & Real HTTP Probe First */}
      <Card className="glass border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Local Container Endpoint</CardTitle>
          <CardDescription>
            Bound strictly to 127.0.0.1. &ldquo;Open local&rdquo; is enabled only
            when the real HTTP probe succeeds.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 font-mono text-xs">
            <div className="text-sm font-semibold text-foreground">
              {workload.localUrl || "No host port assigned yet"}
            </div>
            <div className="text-muted-foreground">
              Host Port: {workload.hostPort ?? "—"} → Container Port:{" "}
              {workload.containerPort ?? "—"} · Limits: {workload.limits.cpus}{" "}
              CPU / {workload.limits.memoryMb} MB
            </div>
            {workload.localProbe ? (
              <div
                className={
                  workload.localProbe.ok ? "text-emerald-400" : "text-red-400"
                }
              >
                Probe {workload.localProbe.ok ? "OK" : "FAILED"} · HTTP{" "}
                {workload.localProbe.httpStatus ?? "—"} · Checked{" "}
                {new Date(workload.localProbe.at).toLocaleTimeString()}
                {workload.localProbe.error
                  ? ` · ${workload.localProbe.error}`
                  : ""}
              </div>
            ) : (
              <div className="text-muted-foreground">
                No local HTTP probe recorded yet.
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={probeMutation.isPending}
              onClick={() => probeMutation.mutate()}
              className="gap-1.5"
            >
              {probeMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              Probe now
            </Button>
            {localReady && workload.localUrl ? (
              <a
                href={workload.localUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button size="sm" className="gap-1.5">
                  Open local
                  <ExternalLink className="w-3.5 h-3.5" />
                </Button>
              </a>
            ) : (
              <Button
                size="sm"
                disabled
                className="gap-1.5"
                title="Enabled only when localProbe.ok is true"
              >
                Open local
                <ExternalLink className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Domain Attach & Live Timeline */}
      <DomainAttachSection
        workloadId={workload.id}
        domains={workload.domains}
        onRefreshWorkload={refetch}
      />

      {/* Live SSE Build & Runtime Logs */}
      <Card className="glass border-border/60 bg-black/90 overflow-hidden">
        <div className="p-3.5 border-b border-border/50 bg-black/60 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Terminal className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold">Build & Runtime Logs</span>
            <Badge
              variant="outline"
              className={`font-mono text-[11px] gap-1.5 ${
                streamStatus === "connected"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  : streamStatus === "connecting"
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                    : "border-red-500/40 bg-red-500/10 text-red-300"
              }`}
            >
              {streamStatus === "connected" ? (
                <Wifi className="w-3 h-3" />
              ) : (
                <WifiOff className="w-3 h-3" />
              )}
              {streamStatus === "connected"
                ? "SSE Connected"
                : streamStatus === "connecting"
                  ? "Connecting..."
                  : "Disconnected"}
            </Badge>
            {lastLogAt && (
              <span className="text-[11px] font-mono text-muted-foreground">
                Last event: {new Date(lastLogAt).toLocaleTimeString()}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-48">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                placeholder="Filter logs..."
                value={searchLog}
                onChange={(e) => setSearchLog(e.target.value)}
                className="pl-8 h-8 text-xs bg-black/60 border-white/10 font-mono"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setStreamStatus("connecting");
                setStreamError(null);
                setStreamEpoch((n) => n + 1);
              }}
              className="h-8 text-xs"
            >
              Reconnect
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={copyAllLogs}
              disabled={logs.length === 0}
              className="h-8 text-xs gap-1"
            >
              {copiedLogs ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              Copy
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAutoScroll((v) => !v)}
              className={`h-8 text-xs ${
                autoScroll ? "border-primary/50 text-primary" : ""
              }`}
            >
              Auto-scroll: {autoScroll ? "On" : "Off"}
            </Button>
          </div>
        </div>

        {streamError && (
          <div className="px-4 py-2 bg-red-500/10 border-b border-red-500/20 text-xs text-red-300">
            {streamError}
          </div>
        )}

        <div
          ref={logContainerRef}
          className="p-4 font-mono text-xs leading-relaxed space-y-1 max-h-[440px] overflow-y-auto bg-black text-zinc-200 select-text"
        >
          {filteredLogs.length === 0 ? (
            <div className="py-10 text-center text-muted-foreground">
              {logs.length === 0
                ? "Waiting for log lines from container stream..."
                : `No log lines match "${searchLog}".`}
            </div>
          ) : (
            filteredLogs.map((entry) => (
              <div key={entry.id} className="flex items-start gap-2.5">
                <span className="text-zinc-500 shrink-0 text-[11px]">
                  {new Date(entry.ts).toLocaleTimeString()}
                </span>
                <span className="text-zinc-400 shrink-0 text-[11px]">
                  [{entry.stream}]
                </span>
                <span className="break-all whitespace-pre-wrap">
                  {entry.line}
                </span>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Encrypted Write-Only Env Vars */}
      <Card className="glass border-border/60">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-primary" />
            Environment Variables
          </CardTitle>
          <CardDescription>
            Values are encrypted at rest and write-only after saving. Restart or
            redeploy to apply changes to the container.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleAddEnv} className="flex flex-col sm:flex-row gap-2">
            <Input
              placeholder="ENV_KEY"
              value={newEnvKey}
              onChange={(e) => setNewEnvKey(e.target.value)}
              disabled={setEnvMutation.isPending}
              className="font-mono text-xs bg-black/40 border-white/10"
            />
            <Input
              type="password"
              autoComplete="new-password"
              placeholder="Secret value"
              value={newEnvValue}
              onChange={(e) => setNewEnvValue(e.target.value)}
              disabled={setEnvMutation.isPending}
              className="font-mono text-xs bg-black/40 border-white/10"
            />
            <Button
              type="submit"
              disabled={setEnvMutation.isPending}
              className="gap-1.5 shrink-0"
            >
              {setEnvMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              Save Variable
            </Button>
          </form>

          {envNotice && (
            <div
              className={`p-2.5 rounded-md border text-xs ${
                envNotice.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-red-500/30 bg-red-500/10 text-red-300"
              }`}
            >
              {envNotice.text}
            </div>
          )}

          {envLoading ? (
            <div className="text-xs text-muted-foreground">
              Loading environment variables...
            </div>
          ) : envIsError ? (
            <div className="text-xs text-red-300">
              {getErrorMessage(envError)}
            </div>
          ) : (envRes?.data?.length ?? 0) === 0 ? (
            <div className="text-xs text-muted-foreground">
              No environment variables configured.
            </div>
          ) : (
            <div className="divide-y divide-border/40 rounded-md border border-border/50">
              {envRes?.data.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between px-3 py-2 font-mono text-xs"
                >
                  <div className="flex items-center gap-4">
                    <span className="font-semibold text-foreground">
                      {item.key}
                    </span>
                    <span className="text-muted-foreground">{item.value}</span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeleteEnvKey(item.key)}
                    aria-label={`Delete ${item.key}`}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-400" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Lifecycle Confirmation Dialog */}
      <Dialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open && !lifecycleMutation.isPending) setConfirmAction(null);
        }}
      >
        {confirmAction && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{actionCopy[confirmAction].title}</DialogTitle>
              <DialogDescription>
                Workload:{" "}
                <span className="font-mono text-foreground">
                  {workload.name}
                </span>
                . {actionCopy[confirmAction].body}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                disabled={lifecycleMutation.isPending}
                onClick={() => setConfirmAction(null)}
              >
                Cancel
              </Button>
              <Button
                variant={
                  actionCopy[confirmAction].destructive
                    ? "destructive"
                    : "default"
                }
                disabled={lifecycleMutation.isPending}
                onClick={() => lifecycleMutation.mutate(confirmAction)}
              >
                {lifecycleMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Running...
                  </>
                ) : (
                  actionCopy[confirmAction].cta
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Delete Env Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteEnvKey)}
        onOpenChange={(open) => {
          if (!open && !deleteEnvMutation.isPending) setDeleteEnvKey(null);
        }}
      >
        {deleteEnvKey && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete environment variable?</DialogTitle>
              <DialogDescription>
                Removing{" "}
                <span className="font-mono text-foreground">{deleteEnvKey}</span>{" "}
                cannot be undone. Restart or redeploy the container afterward to
                apply.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                disabled={deleteEnvMutation.isPending}
                onClick={() => setDeleteEnvKey(null)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={deleteEnvMutation.isPending}
                onClick={() => deleteEnvMutation.mutate(deleteEnvKey)}
              >
                {deleteEnvMutation.isPending ? "Deleting..." : "Delete"}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
