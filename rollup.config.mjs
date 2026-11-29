import { readFileSync } from "node:fs";
import resolve from "@rollup/plugin-node-resolve";
import typescript from "@rollup/plugin-typescript";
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
  plugins: [resolve(), typescript(), terser({ format: { comments: false } })],
};
