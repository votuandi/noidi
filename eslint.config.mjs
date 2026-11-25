import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Repo riêng
    "coverage/**",
    "pipeline/**",
    "spikes/**",
    // Skill của agent (có file mẫu .ts/.sh của bên thứ ba), nguồn ở docs/agents/skills/
    "docs/agents/skills/**",
    ".claude/skills/**",
    ".agents/skills/**",
    ".agents/plugins/*/skills/**",
    "packages/lesson-schema/src/lesson.generated.ts",
    "src/lib/db/types.ts",
  ]),
]);

export default eslintConfig;
