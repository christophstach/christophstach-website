import { createQuery, preloadQuery } from "../../../../lib/query";
import { Show, snapshot } from "solid-js";
import { AdminFormSection } from "../../../../components/admin/AdminFormSection";
import { AdminLinkRows } from "../../../../components/admin/AdminLinkRows";
import { AdminMeta } from "../../../../components/admin/AdminMeta";
import { AdminSaveBar } from "../../../../components/admin/AdminSaveBar";
import type { Profile } from "../../../../data/cv";
import { createFileRoute } from "@tanstack/solid-router";
import { cvChecks, letterChecks } from "../../../../lib/admin/page-checks";
import { adminProfileQuery } from "../../../../lib/admin/queries";
import { paths } from "../../../../lib/paths";
import { saveAdminProfile } from "../../../../lib/admin/content";
import styles from "../../../../components/admin/page-cv-profile.module.css";
import { useAdminRequest } from "../../../../lib/admin/request";
import { useDraft } from "../../../../lib/admin/draft";

/** The form's state: a copy, so editing never touches the fetched profile. */
function toForm(profile: Profile): Profile {
  return { ...profile, links: profile.links.map((link) => ({ ...link })) };
}

const EMPTY_PROFILE: Profile = {
  name: "",
  role: "",
  location: "",
  email: "",
  phone: "",
  links: [],
};

type TextKey = "name" | "role" | "location" | "email" | "phone";

function ProfilePage() {
  const stored = createQuery(adminProfileQuery);
  const { form, setForm, dirty, reset } = useDraft(() => toForm(stored()), EMPTY_PROFILE);
  const request = useAdminRequest();

  const bind = (key: TextKey) => ({
    value: form[key],
    onInput: (event: InputEvent & { currentTarget: HTMLInputElement }) => {
      const { value } = event.currentTarget;

      setForm((draft) => {
        draft[key] = value;
      });
    },
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();

    if (await request.run(() => saveAdminProfile(snapshot(form)))) {
      cvChecks.request();
      letterChecks.request();
    }
  }

  return (
    <form class="admin-page" onSubmit={(event) => void save(event)}>
      <AdminMeta title="Profile · CV · Admin" />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">
            <a href={paths.admin.content()}>~/admin/content</a> / profile
          </p>
          <h1 class="admin-head__title">Profile</h1>
          <p class="admin-head__sub">The header every CV's PDF prints.</p>
        </div>
      </header>

      <Show when={request.error() !== "" && !dirty()}>
        <p class="admin-error" role="alert">
          {request.error()}
        </p>
      </Show>

      <div class="panels">
        <AdminFormSection title="identity" description="The name on top of the CV.">
          <label class="field">
            <span class="field__label">name</span>
            <input {...bind("name")} class="input" required />
          </label>
          <label class="field">
            <span class="field__label">role</span>
            <input {...bind("role")} class="input" />
            <span class="field__hint">Not printed: each CV has its own role line.</span>
          </label>
        </AdminFormSection>

        <AdminFormSection title="contact" description="Printed in one line under the role.">
          <label class="field">
            <span class="field__label">location</span>
            <input {...bind("location")} class="input" />
          </label>
          <label class="field">
            <span class="field__label">email</span>
            <input {...bind("email")} class="input" type="email" />
          </label>
          <label class="field">
            <span class="field__label">phone</span>
            <input {...bind("phone")} class="input" type="tel" />
          </label>
        </AdminFormSection>

        <AdminFormSection
          title="links"
          description="Printed without https:// next to the contact line."
          single
        >
          <AdminLinkRows
            links={form.links}
            labelPlaceholder="GitHub"
            hrefPlaceholder="https://…"
            hrefType="url"
            addClass={styles["add-button"]}
            onChange={(index, key, value) => {
              setForm((draft) => {
                const link = draft.links[index];

                if (link !== undefined) {
                  link[key] = value;
                }
              });
            }}
            onAdd={() => {
              setForm((draft) => {
                draft.links.push({ label: "", href: "" });
              });
            }}
            onRemove={(index) => {
              setForm((draft) => {
                draft.links.splice(index, 1);
              });
            }}
          />
        </AdminFormSection>
      </div>

      <Show when={dirty()}>
        <AdminSaveBar busy={request.busy()} error={request.error()} onDiscard={reset} />
      </Show>
    </form>
  );
}

export const Route = createFileRoute("/admin/_shell/content/profile")({
  loader: () => {
    preloadQuery(adminProfileQuery());
  },
  component: ProfilePage,
});
