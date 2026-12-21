# Razex Task Manager

[![CI](https://github.com/RAZEX0LOL/razex-task-manager/actions/workflows/ci.yml/badge.svg)](https://github.com/RAZEX0LOL/razex-task-manager/actions/workflows/ci.yml)

A full-stack project delivery platform for internal teams and their clients.
It combines project planning, Kanban workflows, client acceptance, reporting,
real-time conversations, notifications, audit history, and optional
AI-assisted decisions in one application.

This repository is a security-reviewed, code-only portfolio snapshot. Private
deployment history, customer data, academic materials, and infrastructure
identifiers are intentionally excluded.

## Product walkthrough

The screenshots below show the public build with synthetic project data.

![Dashboard with delivery and acceptance metrics](docs/images/dashboard-overview.jpg)

| Kanban workflow | Real-time team conversations |
| --- | --- |
| ![Kanban board with filters and priorities](docs/images/task-board.jpg) | ![Project conversation with multiple roles](docs/images/messages.jpg) |
| **Portfolio overview** | **Client report** |
| ![Delivery status across projects](docs/images/portfolio.jpg) | ![Progress, budget, and review status](docs/images/project-report.jpg) |

[View the sign-in screen](docs/images/login.jpg)

## What it demonstrates

- Project workspaces with owners, managers, members, clients, budgets,
  milestones, status, health metrics, and audit history.
- Kanban drag-and-drop and table views with project, assignee, stage, priority,
  deadline, and full-text filters.
- Four scoped system roles: `admin`, `manager`, `employee`, and `client`.
- Client acceptance workflow: submit completed work, approve it, or request
  changes with an auditable decision trail.
- Client portal, portfolio overview, printable project reports, and filtered
  CSV task export.
- Personal and group conversations with attachments, unread state,
  notifications, and WebSocket updates.
- Task history, comments, mentions, subtasks, workload calculation, uploads,
  trash/restore flows, and paginated API responses.
- Explainable assignee recommendations, duplicate-task detection, project risk
  analysis, and deterministic fallbacks when OpenAI is unavailable.
- Quality tracking that compares assignment suggestions with real manager
  decisions.

## Engineering highlights

- HTTP-only, `SameSite=Strict` JWT cookies with secure production flags.
- Session revocation after password changes and restricted temporary-password
  sessions.
- Project- and assignment-aware authorization across tasks, contacts,
  conversations, reports, and client operations.
- Input validation, escaped search patterns, CORS allowlist, request-size
  limits, defensive HTTP headers, and rate limits for authentication, uploads,
  password changes, and AI endpoints.
- Server-owned uploads with generated filenames, MIME allowlisting, size
  limits, path traversal protection, and cleanup of orphaned task files.
- Fail-fast environment validation, health endpoint, graceful shutdown,
  Docker images, Nginx static delivery, and GitHub Actions CI.
- **79 automated tests:** 21 unit/security tests and 58 isolated integration
  tests covering REST, MongoDB, WebSocket, roles, messages, uploads, acceptance,
  filters, analytics, and AI fallbacks.

## Architecture

```text
React + Vite
  ├─ Redux Toolkit / RTK Query
  ├─ React Router
  ├─ Recharts analytics
  └─ WebSocket invalidation events
             │
             ├─ REST + HTTP-only JWT cookie
             └─ WebSocket on /ws
             ▼
Express API
  ├─ role- and project-aware access control
  ├─ task, project, user, conversation, upload, and AI routes
  ├─ audit log, notifications, rate limits, and validation
  └─ local heuristic fallbacks for optional OpenAI features
             │
             ▼
MongoDB + persistent uploads volume
```

See [architecture.md](docs/architecture.md) for the role model, acceptance
flow, data relationships, and realtime design.

## Stack

**Client:** React 18, Redux Toolkit, RTK Query, React Router, React Hook Form,
Tailwind CSS, Recharts, Vite.

**Server:** Node.js, Express, MongoDB, Mongoose, WebSocket, Multer, Helmet,
JWT, optional OpenAI API.

**Delivery:** Bun, Docker Compose, Nginx, GitHub Actions.

## Local setup

Requirements:

- Bun 1.4+
- Node.js 22.12+ or 24 (CI uses Node.js 22)
- MongoDB 7+

Install dependencies:

```bash
bun install --cwd client --frozen-lockfile
bun install --cwd server --frozen-lockfile
```

Create local environment files and protect them:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
chmod 600 server/.env client/.env
```

Set a unique `JWT_SECRET` in `server/.env` (at least 32 random characters),
then start MongoDB:

```bash
docker compose up -d mongo
```

Create reproducible demo data:

```bash
bun run --cwd server seed:demo
```

The demo password is `demo_123456` unless `DEMO_PASSWORD` is set. Available
accounts include `demo.admin@example.com`, `demo.manager@example.com`,
`demo.employee@example.com`, `demo.qa@example.com`, and
`demo.client@example.com`.

Start the API and client in separate terminals:

```bash
bun run dev:server
bun run dev:client
```

The client runs at `http://localhost:3000`; the API runs at
`http://localhost:8800/api`.

## Verification

Fast checks (client lint/build, server syntax, unit and security tests):

```bash
bun run check
```

Full test suite with MongoDB available at `TEST_MONGODB_URI`:

```bash
bun run test
```

Integration tests refuse to run against a database URI that does not contain
`test`, create their own fixtures, and remove the isolated database afterward.

## Docker

Create `server/.env`, replace all example credentials, then run:

```bash
docker compose up --build
```

Local endpoints:

- client: `http://localhost:3000`
- API: `http://localhost:8800/api`
- MongoDB: `mongodb://localhost:27017/task_manager`

The production compose file keeps MongoDB private, persists uploads, and binds
the application services to loopback for use behind an external TLS reverse
proxy. See [deployment.md](docs/deployment.md).

## Repository layout

```text
client/                 React application and production Nginx image
server/                 Express API, models, tests, and seed scripts
docs/                   Architecture, deployment notes, and screenshots
docker-compose.yml      Local full-stack environment
docker-compose.prod.yml Production-oriented container topology
```

## Security

Never commit real `.env` files, production data, exported databases, or upload
volumes. Review [SECURITY.md](SECURITY.md) before reporting a vulnerability.

## Project status

This is a portfolio code snapshot of a production-shaped application. It is
not a public hosted SaaS service and contains no customer or production data.

## License

Copyright © Rasul Khattaev. All rights reserved. The source is published for
portfolio review and is not licensed for redistribution or commercial use.
