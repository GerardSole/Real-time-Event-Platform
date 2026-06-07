import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildApp } from '../../../app';

vi.mock('../../../config/redis', () => ({
  redis: {
    scard: vi.fn().mockResolvedValue(0),
    sadd: vi.fn().mockResolvedValue(0),
    srem: vi.fn().mockResolvedValue(0),
    ping: vi.fn().mockResolvedValue('PONG'),
    disconnect: vi.fn(),
  },
  redisSub: { on: vi.fn(), subscribe: vi.fn() },
}));

vi.mock('../../../config/database', () => ({ db: {} }));

describe('GET /metrics', () => {
  let app: ReturnType<typeof buildApp>;

  beforeEach(async () => {
    app = buildApp();
    await app.ready();
  });

  it('returns 200 with prometheus text format', async () => {
    const res = await app.inject({ method: 'GET', url: '/metrics' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/plain/);
  });

  it('includes custom rtep metrics', async () => {
    const res = await app.inject({ method: 'GET', url: '/metrics' });
    expect(res.body).toContain('rtep_http_requests_total');
    expect(res.body).toContain('rtep_http_request_duration_seconds');
    expect(res.body).toContain('rtep_ws_connections_active');
    expect(res.body).toContain('rtep_users_online_total');
    expect(res.body).toContain('rtep_messages_sent_total');
  });

  it('includes nodejs default metrics', async () => {
    const res = await app.inject({ method: 'GET', url: '/metrics' });
    expect(res.body).toContain('process_cpu_seconds_total');
    expect(res.body).toContain('nodejs_heap_size_used_bytes');
  });

  it('records http request counters after a request', async () => {
    await app.inject({ method: 'GET', url: '/api/v1/health' });
    const res = await app.inject({ method: 'GET', url: '/metrics' });
    expect(res.body).toContain('method="GET"');
    expect(res.body).toContain('status_code="200"');
  });
});
