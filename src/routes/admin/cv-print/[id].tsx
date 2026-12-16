import { Meta, Title } from "@solidjs/meta";
import { Result } from "effect";
import { useParams, useSearchParams } from "@solidjs/router";
import { CvDocument } from "../../../components/CvDocument";
import type { CvLayout } from "../../../data/cv-print-layout";
import { createMemo } from "solid-js";
import { decodeCvLayout } from "../../../data/cv-print-layout";
import { getAdminCvPrint } from "../../../lib/admin/cvs";

// A private CV, printed by /api/admin/cv/<id> and by the admin's
// page check. It lives under /admin so the guard keeps it behind the GitHub
// session, and has no frame because Chrome prints it as is. Layout steps in
// the query are a trial of unsaved steps.
/** The query's argument; JSON can't carry an undefined field, so it's left out. */
function withTrial(id: string, trial: CvLayout | undefined) {
  return trial === undefined ? { id } : { id, trial };
}

export default function AdminCvPrint() {
  const params = useParams<{ id: string }>();
  const [search] = useSearchParams();
  const trial = () => {
    const parsed = decodeCvLayout({
      spacing: search.spacing,
      textSize: search.textSize,
      margin: search.margin,
    });

    return Result.isSuccess(parsed) ? parsed.success : undefined;
  };
  const cv = createMemo(() => getAdminCvPrint(withTrial(params.id, trial())));

  return (
    <>
      {/* Chrome writes the title into the PDF's Title metadata. */}
      <Title>CV - Christoph Stach</Title>
      <Meta name="robots" content="noindex, nofollow" />
      <main>
        <CvDocument cv={cv()} />
      </main>
    </>
  );
}
