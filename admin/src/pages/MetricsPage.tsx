import { useQuery } from '@tanstack/react-query';
import { getLiveMetrics } from '../api/prometheus';
import StatCard from '../components/StatCard';

function fmt(value: number | null | undefined, decimals = 2, unit = ''): string {
  if (value == null) return '—';
  return value.toFixed(decimals) + (unit ? ` ${unit}` : '');
}

function errorVariant(rate: number | null): 'green' | 'amber' | 'red' {
  if (rate == null) return 'green';
  if (rate >= 5) return 'red';
  if (rate >= 1) return 'amber';
  return 'green';
}

const iconColor = {
  blue:   'text-blue-600',
  green:  'text-green-600',
  amber:  'text-amber-600',
  red:    'text-red-600',
  purple: 'text-purple-600',
};

const bgColor = {
  blue:   'bg-blue-50',
  green:  'bg-green-50',
  amber:  'bg-amber-50',
  red:    'bg-red-50',
  purple: 'bg-purple-50',
};

function reqIcon(color: keyof typeof iconColor) {
  return (
    <svg className={`w-5 h-5 ${iconColor[color]}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
    </svg>
  );
}

function clockIcon(color: keyof typeof iconColor) {
  return (
    <svg className={`w-5 h-5 ${iconColor[color]}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

function shieldIcon(color: keyof typeof iconColor) {
  return (
    <svg className={`w-5 h-5 ${iconColor[color]}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
    </svg>
  );
}

function msgIcon(color: keyof typeof iconColor) {
  return (
    <svg className={`w-5 h-5 ${iconColor[color]}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
    </svg>
  );
}

export default function MetricsPage() {
  const { data, isPending, isError, dataUpdatedAt } = useQuery({
    queryKey: ['live-metrics'],
    queryFn: getLiveMetrics,
    refetchInterval: 10_000,
  });

  const updatedAt = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString() : null;
  const errColor = errorVariant(data?.errorRate ?? null);

  const latencyMs =
    data?.p95Latency != null ? data.p95Latency * 1000 : null;

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Live Metrics</h1>
          <p className="text-sm text-gray-500 mt-1">Real-time data from Prometheus · last 1 minute window</p>
        </div>
        {updatedAt && (
          <p className="text-xs text-gray-400 mt-1">Updated at {updatedAt}</p>
        )}
      </div>

      {isError && (
        <div className="bg-amber-50 border border-amber-200 text-amber-700 text-sm px-4 py-3 rounded-lg mb-6">
          Could not reach Prometheus. Make sure the full Docker stack is running.
        </div>
      )}

      {isPending ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 p-5 h-24 animate-pulse">
              <div className="flex gap-4">
                <div className="w-11 h-11 bg-gray-100 rounded-lg" />
                <div className="flex-1 space-y-2 pt-1">
                  <div className="h-3 bg-gray-100 rounded w-1/2" />
                  <div className="h-5 bg-gray-100 rounded w-1/3" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="HTTP Requests / sec"
            value={fmt(data?.requestRate, 2, 'req/s')}
            iconBg={bgColor.blue}
            icon={reqIcon('blue')}
            description="Rate over last 1 min"
          />
          <StatCard
            title="p95 Latency"
            value={fmt(latencyMs, 1, 'ms')}
            iconBg={bgColor.purple}
            icon={clockIcon('purple')}
            description="95th percentile (5 min)"
          />
          <StatCard
            title="Error Rate (5xx)"
            value={fmt(data?.errorRate, 2, '%')}
            iconBg={bgColor[errColor]}
            icon={shieldIcon(errColor)}
            description={
              errColor === 'green' ? 'All good' :
              errColor === 'amber' ? 'Above 1% — investigate' :
              'Above 5% — critical'
            }
          />
          <StatCard
            title="Messages / sec"
            value={fmt(data?.messageRate, 2, 'msg/s')}
            iconBg={bgColor.green}
            icon={msgIcon('green')}
            description="Rate over last 1 min"
          />
        </div>
      )}

      <p className="text-xs text-gray-400 mt-6">
        Auto-refreshes every 10 seconds.{' '}
        <a
          href="http://localhost:3001"
          target="_blank"
          rel="noreferrer"
          className="underline hover:text-gray-600"
        >
          Open Grafana for full dashboards →
        </a>
      </p>
    </div>
  );
}
