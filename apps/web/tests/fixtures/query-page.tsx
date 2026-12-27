import { For, Loading } from "solid-js";
import { createQuery, defineQuery, preloadQuery } from "../../src/lib/query";

/** Answers the reads of the page; the server and the browser each bring their own. */
export type Reader = (name: string) => Promise<string[]>;

/** A page that reads two lists, one of them twice and preloaded. */
export function createPage(read: Reader) {
  const cvsQuery = defineQuery("admin-cvs", () => read("cvs"));
  const printQuery = defineQuery("admin-cv-print", (id: string) => read(id));

  function List() {
    const cvs = createQuery(cvsQuery);
    return (
      <ul>
        <For each={cvs()}>{(cv) => <li>{cv}</li>}</For>
      </ul>
    );
  }

  return function Page() {
    preloadQuery(cvsQuery());
    const cvs = createQuery(cvsQuery);
    const print = createQuery(() => printQuery("one"));

    return (
      <Loading>
        <main>
          <h1>{cvs().length}</h1>
          <List />
          <p>{print().join(" ")}</p>
        </main>
      </Loading>
    );
  };
}
