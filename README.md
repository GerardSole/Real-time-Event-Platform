# RTEP — Real-Time Event Platform

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-20-339933?logo=node.js&logoColor=white" />
  <img src="https://img.shields.io/badge/TypeScript-5.4-3178C6?logo=typescript&logoColor=white" />
  <img src="https://img.shields.io/badge/Fastify-4-000000?logo=fastify&logoColor=white" />
  <img src="https://img.shields.io/badge/Socket.IO-4-010101?logo=socket.io&logoColor=white" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white" />
  <img src="https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white" />
  <img src="https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white" />
</p>

<p align="center">
  A production-grade, horizontally scalable real-time communication platform inspired by Discord and Slack.<br/>
  Built with a clean layered architecture, full observability, and a React admin dashboard.
</p>

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [API Overview](#api-overview)
- [WebSocket Events](#websocket-events)
- [Role-Based Access Control](#role-based-access-control)
- [Installation](#installation)
- [Docker Setup](#docker-setup)
- [Development Workflow](#development-workflow)
- [Observability](#observability)
- [Screenshots](#screenshots)
- [Future Improvements](#future-improvements)

---

## Overview

RTEP is a backend-focused real-time messaging platform that demonstrates production-ready patterns:

- **Real-time messaging** via Socket.IO with room-based channel isolation
- **Redis Pub/Sub** as an event bus enabling horizontal scaling across multiple API instances
- **Redis Presence** tracking online users across instances with `SADD`/`SREM`
- **Immutable audit log** capturing every platform action (channel/message events)
- **JWT authentication** with refresh token rotation and short-lived access tokens (15 min)
- **RBAC** with three tiers: `user`, `moderator`, `admin`
- **Full observability** stack: structured Pino logs, Prometheus metrics, Grafana dashboards
- **Admin SPA** built with React, TanStack Query, and Tailwind CSS

---

## Features

### Channels
| Feature | Description |
|---|---|
| Create channel | Public or private, with optional description |
| List channels | Paginated, accessible channels |
| Join channel | Requires `join:channel` permission |
| Leave channel | Member self-removal |
| Delete channel | Owner, or platform MODERATOR/ADMIN |

### Messaging
| Feature | Description |
|---|---|
| Send message | Rate-limited (20 req/min), fan-out via Socket.IO rooms |
| Edit message | Author only |
| Delete message | Author, channel admin/owner, or platform MODERATOR/ADMIN |
| Message history | Paginated, cursor-free offset pagination |

### Presence & Notifications
- Online users tracked in Redis (`SADD`/`SREM` on connect/disconnect)
- Real-time message delivery to channel room subscribers
- Typing indicator–ready architecture (event bus extensible)

### Security
- Bcrypt password hashing (12 rounds)
- JWT access tokens (15 min TTL) + refresh tokens (7 days, stored hashed)
- Refresh token rotation on every use
- Rate limiting: 100 req/min general, 20 req/min messaging
- Helmet security headers

### Admin Dashboard
- Platform stats: total users, online users, channels, messages, active WS connections
- User management with role filtering
- Channel overview with member/message counts
- Audit log browser with event type and date filters
- Live metrics page (Prometheus data)

### Observability
- Structured JSON logs with UUID request IDs (Pino via Fastify)
- Prometheus metrics at `GET /metrics`
- Grafana dashboard auto-provisioned on startup

---

## Architecture

```mermaid
graph TB
    Client["Client\n(Browser / Mobile)"]
    AdminUI["Admin SPA\n:5173 · React + Vite"]

    subgraph Platform
        direction TB
        API["REST API\n:3000 · Fastify"]
        WS["WebSocket Gateway\nSocket.IO"]
        Bus["Redis Event Bus\nPub/Sub"]
        Presence["Redis Presence\nSADD / SREM"]
    end

    subgraph Storage
        PG["PostgreSQL 16\nusers · channels · messages\naudit_logs · refresh_tokens"]
        Redis["Redis 7\nevent bus · presence · rate-limit"]
    end

    subgraph Observability
        Prometheus["Prometheus\n:9090"]
        Grafana["Grafana\n:3001"]
    end

    Client -->|"HTTP (JWT)"| API
    Client -->|"WS + JWT handshake"| WS
    AdminUI -->|"HTTP (JWT)"| API

    API --> PG
    API --> Redis
    WS --> Bus
    WS --> Presence
    Bus --> Redis
    Presence --> Redis

    API -->|"/metrics"| Prometheus
    Prometheus --> Grafana
```

### Request Flow — Send Message

```mermaid
sequenceDiagram
    participant C as Client
    participant API as REST API
    participant DB as PostgreSQL
    participant Bus as Redis Pub/Sub
    participant WS as Socket.IO
    participant Others as Other Clients

    C->>API: POST /channels/:id/messages
    API->>DB: INSERT message
    DB-->>API: message row
    API->>Bus: publish("message.created", payload)
    API-->>C: 201 Created
    Bus-->>WS: event received
    WS->>Others: emit("message.created") to room
```

### Multi-Instance Scaling

```mermaid
graph LR
    LB["Load Balancer"]
    A1["API Instance 1"]
    A2["API Instance 2"]
    A3["API Instance N"]
    Redis[("Redis\nPub/Sub + Presence")]
    PG[("PostgreSQL")]

    LB --> A1
    LB --> A2
    LB --> A3
    A1 <--> Redis
    A2 <--> Redis
    A3 <--> Redis
    A1 --> PG
    A2 --> PG
    A3 --> PG
```

Any message published by Instance 1 is received by the Socket.IO gateways on Instances 2 and 3 via Redis Pub/Sub, and broadcast to the relevant room subscribers regardless of which instance they connected to.

---

## Tech Stack

### Backend
| Layer | Technology |
|---|---|
| Runtime | Node.js 20 |
| Language | TypeScript 5.4 |
| Framework | Fastify 4 |
| Real-time | Socket.IO 4 |
| Database | PostgreSQL 16 (`pg` driver, raw SQL) |
| Cache / Pub-Sub / Presence | Redis 7 (ioredis) |
| Auth | JWT (jsonwebtoken) + bcryptjs |
| Validation | Zod (env) + Fastify JSON Schema |
| Logging | Pino (via Fastify built-in) |
| Metrics | prom-client (Prometheus) |
| API Docs | @fastify/swagger + Swagger UI |
| Testing | Vitest |

### Admin Frontend
| Layer | Technology |
|---|---|
| Framework | React 18 |
| Language | TypeScript |
| Build | Vite 5 |
| Styling | Tailwind CSS |
| Data fetching | TanStack Query v5 |
| Routing | React Router v6 |
| HTTP client | Axios |

### Infrastructure
| Component | Technology |
|---|---|
| Container runtime | Docker + Docker Compose |
| Web server (admin) | Nginx 1.27 |
| Metrics scraper | Prometheus 2.51 |
| Dashboards | Grafana 10.4 |

---

## API Overview

Base URL: `http://localhost:3000/api/v1`  
Interactive docs: `http://localhost:3000/docs`

### Auth

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/register` | — | Register new user, returns token pair |
| `POST` | `/auth/login` | — | Login, returns token pair |
| `POST` | `/auth/refresh` | — | Rotate refresh token |
| `POST` | `/auth/logout` | — | Invalidate refresh token |
| `GET` | `/auth/me` | Bearer | Get current user |

### Channels

| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `GET` | `/channels` | Bearer | List accessible channels (paginated) |
| `POST` | `/channels` | Bearer | Create a channel |
| `GET` | `/channels/:id` | Bearer | Get channel details |
| `POST` | `/channels/:id/join` | `join:channel` | Join a public channel |
| `DELETE` | `/channels/:id/members/me` | Bearer | Leave a channel |
| `DELETE` | `/channels/:id` | Bearer | Delete channel (owner or MODERATOR+) |

### Messages

| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `GET` | `/channels/:channelId/messages` | Bearer | List messages (paginated) |
| `POST` | `/channels/:channelId/messages` | `send:message` | Send a message |
| `PATCH` | `/messages/:id` | Bearer | Edit message (author only) |
| `DELETE` | `/messages/:id` | Bearer | Delete message (author / moderator / admin) |

### Admin (ADMIN role only)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/admin/stats` | Platform statistics |
| `GET` | `/admin/users` | List all users (filterable by role) |
| `GET` | `/admin/channels` | List all channels with member/message counts |
| `GET` | `/admin/audit-logs` | Query audit log (filterable by event type and date) |

### System

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Health check (uptime, DB, Redis) |
| `GET` | `/metrics` | Prometheus metrics |

---

## WebSocket Events

Connect to `ws://localhost:3000/socket.io` with:
```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000', {
  auth: { token: '<accessToken>' },
});
```

### Client → Server

| Event | Payload | Description |
|---|---|---|
| `channel.join` | `channelId: string` | Subscribe to a channel room |
| `channel.leave` | `channelId: string` | Unsubscribe from a channel room |

### Server → Client

| Event | Payload | Description |
|---|---|---|
| `message.created` | `{ id, channelId, content, editedAt, createdAt, author }` | New message in a subscribed channel |
| `message.updated` | `{ id, channelId, content, editedAt }` | Message was edited |
| `message.deleted` | `{ id, channelId }` | Message was deleted |

---

## Role-Based Access Control

| Permission | USER | MODERATOR | ADMIN |
|---|:---:|:---:|:---:|
| `send:message` | ✅ | ✅ | ✅ |
| `join:channel` | ✅ | ✅ | ✅ |
| `delete:message` | — | ✅ | ✅ |
| `moderate:channel` | — | ✅ | ✅ |
| `view:audit` | — | — | ✅ |
| `view:admin` | — | — | ✅ |

> Channel-level roles (owner, admin, member) are checked independently of platform roles for channel-scoped operations.

---

## Installation

### Prerequisites

- Node.js 20+
- PostgreSQL 16
- Redis 7
- npm 10+

### Clone & install

```bash
git clone https://github.com/your-username/rtep.git
cd rtep
npm install
```

### Environment variables

Copy the example and fill in your values:

```bash
cp .env.example .env
```

```env
NODE_ENV=development
PORT=3000
HOST=0.0.0.0

DATABASE_URL=postgresql://rtep:rtep@localhost:5432/rtep
REDIS_URL=redis://localhost:6379

JWT_SECRET=your-secret-min-16-chars
JWT_EXPIRES_IN=7d

# Rate limiting (optional, these are the defaults)
RATE_LIMIT_API=100
RATE_LIMIT_API_WINDOW_MS=60000
RATE_LIMIT_MESSAGING=20
RATE_LIMIT_MESSAGING_WINDOW_MS=60000
```

### Database setup

```bash
# Create database
psql -U postgres -c "CREATE USER rtep WITH PASSWORD 'rtep';"
psql -U postgres -c "CREATE DATABASE rtep OWNER rtep;"

# Apply schema (init.sql runs on first Docker start; for local dev apply manually)
psql -U rtep -d rtep -f docker/postgres/init.sql
```

### Run in development

```bash
npm run dev
```

The API starts at `http://localhost:3000`.  
Swagger UI: `http://localhost:3000/docs`

---

## Docker Setup

The full platform — API, Admin UI, PostgreSQL, Redis, Prometheus, and Grafana — runs with a single command.

```bash
docker compose up --build
```

| Service | URL | Credentials |
|---|---|---|
| REST API | http://localhost:3000 | — |
| Swagger UI | http://localhost:3000/docs | — |
| Admin SPA | http://localhost:5173 | admin role JWT |
| Prometheus | http://localhost:9090 | — |
| Grafana | http://localhost:3001 | admin / admin |

### Create your first admin user

```bash
# 1. Register
curl -X POST http://localhost:3000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","username":"admin","password":"Admin1234!"}'

# 2. Promote to admin
docker exec -it rtep-postgres-1 psql -U rtep -d rtep \
  -c "UPDATE users SET role = 'admin' WHERE email = 'admin@example.com';"
```

Then sign in at http://localhost:5173 with the same credentials.

### Environment overrides

```bash
# Custom ports
PORT=8080 ADMIN_PORT=8081 GRAFANA_PORT=3002 PROMETHEUS_PORT=9091 \
  docker compose up -d

# Custom Grafana credentials
GRAFANA_USER=ops GRAFANA_PASSWORD=securepass docker compose up -d
```

### Useful commands

```bash
# Stop and remove containers (keeps volumes)
docker compose down

# Full reset including volumes (wipes all data)
docker compose down -v

# Reload Prometheus config without restart
curl -X POST http://localhost:9090/-/reload

# View API logs
docker logs -f rtep-api-1
```

---

## Development Workflow

### Scripts

```bash
npm run dev          # Start API with hot-reload (tsx watch)
npm run build        # Compile TypeScript → dist/
npm run typecheck    # Type-check without emitting
npm run test         # Run test suite (Vitest)
npm run test:watch   # Watch mode
npm run lint         # ESLint
npm run lint:fix     # ESLint + auto-fix
npm run format       # Prettier
```

### Project structure

```
rtep/
├── src/
│   ├── app.ts                    # Fastify instance factory
│   ├── server.ts                 # Entry point, HTTP + Socket.IO boot
│   ├── config/
│   │   ├── database.ts           # pg Pool singleton
│   │   ├── redis.ts              # ioredis singleton (client + subscriber)
│   │   ├── metrics.ts            # prom-client registry + metric definitions
│   │   ├── env.ts                # Zod-validated environment
│   │   └── migrate.ts            # SQL migration runner
│   ├── gateway/
│   │   ├── socket.gateway.ts     # Socket.IO setup, auth middleware, presence
│   │   ├── event.bus.ts          # Redis Pub/Sub event bus
│   │   ├── connection.store.ts   # In-process WS connection counter
│   │   └── socket.types.ts       # Typed event maps
│   ├── modules/
│   │   ├── auth/                 # Register, login, refresh, RBAC
│   │   ├── channels/             # Channel CRUD + membership
│   │   ├── messages/             # Send, edit, delete + real-time fan-out
│   │   ├── audit/                # Immutable audit log
│   │   ├── admin/                # Admin-only stats, user list, channel list
│   │   ├── metrics/              # GET /metrics (Prometheus)
│   │   └── health/               # GET /health
│   └── shared/
│       ├── middleware/           # authenticate, requirePermission, rateLimit
│       ├── rbac/                 # Role + permission definitions
│       ├── errors/               # AppError base class
│       └── types/                # Fastify augmentations
├── migrations/                   # Versioned .sql migration files
├── docker/
│   ├── postgres/init.sql         # Baseline schema
│   ├── prometheus/prometheus.yml # Scrape config
│   └── grafana/                  # Datasource + dashboard provisioning
├── admin/                        # React admin SPA (separate Vite project)
│   └── src/
│       ├── api/                  # Axios client, admin + Prometheus queries
│       ├── components/           # Layout, StatCard, Pagination, Badge
│       ├── contexts/             # AuthContext (JWT in localStorage)
│       └── pages/                # Login, Dashboard, Users, Channels,
│                                 # AuditLogs, Metrics
└── docs/
    └── observability.md          # PromQL reference + runbook
```

### Adding a migration

```bash
# Create a new numbered migration
touch migrations/005_my_change.sql
```

The runner (`src/config/migrate.ts`) applies unapplied migrations in version order on startup, wrapped in individual transactions.

### Running tests

```bash
npm test
# 174 tests across 16 test files
```

Tests use Vitest with mocked database and Redis clients. Integration route tests exercise the full Fastify plugin stack using `app.inject()`.

---

## Observability

### Logs

Structured JSON via Pino. Every request gets a UUID request ID:

```json
{
  "level": 30,
  "time": 1717789123456,
  "reqId": "b3d2a1c0-...",
  "req": { "method": "POST", "url": "/api/v1/channels" },
  "msg": "incoming request"
}
```

In development, logs are pretty-printed via `pino-pretty`.

### Metrics

`GET /metrics` exposes Prometheus-compatible metrics:

| Metric | Type | Description |
|---|---|---|
| `rtep_http_requests_total` | Counter | HTTP requests by method, route, status |
| `rtep_http_request_duration_seconds` | Histogram | Request latency (p50/p95/p99) |
| `rtep_ws_connections_active` | Gauge | Active Socket.IO connections |
| `rtep_users_online_total` | Gauge | Unique online users (Redis presence) |
| `rtep_messages_sent_total` | Counter | Messages successfully sent |
| `process_*`, `nodejs_*` | Various | Node.js runtime defaults |

### Grafana Dashboard

The **RTEP Overview** dashboard is auto-provisioned at `http://localhost:3001` (admin/admin):

![Grafana Dashboard](docs/screenshots/grafana-dashboard.png)

---

## Screenshots

> _Screenshots will be added once the full Docker stack is running._

| Screen | Description |
|---|---|
| ![Dashboard](docs/screenshots/admin-dashboard.png) | Admin dashboard — platform stats |
| ![Users](docs/screenshots/admin-users.png) | User management with role filter |
| ![Channels](docs/screenshots/admin-channels.png) | Channel overview with metrics |
| ![Audit Logs](docs/screenshots/admin-audit-logs.png) | Audit log browser |
| ![Metrics](docs/screenshots/admin-metrics.png) | Live metrics from Prometheus |
| ![Grafana](docs/screenshots/grafana-dashboard.png) | Grafana — HTTP traffic panels |

---

## Future Improvements

### Features
- [ ] **Direct messages** — private 1-on-1 channels
- [ ] **File uploads** — S3-backed attachments with presigned URLs
- [ ] **Message reactions** — emoji reactions with real-time updates
- [ ] **Typing indicators** — `typing.start` / `typing.stop` WebSocket events
- [ ] **Push notifications** — Web Push API for offline users
- [ ] **Message threads** — nested replies
- [ ] **Search** — full-text search via PostgreSQL `tsvector`

### Infrastructure
- [ ] **Socket.IO Redis adapter** — replace custom Pub/Sub with `@socket.io/redis-adapter` for built-in cluster support
- [ ] **Grafana alerting** — PagerDuty/Slack alerts on high error rate or latency
- [ ] **Remote write** — Prometheus → Thanos or VictoriaMetrics for long-term retention
- [ ] **Kubernetes manifests** — Helm chart for production deployment
- [ ] **CI/CD pipeline** — GitHub Actions: lint → test → build → push image → deploy
- [ ] **End-to-end tests** — Playwright tests against the admin UI

### Developer Experience
- [ ] **OpenAPI client generation** — auto-generate typed SDK from the OpenAPI spec
- [ ] **Database migrations UI** — track applied migrations from the admin dashboard
- [ ] **Seed script** — populate realistic test data for demos

---

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feat/my-feature`
3. Commit your changes following [Conventional Commits](https://www.conventionalcommits.org/)
4. Open a pull request

Please make sure `npm test` and `npm run typecheck` pass before opening a PR.

---

## License

MIT © 2026
