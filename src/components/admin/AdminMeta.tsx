import { Meta, Title } from "@solidjs/meta";

/** The head of an admin page: its title, kept out of search. */
export function AdminMeta(props: { title: string }) {
  return (
    <>
      <Title>{`${props.title} · Christoph Stach`}</Title>
      <Meta name="robots" content="noindex, nofollow" />
    </>
  );
}
