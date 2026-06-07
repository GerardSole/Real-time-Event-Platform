import { AuditLogRepository } from './audit.repository';
import { AuditLogQuery, CreateAuditLogInput, PagedAuditLogs } from './audit.types';

export class AuditLogService {
  constructor(private readonly repo: AuditLogRepository) {}

  async log(input: CreateAuditLogInput): Promise<void> {
    try {
      await this.repo.create(input);
    } catch {
      // Audit log failures are non-fatal — never block the calling operation
    }
  }

  async query(query: AuditLogQuery): Promise<PagedAuditLogs> {
    return this.repo.findAll(query);
  }
}
