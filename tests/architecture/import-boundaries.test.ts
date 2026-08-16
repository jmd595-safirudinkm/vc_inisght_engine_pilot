import { readFile, readdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

async function sourceFiles(directory: string): Promise<readonly string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return sourceFiles(path);
      return [path];
    }),
  );
  return nested
    .flat()
    .filter((file) => [".ts", ".tsx"].includes(extname(file)));
}

describe("architecture import boundaries", () => {
  it("keeps domain free of framework and vendor dependencies", async () => {
    const files = await sourceFiles(resolve("src/lib/domain"));
    const prohibited =
      /from\s+["'](?:next(?:\/|["'])|@supabase\/|@azure\/|@duckdb\/|pg["']|server-only)/;
    const violations: string[] = [];
    for (const file of files) {
      if (prohibited.test(await readFile(file, "utf8"))) violations.push(file);
    }
    expect(violations).toEqual([]);
  });

  it("keeps client components away from infrastructure and worker modules", async () => {
    const files = await sourceFiles(resolve("src"));
    const prohibited =
      /@\/lib\/(?:ai|connectors|db|jobs|storage)|@duckdb\/|@azure\/|@supabase\/|from\s+["']pg["']/;
    const violations: string[] = [];
    for (const file of files) {
      const source = await readFile(file, "utf8");
      if (
        /^[\s\r\n]*["']use client["']/.test(source) &&
        prohibited.test(source)
      ) {
        violations.push(file);
      }
    }
    expect(violations).toEqual([]);
  });

  it("marks concrete database modules as server-only", async () => {
    const files = await sourceFiles(resolve("src/lib/db"));
    const violations: string[] = [];
    for (const file of files) {
      if (
        !(await readFile(file, "utf8")).includes('import "@/lib/server-only"')
      )
        violations.push(file);
    }
    expect(violations).toEqual([]);
  });
});
