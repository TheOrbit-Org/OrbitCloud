import { zip, type Zippable } from "fflate";

export interface PreparedFolderZip {
  blob: Blob;
  archiveName: string;
  clientFileCount: number;
  clientFolderCount: number;
  excludedCount: number;
  uncompressedBytes: number;
  compressedBytes: number;
}

const EXCLUDED_DIRS = new Set(["node_modules", ".git", ".next", "dist", "out"]);

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeRelativePath(rawPath: string): string {
  const normalized = rawPath.replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length === 0) {
    throw new Error("Encountered an empty file path in selection.");
  }
  for (const part of parts) {
    if (part === "." || part === ".." || part.includes(":")) {
      throw new Error(`Invalid path segment detected: "${rawPath}"`);
    }
  }
  return parts.join("/");
}

export async function buildZipFromFolderFiles(
  fileList: FileList,
  options?: { excludeBuildArtifacts?: boolean }
): Promise<PreparedFolderZip> {
  const files = Array.from(fileList);
  if (files.length === 0) {
    throw new Error("No files found in the selected folder.");
  }

  const excludeArtifacts = options?.excludeBuildArtifacts ?? false;
  const rawPaths = files.map((file) =>
    normalizeRelativePath(file.webkitRelativePath || file.name)
  );

  // Strip shared top-level folder prefix from webkitRelativePath so root files
  // (e.g. Dockerfile, package.json) land at the archive root.
  const firstSegments = new Set(rawPaths.map((p) => p.split("/")[0]));
  const hasSharedRoot =
    firstSegments.size === 1 && rawPaths.every((p) => p.includes("/"));
  const rootName = hasSharedRoot ? rawPaths[0].split("/")[0] : "source";

  const entries: Zippable = {};
  const folderSet = new Set<string>();
  let uncompressedBytes = 0;
  let excludedCount = 0;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const relPath = hasSharedRoot
      ? rawPaths[i].slice(rootName.length + 1)
      : rawPaths[i];

    const segments = relPath.split("/").filter(Boolean);
    if (segments.length === 0) continue;

    if (
      excludeArtifacts &&
      segments.slice(0, -1).some((seg) => EXCLUDED_DIRS.has(seg))
    ) {
      excludedCount += 1;
      continue;
    }

    uncompressedBytes += file.size;

    for (let d = 1; d < segments.length; d++) {
      folderSet.add(segments.slice(0, d).join("/"));
    }

    const buffer = new Uint8Array(await file.arrayBuffer());
    entries[relPath] = buffer;
  }

  const clientFileCount = Object.keys(entries).length;
  if (clientFileCount === 0) {
    throw new Error(
      "All files were excluded. Uncheck build-artifact exclusion or choose a folder with source files."
    );
  }

  const zippedBytes = await new Promise<Uint8Array>((resolve, reject) => {
    zip(entries, { level: 6 }, (err, data) => {
      if (err) reject(err);
      else resolve(data);
    });
  });

  const copy = new Uint8Array(zippedBytes.byteLength);
  copy.set(zippedBytes);
  const blob = new Blob([copy.buffer], { type: "application/zip" });

  return {
    blob,
    archiveName: `${rootName}.zip`,
    clientFileCount,
    clientFolderCount: folderSet.size,
    excludedCount,
    uncompressedBytes,
    compressedBytes: blob.size,
  };
}

export function validateExistingZipFile(file: File): void {
  if (!file.name.toLowerCase().endsWith(".zip")) {
    throw new Error("Only .zip archives are supported.");
  }
  if (file.size === 0) {
    throw new Error("Selected .zip file is empty.");
  }
}
