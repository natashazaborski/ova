import type { MethodId } from "@/lib/content/ids";
import { OBJECTS } from "./objects";

const LOOK: Record<MethodId, { tint: string; view: string; bleed?: boolean }> = {
  "combined-pill": { tint: "#F2DFDC", view: "-110 -88 220 172" },
  patch: { tint: "#F6EBE2", view: "-110 -88 220 172", bleed: true },
  ring: { tint: "#E4E5F0", view: "-110 -88 220 172" },
  "mini-pill": { tint: "#E3EBE5", view: "-110 -88 220 172" },
  shot: { tint: "#E9E4F2", view: "-116 -88 232 181" },
  implant: { tint: "#F6EBE2", view: "-110 -86 220 172", bleed: true },
  "hormonal-iud": { tint: "#E4E5F0", view: "-136 -86 272 213" },
  "copper-iud": { tint: "#F2DFD6", view: "-136 -86 272 213" },
  condoms: { tint: "#E3EBE5", view: "-116 -90 232 181" },
  emergency: { tint: "#F4E5E5", view: "-112 -88 224 175" },
  permanent: { tint: "#E9E4F2", view: "-122 -92 244 191" },
};

/**
 * Decorative by default, because a visible name always sits beside it.
 * Pass a label where the drawing itself carries the meaning.
 */
export function MethodArt({ id, label, className = "" }: { id: MethodId; label?: string; className?: string }) {
  const { tint, view, bleed } = LOOK[id];
  const Shape = OBJECTS[id];
  return (
    <div className={`overflow-hidden ${className}`} style={{ backgroundColor: tint }}>
      <svg
        viewBox={view}
        preserveAspectRatio={`xMidYMid ${bleed ? "slice" : "meet"}`}
        className="block size-full"
        role={label ? "img" : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
        data-art={id}
      >
        <Shape />
      </svg>
    </div>
  );
}
