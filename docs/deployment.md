# Deployment and Operations

## Local development

1. Install dependencies in `client` and `server`.
2. Create both `.env` files from their `.env.example` templates.
3. Set a unique JWT secret and start MongoDB. For demo data, set `DEMO_PASSWORD` (16+ characters) in `server/.env`.
4. Seed an administrator or the full demo scenario.
5. Start the API and client in separate terminals.

```bash
bun install --cwd client --frozen-lockfile
bun install --cwd server --frozen-lockfile
cp client/.env.example client/.env
cp server/.env.example server/.env
chmod 600 client/.env server/.env
# Set JWT_SECRET and DEMO_PASSWORD in server/.env first.
docker compose up -d mongo
bun run --cwd server seed:demo
bun run dev:server
bun run dev:client
```

## Docker Compose

```bash
docker compose up --build
```

Services:

- `mongo` — MongoDB 7 with local persistent data.
- `server` — Express API on port `8800`.
- `client` — production client bundle served by Nginx on port `3000`.

The local compose file publishes MongoDB for development. Do not reuse that
topology on an internet-facing host.

## Production topology

`docker-compose.prod.yml`:

- keeps MongoDB inside the compose network;
- persists both MongoDB data and uploaded files;
- binds API and client ports to loopback;
- waits for the MongoDB health check before starting the API;
- expects an external reverse proxy to terminate TLS and route `/api`, `/ws`,
  and `/uploads`.

## Required production configuration

- `MONGODB_URI`
- `JWT_SECRET` — at least 32 random characters
- `CLIENT_URL` — comma-separated allowed browser origins
- `UPLOADS_DIR`
- `OPENAI_API_KEY` only when AI features are enabled
- initial administrator credentials only while running the seed command

Generate a JWT secret with a cryptographically secure tool, store secrets in a
secret manager or a mode-`600` environment file, and never commit the deployed
configuration.

## Reverse proxy requirements

- HTTPS-only public access and HSTS.
- Correct `Host`, `X-Forwarded-For`, and `X-Forwarded-Proto` headers.
- WebSocket upgrade headers and a long read timeout for `/ws`.
- Request-body limits compatible with the API upload policy.
- Separate routing for `/api`, `/ws`, `/uploads`, and the static client.

## Release verification

```bash
bun install --cwd client --frozen-lockfile --ignore-scripts
bun install --cwd server --frozen-lockfile --ignore-scripts
bun run check
bun run test
```

Run the integration suite only with an isolated `TEST_MONGODB_URI` containing
the word `test`. Validate the image build and reverse-proxy configuration in a
staging environment before promotion.

## Operational considerations

- The current rate-limit store is process-local. Use Redis or another shared
  store before running multiple API instances.
- MongoDB requires authentication, private networking, monitoring, backups,
  and tested restore procedures in production.
- Uploaded files require durable storage, backup policy, retention rules, and
  malware scanning appropriate to the deployment risk.
- Add centralized logs, uptime checks, metrics, alerts, and dependency scanning
  for long-running deployments.
- Rotate credentials after incidents and whenever a secret may have been
  exposed outside the intended secret store.
