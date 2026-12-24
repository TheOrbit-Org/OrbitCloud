# Orbit Cloud — Frontend Control Plane

> **Turn any device—from a personal laptop or phone to a dedicated production server—into your own cloud platform.**  
> Maintained by **[TheOrbit (`theorbit-org`)](https://github.com/theorbit-org)**.

---

## Release Notice

This repository currently contains **only the Frontend Control Plane** for **Orbit Cloud**.  
The full platform—including the backend orchestration engine, local runtime daemon, and cross-platform installers/applications for both personal devices and production servers—is under active development and will be released in upcoming milestones.

---

## Vision

**Orbit Cloud** is a self-hostable Platform-as-a-Service (PaaS) built to scale from **any everyday device** all the way to **professional, production-grade servers**—without mandatory third-party cloud lock-in, manual reverse-proxy setup, or router port forwarding.

Whether you are deploying on **professional bare-metal servers, VPS/cloud instances, homelab racks (Linux/Docker)** or turning **personal devices (Windows, macOS, Linux, Android, iOS)** into servers, Orbit Cloud is designed to let individuals, startups, and engineering teams:
1. **Self-host on any hardware** — bootstrap a single node or production server directly from the repository or via the upcoming **Orbit Cloud** native application/CLI.
2. **Deploy effortlessly** — build and run containerized workloads directly from a GitHub repository or a local project folder.
3. **Publish securely** — expose services on custom domains over encrypted outbound tunnels (such as Cloudflare Tunnel) or direct ingress while keeping the administrative control plane strictly isolated to localhost or a private LAN/VPN.

---

## Current Release Scope (Frontend Only)

At this stage, **only the Next.js Control Plane UI** is published here:

### Available in This Release
- **Authentication & Session Security:** Local-node setup/login and Central Auth SSO integration backed by same-origin `HttpOnly; SameSite=Strict` cookies (`orbit_session`), `x-csrf-token` validation, rate-limit lockout countdowns, and Next.js `proxy.ts` Content Security Policy (`frame-ancestors 'none'`).
- **Cloudflare & Tunnel Management (`/networking`):** Write-only API token verification (never stored in browser storage), account/zone selection, tunnel creation, real-time tunnel status, and plain-text `cloudflared` supervisor logs.
- **Workload Deploy & Live Inspection (`/compute`, `/compute/[workloadId]`):**
  - Deploy from a public `https://` GitHub repository or a browser-packaged local folder / `.zip` archive (`fflate`).
  - Live container lifecycle status (`BUILDING`, `STARTING`, `RUNNING`, `FAILED`, `STOPPED`), `localProbe` health verification before enabling **Open local**, live SSE build/runtime log streaming (rendered strictly as plain text), write-only encrypted environment variables, and consequence confirmation dialogs.
- **Custom Domain Attach (`/domains`, `/compute/[workloadId]/domains`):** End-to-end DNS, tunnel, and HTTPS probe timeline (`PENDING -> DNS_OK -> TUNNEL_CONNECTED -> LIVE`) with manual re-probe support.

### Planned for Future Releases
- **Full Backend, Server Runtime & Multi-Device Suite:** Production server setup (Linux/Docker bare-metal & VPS) alongside cross-platform installers/applications for Windows, macOS, Linux, Android, and iOS.
- **Upcoming Control Plane Modules** (currently marked *Not available yet* in the UI until their backend APIs ship): Projects, Project-scoped Secrets, Cloud Storage, API Keys, Host/Container Monitoring, Settings, and Scheduler.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router + `proxy.ts`)
- **UI & State:** React 19, TypeScript, Tailwind CSS v4, shadcn/ui, TanStack React Query, Zustand
- **Packaging:** `fflate` (client-side folder archiving)

---

## Getting Started (Frontend Development)

> **Note:** Because this repository currently ships only the frontend, a running Orbit Cloud Backend instance (default `http://127.0.0.1:3001`) is required for `/api/v1/*` requests to succeed.

### Prerequisites
- **Node.js** `20.9+`
- **npm**

### Setup & Run
```bash
# 1. Clone the repository
git clone https://github.com/theorbit-org/OrbitCloud.git
cd OrbitCloud

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env.local
# Update ORBIT_BACKEND_URL in .env.local if your backend runs on a non-default URL

# 4. Start the development server
npm run dev
```

Open **[http://127.0.0.1:3000](http://127.0.0.1:3000)** (or `http://localhost:3000`) in your browser.

### Available Scripts
- `npm run dev` — Start the Next.js development server on port `3000`.
- `npm run build` — Build the production Next.js bundle (`npx next build --webpack` is also supported).
- `npm run lint` — Run ESLint checks.

---

## Security Architecture

- Zero auth tokens, API keys, or Cloudflare credentials are stored in `localStorage` or `sessionStorage`.
- All state-changing requests require `x-csrf-token` paired with `HttpOnly` session cookies.
- Container and tunnel logs are rendered strictly as plain text (no `dangerouslySetInnerHTML`).
- Content Security Policy (`frame-ancestors 'none'`, per-request script nonces, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`) is enforced via `src/proxy.ts`.

---

## License

Licensed under the **Apache License, Version 2.0**. See [LICENSE](./LICENSE) for full terms and conditions.
