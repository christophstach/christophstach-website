/**
 * The key a public URL is cached under. It names the site's build, because a page
 * links the hashed scripts and styles of its own build, and a deploy removes the
 * older ones. The site fills the cache under it, the API purges it.
 */
export function publicCacheKey(path: string, base: string, build: string): string {
  const url = new URL(path, base);
  url.searchParams.set("build", build);
  return url.href;
}
