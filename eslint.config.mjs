import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // eslint-config-next 16.5 turned these React Compiler checks into errors. The flagged
  // code (incl. frozen booking logic in SalonClient) predates them; kept as warnings
  // until it is refactored with tests. Tech debt, not a free pass for new code.
  {
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/use-memo": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Expo app: its own toolchain (mobile/package.json, tsc in CI job "mobile").
    "mobile/**",
    "mobile-business/**",
    "mobile-core/**",
  ]),
]);

export default eslintConfig;
