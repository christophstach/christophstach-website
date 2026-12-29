import { Show } from "solid-js";
import { createQuery } from "../../lib/query";
import { IconLogout, IconWorld } from "../icons";
import { ThemeToggle } from "../ThemeToggle";
import { adminUserQuery } from "../../lib/admin/queries";
import { paths } from "../../lib/paths";
import { signOut } from "../../lib/admin/session";
import styles from "./AdminLayout.module.css";
import { useAppNavigate } from "../../lib/navigation";

/** The foot of the sidebar: the way back to the site, who is signed in, sign-out and the theme toggle. */
export function AdminSession(props: { collapsed: boolean }) {
  const navigate = useAppNavigate();
  const user = createQuery(adminUserQuery);

  async function handleSignOut() {
    await signOut();
    navigate(paths());
  }

  return (
    <div class={styles.admin__session}>
      <a
        href={paths()}
        class={[styles.admin__item, styles.admin__link]}
        title={props.collapsed ? "View the site" : undefined}
      >
        <IconWorld size={18} class={styles.admin__icon} />
        <span class={styles.admin__label}>View the site</span>
      </a>

      <p
        class={[styles.admin__item, styles.admin__user]}
        title={props.collapsed ? user().name : undefined}
      >
        <Show when={user().avatarUrl}>
          {(url) => (
            <img
              src={url()}
              alt=""
              width="20"
              height="20"
              referrerpolicy="no-referrer"
              class={styles.admin__avatar}
            />
          )}
        </Show>
        <span class={styles.admin__label}>{user().name}</span>
      </p>

      <div class={styles.admin__actions}>
        <button
          type="button"
          class={[styles.admin__item, styles.admin__logout]}
          title={props.collapsed ? "Sign out" : undefined}
          onClick={() => {
            void handleSignOut();
          }}
        >
          <IconLogout size={18} class={styles.admin__icon} />
          <span class={styles.admin__label}>Sign out</span>
        </button>

        <ThemeToggle />
      </div>
    </div>
  );
}
