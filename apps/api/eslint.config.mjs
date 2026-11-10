import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["dist/**", "coverage/**", "src/generated/**"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        // Pin to this package so editor ESLint (one process for the whole
        // monorepo) doesn't see multiple candidate tsconfig roots.
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
]);
