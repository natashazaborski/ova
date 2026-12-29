import { isMethodId, METHOD_IDS, type MethodId } from "../content/ids";

/**
 * Take-home addresses. They are always built from scratch out of method IDs,
 * never copied from the page someone is on, so they cannot carry anything
 * else. The two methods are put in a fixed order, which also hides which one
 * was looked at first.
 */
const JOIN = "--and--";
const rank = (id: MethodId) => METHOD_IDS.indexOf(id);

export function guideSlug(ids: MethodId[]): string | null {
  const clean = [...new Set(ids)].filter(isMethodId).sort((a, b) => rank(a) - rank(b));
  return clean.length === ids.length && (clean.length === 1 || clean.length === 2) ? clean.join(JOIN) : null;
}
/** Only the one correct spelling is accepted. */
export function readSlug(slug: string): MethodId[] | null {
  const ids = slug.split(JOIN);
  return ids.every(isMethodId) && guideSlug(ids) === slug ? ids : null;
}
export const guidePath = (ids: MethodId[]) => {
  const slug = guideSlug(ids);
  return slug && `/take-home/${slug}`;
};

/** A public https address with nothing after the host, or null. */
export function publicOrigin(raw: string | undefined): string | null {
  const url = raw ? URL.parse(raw.trim()) : null;
  if (!url || url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.pathname !== "/") return null;
  const host = url.hostname;
  const local = !host.includes(".") || /(^|\.)(localhost|local|internal|lan|home|test|invalid)$/.test(host) || /^[\d.]+$/.test(host) || host.startsWith("[");
  return local ? null : url.origin;
}
