// `pnpm lint:design`: validates DESIGN.md with `@google/design.md` and fails on
// both errors and warnings (the CLI only exits non-zero on errors).
import { readFileSync } from "node:fs";
import path from "node:path";
import { lint } from "@google/design.md/linter";

const filePath = path.resolve(process.argv[2] ?? "DESIGN.md");
const content = readFileSync(filePath, "utf8");
const report = lint(content, { filePath });

for (const finding of report.findings) {
  const rule = finding.rule !== undefined && finding.rule !== "" ? ` [${finding.rule}]` : "";
  const location = finding.path !== undefined && finding.path !== "" ? ` (${finding.path})` : "";
  const stream = finding.severity === "info" ? process.stdout : process.stderr;
  stream.write(`${finding.severity}${rule}${location}: ${finding.message}\n`);
}

const { errors, warnings, infos } = report.summary;
process.stdout.write(
  `design.md lint: ${String(errors)} error(s), ${String(warnings)} warning(s), ${String(infos)} info(s)\n`,
);

if (errors > 0 || warnings > 0) {
  process.exitCode = 1;
}
