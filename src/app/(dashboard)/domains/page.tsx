"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getErrorMessage, orbitApi, type DomainAttachment } from "@/lib/orbit-api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertCircle,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";

const HOSTNAME_REGEX =
  /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/;

export default function DomainsPage() {
  const queryClient = useQueryClient();
  const [workloadId, setWorkloadId] = React.useState("");
  const [hostname, setHostname] = React.useState("");
  const [notice, setNotice] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [probingId, setProbingId] = React.useState<string | null>(null);

  const workloadsQuery = useQuery({
    queryKey: ["workloads"],
    queryFn: ({ signal }) => orbitApi.workloads.list(signal),
    refetchInterval: 5000,
  });

  const workloads = React.useMemo(
    () => workloadsQuery.data?.workloads ?? [],
    [workloadsQuery.data]
  );

  const effectiveWorkloadId = workloadId || workloads[0]?.id || "";

  const allDomains: Array<{
    workloadId: string;
    workloadName: string;
    domain: DomainAttachment;
  }> = React.useMemo(() => {
    const rows: Array<{
      workloadId: string;
      workloadName: string;
      domain: DomainAttachment;
    }> = [];
    for (const w of workloads) {
      for (const d of w.domains) {
        rows.push({ workloadId: w.id, workloadName: w.name, domain: d });
      }
    }
    return rows;
  }, [workloads]);

  const attachMutation = useMutation({
    mutationFn: (payload: { workloadId: string; hostname: string }) =>
      orbitApi.domains.attach(payload.workloadId, payload.hostname),
    onSuccess: async (res) => {
      setHostname("");
      setNotice({
        type: "success",
        text: `Attached ${res.domain.hostname} (state: ${res.domain.state}).`,
      });
      await queryClient.invalidateQueries({ queryKey: ["workloads"] });
    },
    onError: (err) => {
      setNotice({ type: "error", text: getErrorMessage(err) });
    },
  });

  const handleAttach = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!effectiveWorkloadId) {
      setNotice({ type: "error", text: "Select a workload first." });
      return;
    }
    const normalized = hostname.trim().toLowerCase();
    if (!HOSTNAME_REGEX.test(normalized)) {
      setNotice({
        type: "error",
        text: "Enter a valid subdomain hostname (e.g. myapp.example.com).",
      });
      return;
    }
    attachMutation.mutate({ workloadId: effectiveWorkloadId, hostname: normalized });
  };

  const handleProbe = async (domainId: string) => {
    setProbingId(domainId);
    setNotice(null);
    try {
      await orbitApi.domains.probe(domainId);
      await queryClient.invalidateQueries({ queryKey: ["workloads"] });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err) });
    } finally {
      setProbingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <Globe className="w-8 h-8 text-primary" />
            Domains
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            All attached workload domains and real DNS/tunnel/HTTPS probe status.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => workloadsQuery.refetch()}
          className="gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </Button>
      </div>

      <Card className="glass border-border/60">
        <CardHeader>
          <CardTitle className="text-base">Attach Subdomain</CardTitle>
          <CardDescription>
            Creates the tunnel ingress rule and Cloudflare proxied CNAME record.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form onSubmit={handleAttach} className="flex flex-col sm:flex-row gap-2">
            <select
              value={effectiveWorkloadId}
              onChange={(e) => setWorkloadId(e.target.value)}
              disabled={workloads.length === 0 || attachMutation.isPending}
              className="h-10 rounded-md bg-black/50 border border-white/10 px-3 text-sm text-foreground sm:w-56"
            >
              {workloads.length === 0 ? (
                <option value="">No workloads</option>
              ) : (
                workloads.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.status})
                  </option>
                ))
              )}
            </select>
            <Input
              placeholder="myapp.example.com"
              value={hostname}
              onChange={(e) => setHostname(e.target.value)}
              disabled={attachMutation.isPending || workloads.length === 0}
              className="font-mono text-sm bg-black/40 border-white/10"
            />
            <Button
              type="submit"
              disabled={attachMutation.isPending || workloads.length === 0}
              className="gap-1.5 shrink-0"
            >
              {attachMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              Attach
            </Button>
          </form>

          {notice && (
            <div
              className={`p-3 rounded-md border text-xs ${
                notice.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-red-500/30 bg-red-500/10 text-red-300"
              }`}
            >
              {notice.text}
            </div>
          )}
        </CardContent>
      </Card>

      {workloadsQuery.isError && (
        <div className="p-4 rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
          <span>{getErrorMessage(workloadsQuery.error)}</span>
        </div>
      )}

      <Card className="glass border-border/60">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Hostname</TableHead>
                <TableHead>Workload</TableHead>
                <TableHead>State</TableHead>
                <TableHead>HTTP Probe</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {workloadsQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-28 text-center text-sm text-muted-foreground">
                    Loading attached domains...
                  </TableCell>
                </TableRow>
              ) : allDomains.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-28 text-center text-sm text-muted-foreground">
                    No domains attached to any workload yet.
                  </TableCell>
                </TableRow>
              ) : (
                allDomains.map(({ workloadId: wId, workloadName, domain }) => {
                  const isLive = domain.state === "LIVE" && Boolean(domain.publicUrl);
                  return (
                    <TableRow key={domain.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {domain.hostname}
                        {domain.state === "ERROR" && domain.reason && (
                          <div className="text-red-400 font-normal mt-0.5">
                            {domain.reason}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/compute/${encodeURIComponent(wId)}`}
                          className="text-sm text-primary hover:underline"
                        >
                          {workloadName}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono text-[11px]">
                          {domain.state}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {domain.httpStatus ?? "—"}
                        {domain.lastProbeAt
                          ? ` (${new Date(domain.lastProbeAt).toLocaleTimeString()})`
                          : ""}
                      </TableCell>
                      <TableCell className="text-right space-x-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={probingId === domain.id}
                          onClick={() => handleProbe(domain.id)}
                          className="text-xs"
                        >
                          {probingId === domain.id ? "Checking..." : "Retry check"}
                        </Button>
                        {isLive && domain.publicUrl ? (
                          <a
                            href={domain.publicUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Button size="sm" className="text-xs gap-1">
                              Open domain
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Button>
                          </a>
                        ) : (
                          <Button size="sm" disabled className="text-xs gap-1">
                            Open domain
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
