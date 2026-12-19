import { For } from "solid-js";
import styles from "./AdminStats.module.css";

interface AdminStat {
  /** Where the count is dealt with. */
  to: string;
  label: string;
  count: number;
  /** Draws the count in the signal colour. */
  warn?: boolean;
}

/** A panel's row of counts, each a link: the cells under a panel head. */
export function AdminStats(props: { stats: readonly AdminStat[] }) {
  return (
    <ul class={styles.stats}>
      <For each={props.stats}>
        {(stat) => (
          <li>
            <a
              href={stat.to}
              class={[styles.stat, stat.warn === true ? styles["stat--warn"] : undefined]}
            >
              <span class={styles.stat__count}>{stat.count}</span>
              <span class={styles.stat__label}>{stat.label}</span>
            </a>
          </li>
        )}
      </For>
    </ul>
  );
}

export type { AdminStat };
