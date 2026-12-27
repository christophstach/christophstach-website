import { ADMISSION } from "@christophstach/contracts/data/admission";
import { afterEach, expect, it, vi } from "vitest";
import { sendServerFunction } from "../src/lib/send-server-function";

afterEach(() => {
  vi.unstubAllGlobals();
});

function answer(response: Response) {
  const send = vi.fn<typeof fetch>(async () => response);
  vi.stubGlobal("fetch", send);
  return send;
}

it.each(Object.entries(ADMISSION))(
  "tells a refusal %s in words, without a status that would end the session",
  async (code, { status, message }) => {
    answer(Response.json({ code }, { status }));
    const error = await sendServerFunction("/_server/x", {}).catch((failure: unknown) => failure);

    expect(error).toMatchObject({ message });
    expect(error).not.toHaveProperty("status");
  },
);

it.each([
  ["the API's 401", () => Response.json({ message: "Sign in." }, { status: 401 })],
  ["a 403 of another code", () => Response.json({ code: "OTHER" }, { status: 403 })],
  ["an answer in another format", () => new Response('{"code":"ORIGIN_DENIED"}', { status: 403 })],
  ["an empty failure", () => new Response(null, { status: 500 })],
  ["an answer", () => Response.json({ code: "ORIGIN_DENIED" })],
])("hands on %s unread", async (_name, make) => {
  const response = make();
  answer(response);

  expect(await sendServerFunction("/_server/x", {})).toBe(response);
  expect(response.bodyUsed).toBe(false);
});

it("sends at once, with the call's own settings", () => {
  const send = answer(new Response());
  const init = { method: "POST", signal: new AbortController().signal };
  void sendServerFunction("/_server/x", init);

  expect(send).toHaveBeenCalledWith("/_server/x", init);
});
