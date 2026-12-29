import { Show } from "solid-js";
import { createFileRoute } from "@tanstack/solid-router";
import { DEV_SIGN_IN_PATH, GOOGLE_SIGN_IN_PATH } from "../../data/endpoints";
import { IconBrandGoogle } from "../../components/icons";
import styles from "../../components/login/login.module.css";

const ERRORS: Partial<Record<string, string>> = {
  forbidden:
    "This Google account doesn't have access to the admin. Sign in with the owner's account.",
  oauth: "Google sign-in didn't complete. Try again.",
};

interface LoginSearch {
  error?: string | undefined;
}

function validateLoginSearch(search: Record<string, unknown>): LoginSearch {
  const error = search.error;
  return typeof error === "string" ? { error } : {};
}

function Login() {
  const search = Route.useSearch();
  const error = () => {
    const code = search().error;
    // Better Auth has many error codes; all but "forbidden" mean the sign-in failed.
    return code === undefined ? undefined : (ERRORS[code] ?? ERRORS.oauth);
  };

  return (
    <div class={["container", styles.login]}>
      <h1 class={styles.login__title}>Sign in to the admin</h1>

      <p class={styles.login__intro}>The admin is private. Sign in with Google to open it.</p>

      <Show when={error()}>
        {(message) => (
          <p class={styles.login__error} role="alert">
            {message()}
          </p>
        )}
      </Show>

      {/* A plain link: the OAuth route is a server handler, not an app page. */}
      <a
        href={GOOGLE_SIGN_IN_PATH}
        class={["button button--primary button--large", styles.login__action]}
        rel="external"
      >
        <IconBrandGoogle size={20} />
        Sign in with Google
      </a>

      <Show when={import.meta.env.DEV}>
        <p class={styles.login__intro}>
          <a href={DEV_SIGN_IN_PATH} class="text-link" rel="external">
            Sign in locally without Google
          </a>{" "}
          (dev server only)
        </p>
      </Show>
    </div>
  );
}

export const Route = createFileRoute("/_site/login")({
  validateSearch: validateLoginSearch,
  component: Login,
});
