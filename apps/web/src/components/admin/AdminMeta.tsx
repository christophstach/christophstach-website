import { useHead } from "@solidjs/web";

/** The head of an admin page: its title, kept out of search. */
export function AdminMeta(props: { title: string }) {
  useHead(() => [
    { tag: "title", props: { children: `${props.title} · Christoph Stach` } },
    { tag: "meta", props: { name: "robots", content: "noindex, nofollow" } },
  ]);

  return null;
}
