/**
 * Stable IDs for the eleven guides. These are routing keys, not medical
 * content, so they are safe in the public build and in client code.
 */
export const METHOD_IDS = [
  "combined-pill",
  "patch",
  "ring",
  "mini-pill",
  "shot",
  "implant",
  "hormonal-iud",
  "copper-iud",
  "condoms",
  "emergency",
  "permanent",
] as const;

export type MethodId = (typeof METHOD_IDS)[number];

export function isMethodId(value: unknown): value is MethodId {
  return typeof value === "string" && (METHOD_IDS as readonly string[]).includes(value);
}

export function compareHref(a?: MethodId | null, b?: MethodId | null): string {
  const query = new URLSearchParams();
  if (a) query.set("a", a);
  if (b) query.set("b", b);
  const text = query.toString();
  return text ? `/compare?${text}` : "/compare";
}
