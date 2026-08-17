import "@/lib/server-only";

import type { Pool, PoolClient } from "pg";

import type { ProjectId, UserId } from "@/lib/domain/value-objects/identifiers";
import type { CorrelationId } from "@/lib/observability/correlation-id";
import type { JsonObject } from "@/types/json";

export type AuditOutcome = "SUCCESS" | "FAILURE";

export interface AuditEventInput {
  readonly projectId: ProjectId;
  readonly actorId: UserId;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly outcome: AuditOutcome;
  readonly metadata: JsonObject;
  readonly correlationId: CorrelationId;
}

export interface AuditRecorder {
  record(event: AuditEventInput): Promise<boolean>;
}

type AuditQueryExecutor = Pick<Pool | PoolClient, "query">;

export async function insertAuditEvent(
  executor: AuditQueryExecutor,
  event: AuditEventInput,
  onlyWhenProjectExists = false,
): Promise<boolean> {
  const result = await executor.query(
    `insert into public.audit_events
       (project_id, actor_type, actor_id, action, resource_type, resource_id,
        outcome, metadata, correlation_id)
     select $1, 'USER', $2, $3, $4, $5, $6, $7::jsonb, $8
     where $9 = false
        or exists (select 1 from public.projects where id = $1)`,
    [
      event.projectId,
      event.actorId,
      event.action,
      event.resourceType,
      event.resourceId,
      event.outcome,
      JSON.stringify(event.metadata),
      event.correlationId,
      onlyWhenProjectExists,
    ],
  );
  return result.rowCount === 1;
}

export class PostgresAuditRecorder implements AuditRecorder {
  constructor(private readonly pool: Pool) {}

  async record(event: AuditEventInput): Promise<boolean> {
    return insertAuditEvent(this.pool, event, event.outcome === "FAILURE");
  }
}
