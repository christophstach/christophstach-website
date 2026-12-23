import { defineConfig } from "oxfmt";

// oxfmt's defaults; it already skips what .gitignore lists. docs/ holds plans
// whose code fences show partial snippets that formatting would break, and the
// generated files are rewritten on every dev and build start.
export default defineConfig({
  ignorePatterns: [
    "docs/**",
    "**/routeTree.gen.ts",
    "**/solid-env.d.ts",
    "**/dist/**",
    "**/db/snapshots/**",
  ],
});
