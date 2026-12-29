import { createQuery } from "../../lib/query";
import { adminContentQuery, adminProjectsQuery } from "../../lib/admin/queries";
import { AdminStats } from "./AdminStats";
import { paths } from "../../lib/paths";

/** How much content the CVs pick from, each count linking to its page. */
export function AdminContentPanel() {
  const content = createQuery(adminContentQuery);
  const projects = createQuery(adminProjectsQuery);

  const stats = () => {
    const { entries, skills } = content();
    const inSection = (section: string) => entries.filter((entry) => entry.section === section);

    return [
      {
        to: paths.admin.content.experience(),
        label: "Experience",
        count: inSection("experience").length,
      },
      {
        to: paths.admin.content.education(),
        label: "Education",
        count: inSection("education").length,
      },
      {
        to: paths.admin.content.experience(),
        label: "Bullets",
        count: entries.reduce((sum, entry) => sum + entry.bullets.length, 0),
      },
      { to: paths.admin.content.skills(), label: "Skill groups", count: skills.length },
      { to: paths.admin.content.projects(), label: "Projects", count: projects().length },
    ];
  };

  return (
    <section class="panel" aria-labelledby="panel-content">
      <header class="panel__head">
        <h2 id="panel-content" class="panel__title">
          Content
        </h2>
      </header>

      <AdminStats stats={stats()} />
    </section>
  );
}
