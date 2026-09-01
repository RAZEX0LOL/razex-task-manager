# Razex Task Manager

[![CI](https://github.com/RAZEX0LOL/razex-task-manager/actions/workflows/ci.yml/badge.svg)](https://github.com/RAZEX0LOL/razex-task-manager/actions/workflows/ci.yml)

A full-stack team task dashboard built with React, Redux Toolkit, Express, MongoDB, and Bun. It supports role-based team management, task workflows, activity history, notifications, attachments, and optional AI-assisted assignment.

> This repository extends an educational MERN task-manager base. The original import identified Codewave as its author; the attribution and the scope of later work are documented in [docs/ATTRIBUTION.md](docs/ATTRIBUTION.md).

![Task Manager login screen](docs/images/login.jpg)

## Engineering highlights

- Cookie-based JWT authentication with protected administrator operations.
- Admin-managed team accounts; public requests cannot promote themselves to admin.
- Assignment-aware authorization prevents regular users from reading or changing other teams' tasks.
- Kanban and table views for `todo`, `in progress`, and `completed` workflows.
- Task priorities, subtasks, activity history, notifications, attachments, and trash/restore flows.
- Optional OpenAI role classification with a deterministic keyword fallback.
- Workload-aware assignment suggestions and duplicate-task detection.
- Escaped user input in MongoDB regular-expression searches.
- Environment-driven CORS, API URLs, Firebase credentials, and runtime configuration.
- Fail-fast server startup, graceful shutdown, health endpoint, and defensive HTTP headers.
- Bun lockfiles, linting, production build checks, server syntax checks, unit tests, and HTTP smoke tests in CI.

## Architecture

```text
React + Vite client
  ├─ Redux Toolkit / RTK Query
  ├─ React Router
  ├─ Recharts dashboard
  └─ Firebase Storage for optional attachments
             │
             │ REST + HTTP-only JWT cookie
             ▼
Express API
  ├─ authentication and admin authorization
  ├─ task, user and notification controllers
  ├─ optional OpenAI classification + local fallback
  └─ Mongoose models
             │
             ▼
MongoDB
```

## Requirements

- [Bun](https://bun.sh/) 1.4 or newer
- MongoDB 7+ or a compatible managed MongoDB service
- Firebase web project only when attachment uploads are needed
- OpenAI API key only when AI classification is needed; keyword classification works without it

## Local setup

1. Start MongoDB:

   ```bash
   docker compose up -d mongo
   ```

2. Create local environment files:

   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   chmod 600 server/.env client/.env
   ```

3. Replace the example secrets and create the initial administrator:

   ```bash
   bun install --cwd server --frozen-lockfile
   bun run --cwd server create-admin
   ```

4. Install the client and start both processes in separate terminals:

   ```bash
   bun install --cwd client --frozen-lockfile
   bun run dev:server
   bun run dev:client
   ```

The client is available at `http://localhost:3000`; the API listens on `http://localhost:8800` by default.

## Environment contract

Server variables are documented in [`server/.env.example`](server/.env.example). `MONGODB_URI` and `JWT_SECRET` are mandatory. `OPENAI_API_KEY` is optional.

Client variables are documented in [`client/.env.example`](client/.env.example). The Firebase web API key must be restricted to the expected domains in Firebase/Google Cloud settings.

## Verification

```bash
bun install --cwd client --frozen-lockfile --ignore-scripts
bun install --cwd server --frozen-lockfile --ignore-scripts
bun run check
```

`bun run check` executes:

- client ESLint with zero warnings;
- a production Vite build with separated React, state, Firebase, and chart bundles;
- syntax validation for all server JavaScript files;
- server configuration, assignment-rule, health-route, 404, and security-header tests.

## Security notes

- `/api/user/register` requires an authenticated administrator.
- The first administrator is created through the local `create-admin` command, not a public bootstrap route.
- Authentication cookies are HTTP-only, `SameSite=Strict`, and secure in production.
- CORS accepts only origins listed in `CLIENT_ORIGINS`.
- Request bodies are limited to 1 MiB; attachment binaries go directly to configured Firebase Storage.
- Secrets belong in `.env` files and must never be committed.

See [SECURITY.md](SECURITY.md) for reporting instructions and supported scope.

## Project status

This is an extended educational project and a portfolio code sample, not a hosted SaaS product. Before a real production deployment, add rate limiting, end-to-end browser tests, backups, observability, and an explicit deployment threat model.

## License and attribution

No reuse license is granted for the combined repository because the imported educational base did not include a clear license. See [docs/ATTRIBUTION.md](docs/ATTRIBUTION.md).
