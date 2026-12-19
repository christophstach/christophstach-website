import { useBlocker } from "@tanstack/solid-router";

/**
 * Asks before leaving an admin editor with unsaved changes: on navigation inside
 * the app (also to the same page with another id) and on closing the tab.
 * Call `leave()` before navigating away on purpose, e.g. after a delete.
 */
function useUnsavedGuard(dirty: () => boolean) {
  let leaving = false;

  useBlocker({
    shouldBlockFn: () => {
      if (!dirty() || leaving) {
        return false;
      }

      return !confirm("Leave without saving your changes?");
    },
    enableBeforeUnload: () => dirty() && !leaving,
  });

  return {
    leave() {
      leaving = true;
    },
  };
}

export { useUnsavedGuard };
