import { createMemo } from "solid-js";
import { useLocation, useRouter } from "@tanstack/solid-router";
import type { SearchParams, SetSearchParams } from "./admin/table-url";

export interface NavigateOptions {
  replace?: boolean | undefined;
}

/** Navigates to an internal href through TanStack Router. */
export function useAppNavigate() {
  const router = useRouter();

  return (href: string, options?: NavigateOptions): void => {
    void router.navigate({
      href,
      replace: options?.replace === true,
    });
  };
}

function parseSearchString(searchStr: string): SearchParams {
  const params = new URLSearchParams(searchStr);
  const result: Record<string, string | string[]> = {};

  for (const key of new Set(params.keys())) {
    const all = params.getAll(key);
    if (all.length === 1) {
      const single = all[0];
      if (single !== undefined) {
        result[key] = single;
      }
    } else if (all.length > 1) {
      result[key] = all;
    }
  }

  return result;
}

/**
 * Reactive URL query parameters backed by TanStack Router's location, supporting
 * repeated keys (`?source=a&source=b`) and partial updates.
 */
export function useUrlSearchParams(): readonly [
  () => SearchParams,
  (updates: SetSearchParams, options?: NavigateOptions) => void,
] {
  const location = useLocation();
  const router = useRouter();

  const search = createMemo(() => parseSearchString(location().searchStr));

  function setSearchParams(updates: SetSearchParams, options?: NavigateOptions): void {
    const current = location();
    const next = new URLSearchParams(current.searchStr);

    for (const [key, value] of Object.entries(updates)) {
      next.delete(key);

      if (value === undefined || value === null || value === "") {
        continue;
      }

      if (Array.isArray(value)) {
        for (const item of value) {
          if (item !== "") {
            next.append(key, String(item));
          }
        }
      } else {
        next.set(key, String(value));
      }
    }

    const query = next.toString();
    const href = `${current.pathname}${query === "" ? "" : `?${query}`}${current.hash}`;

    void router.navigate({
      href,
      replace: options?.replace === true,
    });
  }

  return [search, setSearchParams] as const;
}
