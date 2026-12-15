import { defineConfig, globalIgnores } from "eslint/config";
import tsParser from "@typescript-eslint/parser";

export default defineConfig([
    globalIgnores(["src/scroll/kiri/core.ts"]),
    {
        files: ["src/**/*.ts"],
        ignores: ["src/scroll/kiri/prologue.ts", "src/scroll/kiri/epilogue.ts"],
        languageOptions: {
            globals: {},
            parser: tsParser,
            ecmaVersion: 5,
            sourceType: "module",

            parserOptions: {
                project: "./tsconfig.json",
                tsconfigRootDir: import.meta.dirname,
            },
        },
    },
    {
        // concatenation inputs for core.ts; outside tsconfig, so no project
        files: ["src/scroll/kiri/prologue.ts", "src/scroll/kiri/epilogue.ts"],
        languageOptions: {
            globals: {},
            parser: tsParser,
            ecmaVersion: 5,
            sourceType: "module",
        },
    },
]);
