import { auditRepository, type CreateAuditLogInput } from '../repositories/audit.repository.js';

export const auditService = {
  async log(input: CreateAuditLogInput) {
    return auditRepository.create(input);
  },

  async list(params: {
    branchId: string;
    action?: string;
    entityType?: string;
    userId?: string;
    page: number;
    pageSize: number;
  }) {
    return auditRepository.list(params);
  },
};
