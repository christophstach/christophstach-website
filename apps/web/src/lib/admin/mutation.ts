import { action } from "solid-js";
import { revalidateAll } from "../query";

/**
 * Wraps an admin write server function in Solid's `action()` and invalidates
 * client query caches once the mutation commits.
 */
function adminAction<Args extends unknown[], Result>(
  fn: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  return action(function* (...args: Args): Generator<Promise<Result>, Result, Result> {
    const result = yield fn(...args);
    revalidateAll();
    return result;
  });
}

export { adminAction };
