import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    files: ["src/lib/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            "next/**",
            "@supabase/**",
            "@azure/**",
            "@duckdb/**",
            "pg",
            "server-only",
          ],
        },
      ],
    },
  },
  {
    files: ["src/lib/observability/logger.ts", "scripts/**/*.ts"],
    rules: {
      "no-console": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "coverage/**",
    "node_modules/**",
    "playwright-report/**",
    "test-results/**",
    "tmp/**",
    "next-env.d.ts",
  ]),
]);
