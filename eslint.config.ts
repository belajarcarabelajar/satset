import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

// Files enter the zone when their slice rewrites them and never leave.
// See GLOSSARY.md "Zona ketat (strict zone)".
const STRICT_ZONE = [
  "apps/web/src/api/select.ts",
  "apps/web/src/pages/Profile.tsx",
  "apps/web/src/pages/AuthReset.tsx",
  "apps/web/src/pages/profile/**/*.tsx",
];

export default tseslint.config(
  // scratch/ holds throwaway local probes that are not shipped or imported by the app.
  { ignores: ["**/dist", "scripts/**", "tests/load/**", "scratch/**"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        warnOnUnsupportedTypeScriptVersion: false,
      },
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // React Compiler rules (eslint-plugin-react-hooks v7) — downgrade to
      // warnings for gradual migration. The codebase predates these rules.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
      "@typescript-eslint/no-unused-vars": ["error", { "varsIgnorePattern": "^_", "argsIgnorePattern": "^_", "ignoreRestSiblings": true }],
      "no-console": ["error", { allow: ["log", "info", "debug", "table"] }],
    },
  },
  {
    extends: [...tseslint.configs.strictTypeChecked],
    files: STRICT_ZONE,
    ignores: ["**/__tests__/**", "**/*.test.*"],
    linterOptions: { noInlineConfig: true },
    languageOptions: {
      parserOptions: {
        project: ["./apps/web/tsconfig.app.json"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/switch-exhaustiveness-check": ["error", { considerDefaultExhaustiveForUnions: false }],
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      complexity: ["error", 8],
      "max-depth": ["error", 3],
      "max-lines": ["error", { max: 250, skipBlankLines: true, skipComments: true }],
      "max-lines-per-function": ["error", { max: 80, skipBlankLines: true, skipComments: true }],
      "max-params": ["error", 4],
      // Line limits are meaningless if statements can be packed onto one line.
      "max-len": ["error", { code: 120, ignoreUrls: true, ignoreStrings: true, ignoreTemplateLiterals: true }],
      "max-statements-per-line": ["error", { max: 1 }],
      "max-statements": ["error", 15],
    },
  }
);
