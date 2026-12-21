# Architecture

## Purpose

Razex Task Manager separates internal delivery work from the client-facing
acceptance workflow. Internal users plan projects, assign work, monitor
deadlines, and review delivery metrics. Clients see only their projects and can
comment on or accept completed work without receiving internal permissions.

## Main modules

- `client` — React/Vite interface with Redux Toolkit Query and WebSocket-driven
  cache invalidation.
- `server` — Express REST API, HTTP-only JWT authentication, access control,
  validation, uploads, audit logging, and WebSocket delivery.
- `MongoDB` — users, projects, tasks, conversations, messages, notifications,
  audit events, and assignment-quality records.
- `OpenAI API` — optional contextual assistant, assignee recommendations, and
  risk analysis. Deterministic local fallbacks remain available without a key.
- `uploads` — server-owned persistent volume for allowlisted attachments.

## Role model

| Role | Scope |
| --- | --- |
| `admin` | All users, projects, tasks, portfolio data, and deleted items. |
| `manager` | Managed projects, project teams, workflow changes, reporting, and recommendations. |
| `employee` | Assigned and self-created work, progress, comments, subtasks, and permitted conversations. |
| `client` | Client portal, accessible project tasks, comments, contacts, and acceptance decisions. |

The professional specialization used by assignment recommendations is stored
separately from the system role.

## Request and realtime flow

```text
Browser
  ├─ REST request with HTTP-only JWT cookie
  │    └─ authentication → temporary-password guard → role/project check
  │         → validation → controller → MongoDB
  └─ authenticated WebSocket /ws
       └─ small invalidation event → RTK Query refetches authorized data
```

WebSocket events never contain full task or message records. They only signal
that authorized data changed; the client retrieves the current representation
through the regular protected API.

## Client acceptance flow

```mermaid
sequenceDiagram
    participant E as Employee
    participant API as API
    participant C as Client
    participant M as Manager

    E->>API: Complete task
    E->>API: Request client review
    API->>C: Notification + realtime event
    C->>API: Approve or request changes
    API->>M: Decision notification
    API->>E: Decision notification
    API->>API: Append audit event
```

## Core data relationships

```mermaid
erDiagram
    USER ||--o{ PROJECT : owns_or_manages
    USER }o--o{ PROJECT : participates
    PROJECT ||--o{ TASK : contains
    USER }o--o{ TASK : assigned
    PROJECT ||--o{ AUDIT_LOG : records
    TASK ||--o{ NOTICE : triggers
    USER }o--o{ CONVERSATION : participates
    CONVERSATION ||--o{ MESSAGE : contains
    USER ||--o{ MESSAGE : sends

    USER {
      string email
      string systemRole
      string role
      boolean isActive
      number capacity
    }

    PROJECT {
      string code
      string status
      number budget
      array milestones
    }

    TASK {
      string title
      string stage
      string priority
      object clientReview
      number estimatedHours
    }

    CONVERSATION {
      string title
      array participants
      date lastMessageAt
    }
```

## Access-control principles

- Project visibility is derived from ownership, management, membership, or a
  client relationship.
- Task visibility is constrained by project access and assignment rules.
- Only administrators and responsible managers may change project structure.
- Assigned employees may update permitted task workflow fields.
- Clients may read accessible work, comment, and make acceptance decisions,
  but cannot change internal workflow state.
- Conversation contacts and participants are filtered through the same project
  relationships to avoid cross-project disclosure.

## Workspaces and meetings

Project workspaces combine task dependencies, baseline plans, change requests
and versioned documents. The automation worker runs alongside the API.
Team analytics aggregate completion and workload metrics for the selected period.

Meeting participants can join LiveKit rooms. Recording requires participant
consent and a configured Egress service. The meeting worker processes recordings
through an optional transcription service and drafts a protocol with references
to transcript fragments. Suggested tasks require review before creation.

## AI and heuristic behavior

AI features are optional. Assignment and risk analysis can fall back to
local rules based on workload,
specialization, keywords, overdue tasks, high priority, client change requests,
and milestone status. Generative features such as meeting summaries require
a configured provider. Raw project data is not returned through WebSocket
events.

## Attachments

Uploads use generated UUID filenames and a MIME allowlist. The API enforces file
count and size limits, rejects forged attachment URLs, prevents traversal
outside the upload root, and removes task-owned local files when the task is
hard-deleted.
