import { useLocation } from "@tanstack/solid-router";
import { createSignal, createUniqueId } from "solid-js";
import { paths } from "../../src/lib/paths";
import { useAppNavigate } from "../../src/lib/navigation";

export function Counter() {
  const id = createUniqueId();
  const [clicks, setClicks] = createSignal(0);
  const location = useLocation();
  const navigate = useAppNavigate();
  return (
    <main>
      <label for={id}>{location().href}</label>
      <button
        id={id}
        type="button"
        onClick={() => {
          setClicks((value) => value + 1);
        }}
      >
        {clicks()}
      </button>
      <button
        type="button"
        onClick={() => {
          navigate(paths.curriculum());
        }}
      >
        Next
      </button>
    </main>
  );
}

export function Other() {
  const location = useLocation();
  return <article>{location().href}</article>;
}
