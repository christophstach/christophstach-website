import { For, Show } from "solid-js";
import { CvText } from "./CvText";
import type { CvWebsiteEntry } from "../data/public-api";
import { IconFileTypePdf } from "./icons";
import { formatMonth } from "../lib/format";
import styles from "./CvTimeline.module.css";

interface CvTimelineProps {
  /** Entries as a CV picks them: /curriculum shows the website CV's. */
  entries: CvWebsiteEntry[];
}

/** No end month: the entry is ongoing. */
function isOngoing(to: string | undefined): boolean {
  return to === undefined || to === "";
}

/** A link, or a hyphenated word. */
const LINK_OR_WORD = /(\[[^\]]+\]\([^)\s]+\)|[^\s-]+(?:-[^\s-]+)+)/u;

/** A title that never breaks inside a hyphenated word, as in "(part-/time". */
function TitleText(props: { text: string }) {
  const parts = () =>
    props.text.split(LINK_OR_WORD).map((text) => ({
      text,
      whole: LINK_OR_WORD.test(text) && !text.startsWith("["),
    }));

  return (
    <For each={parts()}>
      {(part) => (
        <Show when={part.whole} fallback={<CvText text={part.text} />}>
          <span class={styles.timeline__word}>{part.text}</span>
        </Show>
      )}
    </For>
  );
}

export function CvTimeline(props: CvTimelineProps) {
  return (
    <ol class={styles.timeline}>
      <For each={props.entries}>
        {(entry) => (
          <li class={styles.timeline__item}>
            <div class={styles.timeline__head}>
              <h3 class={styles.timeline__title}>
                <TitleText text={entry.title} />{" "}
                <span class={styles.timeline__organization}>
                  <CvText text={entry.organization} />
                </span>
              </h3>

              <p class={styles.timeline__meta}>
                <span>
                  <time datetime={entry.from}>{formatMonth(entry.from)}</time>
                  {" – "}
                  <Show
                    when={isOngoing(entry.to) ? undefined : entry.to}
                    fallback={<span class="state">Now</span>}
                  >
                    {(to) => <time datetime={to()}>{formatMonth(to())}</time>}
                  </Show>
                </span>
                <Show when={entry.location}>
                  {(location) => (
                    <span>
                      <CvText text={location()} />
                    </span>
                  )}
                </Show>
              </p>
            </div>

            <div class={styles.timeline__body}>
              <Show when={entry.bullets.length > 0}>
                <ul class={styles.timeline__bullets}>
                  <For each={entry.bullets}>
                    {(bullet) => (
                      <li>
                        <CvText text={bullet} />
                      </li>
                    )}
                  </For>
                </ul>
              </Show>

              <Show when={entry.links !== undefined && entry.links.length > 0}>
                <p class={styles.timeline__links}>
                  <For each={entry.links}>
                    {(link) => (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener"
                        class={["text-link", styles.timeline__link]}
                      >
                        <IconFileTypePdf size={16} />
                        {link.text}
                      </a>
                    )}
                  </For>
                </p>
              </Show>

              <Show when={entry.tech !== undefined && entry.tech.length > 0}>
                <ul class={["terms", styles.timeline__tech]} aria-label="Technologies">
                  <For each={entry.tech}>
                    {(tech) => (
                      <li>
                        <CvText text={tech} />
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
            </div>
          </li>
        )}
      </For>
    </ol>
  );
}
