import { Registry, Counter, Histogram, Gauge, collectDefaultMetrics } from 'prom-client';
import { connectionStore } from '../gateway/connection.store';

export const registry = new Registry();
registry.setDefaultLabels({ app: 'rtep' });

collectDefaultMetrics({ register: registry });

export const httpRequestsTotal = new Counter({
  name: 'rtep_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'] as const,
  registers: [registry],
});

export const httpRequestDuration = new Histogram({
  name: 'rtep_http_request_duration_seconds',
  help: 'HTTP request latency in seconds',
  labelNames: ['method', 'route', 'status_code'] as const,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [registry],
});

export const wsConnectionsActive = new Gauge({
  name: 'rtep_ws_connections_active',
  help: 'Number of active WebSocket connections',
  registers: [registry],
  collect() {
    this.set(connectionStore.get());
  },
});

// usersOnlineTotal is updated directly by the gateway to avoid async collect
export const usersOnlineTotal = new Gauge({
  name: 'rtep_users_online_total',
  help: 'Number of unique online users tracked via Redis presence',
  registers: [registry],
});

export const messagesSentTotal = new Counter({
  name: 'rtep_messages_sent_total',
  help: 'Total number of messages sent',
  registers: [registry],
});
