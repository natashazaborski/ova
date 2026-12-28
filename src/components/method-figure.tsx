import type { MethodId } from "@/lib/content/ids";
import { getTerm } from "@/lib/content/selectors";
import type { Library, Method } from "@/lib/content/schema";
import { AnatomyFigure, type FigureDevice, type FigureStructure, type StructureId } from "./art/anatomy-figure";

type FigurePlan = { parts: StructureId[]; device?: Exclude<FigureDevice, null>; initial?: StructureId };

const HORMONE_SITES: FigurePlan = { parts: ["ovary", "cervix", "lining", "uterus"] };

/** Which 2D view supports "How it works". No entry means text only. */
const PLANS: Partial<Record<MethodId, FigurePlan>> = {
  "combined-pill": HORMONE_SITES,
  patch: HORMONE_SITES,
  "mini-pill": HORMONE_SITES,
  shot: HORMONE_SITES,
  implant: HORMONE_SITES,
  ring: { device: "ring", parts: ["device", "vagina", "ovary", "cervix", "lining"], initial: "device" },
  "hormonal-iud": { device: "hormonal", parts: ["device", "lining", "cervix", "uterus", "tube", "ovary"], initial: "device" },
  "copper-iud": { device: "copper", parts: ["device", "lining", "cervix", "uterus", "tube", "ovary"], initial: "device" },
  emergency: { parts: ["ovary", "tube", "uterus", "lining"], initial: "ovary" },
  permanent: { parts: ["tube", "ovary", "uterus"], initial: "tube" },
};

const NAMES: Record<Exclude<StructureId, "device">, string> = {
  ovary: "Ovaries",
  tube: "Fallopian tubes",
  uterus: "Uterus",
  lining: "Uterine lining",
  cervix: "Cervix",
  vagina: "Vagina",
};

export function toStructures(library: Library, parts: StructureId[], deviceName = ""): FigureStructure[] {
  return parts.map((id) => ({
    id,
    name: id === "device" ? deviceName : NAMES[id],
    definition: id === "lining" ? getTerm(library, "uterine lining")?.simple : undefined,
  }));
}

export const hasFigure = (id: MethodId) => id in PLANS;

export function MethodFigure({ library, method }: { library: Library; method: Method }) {
  const plan = PLANS[method.id];
  if (!plan) return null;
  const { title } = method.displayDraft;
  return (
    <AnatomyFigure
      structures={toStructures(library, plan.parts, title)}
      device={plan.device ?? null}
      initial={plan.initial}
      label={`Front view diagram of the uterus, ovaries, fallopian tubes, cervix and vagina${plan.device ? `, with a ${title} in place` : ""}. The numbered parts are listed with the diagram.`}
    />
  );
}
