import { createRequestEvent } from "@solidjs/web";
import { createJSONDeserializer, serializeJSON } from "@solidjs/web/serialization";
import { provideRequestEvent } from "@solidjs/web/storage";
import { expect, it, vi } from "vitest";
import { defineQuery, fetchQuery, preloadQuery } from "../src/lib/query";
import { HttpError } from "../src/server/http";

function asUser<Result>(user: string, run: () => Promise<Result>): Promise<Result> {
  return provideRequestEvent(
    createRequestEvent(new Request(new URL(`/${user}`, "http://localhost"))),
    run,
  );
}

it("shares a read within one server request only", async () => {
  let answers = 0;
  const read = vi.fn(async () => {
    answers += 1;
    const answer = answers;
    await Promise.resolve();
    return answer;
  });
  const listQuery = defineQuery("admin-cvs", read);
  const render = async () => {
    preloadQuery(listQuery());
    return [await fetchQuery(listQuery()), await fetchQuery(listQuery())];
  };

  const [ada, bob] = await Promise.all([asUser("ada", render), asUser("bob", render)]);
  expect(ada).toEqual([1, 1]);
  expect(bob).toEqual([2, 2]);
  expect(read).toHaveBeenCalledTimes(2);
});

it("shares nothing outside a request", async () => {
  const read = vi.fn(() => Promise.resolve("list"));
  const listQuery = defineQuery("admin-cvs", read);
  await fetchQuery(listQuery());
  await fetchQuery(listQuery());
  expect(read).toHaveBeenCalledTimes(2);
});

it("sends a refusal's status to the browser, which ends the session by it", () => {
  const decoded: unknown[] = [];
  const deserialize = createJSONDeserializer();
  serializeJSON(new HttpError(401, "Sign in to use the admin."), {
    onParse: (node) => {
      decoded.push(deserialize<unknown>(node));
    },
  });
  expect(decoded[0]).toMatchObject({ status: 401, message: "Sign in to use the admin." });
});
