import { defineConfig } from "oxfmt";

// oxfmt's defaults; it already skips what .gitignore lists. The generated
// files are rewritten on every dev and build start.
export default defineConfig({
  ignorePatterns: ["**/routeTree.gen.ts", "**/solid-env.d.ts", "**/dist/**", "**/db/snapshots/**"],
});
