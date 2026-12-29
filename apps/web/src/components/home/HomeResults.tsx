import { For } from "solid-js";
import styles from "./home.module.css";

/** Figures from the curriculum's bullets; one that is approximate there keeps its "~" here. */
const RESULTS = [
  { figure: "50%", text: "less memory per Kubernetes pod, down from 4 GB to 2 GB" },
  { figure: "15 min", text: "per deployment, down from ~2 hours by hand" },
  { figure: "~50%", text: "shorter build times, with several products in one pnpm monorepo" },
] as const;

/** Measured results of the owner's work, each with what it measures. */
export function HomeResults() {
  return (
    <section class={["container", styles.results]} aria-labelledby="home-results-heading">
      <h2 id="home-results-heading" class="section-title">
        Measured results
      </h2>
      <ul class={styles.results__grid}>
        <For each={RESULTS}>
          {(result) => (
            <li class={styles.result}>
              <span
                class={[
                  styles.result__figure,
                  { [styles["result__figure--about"] ?? ""]: result.figure.startsWith("~") },
                ]}
              >
                {result.figure}
              </span>{" "}
              <span class={styles.result__text}>{result.text}</span>
            </li>
          )}
        </For>
      </ul>
    </section>
  );
}
