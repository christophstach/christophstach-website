import { Meta, Title } from "@solidjs/meta";
import { CvDocument } from "../../../../components/CvDocument";
import { createMemo } from "solid-js";
import { getAdminSentCv } from "../../../../lib/admin/applications";
import { useParams } from "@solidjs/router";

// The CV an application sent, as it printed then; printed by
// /api/admin/applications/<id>/sent-cv. Under /admin for the guard, without a
// frame because Chrome prints it as is.
export default function AdminSentCvPrint() {
  const params = useParams<{ id: string }>();
  const cv = createMemo(() => getAdminSentCv(params.id));

  return (
    <>
      {/* Chrome writes the title into the PDF's Title metadata. */}
      <Title>{`CV - ${cv().profile.name}`}</Title>
      <Meta name="robots" content="noindex, nofollow" />
      <main>
        <CvDocument cv={cv()} />
      </main>
    </>
  );
}
