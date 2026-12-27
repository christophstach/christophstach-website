import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { RouterProvider, createMemoryHistory } from "@tanstack/solid-router";
import { For, Loading, flush } from "solid-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Profile } from "../src/data/cv";
import { adminAction } from "../src/lib/admin/mutation";
import { paths } from "../src/lib/paths";
import {
  createQuery,
  defineQuery,
  endSession,
  noteSession,
  refreshQueries,
} from "../src/lib/query";
import { createAppRouter } from "../src/router";

// Routes compile on first use, which takes seconds on a busy machine.
vi.setConfig({ testTimeout: 60_000 });
const settled = { timeout: 20_000 };

// The real profile editor in the real admin shell, over a stand-in for the server: the reads
// and writes keep their keys and dependencies, only what they call is replaced.

interface FakeServer {
  profile: Profile;
  /** Whether the CV's stored page check is still valid. */
  checked: boolean;
  applications: string[];
  /** Whether saving fails validation. */
  refuse: boolean;
  /** The reads and the page checks it was asked for. */
  asked: string[];
  chrome: string[];
}

const { read, readCvs, server } = vi.hoisted(() => {
  const fake: FakeServer = {
    profile: {
      name: "Ada",
      role: "Engineer",
      location: "Berlin",
      email: "ada@example.com",
      phone: "",
      links: [],
    },
    checked: false,
    applications: [],
    refuse: false,
    asked: [],
    chrome: [],
  };

  return {
    server: fake,
    /** Answers a read with what is stored a moment later. */
    read: <Result,>(name: string, answer: () => Result) => {
      fake.asked.push(name);
      return new Promise<Result>((resolve) => {
        setTimeout(() => {
          resolve(answer());
        }, 5);
      });
    },
    readCvs: () => ({
      cvs: [{ id: "main", pageFills: fake.checked ? [90] : [] }],
      primaryId: "main",
      websiteId: "main",
    }),
  };
});

const applicationsQuery = defineQuery("admin-applications", () =>
  read("applications", () => [...server.applications]),
);
const postingsQuery = defineQuery("admin-postings", () =>
  read("postings", () => [server.applications.includes("job") ? "applied" : "new"]),
);

vi.mock("../src/lib/admin/queries", () => ({
  adminProfileQuery: defineQuery("admin-profile", () =>
    read("profile", () => structuredClone(server.profile)),
  ),
  adminCvsQuery: defineQuery("admin-cvs", () => read("cvs", readCvs)),
  adminCoverLettersQuery: defineQuery("admin-cover-letters", () => read("letters", () => [])),
  adminUserQuery: defineQuery("admin-user", () =>
    read("user", () => ({ email: "ada@example.com", name: "ada", avatarUrl: "" })),
  ),
}));

vi.mock("../src/lib/admin/content", () => ({
  saveAdminProfile: adminAction("profile.save", (profile: Profile) => {
    if (server.refuse) {
      return Promise.reject<Profile>(new Error("The profile needs a name."));
    }
    server.profile = structuredClone(profile);
    server.checked = false;
    return Promise.resolve(profile);
  }),
}));

vi.mock("../src/lib/admin/cvs", () => ({
  checkCvPages: ({ id }: { id: string }) => {
    server.chrome.push(id);
    server.checked = true;
    return Promise.resolve({ pages: [], trial: false });
  },
}));

function field(container: HTMLElement, value: string): HTMLInputElement {
  const found = [...container.querySelectorAll("input")].find((input) => input.value === value);
  if (found === undefined) {
    throw new Error(`No field with "${value}"`);
  }
  return found;
}

/** Types a value; the draft has it once the browser is done with the event. */
function type(input: HTMLInputElement, value: string) {
  fireEvent.input(input, { target: { value } });
  flush();
}

async function openEditor() {
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [paths.admin.content.profile()] }),
  );
  await router.load();
  const view = render(() => <RouterProvider router={router} />);
  await vi.waitFor(() => {
    expect(view.container.querySelector("h1")?.textContent).toBe("Profile");
  }, settled);
  return view;
}

function save(container: HTMLElement) {
  const form = container.querySelector("form");
  if (form === null) {
    throw new Error("Missing editor");
  }
  fireEvent.submit(form);
}

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  server.asked = [];
  server.refuse = false;
});

afterEach(() => {
  cleanup();
  endSession();
  noteSession();
  vi.unstubAllGlobals();
});

it("asks once per read for a route that preloads and renders it", async () => {
  // A page check reads the CVs again when it's done, sometimes before the editor shows.
  server.checked = true;
  await openEditor();
  expect(server.asked.toSorted()).toEqual(["cvs", "letters", "profile", "user"]);
});

it("saves, shows the stored value and still has it after a reload", async () => {
  const { container, unmount } = await openEditor();
  type(field(container, "Ada"), "Ada L.");
  save(container);
  await vi.waitFor(() => {
    expect(server.profile.name).toBe("Ada L.");
  }, settled);
  unmount();
  endSession();
  noteSession();

  const again = await openEditor();
  expect(field(again.container, "Ada L.").value).toBe("Ada L.");
});

it("keeps the draft and refreshes nothing when a save fails", async () => {
  server.refuse = true;
  const { container } = await openEditor();
  const before = server.asked.length;
  const stored = server.profile.name;
  type(field(container, stored), "");
  type(field(container, "Engineer"), "Draft role");
  save(container);

  await vi.waitFor(() => {
    expect(container.textContent).toContain("The profile needs a name.");
  }, settled);
  expect(field(container, "Draft role").disabled).toBe(false);
  expect(server.profile.name).toBe(stored);
  expect(server.asked).toHaveLength(before);
});

it("refreshes applications and postings together, and leaves another editor's draft alone", async () => {
  const { container } = await openEditor();
  const lists = render(() => {
    const applications = createQuery(applicationsQuery);
    const postings = createQuery(postingsQuery);
    return (
      <Loading>
        <For each={applications()}>{(application) => <i>{application}</i>}</For>
        <For each={postings()}>{(posting) => <b>{posting}</b>}</For>
      </Loading>
    );
  });
  await vi.waitFor(() => {
    expect(lists.container.textContent).toBe("new");
  }, settled);
  type(field(container, "Berlin"), "Unsaved city");
  server.asked = [];

  await adminAction("posting.apply", () => {
    server.applications.push("job");
    return Promise.resolve("job");
  })();

  await vi.waitFor(() => {
    expect(lists.container.textContent).toBe("jobapplied");
  }, settled);
  expect(server.asked.toSorted()).toEqual(["applications", "postings"]);

  // Even its own data coming back unchanged leaves the draft as it is.
  await refreshQueries(["admin-profile"]);
  expect(field(container, "Unsaved city").value).toBe("Unsaved city");
});

it("runs Chrome when asked to, never because a list was refetched", async () => {
  const { container } = await openEditor();
  // This visit's first page already checked what had no page check.
  server.chrome = [];
  server.checked = false;
  await refreshQueries(["admin-cvs"]);
  await refreshQueries(["admin-cvs"]);
  await new Promise((resolve) => {
    setTimeout(resolve, 50);
  });
  expect(server.chrome).toEqual([]);

  type(field(container, "Engineer"), "Lead");
  save(container);
  await vi.waitFor(() => {
    expect(server.chrome).toEqual(["main"]);
  }, settled);
  await refreshQueries(["admin-cvs"]);
  expect(server.chrome).toEqual(["main"]);
});
