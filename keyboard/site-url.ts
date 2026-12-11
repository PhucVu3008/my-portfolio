// The reference code fetches root-absolute "/assets/..." paths; this site is served from a subpath
// (/my-portfolio/), so those paths resolve against the site root, two levels above the bundle in vendor/keyboard/.
const SITE_ROOT = new URL("../../", import.meta.url);

export const siteUrl = (path: string): string =>
  path.startsWith("/") ? new URL(path.slice(1), SITE_ROOT).href : path;
