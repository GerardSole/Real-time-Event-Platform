import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getUsers } from '../api/admin';
import Pagination from '../components/Pagination';
import Badge from '../components/Badge';
import type { BadgeProps } from '../components/Badge';

const LIMIT = 20;

const roleBadge: Record<string, NonNullable<BadgeProps['variant']>> = {
  admin:     'red',
  moderator: 'amber',
  user:      'blue',
};

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function UsersPage() {
  const [offset, setOffset] = useState(0);
  const [role, setRole] = useState('');

  const { data, isPending, isError } = useQuery({
    queryKey: ['users', offset, role],
    queryFn: () => getUsers({ limit: LIMIT, offset, role: role || undefined }),
  });

  const handleRoleChange = (r: string) => {
    setRole(r);
    setOffset(0);
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Users</h1>
        <p className="text-sm text-gray-500 mt-1">
          {data ? `${data.total.toLocaleString()} total` : 'All registered users'}
        </p>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-3 mb-4">
        <label className="text-sm font-medium text-gray-700">Role</label>
        <select
          value={role}
          onChange={(e) => handleRoleChange(e.target.value)}
          className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All roles</option>
          <option value="user">User</option>
          <option value="moderator">Moderator</option>
          <option value="admin">Admin</option>
        </select>
      </div>

      {isError && (
        <div className="bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-lg mb-4">
          Failed to load users.
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">User</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Email</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Role</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {isPending
              ? Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 4 }).map((__, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-gray-100 rounded animate-pulse w-3/4" />
                      </td>
                    ))}
                  </tr>
                ))
              : data?.users.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                          <span className="text-xs font-semibold text-blue-600">
                            {u.username.charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <span className="text-sm font-medium text-gray-900">{u.username}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">{u.email}</td>
                    <td className="px-4 py-3">
                      <Badge label={u.role} variant={roleBadge[u.role] ?? 'gray'} />
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">{fmt(u.createdAt)}</td>
                  </tr>
                ))}
            {!isPending && data?.users.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-sm text-gray-400">
                  No users found.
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
