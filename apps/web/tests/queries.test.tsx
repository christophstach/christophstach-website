import { cleanup, render } from "@solidjs/testing-library";
import { Errored, Loading } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { adminAction } from "../src/lib/admin/mutation";
import {
  createQuery,
  defineQuery,
  endSession,
  noteSession,
  preloadQuery,
  refreshQueries,
} from "../src/lib/query";

// Generous: the machine may be busy.
vi.setConfig({ testTimeout: 60_000 });
const settled = { timeout: 20_000 };

/** A read whose answers the test gives, one request at a time. */
function deferredRead() {
  const requests: PromiseWithResolvers<string>[] = [];
  const read = vi.fn((..._args: string[]) => {
    const request = Promise.withResolvers<string>();
    requests.push(request);
    return request.promise;
  });
  return {
    read,
    answer: (index: number, value: string) => {
      requests[index]?.resolve(value);
    },
    refuse: (index: number, status: number) => {
      requests[index]?.reject(Object.assign(new Error(`Status ${status}`), { status }));
    },
  };
}

function View(props: { read: () => string }) {
  return (
    <Loading fallback={<p>loading</p>}>
      <Errored fallback={(error) => <p>error: {String(error())}</p>}>
        <p>{props.read()}</p>
      </Errored>
    </Loading>
  );
}

async function settle() {
  await new Promise((resolve) => {
    setTimeout(resolve, 10);
  });
}

// The cache is the module's: each test leaves it empty, with no view following it.
afterEach(() => {
  cleanup();
  endSession();
  noteSession();
});

describe("shared reads", () => {
  it("answers a preload and every view of it with one request", async () => {
    const { read, answer } = deferredRead();
    const listQuery = defineQuery("admin-cvs", () => read());

    preloadQuery(listQuery());
    const { container } = render(() => {
      const first = createQuery(listQuery);
      const second = createQuery(listQuery);
      return (
        <>
          <View read={first} />
          <View read={second} />
        </>
      );
    });
    expect(container.textContent).toBe("loadingloading");
    answer(0, "list");

    await vi.waitFor(() => {
      expect(container.textContent).toBe("listlist");
    }, settled);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("keeps two print ids apart, also when they answer out of order", async () => {
    const { read, answer } = deferredRead();
    const printQuery = defineQuery("admin-cv-print", ({ id }: { id: string }) => read(id));
    const { container } = render(() => {
      const one = createQuery(() => printQuery({ id: "one" }));
      const two = createQuery(() => printQuery({ id: "two" }));
      return (
        <>
          <View read={one} />
          <View read={two} />
        </>
      );
    });
    await settle();
    expect(read.mock.calls).toEqual([["one"], ["two"]]);
    answer(1, "[two]");
    answer(0, "[one]");

    await vi.waitFor(() => {
      expect(container.textContent).toBe("[one][two]");
    }, settled);
  });

  it("stops following once its view is gone", async () => {
    const read = vi.fn(() => Promise.resolve("list"));
    const listQuery = defineQuery("admin-cvs", read);
    const { container, unmount } = render(() => {
      const list = createQuery(listQuery);
      return <View read={list} />;
    });
    await vi.waitFor(() => {
      expect(container.textContent).toBe("list");
    }, settled);
    await refreshQueries(["admin-cvs"]);
    expect(read).toHaveBeenCalledTimes(2);

    unmount();
    await refreshQueries(["admin-cvs"]);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("asks again when a write lands before the first answer", async () => {
    const { read, answer } = deferredRead();
    const listQuery = defineQuery("admin-cvs", () => read());
    const { container } = render(() => {
      const list = createQuery(listQuery);
      return <View read={list} />;
    });
    await settle();

    const refreshed = refreshQueries(["admin-cvs"]);
    answer(0, "before the write");
    await vi.waitFor(() => {
      expect(read).toHaveBeenCalledTimes(2);
    }, settled);
    answer(1, "after the write");
    await refreshed;
    await vi.waitFor(() => {
      expect(container.textContent).toBe("after the write");
    }, settled);
  });

  it("does not retry a failed read, and keeps the last answer when a refetch fails", async () => {
    const { read, answer, refuse } = deferredRead();
    const listQuery = defineQuery("admin-cvs", () => read());
    const { container } = render(() => {
      const list = createQuery(listQuery);
      return <View read={list} />;
    });
    await settle();
    answer(0, "list");
    await vi.waitFor(() => {
      expect(container.textContent).toBe("list");
    }, settled);

    const refreshed = refreshQueries(["admin-cvs"]);
    refuse(1, 500);
    await refreshed;
    await settle();
    expect(container.textContent).toBe("list");
    expect(read).toHaveBeenCalledTimes(2);
  });
});

describe("private lifetime", () => {
  it("drops answers that arrive after sign-out", async () => {
    const { read, answer } = deferredRead();
    const listQuery = defineQuery("admin-cvs", () => read());
    const first = render(() => {
      const list = createQuery(listQuery);
      return <View read={list} />;
    });
    await settle();
    endSession();
    answer(0, "private to the old session");
    await settle();
    expect(first.container.textContent).toBe("error: Error: Sign in to use the admin.");
    first.unmount();

    const second = render(() => {
      const list = createQuery(listQuery);
      return <View read={list} />;
    });
    await settle();
    expect(second.container.textContent).toBe("loading");
    answer(1, "new session");
    await vi.waitFor(() => {
      expect(second.container.textContent).toBe("new session");
    }, settled);
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
  });

  it.each([401, 403])("forgets every answer when a read is refused with %i", async (status) => {
    const cvs = vi.fn(() => Promise.resolve("cvs"));
    const refused = vi.fn(() =>
      Promise.reject<string>(Object.assign(new Error("Refused"), { status })),
    );
    const cvsQuery = defineQuery("admin-cvs", cvs);
    preloadQuery(cvsQuery());
    await settle();

    const { container, unmount } = render(() => {
      const list = createQuery(defineQuery("admin-postings", refused));
      return <View read={list} />;
    });
    await vi.waitFor(() => {
      expect(container.textContent).toMatch(/^error/u);
    }, settled);
    unmount();

    preloadQuery(cvsQuery());
    await settle();
    expect(cvs).toHaveBeenCalledTimes(2);
    // Refused once, asked once: an expired session never loops.
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it("asks again for what is on screen once a new session answers", async () => {
    let version = 1;
    const read = vi.fn(() => Promise.resolve(`v${version}`));
    const listQuery = defineQuery("admin-cvs", read);
    const { container } = render(() => {
      const list = createQuery(listQuery);
      return <View read={list} />;
    });
    await vi.waitFor(() => {
      expect(container.textContent).toBe("v1");
    }, settled);

    const expired = adminAction("search.save", () =>
      Promise.reject<undefined>(Object.assign(new Error("Expired"), { status: 401 })),
    );
    await expect(expired()).rejects.toThrow("Expired");
    await settle();
    expect(container.textContent).toBe("v1");
    expect(read).toHaveBeenCalledTimes(1);

    version = 2;
    await adminAction("search.save", () => Promise.resolve(""))();
    await vi.waitFor(() => {
      expect(container.textContent).toBe("v2");
    }, settled);
  });

  it("drops the previous account's answers when another one is signed in", async () => {
    let account = "ada";
    const userQuery = defineQuery(
      "admin-user",
      () => Promise.resolve(account),
      (user) => user,
    );
    const cvs = vi.fn(() => Promise.resolve(`cvs of ${account}`));
    const cvsQuery = defineQuery("admin-cvs", cvs);
    const { container } = render(() => {
      const user = createQuery(userQuery);
      const list = createQuery(cvsQuery);
      return (
        <>
          <View read={user} />
          <View read={list} />
        </>
      );
    });
    await vi.waitFor(() => {
      expect(container.textContent).toBe("adacvs of ada");
    }, settled);

    account = "bob";
    await refreshQueries(["admin-user"]);
    await vi.waitFor(() => {
      expect(container.textContent).toBe("bobcvs of bob");
    }, settled);
    expect(cvs).toHaveBeenCalledTimes(2);
  });
});
