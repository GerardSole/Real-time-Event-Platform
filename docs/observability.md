# Observability

## Architecture

```
┌─────────────┐        scrape /metrics        ┌──────────────┐
│   RTEP API  │ ──────────────────────────── ▶│  Prometheus  │
│  :3000      │        every 10 s             │   :9090      │
└─────────────┘                               └──────┬───────┘
                                                     │ datasource
                                                     ▼
                                              ┌──────────────┐
                                              │   Grafana    │
                                              │   :3001      │
                                              └──────────────┘
```

## URLs

| Service    | URL                          | Credentials        |
|------------|------------------------------|--------------------|
| API        | http://localhost:3000        | JWT bearer         |
| Prometheus | http://localhost:9090        | none               |
| Grafana    | http://localhost:3001        | admin / admin      |
| Admin UI   | http://localhost:5173        | admin role JWT     |

## Metrics reference

All custom metrics are prefixed with `rtep_`.

### HTTP

| Metric | Type | Labels | Description |
|---|---|---|---|
| `rtep_http_requests_total` | Counter | `method`, `route`, `status_code` | Total HTTP requests |
| `rtep_http_request_duration_seconds` | Histogram | `method`, `route`, `status_code` | Request latency |

Route label uses the template path (e.g. `/api/v1/channels/:id`), not the filled-in URL.

### WebSocket

| Metric | Type | Description |
|---|---|---|
| `rtep_ws_connections_active` | Gauge | Open Socket.IO connections on this instance |
| `rtep_users_online_total` | Gauge | Unique authenticated users currently online (Redis SADD/SREM) |

### Messaging

| Metric | Type | Description |
|---|---|---|
| `rtep_messages_sent_total` | Counter | Messages successfully created |

### Node.js defaults

`collectDefaultMetrics` exposes `process_*`, `nodejs_*` and GC metrics automatically.

---

## PromQL examples

**Request rate (last 1m):**
```promql
sum(rate(rtep_http_requests_total[1m])) by (method, route)
```

**p95 latency by route:**
```promql
histogram_quantile(0.95,
  sum(rate(rtep_http_request_duration_seconds_bucket[5m])) by (le, route)
)
```

**5xx error rate %:**
```promql
100 * sum(rate(rtep_http_requests_total{status_code=~"5.."}[1m]))
      / sum(rate(rtep_http_requests_total[1m]))
```

**Messages per second:**
```promql
rate(rtep_messages_sent_total[1m])
```

**Current online users:**
```promql
rtep_users_online_total
```

**Active WebSocket connections:**
```promql
rtep_ws_connections_active
```

---

## Grafana dashboard

The dashboard `RTEP Overview` is auto-provisioned at startup from  
`docker/grafana/dashboards/rtep.json`.

| Panel | Query | Unit |
|---|---|---|
| HTTP Requests / sec | `rate(rtep_http_requests_total[1m])` grouped by method+route | req/s |
| HTTP Latency (p50/p95/p99) | `histogram_quantile` over duration bucket | s |
| Error Rate (5xx) | 5xx / total × 100 | % |
| Messages / sec | `rate(rtep_messages_sent_total[1m])` | msg/s |
| Online Users | `rtep_users_online_total` | count |
| Active WS Connections | `rtep_ws_connections_active` | count |

Dashboard refreshes every **10 s** and shows the last **30 minutes** by default.

---

## Running

```bash
docker compose up --build
```

To reload Prometheus config without restart:
```bash
curl -X POST http://localhost:9090/-/reload
```

---

## Adding a new metric

1. Add the metric to `src/config/metrics.ts`:
```typescript
export const myNewCounter = new Counter({
  name: 'rtep_my_new_total',
  help: 'Description of what this counts',
  registers: [registry],
});
```

2. Increment it where relevant in your service/gateway code.

3. Add a panel to `docker/grafana/dashboards/rtep.json` (increment the max panel `id`).

4. Restart Grafana or wait for the `updateIntervalSeconds: 30` poll.

---

## Retention

- Prometheus: **15 days** (`--storage.tsdb.retention.time=15d`)
- Grafana state: persisted in `grafana_data` Docker volume

For longer retention, configure [remote write](https://prometheus.io/docs/operating/integrations/#remote-endpoints-and-storage) to Thanos, VictoriaMetrics, or Grafana Cloud.
