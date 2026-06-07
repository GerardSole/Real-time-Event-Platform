import { isDemoMode, mockLiveMetrics } from '../demo/data';

const BASE = '/prometheus/api/v1';

async function instant(expr: string): Promise<number | null> {
  try {
    const res = await fetch(`${BASE}/query?query=${encodeURIComponent(expr)}`);
    if (!res.ok) return null;
    const json = await res.json();
    const raw = json.data?.result?.[0]?.value?.[1];
    if (raw == null) return null;
    const n = parseFloat(raw);
    return isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export interface LiveMetrics {
  requestRate: number | null;   // req/s
  p95Latency: number | null;    // seconds
  errorRate: number | null;     // 0-100 %
  messageRate: number | null;   // msg/s
}

export async function getLiveMetrics(): Promise<LiveMetrics> {
  if (isDemoMode()) return mockLiveMetrics();
  const [requestRate, p95Latency, errorRate, messageRate] = await Promise.all([
    instant('sum(rate(rtep_http_requests_total[1m]))'),
    instant(
      'histogram_quantile(0.95, sum(rate(rtep_http_request_duration_seconds_bucket[5m])) by (le))',
    ),
    instant(
      '100 * sum(rate(rtep_http_requests_total{status_code=~"5.."}[1m])) / sum(rate(rtep_http_requests_total[1m]))',
    ),
    instant('rate(rtep_messages_sent_total[1m])'),
  ]);

  return { requestRate, p95Latency, errorRate, messageRate };
}
