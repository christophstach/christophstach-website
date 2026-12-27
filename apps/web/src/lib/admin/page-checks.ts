import { createSignal } from "solid-js";
import { type QueryName, refreshQueries } from "../query";

interface Checkable {
  id: string;
  /** Empty when the CV or letter has no page check on this build. */
  pageFills: number[];
}

/** Checks one CV's or letter's pages; the result is stored with it. */
type CheckPages = (id: string) => Promise<unknown>;

/**
 * Background page checks for one kind of document, refreshing the read `name` when they are
 * done. Each renders a PDF with Chrome, so they only run when asked for: once per visit, and
 * again after `request()`. A list that merely changed or was refetched starts none, and a
 * failed check isn't tried again. The state is module-level: shared by every admin page for
 * the whole visit.
 */
function createPageChecks(name: QueryName) {
  // The visit itself is the first request.
  const [requested, setRequested] = createSignal(1);
  const [busy, setBusy] = createSignal(false);
  const [running, setRunning] = createSignal<string[]>([]);
  let handled = 0;

  /** The request to answer next, or undefined; tracked, for the effect that calls `run`. */
  const pending = () => {
    const latest = requested();

    return busy() || latest === handled ? undefined : latest;
  };

  /**
   * Answers a request: checks the documents that have no page check on this build, e.g. all
   * of them after a deploy or one written straight to the database.
   */
  async function run(answered: number, items: Checkable[], checkPages: CheckPages) {
    handled = answered;
    const missing = items.filter((item) => item.pageFills.length === 0).map((item) => item.id);

    if (missing.length === 0) {
      return;
    }

    setBusy(true);
    setRunning(missing);

    async function checkOne(id: string) {
      try {
        await checkPages(id);
      } catch {
        // The editor shows the cause when the document is opened.
      } finally {
        setRunning((ids) => ids.filter((other) => other !== id));
      }
    }

    // One at a time on purpose: the server runs one Chrome per instance.
    await missing.reduce<Promise<void>>(
      (previous, id) => previous.then(() => checkOne(id)),
      Promise.resolve(),
    );
    await refreshQueries([name]);
    setBusy(false);
  }

  /** Asks for a pass: what was just saved may have cleared stored checks. */
  function request() {
    setRequested((current) => current + 1);
  }

  return { pending, request, run, running };
}

const cvChecks = createPageChecks("admin-cvs");
const letterChecks = createPageChecks("admin-cover-letters");

export { createPageChecks, cvChecks, letterChecks };
