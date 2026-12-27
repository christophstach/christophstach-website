/**
 * The classes of a router `Link` as one string. Unlike other elements, a `Link` can't take
 * Solid's class lists: the router appends its own "active" class with string concatenation,
 * which turns a list into "[object Object] active".
 */
export function linkClass(...names: readonly (string | false | undefined)[]): string {
  return names.filter((name) => name !== false && name !== undefined).join(" ");
}
