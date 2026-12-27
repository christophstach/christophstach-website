import { defineConfig } from "vitest/config";
import { INTEGRATION_LIMITS, unitProject } from "../../tools/unit-project.ts";

const UNIT = ["tests/client.test.ts", "tests/telemetry.test.ts", "tests/types.test.ts"];

export default defineConfig({
  test: {
    projects: [
      unitProject(UNIT),
      {
        test: {
          name: "integration",
          include: ["tests/**/*.test.ts"],
          exclude: UNIT,
          ...INTEGRATION_LIMITS,
        },
      },
    ],
  },
});
