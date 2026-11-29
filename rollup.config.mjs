import { readFileSync } from "node:fs";
import resolve from "@rollup/plugin-node-resolve";
import esbuild from "rollup-plugin-esbuild";
import terser from "@rollup/plugin-terser";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

export default {
  input: "src/card.ts",
  output: {
    file: "dist/pflanzenmonitor-plus-card.js",
    format: "es",
    sourcemap: false,
    // Single source of truth for the version: package.json (see `declare const __VERSION__` in card.ts).
    intro: `const __VERSION__ = ${JSON.stringify(version)};`,
  },
  // esbuild only strips types (TypeScript 7 has no JS API for @rollup/plugin-typescript); `npm run typecheck` checks them.
  plugins: [resolve(), esbuild({ target: "es2021" }), terser({ format: { comments: false } })],
};
