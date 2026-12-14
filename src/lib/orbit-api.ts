// Single typed API client generated from docs/API_CONTRACT.md.
// All endpoints use relative /api/v1 paths so HttpOnly SameSite=Strict cookies
// and orbit_csrf work on the same origin via Next.js rewrites.

export type ApiErrorCode =
  | "VALIDATION"
  | "AUTH_REQUIRED"
  | "SESSION_REQUIRED"
  | "CSRF_INVALID"
  | "NOT_FOUND"
  | "DOMAIN_CONFLICT"
  | "BUILD_FAILED"
  | "PORT_UNREACHABLE"
  | "CLOUDFLARE_API_ERROR"
  | "CLOUDFLARE_DNS_ERROR"
  | "RATE_LIMITED"
  | "FORBIDDEN"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "UNKNOWN";

export interface ApiErrorPayload {
  success: false;
  error?: {
    code?: string;
    message?: string;
    reason?: string;
  };
  message?: string;
  reason?: string;
}

export class OrbitApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly reason: string;
  readonly retryAfterSeconds: number | null;
  readonly isNetworkError: boolean;
  readonly isTimeout: boolean;

  constructor(params: {
    status: number;
    code: ApiErrorCode;
    message: string;
    reason?: string;
    retryAfterSeconds?: number | null;
    isNetworkError?: boolean;
    isTimeout?: boolean;
  }) {
    super(params.message);
    this.name = "OrbitApiError";
    this.status = params.status;
    this.code = params.code;
    this.reason = params.reason || params.message;
    this.retryAfterSeconds = params.retryAfterSeconds ?? null;
    this.isNetworkError = Boolean(params.isNetworkError);
    this.isTimeout = Boolean(params.isTimeout);
  }
}

export type WorkloadStatus =
  | "BUILDING"
  | "STARTING"
  | "RUNNING"
  | "FAILED"
  | "STOPPED";

export type StackType =
  | "dockerfile"
  | "node"
  | "node-static-build"
  | "static"
  | null;

export type DomainState =
  | "PENDING"
  | "DNS_OK"
  | "TUNNEL_CONNECTED"
  | "LIVE"
  | "ERROR";

export interface WorkloadSource {
  type: "git" | "upload";
  gitUrl?: string | null;
  branch?: string | null;
  fileCount?: number | null;
  folderCount?: number | null;
}

export interface LocalProbe {
  at: string;
  ok: boolean;
  httpStatus: number | null;
  error: string | null;
}

export interface WorkloadLimits {
  cpus: number;
  memoryMb: number;
}

export interface DomainAttachment {
  id: string;
  hostname: string;
  state: DomainState;
  reason: string | null;
  publicUrl: string | null;
  lastProbeAt: string | null;
  httpStatus: number | null;
}

export interface Workload {
  id: string;
  projectId: string;
  name: string;
  slug: string;
  source: WorkloadSource;
  stack: StackType;
  containerPort: number | null;
  status: WorkloadStatus;
  statusReason: string | null;
  failureLogs: string[];
  hostPort: number | null;
  localUrl: string | null;
  localProbe: LocalProbe | null;
  limits: WorkloadLimits;
  domains: DomainAttachment[];
  createdAt: string;
  updatedAt: string;
}

export interface AuthUser {
  id?: string;
  username: string;
  email?: string;
  role?: string;
}

export interface AuthStatusResponse {
  success: true;
  authMode: "local" | "central";
  needsSetup: boolean;
  publicHostWarning: boolean;
  centralAuthIssuer?: string;
  oidcClientId?: string;
  oidcLoginUrl?: string;
  oidcLogoutUrl?: string;
}

export interface CentralTransactionInfo {
  client_id: string;
  client_name: string;
  scopes: string[];
  providers: Array<{
    provider: "google" | "github";
    label: string;
    enabled: boolean;
    start_url: string;
  }>;
  expires_in_seconds: number;
}

export interface AuthSessionResponse {
  success: true;
  user: AuthUser;
  csrfToken: string;
  expiresAt: string;
}

export interface CreateWorkloadGitRequest {
  name: string;
  sourceType: "git";
  gitUrl: string;
  branch: string;
  containerPort?: number;
  limits?: Partial<WorkloadLimits>;
  envVars?: Record<string, string>;
}

export interface CreateWorkloadUploadRequest {
  name: string;
  sourceType: "upload";
  containerPort?: number;
  limits?: Partial<WorkloadLimits>;
  envVars?: Record<string, string>;
}

export interface UploadZipResponse {
  success: true;
  fileCount: number;
  folderCount: number;
  totalBytes: number;
  workload: Workload;
}

export interface WorkloadLogEvent {
  stream:
    | "build"
    | "stdout"
    | "stderr"
    | "container_stdout"
    | "container_stderr"
    | "system";
  line: string;
  ts: string;
}

export interface EnvVarMasked {
  key: string;
  value: string;
  masked: true;
}

export interface CloudflareAccount {
  id: string;
  name: string;
}

export interface CloudflareZone {
  id: string;
  name: string;
  status?: string;
}

export interface CloudflareStatusResponse {
  success: true;
  connected: boolean;
  tokenValid?: boolean;
  accountId?: string | null;
  accountName?: string | null;
  zoneId?: string | null;
  zoneName?: string | null;
  tunnelId?: string | null;
  tunnelName?: string | null;
  selectedAccount?: CloudflareAccount | null;
  selectedZone?: CloudflareZone | null;
  reason?: string | null;
}

export interface CloudflareTunnelStatusResponse {
  success: true;
  configured?: boolean;
  running?: boolean;
  connected?: boolean;
  state?: string;
  status?: string;
  tunnelId?: string | null;
  tunnelName?: string | null;
  connectionCount?: number;
  connections?: number;
  binaryAvailable?: boolean;
  binaryVersion?: string | null;
  lastError?: string | null;
  updatedAt?: string | null;
}

export interface CloudflareTunnelLogEntry {
  ts?: string;
  level?: string;
  line?: string;
  message?: string;
}

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const DEFAULT_TIMEOUT_MS = 15_000;

let inMemoryCsrfToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setInMemoryCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export function registerUnauthorizedHandler(handler: () => void): void {
  onUnauthorizedCallback = handler;
}

export function readCsrfTokenFromCookie(): string | null {
  if (typeof document === "undefined") return inMemoryCsrfToken;
  const match = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("orbit_csrf="));
  if (!match) return inMemoryCsrfToken;
  const raw = match.slice("orbit_csrf=".length);
  try {
    return decodeURIComponent(raw) || inMemoryCsrfToken;
  } catch {
    return raw || inMemoryCsrfToken;
  }
}

export function isPublicBrowserHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return false;
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
    return false;
  }
  if (host.endsWith(".local")) return false;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return false;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return false;
  const match172 = host.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (match172) {
    const secondOctet = Number(match172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) return false;
  }
  return true;
}

function parseRetryAfter(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const numeric = Number(headerValue.trim());
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.ceil(numeric);
  }
  const timestamp = Date.parse(headerValue);
  if (!Number.isNaN(timestamp)) {
    const diffSec = Math.ceil((timestamp - Date.now()) / 1000);
    return diffSec > 0 ? diffSec : 0;
  }
  return null;
}

function normalizeErrorCode(status: number, rawCode?: string): ApiErrorCode {
  switch (rawCode) {
    case "VALIDATION":
    case "AUTH_REQUIRED":
    case "SESSION_REQUIRED":
    case "CSRF_INVALID":
    case "NOT_FOUND":
    case "DOMAIN_CONFLICT":
    case "BUILD_FAILED":
    case "PORT_UNREACHABLE":
    case "CLOUDFLARE_API_ERROR":
    case "CLOUDFLARE_DNS_ERROR":
      return rawCode;
    default:
      if (status === 400) return "VALIDATION";
      if (status === 401) return "AUTH_REQUIRED";
      if (status === 403) return "FORBIDDEN";
      if (status === 404) return "NOT_FOUND";
      if (status === 409) return "DOMAIN_CONFLICT";
      if (status === 429) return "RATE_LIMITED";
      if (status === 502) return "CLOUDFLARE_API_ERROR";
      return "UNKNOWN";
  }
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  signal?: AbortSignal;
  skipUnauthorizedRedirect?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method || "GET";
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const url = `/api/v1${path.startsWith("/") ? path : `/${path}`}`;

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const callerSignal = options.signal;
  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) {
      clearTimeout(timeoutId);
      throw new OrbitApiError({
        status: 0,
        code: "UNKNOWN",
        message: "Request aborted",
      });
    }
    callerSignal.addEventListener("abort", onCallerAbort, { once: true });
  }

  const headers = new Headers(options.headers);
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;

  if (options.body !== undefined && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (STATE_CHANGING_METHODS.has(method)) {
    const csrfToken = readCsrfTokenFromCookie();
    if (csrfToken) {
      headers.set("x-csrf-token", csrfToken);
    }
  }

  try {
    const response = await fetch(url, {
      method,
      headers,
      credentials: "include",
      signal: controller.signal,
      body:
        options.body === undefined
          ? undefined
          : isFormData
            ? (options.body as FormData)
            : JSON.stringify(options.body),
    });

    const contentType = response.headers.get("content-type") || "";
    const isJson = contentType.includes("application/json");
    let parsed: unknown = null;

    if (isJson) {
      try {
        parsed = await response.json();
      } catch {
        parsed = null;
      }
    } else {
      const text = await response.text().catch(() => "");
      parsed = text ? { message: text } : null;
    }

    if (!response.ok) {
      const errBody = (parsed || {}) as ApiErrorPayload;
      const reason =
        errBody.error?.reason ||
        errBody.error?.message ||
        errBody.reason ||
        errBody.message ||
        `HTTP ${response.status} ${response.statusText}`;

      const retryAfterSeconds =
        response.status === 429
          ? parseRetryAfter(response.headers.get("Retry-After"))
          : null;

      const code = normalizeErrorCode(response.status, errBody.error?.code);

      if (response.status === 401 && !options.skipUnauthorizedRedirect) {
        onUnauthorizedCallback?.();
      }

      throw new OrbitApiError({
        status: response.status,
        code,
        message: reason,
        reason,
        retryAfterSeconds,
      });
    }

    return parsed as T;
  } catch (err) {
    if (err instanceof OrbitApiError) {
      throw err;
    }

    if (err instanceof DOMException && err.name === "AbortError") {
      if (timedOut) {
        throw new OrbitApiError({
          status: 0,
          code: "TIMEOUT",
          message: `Request timed out after ${Math.round(timeoutMs / 1000)}s`,
          isTimeout: true,
        });
      }
      throw new OrbitApiError({
        status: 0,
        code: "UNKNOWN",
        message: "Request cancelled",
      });
    }

    throw new OrbitApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message:
        err instanceof Error && err.message
          ? `Cannot reach Orbit backend: ${err.message}`
          : "Cannot reach Orbit backend. Verify the local API server is running.",
      isNetworkError: true,
    });
  } finally {
    clearTimeout(timeoutId);
    callerSignal?.removeEventListener("abort", onCallerAbort);
  }
}

export function getErrorMessage(err: unknown): string {
  if (err instanceof OrbitApiError) {
    return err.reason || err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "An unexpected error occurred.";
}

async function centralAuthRequest<T>(
  issuer: string,
  path: string,
  init?: RequestInit
): Promise<T> {
  const base = issuer.replace(/\/+$/, "");
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/json");
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
  const text = await response.text();
  let parsed: Record<string, unknown> | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }
  if (!response.ok) {
    const msg =
      (parsed && typeof parsed.message === "string" && parsed.message) ||
      (parsed && typeof parsed.detail === "string" && parsed.detail) ||
      `Central Auth error (${response.status}).`;
    throw new Error(msg);
  }
  return (parsed ?? {}) as T;
}

export const centralAuthApi = {
  describeTransaction: (issuer: string, tx: string) =>
    centralAuthRequest<CentralTransactionInfo>(
      issuer,
      `/api/v1/auth/transactions/${encodeURIComponent(tx)}`
    ),

  transactionLogin: (
    issuer: string,
    body: { tx: string; email: string; password: string }
  ) =>
    centralAuthRequest<{
      authenticated: boolean;
      continue_url: string;
      expires_in_seconds: number;
    }>(issuer, "/api/v1/auth/transactions/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  register: (
    issuer: string,
    body: {
      email: string;
      password: string;
      display_name?: string;
      tx?: string;
    }
  ) =>
    centralAuthRequest<{ message: string }>(issuer, "/api/v1/account/register", {
      method: "POST",
      body: JSON.stringify({
        ...body,
        client_id: "orbit-cloud",
      }),
    }),

  resendVerification: (issuer: string, email: string, tx?: string) =>
    centralAuthRequest<{ message: string }>(
      issuer,
      "/api/v1/account/verify-email/resend",
      {
        method: "POST",
        body: JSON.stringify({
          email,
          tx: tx || undefined,
          client_id: "orbit-cloud",
        }),
      }
    ),

  verifyEmail: (issuer: string, token: string) =>
    centralAuthRequest<{ message: string }>(
      issuer,
      "/api/v1/account/verify-email",
      {
        method: "POST",
        body: JSON.stringify({ token }),
      }
    ),

  requestPasswordReset: (issuer: string, email: string, tx?: string) =>
    centralAuthRequest<{ message: string }>(
      issuer,
      "/api/v1/account/password-reset/request",
      {
        method: "POST",
        body: JSON.stringify({
          email,
          tx: tx || undefined,
          client_id: "orbit-cloud",
        }),
      }
    ),

  confirmPasswordReset: (
    issuer: string,
    token: string,
    newPassword: string
  ) =>
    centralAuthRequest<{ message: string }>(
      issuer,
      "/api/v1/account/password-reset/confirm",
      {
        method: "POST",
        body: JSON.stringify({ token, new_password: newPassword }),
      }
    ),
};

export const orbitApi = {
  auth: {
    status: (signal?: AbortSignal) =>
      request<AuthStatusResponse>("/auth/status", {
        method: "GET",
        signal,
        skipUnauthorizedRedirect: true,
      }),

    setup: (
      body: { username: string; password: string },
      signal?: AbortSignal
    ) =>
      request<AuthSessionResponse>("/auth/setup", {
        method: "POST",
        body,
        signal,
        skipUnauthorizedRedirect: true,
      }),

    login: (
      body: { username: string; password: string },
      signal?: AbortSignal
    ) =>
      request<AuthSessionResponse>("/auth/login", {
        method: "POST",
        body,
        signal,
        skipUnauthorizedRedirect: true,
      }),

    me: (signal?: AbortSignal, skipUnauthorizedRedirect = false) =>
      request<AuthSessionResponse>("/auth/me", {
        method: "GET",
        signal,
        skipUnauthorizedRedirect,
      }),

    logout: (signal?: AbortSignal) =>
      request<{ success: true }>("/auth/logout", {
        method: "POST",
        signal,
      }),
  },

  workloads: {
    list: (signal?: AbortSignal) =>
      request<{ success: true; workloads: Workload[] }>("/compute/workloads", {
        method: "GET",
        signal,
      }),

    get: (workloadId: string, signal?: AbortSignal) =>
      request<{ success: true; workload: Workload }>(
        `/compute/workloads/${encodeURIComponent(workloadId)}`,
        {
          method: "GET",
          signal,
        }
      ),

    create: (
      body: CreateWorkloadGitRequest | CreateWorkloadUploadRequest,
      opts?: { wait?: boolean; signal?: AbortSignal }
    ) =>
      request<{ success: true; workload: Workload }>(
        `/compute/workloads${opts?.wait ? "?wait=true" : ""}`,
        {
          method: "POST",
          body,
          signal: opts?.signal,
          timeoutMs: opts?.wait ? 180_000 : 30_000,
        }
      ),

    uploadZip: (
      workloadId: string,
      zipBlob: Blob,
      fileName: string,
      opts?: { wait?: boolean; signal?: AbortSignal }
    ) => {
      const formData = new FormData();
      formData.append("file", zipBlob, fileName);
      return request<UploadZipResponse>(
        `/compute/workloads/${encodeURIComponent(workloadId)}/upload${opts?.wait ? "?wait=true" : ""}`,
        {
          method: "POST",
          body: formData,
          signal: opts?.signal,
          timeoutMs: opts?.wait ? 900_000 : 600_000,
        }
      );
    },

    start: (workloadId: string, signal?: AbortSignal) =>
      request<{ success: true; workload: Workload }>(
        `/compute/workloads/${encodeURIComponent(workloadId)}/start`,
        { method: "POST", signal, timeoutMs: 60_000 }
      ),

    stop: (workloadId: string, signal?: AbortSignal) =>
      request<{ success: true; workload: Workload }>(
        `/compute/workloads/${encodeURIComponent(workloadId)}/stop`,
        { method: "POST", signal, timeoutMs: 30_000 }
      ),

    restart: (workloadId: string, signal?: AbortSignal) =>
      request<{ success: true; workload: Workload }>(
        `/compute/workloads/${encodeURIComponent(workloadId)}/restart`,
        { method: "POST", signal, timeoutMs: 60_000 }
      ),

    deploy: (workloadId: string, signal?: AbortSignal) =>
      request<{ success: true; workload: Workload }>(
        `/compute/workloads/${encodeURIComponent(workloadId)}/deploy`,
        { method: "POST", signal, timeoutMs: 120_000 }
      ),

    probe: (workloadId: string, signal?: AbortSignal) =>
      request<{ success: true; workload: Workload }>(
        `/compute/workloads/${encodeURIComponent(workloadId)}/probe`,
        { method: "POST", signal, timeoutMs: 20_000 }
      ),

    delete: (workloadId: string, signal?: AbortSignal) =>
      request<{ success: true; message: string }>(
        `/compute/workloads/${encodeURIComponent(workloadId)}`,
        { method: "DELETE", signal, timeoutMs: 30_000 }
      ),

    getEnv: (workloadId: string, signal?: AbortSignal) =>
      request<{ success: true; data: EnvVarMasked[] }>(
        `/compute/workloads/${encodeURIComponent(workloadId)}/env`,
        { method: "GET", signal }
      ),

    setEnv: (
      workloadId: string,
      body: { key: string; value: string },
      signal?: AbortSignal
    ) =>
      request<{ success: true; data: EnvVarMasked }>(
        `/compute/workloads/${encodeURIComponent(workloadId)}/env`,
        { method: "POST", body, signal }
      ),

    deleteEnv: (workloadId: string, key: string, signal?: AbortSignal) =>
      request<{ success: true }>(
        `/compute/workloads/${encodeURIComponent(workloadId)}/env/${encodeURIComponent(key)}`,
        { method: "DELETE", signal }
      ),

    getLogsStreamUrl: (workloadId: string) =>
      `/api/v1/compute/workloads/${encodeURIComponent(workloadId)}/logs/stream`,
  },

  domains: {
    attach: (workloadId: string, hostname: string, signal?: AbortSignal) =>
      request<{
        success: true;
        domain: DomainAttachment;
        workload: Workload;
      }>(`/compute/workloads/${encodeURIComponent(workloadId)}/domains`, {
        method: "POST",
        body: { hostname },
        signal,
        timeoutMs: 30_000,
      }),

    getStatus: (domainId: string, signal?: AbortSignal) =>
      request<{ success: true; domain: DomainAttachment }>(
        `/domains/${encodeURIComponent(domainId)}/status`,
        { method: "GET", signal }
      ),

    probe: (domainId: string, signal?: AbortSignal) =>
      request<{ success: true; domain: DomainAttachment }>(
        `/domains/${encodeURIComponent(domainId)}/probe`,
        { method: "POST", signal, timeoutMs: 30_000 }
      ),
  },

  cloudflare: {
    connect: (token: string, signal?: AbortSignal) =>
      request<CloudflareStatusResponse>("/cloudflare/connect", {
        method: "POST",
        body: { token },
        signal,
        timeoutMs: 25_000,
      }),

    status: (signal?: AbortSignal) =>
      request<CloudflareStatusResponse>("/cloudflare/status", {
        method: "GET",
        signal,
      }),

    accounts: (signal?: AbortSignal) =>
      request<{
        success: true;
        accounts?: CloudflareAccount[];
        data?: CloudflareAccount[];
      }>("/cloudflare/accounts", { method: "GET", signal }),

    zones: (signal?: AbortSignal) =>
      request<{
        success: true;
        zones?: CloudflareZone[];
        data?: CloudflareZone[];
      }>("/cloudflare/zones", { method: "GET", signal }),

    select: (
      body: { accountId: string; zoneId: string },
      signal?: AbortSignal
    ) =>
      request<CloudflareStatusResponse>("/cloudflare/select", {
        method: "POST",
        body,
        signal,
        timeoutMs: 20_000,
      }),

    createTunnel: (name: string, signal?: AbortSignal) =>
      request<CloudflareTunnelStatusResponse>("/cloudflare/tunnel", {
        method: "POST",
        body: { name },
        signal,
        timeoutMs: 30_000,
      }),

    tunnelStatus: (signal?: AbortSignal) =>
      request<CloudflareTunnelStatusResponse>("/cloudflare/tunnel/status", {
        method: "GET",
        signal,
      }),

    tunnelLogs: (signal?: AbortSignal) =>
      request<{
        success: true;
        logs?: Array<string | CloudflareTunnelLogEntry>;
        data?: Array<string | CloudflareTunnelLogEntry>;
      }>("/cloudflare/tunnel/logs", {
        method: "GET",
        signal,
      }),
  },
};
