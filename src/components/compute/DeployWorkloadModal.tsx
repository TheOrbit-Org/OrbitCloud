"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getErrorMessage,
  isPublicBrowserHostname,
  orbitApi,
  type UploadZipResponse,
} from "@/lib/orbit-api";
import {
  buildZipFromFolderFiles,
  formatBytes,
  validateExistingZipFile,
  type PreparedFolderZip,
} from "@/lib/zip-upload";
import {
  AlertCircle,
  CheckCircle2,
  FileArchive,
  FolderOpen,
  GitBranch,
  Loader2,
  Plus,
  Rocket,
  Trash2,
} from "lucide-react";

interface DeployWorkloadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (workloadId: string) => void;
}

interface EnvDraft {
  id: string;
  key: string;
  value: string;
}

const NAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$/;
const BRANCH_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,127}$/;
const ENV_KEY_REGEX = /^[A-Za-z_][A-Za-z0-9_]*$/;

function validateHttpsGitUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "GitHub repository URL is required.";
  if (trimmed.startsWith("-")) return "Invalid Git URL.";
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return "Enter a valid https:// Git repository URL.";
  }
  if (parsed.protocol !== "https:") {
    return "Only https:// Git URLs are allowed.";
  }
  if (!isPublicBrowserHostname(parsed.hostname) || parsed.hostname === "0.0.0.0") {
    return "Private or loopback Git hosts are not allowed.";
  }
  return null;
}

export function DeployWorkloadModal({
  open,
  onOpenChange,
  onSuccess,
}: DeployWorkloadModalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const folderInputRef = React.useRef<HTMLInputElement | null>(null);
  const zipInputRef = React.useRef<HTMLInputElement | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  const [name, setName] = React.useState("");
  const [sourceType, setSourceType] = React.useState<"git" | "folder" | "zip">("git");
  const [gitUrl, setGitUrl] = React.useState("");
  const [branch, setBranch] = React.useState("main");

  const [preparedZip, setPreparedZip] = React.useState<PreparedFolderZip | null>(null);
  const [selectedFileList, setSelectedFileList] = React.useState<FileList | null>(null);
  const [excludeBuildArtifacts, setExcludeBuildArtifacts] = React.useState(true);
  const [selectedZipFile, setSelectedZipFile] = React.useState<File | null>(null);
  const [isZipping, setIsZipping] = React.useState(false);

  const [containerPort, setContainerPort] = React.useState("");
  const [cpus, setCpus] = React.useState("0.5");
  const [memoryMb, setMemoryMb] = React.useState("512");
  const [envDrafts, setEnvDrafts] = React.useState<EnvDraft[]>([]);

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [uploadReceipt, setUploadReceipt] = React.useState<UploadZipResponse | null>(null);

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const resetForm = React.useCallback(() => {
    abortRef.current?.abort();
    setName("");
    setSourceType("git");
    setGitUrl("");
    setBranch("main");
    setPreparedZip(null);
    setSelectedFileList(null);
    setExcludeBuildArtifacts(true);
    setSelectedZipFile(null);
    setIsZipping(false);
    setContainerPort("");
    setCpus("0.5");
    setMemoryMb("512");
    setEnvDrafts([]);
    setIsSubmitting(false);
    setError(null);
    setUploadReceipt(null);
  }, []);

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
  };

  const zipFolderFiles = React.useCallback(
    async (files: FileList, excludeArtifacts: boolean) => {
      setError(null);
      setPreparedZip(null);
      setIsZipping(true);
      try {
        const prepared = await buildZipFromFolderFiles(files, {
          excludeBuildArtifacts: excludeArtifacts,
        });
        setPreparedZip(prepared);
        if (!name) {
          const base = prepared.archiveName.replace(/\.zip$/i, "");
          const sanitized = base.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 40);
          if (NAME_REGEX.test(sanitized)) setName(sanitized);
        }
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setIsZipping(false);
      }
    },
    [name]
  );

  const handleFolderChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setSelectedFileList(files);
    await zipFolderFiles(files, excludeBuildArtifacts);
  };

  const handleZipFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      validateExistingZipFile(file);
      setSelectedZipFile(file);
      if (!name) {
        const base = file.name.replace(/\.zip$/i, "").replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 40);
        if (NAME_REGEX.test(base)) setName(base);
      }
    } catch (err) {
      setSelectedZipFile(null);
      setError(getErrorMessage(err));
    }
  };

  const addEnvRow = () => {
    setEnvDrafts((prev) => [
      ...prev,
      { id: crypto.randomUUID(), key: "", value: "" },
    ]);
  };

  const removeEnvRow = (id: string) => {
    setEnvDrafts((prev) => prev.filter((item) => item.id !== id));
  };

  const updateEnvRow = (id: string, field: "key" | "value", val: string) => {
    setEnvDrafts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: val } : item))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!NAME_REGEX.test(trimmedName)) {
      setError(
        "Workload name must be 1–63 characters (letters, numbers, ., _, -; starting with a letter or digit)."
      );
      return;
    }

    let parsedPort: number | undefined;
    if (containerPort.trim()) {
      const portNum = Number(containerPort.trim());
      if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
        setError("Container port must be an integer between 1 and 65535.");
        return;
      }
      parsedPort = portNum;
    }

    const parsedCpus = Number(cpus);
    const parsedMem = Number(memoryMb);
    if (!Number.isFinite(parsedCpus) || parsedCpus <= 0 || parsedCpus > 16) {
      setError("CPU limit must be between 0.1 and 16.");
      return;
    }
    if (!Number.isInteger(parsedMem) || parsedMem < 64 || parsedMem > 65536) {
      setError("Memory limit must be an integer between 64 and 65536 MB.");
      return;
    }

    const envVars: Record<string, string> = {};
    for (const row of envDrafts) {
      const k = row.key.trim();
      if (!k && !row.value) continue;
      if (!ENV_KEY_REGEX.test(k)) {
        setError(`Invalid env var key "${k}". Use letters, digits, and underscores only.`);
        return;
      }
      envVars[k] = row.value;
    }

    if (sourceType === "git") {
      const urlErr = validateHttpsGitUrl(gitUrl);
      if (urlErr) {
        setError(urlErr);
        return;
      }
      const b = branch.trim();
      if (!BRANCH_REGEX.test(b) || b.includes("..")) {
        setError("Invalid Git branch name.");
        return;
      }
    } else if (sourceType === "folder" && !preparedZip) {
      setError("Select a local folder to archive before deploying.");
      return;
    } else if (sourceType === "zip" && !selectedZipFile) {
      setError("Select a .zip archive before deploying.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsSubmitting(true);
    try {
      if (sourceType === "git") {
        const res = await orbitApi.workloads.create(
          {
            name: trimmedName,
            sourceType: "git",
            gitUrl: gitUrl.trim(),
            branch: branch.trim(),
            containerPort: parsedPort,
            limits: { cpus: parsedCpus, memoryMb: parsedMem },
            envVars: Object.keys(envVars).length > 0 ? envVars : undefined,
          },
          { signal: controller.signal }
        );
        setEnvDrafts([]);
        await queryClient.invalidateQueries({ queryKey: ["workloads"] });
        handleClose(false);
        if (onSuccess) onSuccess(res.workload.id);
        else router.push(`/compute/${encodeURIComponent(res.workload.id)}`);
      } else {
        const created = await orbitApi.workloads.create(
          {
            name: trimmedName,
            sourceType: "upload",
            containerPort: parsedPort,
            limits: { cpus: parsedCpus, memoryMb: parsedMem },
            envVars: Object.keys(envVars).length > 0 ? envVars : undefined,
          },
          { signal: controller.signal }
        );
        setEnvDrafts([]);

        const blob =
          sourceType === "folder"
            ? preparedZip!.blob
            : (selectedZipFile as Blob);
        const fileName =
          sourceType === "folder"
            ? preparedZip!.archiveName
            : selectedZipFile!.name;

        const uploaded = await orbitApi.workloads.uploadZip(
          created.workload.id,
          blob,
          fileName,
          { signal: controller.signal }
        );

        setUploadReceipt(uploaded);
        await queryClient.invalidateQueries({ queryKey: ["workloads"] });
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(getErrorMessage(err));
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[620px] bg-zinc-950 border-white/10 text-foreground max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold flex items-center gap-2">
            <Rocket className="w-5 h-5 text-primary" />
            Deploy Workload
          </DialogTitle>
          <DialogDescription>
            Deploy a public GitHub repository or upload a local folder / .zip archive.
          </DialogDescription>
        </DialogHeader>

        {uploadReceipt ? (
          <div className="space-y-4 py-3">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                Archive accepted by server
              </div>
              <p className="text-xs text-muted-foreground">
                Verified counts reported by backend for{" "}
                <span className="font-mono text-foreground">
                  {uploadReceipt.workload.name}
                </span>
                :
              </p>
              <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-xs">
                <div className="p-2 rounded bg-black/40 border border-white/10">
                  <div className="text-muted-foreground">Files</div>
                  <div className="text-foreground font-bold">
                    {uploadReceipt.fileCount}
                  </div>
                </div>
                <div className="p-2 rounded bg-black/40 border border-white/10">
                  <div className="text-muted-foreground">Folders</div>
                  <div className="text-foreground font-bold">
                    {uploadReceipt.folderCount}
                  </div>
                </div>
                <div className="p-2 rounded bg-black/40 border border-white/10">
                  <div className="text-muted-foreground">Server Bytes</div>
                  <div className="text-foreground font-bold">
                    {formatBytes(uploadReceipt.totalBytes)}
                  </div>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                onClick={() => {
                  const id = uploadReceipt.workload.id;
                  handleClose(false);
                  if (onSuccess) onSuccess(id);
                  else router.push(`/compute/${encodeURIComponent(id)}`);
                }}
              >
                Open Workload & Live Logs
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            {error && (
              <div className="p-3 text-sm text-red-300 bg-red-500/10 rounded-md border border-red-500/30 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="wl-name">Workload Name</Label>
              <Input
                id="wl-name"
                placeholder="my-app"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                disabled={isSubmitting}
                className="bg-black/50 border-white/10 font-mono"
              />
            </div>

            <div className="space-y-2">
              <Label>Source</Label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setSourceType("git");
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 p-2.5 rounded-lg border text-xs font-semibold ${
                    sourceType === "git"
                      ? "bg-primary/20 border-primary text-primary"
                      : "bg-black/40 border-white/10 text-muted-foreground hover:bg-white/5"
                  }`}
                >
                  <GitBranch className="w-4 h-4" />
                  GitHub URL
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setSourceType("folder");
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 p-2.5 rounded-lg border text-xs font-semibold ${
                    sourceType === "folder"
                      ? "bg-primary/20 border-primary text-primary"
                      : "bg-black/40 border-white/10 text-muted-foreground hover:bg-white/5"
                  }`}
                >
                  <FolderOpen className="w-4 h-4" />
                  Local Folder
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setSourceType("zip");
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 p-2.5 rounded-lg border text-xs font-semibold ${
                    sourceType === "zip"
                      ? "bg-primary/20 border-primary text-primary"
                      : "bg-black/40 border-white/10 text-muted-foreground hover:bg-white/5"
                  }`}
                >
                  <FileArchive className="w-4 h-4" />
                  .zip Archive
                </button>
              </div>
            </div>

            {sourceType === "git" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="wl-git-url">Public GitHub URL (https://)</Label>
                  <Input
                    id="wl-git-url"
                    placeholder="https://github.com/owner/repo"
                    value={gitUrl}
                    onChange={(e) => setGitUrl(e.target.value)}
                    disabled={isSubmitting}
                    className="bg-black/50 border-white/10 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wl-branch">Branch</Label>
                  <Input
                    id="wl-branch"
                    placeholder="main"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    disabled={isSubmitting}
                    className="bg-black/50 border-white/10 font-mono text-xs"
                  />
                </div>
              </div>
            )}

            {sourceType === "folder" && (
              <div className="space-y-2.5 rounded-lg border border-white/10 bg-black/40 p-3">
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={handleFolderChange}
                  {...({
                    webkitdirectory: "",
                    directory: "",
                  } as React.InputHTMLAttributes<HTMLInputElement>)}
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs text-muted-foreground">
                    No frontend file or size limit.
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isZipping || isSubmitting}
                    onClick={() => folderInputRef.current?.click()}
                  >
                    {isZipping ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                        Zipping...
                      </>
                    ) : (
                      "Choose Folder"
                    )}
                  </Button>
                </div>
                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={excludeBuildArtifacts}
                    disabled={isZipping || isSubmitting}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setExcludeBuildArtifacts(next);
                      if (selectedFileList) {
                        void zipFolderFiles(selectedFileList, next);
                      }
                    }}
                    className="rounded border-white/20"
                  />
                  <span>
                    Exclude <code className="text-foreground">node_modules</code>,{" "}
                    <code className="text-foreground">.git</code>,{" "}
                    <code className="text-foreground">.next</code>,{" "}
                    <code className="text-foreground">dist</code> (recommended for container builds)
                  </span>
                </label>
                {preparedZip && (
                  <div className="text-xs font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded p-2">
                    Prepared {preparedZip.archiveName}: {preparedZip.clientFileCount} files,{" "}
                    {preparedZip.clientFolderCount} folders,{" "}
                    {formatBytes(preparedZip.uncompressedBytes)} raw →{" "}
                    {formatBytes(preparedZip.compressedBytes)} zipped
                    {preparedZip.excludedCount > 0 &&
                      ` (${preparedZip.excludedCount} build/git files excluded)`}
                  </div>
                )}
              </div>
            )}

            {sourceType === "zip" && (
              <div className="space-y-2 rounded-lg border border-white/10 bg-black/40 p-3">
                <input
                  ref={zipInputRef}
                  type="file"
                  accept=".zip,application/zip"
                  className="hidden"
                  onChange={handleZipFileChange}
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs text-muted-foreground">
                    No frontend archive size limit (.zip).
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => zipInputRef.current?.click()}
                  >
                    Choose .zip
                  </Button>
                </div>
                {selectedZipFile && (
                  <div className="text-xs font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded p-2">
                    {selectedZipFile.name} ({formatBytes(selectedZipFile.size)})
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="wl-port" className="text-xs">
                  Container Port (optional)
                </Label>
                <Input
                  id="wl-port"
                  type="number"
                  min={1}
                  max={65535}
                  placeholder="auto"
                  value={containerPort}
                  onChange={(e) => setContainerPort(e.target.value)}
                  disabled={isSubmitting}
                  className="bg-black/50 border-white/10 font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wl-cpus" className="text-xs">
                  CPUs
                </Label>
                <Input
                  id="wl-cpus"
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="16"
                  value={cpus}
                  onChange={(e) => setCpus(e.target.value)}
                  disabled={isSubmitting}
                  className="bg-black/50 border-white/10 font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wl-mem" className="text-xs">
                  Memory (MB)
                </Label>
                <Input
                  id="wl-mem"
                  type="number"
                  min={64}
                  max={65536}
                  value={memoryMb}
                  onChange={(e) => setMemoryMb(e.target.value)}
                  disabled={isSubmitting}
                  className="bg-black/50 border-white/10 font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs">
                  Environment Variables (encrypted & write-only after save)
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={addEnvRow}
                  disabled={isSubmitting}
                  className="h-7 text-xs gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add variable
                </Button>
              </div>
              {envDrafts.length > 0 && (
                <div className="space-y-2">
                  {envDrafts.map((row) => (
                    <div key={row.id} className="flex items-center gap-2">
                      <Input
                        placeholder="KEY"
                        value={row.key}
                        onChange={(e) => updateEnvRow(row.id, "key", e.target.value)}
                        disabled={isSubmitting}
                        className="bg-black/50 border-white/10 font-mono text-xs"
                      />
                      <Input
                        type="password"
                        autoComplete="new-password"
                        placeholder="value"
                        value={row.value}
                        onChange={(e) => updateEnvRow(row.id, "value", e.target.value)}
                        disabled={isSubmitting}
                        className="bg-black/50 border-white/10 font-mono text-xs"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeEnvRow(row.id)}
                        disabled={isSubmitting}
                        aria-label="Remove environment variable"
                      >
                        <Trash2 className="w-4 h-4 text-muted-foreground" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleClose(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting || isZipping}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Deploying...
                  </>
                ) : (
                  "Create & Deploy"
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
