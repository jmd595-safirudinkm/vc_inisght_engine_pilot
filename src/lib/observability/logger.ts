import type { CorrelationId } from "./correlation-id";
import type { JsonValue } from "@/types/json";

const REDACTED = "[REDACTED]";
const sensitiveKeyPattern =
  /authorization|cookie|credential|password|private.?key|secret|service.?role|token/i;

export interface LogContext {
  readonly correlationId: CorrelationId;
  readonly projectId?: string;
  readonly runId?: string;
  readonly jobId?: string;
  readonly stage?: string;
  readonly [key: string]: unknown;
}

function sanitizeValue(value: unknown, seen: WeakSet<object>): JsonValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : String(value);
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value instanceof Error) {
    return { name: value.name, message: value.message };
  }

  if (typeof value !== "object" || seen.has(value)) {
    return "[UNSERIALIZABLE]";
  }

  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, seen));
  }

  const sanitized: Record<string, JsonValue> = {};
  for (const key of Object.keys(value)) {
    sanitized[key] = sensitiveKeyPattern.test(key)
      ? REDACTED
      : sanitizeValue(Reflect.get(value, key), seen);
  }
  return sanitized;
}

export function redactLogContext(context: LogContext): JsonValue {
  return sanitizeValue(context, new WeakSet<object>());
}

export interface Logger {
  debug(message: string, context: LogContext): void;
  info(message: string, context: LogContext): void;
  warn(message: string, context: LogContext): void;
  error(message: string, context: LogContext): void;
}

function write(
  level: "debug" | "info" | "warn" | "error",
  message: string,
  context: LogContext,
) {
  const entry = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message,
    context: redactLogContext(context),
  });

  if (level === "error") {
    console.error(entry);
    return;
  }
  if (level === "warn") {
    console.warn(entry);
    return;
  }
  console.log(entry);
}

export const logger: Logger = {
  debug: (message, context) => write("debug", message, context),
  info: (message, context) => write("info", message, context),
  warn: (message, context) => write("warn", message, context),
  error: (message, context) => write("error", message, context),
};
