import { Show, createSignal, onSettled } from "solid-js";
import { IconCopy, IconMail } from "./icons";
import { resolveOwnerEmail } from "../lib/site";
import styles from "./EmailReveal.module.css";

export interface EmailRevealProps {
  id?: string | undefined;
}

const LABELS = {
  reveal: "Reveal email",
  copy: "Copy",
  copied: "Copied",
  copyError: "Could not copy email. Use the mail link directly.",
  noscript: "JavaScript is required to reveal the email address.",
} as const;

/** Click-to-reveal email control that assembles the address only on client interaction. */
export function EmailReveal(props: EmailRevealProps) {
  const [address, setAddress] = createSignal<string | null>(null);
  const [status, setStatus] = createSignal<"idle" | "copied" | "error">("idle");
  let resetTimer: ReturnType<typeof setTimeout> | undefined;

  onSettled(() => () => {
    if (resetTimer !== undefined) {
      clearTimeout(resetTimer);
    }
  });

  function reveal() {
    setAddress(resolveOwnerEmail());
  }

  async function copyEmail(email: string) {
    if (resetTimer !== undefined) {
      clearTimeout(resetTimer);
      resetTimer = undefined;
    }

    try {
      await navigator.clipboard.writeText(email);
      setStatus("copied");
      resetTimer = setTimeout(() => {
        setStatus("idle");
        resetTimer = undefined;
      }, 2500);
    } catch {
      setStatus("error");
    }
  }

  const statusMessage = () => {
    if (status() === "copied") {
      return LABELS.copied;
    }

    if (status() === "error") {
      return LABELS.copyError;
    }

    return "";
  };

  return (
    <span id={props.id} class={styles.reveal}>
      <Show
        when={address()}
        fallback={
          <>
            <button
              type="button"
              class={["button button--outline button--icon", styles.trigger]}
              onClick={reveal}
            >
              <IconMail size={16} />
              {LABELS.reveal}
            </button>
            <noscript class={styles.noscript}>{LABELS.noscript}</noscript>
          </>
        }
      >
        {(email) => (
          <>
            <a href={`mailto:${email()}`} class={["text-link", styles.address]}>
              {email()}
            </a>
            <button
              type="button"
              class={["button button--outline button--icon", styles.copy]}
              onClick={() => {
                void copyEmail(email());
              }}
            >
              <IconCopy size={16} />
              {status() === "copied" ? LABELS.copied : LABELS.copy}
            </button>
            <span
              class={[styles.status, { [styles["status--error"] ?? ""]: status() === "error" }]}
              role="status"
              aria-live="polite"
            >
              {statusMessage()}
            </span>
          </>
        )}
      </Show>
    </span>
  );
}
