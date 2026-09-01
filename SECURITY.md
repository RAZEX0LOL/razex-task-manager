# Security Policy

## Supported version

Security fixes apply to the latest version on the default branch.

## Reporting a vulnerability

Use GitHub private vulnerability reporting when available. Otherwise, contact
the maintainer through the email address listed on the
[RAZEX0LOL profile](https://github.com/RAZEX0LOL).

Do not publish credentials, tokens, personal task data, customer information,
or exploit details in a public issue. A useful report contains reproduction
steps, affected routes or components, expected impact, and a safe proof of
concept.

## In scope

- authentication, session revocation, or authorization bypasses;
- project, task, conversation, report, or client-data access control;
- cookie, CORS, JWT, WebSocket, or reverse-proxy handling;
- injection in MongoDB queries or rendered task and message content;
- upload validation, path traversal, or unintended file exposure;
- rate-limit bypasses on authentication, password, upload, or AI routes;
- secret exposure and unsafe default configuration.

## Data handling

This public repository contains no production database, customer data,
credentials, deployment identifiers, or upload volume. Demo credentials are
local-only and must never be reused in a deployed environment.
