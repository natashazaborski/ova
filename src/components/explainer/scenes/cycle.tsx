"use client";

import { lerp, lin, pulse, route, scatter, seg, tweenPath } from "@/lib/explainer/motion";
import { CAVITY, CAVITY_THIN, LINING } from "../../art/uterus";
import { At, Egg, Lens, Ovary, Signal, Uterus, type Scene } from "../kit";

/** The lining at its fullest. Same commands as the other two outlines. */
const FULL = "M286 216C308 222 332 222 354 216C347 242 331 270 322 340H318C309 270 293 242 286 216Z";
const eggWay = route([[84, 208], [82, 184], [98, 160], [130, 143], [170, 141], [210, 156], [240, 182], [272, 206]]);
const shed = Array.from({ length: 16 }, (_, i) => {
  const side = i % 2 ? 1 : -1, y = 200 + scatter(i, 2) * 70;
  return { way: route([[320 + side * lerp(56, 24, lin(y, 200, 290)), y], [320 + side * 14, y + 50], [320 + side * 4, 336], [320, 410], [320 + side * 6, 500]]), r: 3.5 + scatter(i, 4) * 3.5, spin: scatter(i, 6) * 180 };
});

/** Where the front view of the uterus sits on the board. */
const PLATE = { x: 376, y: 48, s: 0.78 };

/** How full the lining is, 0 to 1, across the example cycle. */
const fullness = (t: number) => (t < 5 ? lerp(1, 0.02, seg(t, 0.8, 5)) : lerp(0.02, 1, seg(t, 6, 19.5)));

export const cycle: Scene = (t, paint) => {
  const f = fullness(t);
  const inner = f < 0.5 ? tweenPath(CAVITY_THIN, CAVITY, f * 2) : tweenPath(CAVITY, FULL, f * 2 - 1);
  // Small follicles are already growing while the lining sheds.
  const others = pulse(t, 1, 5.5, 9, 13) * 0.9, growth = lerp(0.05, 1, seg(t, 5, 13.2));
  const release = lin(t, 14.4, 16.6);
  const corpus = pulse(t, 16.4, 18.4, 23, 25.6);
  const surge = pulse(t, 12.8, 13.8, 15.2, 16.4);
  const travel = seg(t, 16.2, 21.5), e = eggWay.at(travel);
  return {
    art: (
      <g>
        <At x={PLATE.x} y={PLATE.y} s={PLATE.s}>
          <Uterus paint={paint} />
          <path d={LINING} fill={paint.url("lining")} />
          <path d={inner} fill={paint.url("cavity")} />
          {/* The lining loosens and leaves. Shown softly, without blood. */}
          {shed.map(({ way, r, spin }, i) => {
            const u = lin(t, 0.9 + i * 0.22, 3.4 + i * 0.22), p = way.at(u);
            if (u <= 0 || u >= 1) return null;
            return <path key={i} d="M-1-.8C-.4-1.3.7-1 1.1-.2C1.2.6.3 1.1-.4 1C-1.2.8-1.5-.1-1-.8Z" transform={`translate(${p.x} ${p.y}) rotate(${spin + t * 40}) scale(${r})`} fill="#B9707A" opacity={Math.min(1, u * 6, (1 - u) * 4) * 0.9} />;
          })}
          <Egg paint={paint} x={e.x} y={e.y} s={0.62} o={pulse(t, 16.3, 16.9, 19.4, 21.2)} />
        </At>
        <Lens paint={paint} name="ovary" from={{ x: PLATE.x + 132 * PLATE.s, y: PLATE.y + 262 * PLATE.s, r: 40 }} to={{ x: 214, y: 292, r: 192 }} k={1}>
          <At x={-34} y={48} s={0.8}>
            <Ovary paint={paint} t={t} state={{ growth: t > 20 ? 0.05 : growth, others, release: t > 20 ? 0 : release, corpus: t < 16 ? 0 : corpus }} />
          </At>
          {Array.from({ length: 5 }, (_, i) => {
            const u = (((i / 5 + t * 0.24) % 1) + 1) % 1;
            return <Signal key={i} kind="lh" x={lerp(-126, -62, u)} y={lerp(-140, -52, u)} r={54} o={surge * Math.min(1, u * 8, (1 - u) * 8)} />;
          })}
        </Lens>
      </g>
    ),
    labels: [
      { text: "Ovary, enlarged", x: 214, y: 528, show: 1 },
      { text: "Uterine lining", x: 624, y: 528, show: 1 },
    ],
  };
};
