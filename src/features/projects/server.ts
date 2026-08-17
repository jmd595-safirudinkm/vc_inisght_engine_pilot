import "@/lib/server-only";

import { ProjectService } from "@/lib/application/services/project-service";
import { getDatabasePool } from "@/lib/db/client";
import { PostgresProjectRepository } from "@/lib/db/repositories/project-repository";
import { PostgresAuditRecorder } from "@/lib/observability/audit";

let service: ProjectService | undefined;

export function getProjectService(): ProjectService {
  if (!service) {
    const pool = getDatabasePool();
    const repository = new PostgresProjectRepository(pool);
    service = new ProjectService(repository, new PostgresAuditRecorder(pool));
  }
  return service;
}
