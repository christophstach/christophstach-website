import { CvText } from "../CvText";
import { For } from "solid-js";
import type { SkillGroup } from "../../data/cv";
import styles from "./home.module.css";

/** Every skill group as a list under its written title. */
export function HomeStack(props: { skills: SkillGroup[] }) {
  return (
    <section class={styles.stack} aria-labelledby="home-stack-heading">
      <div class="container">
        <h2 id="home-stack-heading" class="section-title">
          What I work with
        </h2>

        <div class={styles.stack__groups}>
          <For each={props.skills}>
            {(group) => (
              <div class={styles.stack__group}>
                <h3 class={styles.stack__title}>{group.title}</h3>
                <ul class={["terms", styles.stack__items]}>
                  <For each={group.items}>
                    {(item) => (
                      <li>
                        <CvText text={item} />
                      </li>
                    )}
                  </For>
                </ul>
              </div>
            )}
          </For>
        </div>
      </div>
    </section>
  );
}
