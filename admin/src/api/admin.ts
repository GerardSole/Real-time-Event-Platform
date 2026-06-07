import { api } from './client';
import type { AdminStats, UsersResponse, ChannelsResponse, AuditLogsResponse } from '../types';

export async function getStats(): Promise<AdminStats> {
  const { data } = await api.get<AdminStats>('/admin/stats');
  return data;
}

export async function getUsers(params: {
  limit: number;
  offset: number;
  role?: string;
}): Promise<UsersResponse> {
  const { data } = await api.get<UsersResponse>('/admin/users', {
    params: params.role ? params : { limit: params.limit, offset: params.offset },
  });
  return data;
}

export async function getChannels(params: {
  limit: number;
  offset: number;
}): Promise<ChannelsResponse> {
  const { data } = await api.get<ChannelsResponse>('/admin/channels', { params });
  return data;
}

export async function getAuditLogs(params: {
  limit: number;
  offset: number;
  eventType?: string;
  from?: string;
  to?: string;
}): Promise<AuditLogsResponse> {
  const cleaned = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined),
  );
  const { data } = await api.get<AuditLogsResponse>('/admin/audit-logs', { params: cleaned });
  return data;
}
