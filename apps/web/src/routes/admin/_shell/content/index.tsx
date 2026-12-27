import { preloadQuery } from "../../../../lib/query";
import { For } from "solid-js";
import { createFileRoute } from "@tanstack/solid-router";
import { adminContentQuery, adminProjectsQuery } from "../../../../lib/admin/queries";
import { AdminContentPanel } from "../../../../components/admin/AdminContentPanel";
import { AdminMeta } from "../../../../components/admin/AdminMeta";
import { adminContentLinks } from "../../../../data/admin";

function AdminContent() {
  return (
    <div class="admin-page">
      <AdminMeta title="Content · Admin" />
      <header class="admin-head">
        <div class="admin-head__text">
          <p class="admin-head__path">~/admin/content</p>
          <h1 class="admin-head__title">Content</h1>
          <p class="admin-head__sub">
            What every CV picks from. A change here reaches every CV that prints it.
          </p>
        </div>
      </header>

      <div class="panels">
        <AdminContentPanel />

        <section class="panel" aria-labelledby="panel-pages">
          <header class="panel__head">
            <h2 id="panel-pages" class="panel__title">
              pages
            </h2>
          </header>
          <ul class="panel__rows">
            <For each={adminContentLinks}>
              {(link) => (
                <li>
                  <a href={link.to} class="panel-row">
                    <span class="panel-row__label">{link.label}</span>
                    <span class="panel-row__meta">{link.hint}</span>
                  </a>
                </li>
              )}
            </For>
          </ul>
        </section>
      </div>
    </div>
  );
}

export const Route = createFileRoute("/admin/_shell/content/")({
  loader: () => {
    preloadQuery(adminContentQuery());
    preloadQuery(adminProjectsQuery());
  },
  component: AdminContent,
});
