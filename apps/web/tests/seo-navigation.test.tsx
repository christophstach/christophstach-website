import { render } from "@solidjs/testing-library";
import { RouterProvider, createMemoryHistory } from "@tanstack/solid-router";
import { afterEach, expect, it, vi } from "vitest";
import { paths } from "../src/lib/paths";
import { SITE_URL } from "../src/lib/site";
import { createAppRouter } from "../src/router";
import { Route as HomeRoute } from "../src/routes/_site/index";
import { readGraph } from "./fixtures/json-ld";

const graphs = () => document.head.querySelectorAll('script[type="application/ld+json"]');
const canonicals = () =>
  [...document.head.querySelectorAll('link[rel="canonical"]')].map((link) =>
    link.getAttribute("href"),
  );
const metaContents = (name: string) =>
  [...document.head.querySelectorAll(`meta[name="${name}"], meta[property="${name}"]`)].map((tag) =>
    tag.getAttribute("content"),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

it("keeps only the current page's metadata while navigating", async () => {
  vi.stubGlobal("scrollTo", vi.fn());
  // The loader is a server function; this test is about the head, not the data.
  Object.assign(HomeRoute.options, {
    loader: () =>
      Promise.resolve({
        yearsEmployed: 10,
        companyCount: 4,
        degreeCount: 2,
        totalSkills: 0,
        skillGroups: [],
      }),
  });
  const router = createAppRouter(createMemoryHistory({ initialEntries: [paths()] }));
  await router.load();
  const { unmount } = render(() => <RouterProvider router={router} />);

  await vi.waitFor(() => {
    expect(canonicals()).toEqual([`${SITE_URL}/`]);
  });
  expect(graphs()).toHaveLength(1);
  const home = readGraph(graphs()[0]?.textContent);
  expect(home.page["@id"]).toBe(`${SITE_URL}/#webpage`);

  router.history.push(paths.privacyPolicy());
  await vi.waitFor(() => {
    expect(canonicals()).toEqual([`${SITE_URL}/privacy-policy`]);
  });
  expect(graphs()).toHaveLength(1);
  const privacy = readGraph(graphs()[0]?.textContent);
  expect(privacy.page).toMatchObject({
    "@type": "WebPage",
    "@id": `${SITE_URL}/privacy-policy#webpage`,
    inLanguage: "en-US",
    name: document.title,
  });
  expect(privacy.page).not.toHaveProperty("mainEntity");
  expect(privacy.site).toEqual(home.site);
  expect(privacy.person).toEqual(home.person);
  expect(metaContents("og:locale")).toEqual(["en_US"]);
  expect(metaContents("og:url")).toEqual([`${SITE_URL}/privacy-policy`]);

  router.history.push(paths.legalNotice());
  await vi.waitFor(() => {
    expect(metaContents("robots")).toEqual(["noindex, nofollow"]);
  });
  expect(graphs()).toHaveLength(0);
  expect(canonicals()).toEqual([]);
  expect(metaContents("og:url")).toEqual([]);

  router.history.back();
  await vi.waitFor(() => {
    expect(canonicals()).toEqual([`${SITE_URL}/privacy-policy`]);
  });
  expect(graphs()).toHaveLength(1);
  expect(metaContents("robots")).toEqual([]);
  unmount();
});
