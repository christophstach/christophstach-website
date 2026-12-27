// Everything one run of the browser journey starts or writes, and how it ends: each process
// carries the run's id in its environment, each file is in the run's directory.
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const PREFIX = "journey-";
const STOP_MS = 20_000;

interface Run {
  readonly directory: string;
  /** The environment of every process of this run; nothing of the caller's but the paths. */
  readonly env: Readonly<Record<string, string>>;
  /** Stops the processes and removes the files; throws when something is left. */
  readonly end: () => Promise<void>;
}

/** The processes of a run, whoever started them: some of Alchemy's outlive their parent. */
function processesOf(id: string): number[] {
  // "e" adds each process's environment to its arguments, on Linux and macOS.
  const list = execFileSync("ps", ["axeww", "-o", "pid=,args="], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });

  return list
    .split("\n")
    .filter((line) => line.includes(`JOURNEY_RUN=${id}`))
    .map((line) => Number(line.trim().split(" ")[0]));
}

function signal(pids: readonly number[], name: "SIGTERM" | "SIGKILL"): void {
  for (const pid of pids) {
    try {
      process.kill(pid, name);
    } catch {
      // It ended in the meantime.
    }
  }
}

async function stopped(id: string, limit: number): Promise<boolean> {
  const end = Date.now() + limit;

  while (processesOf(id).length > 0) {
    if (Date.now() > end) {
      return false;
    }

    // oxlint-disable-next-line eslint/no-await-in-loop -- polls until they are gone.
    await sleep(250);
  }

  return true;
}

/** Ends a run. Only what carries its id is stopped, only its own directory removed. */
async function cleanUp(id: string, directory: string): Promise<void> {
  if (id.length !== 36 || !basename(directory).startsWith(PREFIX)) {
    throw new Error("This is no run of the journey.");
  }

  signal(processesOf(id), "SIGTERM");

  if (!(await stopped(id, STOP_MS))) {
    signal(processesOf(id), "SIGKILL");

    if (!(await stopped(id, STOP_MS))) {
      throw new Error(`Still running: ${processesOf(id).join(", ")}.`);
    }
  }

  await rm(directory, { recursive: true, force: true, maxRetries: 5 });
}

/**
 * Starts a run. Its end is up to a process of its own, which waits for this one to say so or
 * to die: a journey that is killed leaves nothing behind either.
 */
function startRun(): Run {
  const id = randomUUID();
  const directory = mkdtempSync(join(tmpdir(), PREFIX));
  const watcher = spawn(process.execPath, [import.meta.filename, id, directory], {
    detached: true,
    stdio: ["pipe", "ignore", "inherit"],
  });
  const { promise: ended, resolve: finish } = Promise.withResolvers<number | null>();

  watcher.once("exit", finish);

  return {
    directory,
    env: {
      JOURNEY_RUN: id,
      PATH: process.env["PATH"] ?? "",
      // No profile and no credentials of whoever runs this.
      HOME: directory,
      TMPDIR: directory,
      DO_NOT_TRACK: "1",
    },
    end: async () => {
      watcher.stdin.end();

      if ((await ended) !== 0) {
        throw new Error(`The journey left something behind, see above (${directory}).`);
      }
    },
  };
}

// Run as that process: node journey-run.ts <id> <directory>
if (process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename) {
  const [id = "", directory = ""] = process.argv.slice(2);

  // Ctrl+C reaches the journey too, and ends the input here.
  for (const name of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    process.on(name, () => {});
  }

  process.stdin.resume();
  process.stdin.once("close", () => {
    void cleanUp(id, directory);
  });
}

export { startRun };
export type { Run };
