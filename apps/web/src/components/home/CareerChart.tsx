import { For, Show } from "solid-js";
import type { Career } from "../../lib/career";
import { formatMonth } from "../../lib/format";
import styles from "./CareerChart.module.css";

/**
 * Every job and degree on one time axis. A list that reads as one: the bars
 * only draw what each item says in words.
 */
export function CareerChart(props: { career: Career }) {
  return (
    <div class={styles.career}>
      <div class={styles.career__axis} aria-hidden="true">
        <For each={props.career.years}>
          {({ year, at }) => (
            <span class={styles.career__year} style={{ "--at": `${at}%` }}>
              {String(year)}
            </span>
          )}
        </For>
        <span class={["state", styles.career__now]}>Now</span>
      </div>

      <ol class={styles.career__list} aria-label="Jobs and degrees">
        <For each={props.career.bars}>
          {(bar) => (
            <li class={styles.career__row}>
              <span class={styles.career__title}>{bar.title}</span>
              <span class={styles.career__place}>{bar.organization}</span>
              <span class="visually-hidden">
                <time datetime={bar.from}>{formatMonth(bar.from)}</time>
                {" to "}
                <Show when={bar.to} fallback="now">
                  {(to) => <time datetime={to()}>{formatMonth(to())}</time>}
                </Show>
              </span>
              <span class={styles.career__track} aria-hidden="true">
                <span
                  class={[
                    styles.career__bar,
                    bar.to === undefined
                      ? styles["career__bar--now"]
                      : styles[`career__bar--${bar.kind}`],
                  ]}
                  style={{ "--at": `${bar.start}%`, "--width": `${bar.width}%` }}
                />
              </span>
            </li>
          )}
        </For>
      </ol>
    </div>
  );
}
