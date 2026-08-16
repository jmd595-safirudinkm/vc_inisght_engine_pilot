import type { SafeMetadata } from "@/lib/domain/value-objects/safe-metadata";
import type { CorrelationId } from "@/lib/observability/correlation-id";
import type { JsonObject } from "@/types/json";

export interface StructuredOutputValidator<T> {
  parse(value: unknown): T;
}

export interface AiRequest {
  readonly correlationId: CorrelationId;
  readonly modelProfile: string;
  readonly promptVersion: string;
  readonly schemaVersion: string;
  readonly instructions: string;
  readonly redactedContext: JsonObject;
  readonly parameters: SafeMetadata;
}

export interface AiResponse<T> {
  readonly output: T;
  readonly provider: string;
  readonly model: string;
  readonly deployment: string;
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly latencyMs: number;
  readonly metadata: SafeMetadata;
}

export interface AiClient {
  generateStructured<T>(
    request: AiRequest,
    validator: StructuredOutputValidator<T>,
    signal: AbortSignal,
  ): Promise<AiResponse<T>>;
}
