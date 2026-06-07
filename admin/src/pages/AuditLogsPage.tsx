import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getAuditLogs } from '../api/admin';
import Pagination from '../components/Pagination';
import Badge from '../components/Badge';
import type { BadgeProps } from '../components/Badge';

const LIMIT = 20;

const EVENT_TYPES = [
  'channel.created',
  'channel.deleted',
  'user.joined_channel',
  'user.left_channel',
  'message.created',
  'message.edited',
  'message.deleted',
] as const;

const eventLabel: Record<string, string> = {
  'channel.created':    'Channel Created',
  'channel.deleted':    'Channel Deleted',
  'user.joined_channel':'User Joined',
  'user.left_channel':  'User Left',
  'message.created':    'Message Sent',
  'message.edited':     'Message Edited',
  'message.deleted':    'Message Deleted',
};

const eventVariant: Record<string, NonNullable<BadgeProps['variant']>> = {
  'channel.created':    'blue',
  'channel.deleted':    'red',
  'user.joined_channel':'green',
  'user.left_channel':  'gray',
  'message.created':    'teal',
  'message.edited':     'amber',
  'message.deleted':    'red',
};

function fmt(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function shortId(id: string | null) {
  if (!id) return '—';
  return id.slice(0, 8) + '…';
}

export default function AuditLogsPage() {
  const [offset, setOffset]       = useState(0);
  const [eventType, setEventType] = useState('');
  const [from, setFrom]           = useState('');
  const [to, setTo]               = useState('');

  const params = {
    limit: LIMIT,
    offset,
    eventType: eventType || undefined,
    from: from ? `${from}T00:00:00Z` : undefined,
    to:   to   ? `${to}T23:59:59Z`  : undefined,
  };

  const { data, isPending, isError } = useQuery({
    queryKey: ['audit-logs', offset, eventType, from, to],
    queryFn: () => getAuditLogs(params),
  });

  const clearFilters = () => {
    setEventType('');
    setFrom('');
    setTo('');
    setOffset(0);
  };

  const applyFilter = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setOffset(0);
  };

  const hasFilters = eventType || from || to;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Audit Logs</h1>
        <p className="text-sm text-gray-500 mt-1">
          {data ? `${data.total.toLocaleString()} entries` : 'All platform events'}
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <select
          value={eventType}
          onChange={(e) => applyFilter(setEventType)(e.target.value)}
          className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All events</option>
          {EVENT_TYPES.map((t) => (
            <option key={t} value={t}>{eventLabel[t]}</option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600">From</label>
          <input
            type="date"
            value={from}
            onChange={(e) => applyFilter(setFrom)(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600">To</label>
          <input
            type="date"
            value={to}
            onChange={(e) => applyFilter(setTo)(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {hasFilters && (
          <button
            onClick={clearFilters}
            className="text-sm text-gray-500 hover:text-gray-700 underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {isError && (
        <div className="bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg mb-4">
          Failed to load audit logs.
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Event</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Actor</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Channel</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Message</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {isPending
              ? Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 5 }).map((__, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-gray-100 rounded animate-pulse w-3/4" />
                      </td>
                    ))}
                  </tr>
                ))
              : data?.logs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <Badge
                        label={eventLabel[log.eventType] ?? log.eventType}
                        variant={eventVariant[log.eventType] ?? 'gray'}
                      />
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">{log.actorUsername}</td>
                    <td className="px-4 py-3 text-sm text-gray-500 font-mono">{shortId(log.channelId)}</td>
                    <td className="px-4 py-3 text-sm text-gray-500 font-mono">{shortId(log.messageId)}</td>
                    <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">{fmt(log.createdAt)}</td>
                  </tr>
                ))}
            {!isPending && data?.logs.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-400">
                  No audit log entries found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data && (
        <Pagination total={data.total} limit={LIMIT} offset={offset} onPageChange={setOffset} />
      )}
    </div>
  );
}
