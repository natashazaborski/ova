import type { MethodId } from "../content/ids";
import type { Reference } from "./types";

/**
 * Outside sources checked against one specific sentence, and nothing wider.
 * A guide's own reading list is not used here, because it does not say which
 * sentence each study supports. Add an entry only after reading the source.
 */
const IUD: Reference = { title: "Intrauterine devices (IUDs)", publisher: "World Health Organization", url: "https://www.who.int/news-room/fact-sheets/detail/intrauterine-devices" };
const EMERGENCY: Reference = { title: "Emergency contraception", publisher: "World Health Organization", url: "https://www.who.int/news-room/fact-sheets/detail/emergency-contraception" };

const CHECKED: { methodId: MethodId; section: string; find: RegExp; reference: Reference }[] = [
  { methodId: "hormonal-iud", section: "How it works", find: /^It thickens cervical mucus/, reference: IUD },
  { methodId: "copper-iud", section: "How it works", find: /^Copper is harmful/, reference: IUD },
  { methodId: "emergency", section: "How it works", find: /^Emergency pills mainly delay/, reference: EMERGENCY },
];

export const referencesFor = (methodId: MethodId, section: string, text: string): Reference[] =>
  CHECKED.filter((c) => c.methodId === methodId && c.section === section && c.find.test(text)).map((c) => c.reference);
