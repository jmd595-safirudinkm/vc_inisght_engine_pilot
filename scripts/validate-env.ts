import { parseServerEnvironment } from "@/config/env";

try {
  parseServerEnvironment(process.env);
  console.log("Environment variables are valid.");
} catch (error) {
  console.error("Environment validation failed.");
  if (error instanceof Error) {
    console.error(error.message);
  }
  process.exitCode = 1;
}
