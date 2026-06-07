import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getChannels } from '../api/admin';
import Pagination from '../components/Pagination';
import Badge from '../components/Badge';

const LIMIT = 20;

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function ChannelsPage() {
  const [offset, setOffset] = useState(0);

  const { data, isPending, isError } = useQuery({
    queryKey: ['channels', offset],
    queryFn: () => getChannels({ limit: LIMIT, offset }),
  });

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Channels</h1>
        <p className="text-sm text-gray-500 mt-1">
          {data ? `${data.total.toLocaleString()} total` : 'All channels, public and private'}
        </p>
      </div>

      {isError && (
        <div className="bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg mb-4">
          Failed to load channels.
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Description</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Visibility</th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Members</th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Messages</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {isPending
              ? Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 6 }).map((__, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-gray-100 rounded animate-pulse w-3/4" />
                      </td>
                    ))}
                  </tr>
                ))
              : data?.channels.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <span className="text-sm font-medium text-gray-900"># {c.name}</span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500 max-w-xs truncate">
                      {c.description ?? <span className="italic text-gray-300">No description</span>}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        label={c.isPublic ? 'Public' : 'Private'}
                        variant={c.isPublic ? 'green' : 'gray'}
                      />
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700 text-right">{c.memberCount.toLocaleString()}</td>
                    <td className="px-4 py-3 text-sm text-gray-700 text-right">{c.messageCount.toLocaleString()}</td>
                    <td className="px-4 py-3 text-sm text-gray-500">{fmt(c.createdAt)}</td>
                  </tr>
                ))}
            {!isPending && data?.channels.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-gray-400">
                  No channels found.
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
