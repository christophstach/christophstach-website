import { defineConfig } from "oxlint";
import { recommended as effectRecommended } from "@effect/tsgo/oxlint-presets";

// oxlint's own categories instead of a hand-picked list: bugs, suspicious
// code, slow patterns, pedantic checks, and accessibility (jsx-a11y). Style is
// oxfmt's job; the type-safety rules on top keep `any` and unchecked casts out.
export default defineConfig({
  extends: [effectRecommended],
  plugins: ["typescript", "import", "unicorn", "oxc", "promise", "node", "jsx-a11y"],
  env: { browser: true },
  categories: {
    correctness: "error",
    suspicious: "error",
    perf: "error",
    pedantic: "error",
  },
  rules: {
    eqeqeq: "error",
    "no-console": "error",
    "no-underscore-dangle": ["error", { allow: ["__BUILD_ID__", "_tag"] }],
    "import/no-unassigned-import": [
      "error",
      {
        allow: [
          "**/*.css",
          "@christophstach/ui/styles",
          "@christophstach/ui/styles/**",
          "@testing-library/jest-dom/vitest",
          "server-only",
          "client-only",
        ],
      },
    ],
    "typescript/no-explicit-any": "error",
    "typescript/no-non-null-assertion": "error",
    "typescript/ban-ts-comment": "error",
    "typescript/no-unsafe-type-assertion": "error",
    "typescript/no-unsafe-argument": "error",
    "typescript/no-unsafe-assignment": "error",
    "typescript/no-unsafe-call": "error",
    "typescript/no-unsafe-member-access": "error",
    "typescript/no-unsafe-return": "error",
    // Drag-to-reorder sits on list rows; each row's handle button is the keyboard way.
    "jsx-a11y/no-noninteractive-element-interactions": "off",
    // role="status" on a div is valid ARIA; <output> would be taste, not access.
    "jsx-a11y/prefer-tag-over-role": "off",
    // Solid components take DOM/JSX props and server functions must be `async`.
    "typescript/prefer-readonly-parameter-types": "off",
    "eslint/require-await": "off",
    "typescript/require-await": "off",
    // Page route modules naturally exceed generic line/import caps.
    "eslint/max-lines-per-function": "off",
    "eslint/max-lines": "off",
    "import/max-dependencies": "off",
    "eslint/max-classes-per-file": "off",
    // Conflicts with `noImplicitReturns` / `exactOptionalPropertyTypes` and Effect `.map()` combinators.
    "unicorn/no-useless-undefined": "off",
    "unicorn/no-array-callback-reference": "off",
  },
  ignorePatterns: [
    "**/dist",
    "**/.output",
    "**/.alchemy",
    "**/.wrangler",
    "**/.nitro",
    "**/routeTree.gen.ts",
    "**/solid-env.d.ts",
  ],
  overrides: [
    {
      files: [
        "tools/**",
        "apps/web/src/server/**",
        "apps/web/server/**",
        "apps/web/tools/**",
        "apps/web/tests/**",
        "infra/**",
      ],
      env: { node: true, browser: false },
    },
  ],
});
