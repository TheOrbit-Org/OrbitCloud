# Orbit Cloud Platform 🌌

![Orbit Cloud Platform](https://via.placeholder.com/1200x300?text=Orbit+Cloud+Platform)

## 🚀 Overview

**Orbit Cloud** is a unified, self-hostable platform designed to be the ultimate solution for managing cloud storage, workloads, and network routing. Built as an internal product, it paves the way for the future of robust self-hosting.

Rather than being a simple application, Orbit Cloud is a complete **Platform-as-a-Service (PaaS)** ecosystem. It consists of a high-performance **Data & Orchestration Plane** (Backend) and a sleek, intuitive **Control Plane** (Frontend UI). Together, they provide a seamless, full-stack cloud management experience.

## ✨ Core Platform Capabilities

### 1. 🏗️ Project VPCs & Workload Orchestration
Orbit Cloud isolates workloads into "Projects" (VPCs). Each project acts as its own secure environment where users can manage dedicated routing, deployments, and storage. The core engine acts as a powerful CI/CD orchestrator, managing containers, builds, and workload execution.

### 2. 🗄️ Cloud Storage Management
A fully-fledged file management system backing up your data.
- **Files & Folders**: Organize, store, and share your digital assets with support for large file uploads.
- **Sharing & Search**: Generate sharing links and perform full-text searches across user data.
- **Storage Adapters**: Pluggable adapters to scale storage according to your hardware (S3, Local, etc.).

### 3. 🌐 Dynamic Ingress & Routing
Orbit Cloud provides a robust Provider Registry to easily swap ingress providers.
- **Dynamic Proxy**: A highly advanced internal `http-proxy` intercepts requests. When you navigate to `<slug>.orbit.local`, the server seamlessly proxies traffic directly to the internal port of that running workload.
- Supports external providers like **Tailscale**, **Cloudflare**, and **Local** network routing.

### 4. 📊 Platform Monitoring & Security
Built-in metrics track the heartbeat of your system. Monitor CPU, Memory, Disk Storage, and user activity from the UI. Features robust JWT-based authentication, user roles, API key management, and security audit logging.

### 5. 🛡️ Integrated Backups
Never lose your configuration or data. The platform supports automated and manual full system backups and database snapshots via the CLI and UI.

---

## 🧩 The Architecture

Orbit Cloud operates through a highly modular architecture designed for high-throughput and low latency:

- **The Control Plane (UI)**: Built with **Next.js 16**, **React 19**, and **Tailwind CSS v4**. It utilizes `shadcn/ui` for premium aesthetics and `Zustand` for state management. This is the visual dashboard where you command the platform.
- **The Gateway (`core/gateway.js`)**: The heart of the platform powered by **Node.js** and **Fastify**. It builds the dynamic proxy, loads legacy fallback routes, and mounts API endpoints.
- **Pluggable Microservices**: Capabilities are divided into isolated services (e.g., `compute`, `deployments`, `ingress`, `storage`) located in the `services/` directory. They are dynamically discovered at startup and communicate via a central event bus (`core/event-bus.js`).
- **Zero-Dependency Database**: To align with true self-hosting, the platform relies on a lightweight, file-based **SQLite** database (`orbit.db`), eliminating the need to configure external database servers like PostgreSQL.

---

## 💻 Getting Started

To run the full Orbit Cloud platform locally, you will need to start both the Core Engine and the Control Plane.

### Prerequisites
- **Node.js** (v20+)
- **npm** or **yarn**

### 1. Start the Core Engine (Backend)
Navigate to the backend directory (`Cloudbackend-Orbit--main`):

```bash
cd Cloudbackend-Orbit--main

# Install dependencies
npm install

# Initialize the platform (Creates SQLite DB, Storage Dirs, and .env)
node orbit.js init

# Start the server (Gateway, Proxy, and API)
npm run dev
```

### 2. Start the Control Plane (Frontend)
Open a new terminal and navigate to the frontend directory (`CloudOrbit-Frontend`):

```bash
cd CloudOrbit-Frontend

# Install dependencies
npm install

# Start the UI dashboard
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to access the Orbit Cloud Dashboard.

### 3. Central Auth SSO Integration (`ORBIT_AUTH_MODE=central`)
When `Cloudbackend-Orbit--main` runs with `ORBIT_AUTH_MODE=central`:
- `/login`, `/register`, `/verify-email`, `/forgot-password`, and `/reset-password` keep Orbit Cloud's own UI while signing in via Orbit Central Auth's transaction & OIDC PKCE APIs (`GET /api/v1/auth/oidc/login`, `GET /api/v1/auth/oidc/callback`, `GET /api/v1/auth/oidc/logout`).
- Sessions are stored exclusively in same-origin `HttpOnly` cookies (`orbit_session`, plus `orbit_csrf` for CSRF headers) rather than browser storage or URLs.
- **Rollout / Rollback:** Switching `ORBIT_AUTH_MODE=local` in `Cloudbackend-Orbit--main/.env` restores local-only node authentication without modifying frontend code.

---

## 🛠️ The Orbit CLI (`orbit.js`)

Orbit Cloud comes with a powerful CLI tool built directly into the core engine to help you manage the platform from the terminal.

```bash
# Initialize the platform
node orbit.js init

# Create a new Project VPC
node orbit.js project create "My Project"

# List all projects
node orbit.js project list

# Check platform status and metrics
node orbit.js status

# Create a database backup
node orbit.js backup create --type database
```

---

## 🤝 Contributing & Development
Orbit Cloud is designed with a **Pluggable Architecture**. Services are automatically discovered and registered on startup. 
- **Adding new capabilities**: Create a new modular service in the backend's `services/` folder and build its corresponding UI component in the frontend's `src/components/` directory.
- Ensure you follow the established design system (Tailwind + shadcn/ui) for any visual additions to maintain the platform's premium aesthetic.
