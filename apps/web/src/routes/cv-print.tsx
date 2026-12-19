import { useHead } from "@solidjs/web";
import { createFileRoute } from "@tanstack/solid-router";
import { CvDocument } from "../components/CvDocument";
import { getPrimaryCv } from "../lib/cv-print";

// The public CV, unlinked and kept out of search; /christoph-stach-cv.pdf
// prints it with headless Chrome.
function CvPrint() {
  const cv = Route.useLoaderData();

  useHead([
    { tag: "title", props: { children: "CV - Christoph Stach" } },
    { tag: "meta", props: { name: "robots", content: "noindex, nofollow" } },
  ]);

  return (
    <main>
      <CvDocument cv={cv()} />
    </main>
  );
}

export const Route = createFileRoute("/cv-print")({
  loader: () => getPrimaryCv(),
  component: CvPrint,
});
