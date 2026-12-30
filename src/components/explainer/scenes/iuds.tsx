"use client";

import { memo } from "react";
import { clamp01, lerp, lin, pulse, route, scatter, seg, type CameraKey, type Pt } from "@/lib/explainer/motion";
import { CAVITY } from "../../art/uterus";
import { IudObject } from "../../art/objects";
import { At, Cam, Egg, Flow, INK, Lens, Mucus, Ovary, project, Signal, Sperm, Uterus, type Label, type Paint, type Scene } from "../kit";

const label = (text: string, x: number, y: number, show: number): Label => ({ text, x, y, show });

/** The device in the shared uterus drawing, at the same place as the 2D and 3D views. */
const Device = memo(function Device({ kind }: { kind: "copper" | "hormonal" }) {
  return (
    <g>
      <path d="M319.2 300C318 350 317 390 314 436M320.8 300C322 350 323 392 327 440" fill="none" stroke="#5F535B" strokeWidth="1.3" strokeLinecap="round" />
      <g transform="translate(320 252) scale(.8)">
        <IudObject kind={kind} strings={false} />
      </g>
    </g>
  );
});

const spread = Array.from({ length: 22 }, (_, i) => {
  const side = i % 2 ? 1 : -1, y = 222 + scatter(i, 3) * 66;
  // Most stay close by. Some drift down toward the cervix.
  const points: Pt[] = i % 4 === 3 ? [[320 + side * 9, y], [320 + side * 16, 306], [320 + side * 4, 344], [320 + side * 3, 392]] : [[320 + side * 9, y], [320 + side * (22 + scatter(i, 5) * 8), y - 6], [320 + side * lerp(74, 26, lin(y, 200, 330)), y + 4]];
  return route(points);
});

export const hormonalIud: Scene = (t, paint) => {
  const keys: CameraKey[] = [
    { t: 0.6, x: 320, y: 256, z: 3.1 },
    { t: 2.8, x: 320, y: 300, z: 1.3 },
    { t: 3.9, x: 320, y: 300, z: 1.3 },
    { t: 5, x: 452, y: 318, z: 1.2 },
    { t: 9.3, x: 452, y: 318, z: 1.2 },
    { t: 10.4, x: 320, y: 256, z: 2.35 },
    { t: 12.8, x: 320, y: 256, z: 2.35 },
    { t: 14, x: 452, y: 318, z: 1.2 },
  ];
  const cervix = project(t, keys, 320, 376), ovary = project(t, keys, 508, 262);
  const mucus = seg(t, 4.6, 5.7) * (1 - seg(t, 9.2, 9.9));
  const still = seg(t, 13.6, 14.6);
  const release = lin(t, 15.2, 16.5);
  const device = project(t, keys, 320, 178), lining = project(t, keys, 389, 200);
  return {
    art: (
      <>
        <Cam t={t} keys={keys}>
          <Uterus paint={paint} lining={seg(t, 9.9, 12)} />
          <ellipse cx="320" cy="256" rx="66" ry="72" fill={paint.url("glow")} opacity={0.65 * seg(t, 0.3, 1.6) + 0.12 * Math.sin(t * 2)} />
          {/* Where the lining was, so the change can be seen and not only read. */}
          <path d={CAVITY} fill="none" stroke="#fff" strokeWidth="1.6" strokeDasharray="4 4" strokeLinecap="round" opacity={0.95 * pulse(t, 9.9, 10.5, 12.9, 13.4)} />
          <Device kind="hormonal" />
          {spread.map((path, i) => (
            <Flow key={i} t={t} path={path} kind="hormone" count={4} start={0.5 + (i % 11) * 0.26} gap={3.4} travel={2.6} s={0.4} />
          ))}
        </Cam>
        <g stroke={INK.teal} opacity={pulse(t, 10.4, 10.9, 12.6, 13)}>
          <path d={`M${lining.x} ${lining.y}L690 420`} strokeWidth="2.2" />
          <circle cx={lining.x} cy={lining.y} r="5" fill={INK.teal} stroke="#fff" strokeWidth="2" />
        </g>
        <Lens paint={paint} name="mucus" from={{ x: cervix.x, y: cervix.y, r: 30 }} to={{ x: 580, y: 300, r: 206 }} k={mucus}>
          <Mucus paint={paint} t={t} thickens={[6.4, 8.2]} from={3.1} />
        </Lens>
        <Lens paint={paint} name="ovary" from={{ x: ovary.x, y: ovary.y, r: 42 }} to={{ x: 580, y: 300, r: 206 }} k={still}>
          <At x={-34} y={46} s={0.78}>
            <Ovary paint={paint} t={t} state={{ growth: lerp(0.55, 1, seg(t, 13.6, 15.2)), others: 0.3, release }} />
          </At>
        </Lens>
      </>
    ),
    labels: [
      label("Hormone, released here", device.x, device.y - 60, pulse(t, 0.4, 0.9, 3.9, 4.4)),
      label("Fluid at the cervix, enlarged", 580, 540, pulse(t, 5.6, 6.1, 9.2, 9.6)),
      label("Lining gets thinner", 690, 424, pulse(t, 10.3, 10.8, 12.8, 13.2)),
      label("An egg may still be released", 580, 540, pulse(t, 14.4, 14.9, 16.6, 17)),
    ],
  };
};

/* ---------- Copper ---------- */

const ions = Array.from({ length: 24 }, (_, i) => {
  const side = i % 2 ? 1 : -1, y = 222 + scatter(i, 3) * 66;
  return route([[320 + side * 8, y], [320 + side * (20 + scatter(i, 5) * 10), y - 8 + scatter(i, 8) * 16], [320 + side * lerp(62, 22, lin(y, 200, 330)), y - 14 + scatter(i, 9) * 30]]);
});
const wire = Array.from({ length: 11 }, (_, i) => i);

/** Fluid inside the uterus, enlarged. Drawn 400 wide around 0,0. */
function CopperField({ t, from, paint }: { t: number; from: number; paint: Paint }) {
  return (
    <g>
      <rect x="-210" y="-210" width="420" height="420" fill="#FBEFEA" />
      <circle cx="-190" cy="0" r="190" fill={paint.url("copperGlow")} />
      {/* The edge of the winding, much enlarged. */}
      <g>
        <rect x="-212" y="-220" width="44" height="440" fill="#7A4825" />
        {wire.map((i) => (
          <g key={i} transform={`translate(-196 ${-206 + i * 42})`}>
            <ellipse rx="46" ry="19" fill="#8F562D" />
            <ellipse rx="44" ry="16" fill="#C27C46" />
            <ellipse cx="8" cy="-5" rx="30" ry="5" fill="#EDBB8E" />
          </g>
        ))}
      </g>
      {Array.from({ length: 26 }, (_, i) => {
        const began = from + scatter(i, 2) * 3, u = lin(t, began, began + 3.4);
        const y0 = -190 + scatter(i, 4) * 380, reach = 90 + scatter(i, 6) * 250;
        return <Signal key={i} kind="copper" x={-150 + u * reach} y={y0 + Math.sin(t * 1.3 + i) * 7} s={1.05} o={Math.min(1, u * 8) * 0.95} r={Math.sin(t + i) * 14} />;
      })}
      {Array.from({ length: 6 }, (_, i) => {
        const lane = -128 + i * 52, hurt = seg(t, from + 1.7 + scatter(i, 12) * 1.4, from + 3.6 + scatter(i, 12) * 1.4);
        const start = from - 0.4 + scatter(i, 14) * 0.7;
        // Each one swims in, slows as copper reaches it, then only drifts.
        const swum = 1 - Math.exp(-Math.max(0, t - start) * lerp(0.9, 0.55, scatter(i, 15)));
        return <Sperm key={i} x={236 - swum * (150 + scatter(i, 16) * 150)} y={lane + Math.sin(t * 0.8 + i) * 5 + hurt * 12} t={t} i={i} angle={180 + hurt * (scatter(i, 17) - 0.5) * 110} vigour={1 - hurt * 0.97} s={1.15} o={1 - hurt * 0.35} />;
      })}
    </g>
  );
}

const TUBE_RIGHT = route([[556, 208], [558, 184], [542, 160], [510, 143], [470, 141], [436, 152]]);

function copper(t: number, paint: Paint, emergency: boolean) {
  const [pull, open, close, end] = emergency ? [2.2, 4.4, 9.6, 14.4] : [2.6, 4.6, 9.8, 14.6];
  const keys: CameraKey[] = emergency
    ? [{ t: 0, x: 320, y: 300, z: 1.2 }, { t: 1.8, x: 320, y: 300, z: 1.2 }, { t: 3.4, x: 320, y: 262, z: 2.4 }]
    : [{ t: 0.9, x: 326, y: 252, z: 5.2 }, { t: pull + 0.6, x: 320, y: 296, z: 1.3 }];
  keys.push({ t: open - 0.4, x: keys[keys.length - 1].x, y: keys[keys.length - 1].y, z: keys[keys.length - 1].z }, { t: open + 0.7, x: 450, y: 306, z: 1.2 }, { t: close, x: 450, y: 306, z: 1.2 }, { t: close + 1.4, x: 432, y: 236, z: 2 });
  const cavity = project(t, keys, 336, 246);
  const lens = seg(t, open, open + 1.1) * (1 - seg(t, close - 0.2, close + 0.6));
  const placed = emergency ? seg(t, 0.6, 1.9) : 1;
  const last = seg(t, close + 0.8, close + 1.8);
  const egg = TUBE_RIGHT.at(lerp(0.02, 0.42, seg(t, close + 0.4, end - 1.2)));
  const top = project(t, keys, 320, 182), eggAt = project(t, keys, egg.x, egg.y), few = project(t, keys, 330, 300);
  return {
    art: (
      <>
        <Cam t={t} keys={keys}>
          <Uterus paint={paint} />
          <ellipse cx="320" cy="256" rx="60" ry="66" fill={paint.url("copperGlow")} opacity={placed * (0.8 + 0.12 * Math.sin(t * 2))} />
          {/* Sperm in the uterus, slowed near the copper. */}
          {Array.from({ length: 9 }, (_, i) => {
            const slow = clamp01(0.2 + seg(t, open, close) * 0.95) * placed;
            const show = emergency ? 1 : last;
            return <Sperm key={i} x={320 + (i % 2 ? 1 : -1) * (13 + scatter(i, 31) * 17)} y={214 + i * 10.5 + Math.sin(t * 0.7 + i) * 2} t={t} i={i} angle={-90 + (scatter(i, 33) - 0.5) * 170} vigour={1 - slow} s={0.3} o={show * (1 - last * 0.25)} />;
          })}
          <g opacity={placed}>
            <Device kind="copper" />
          </g>
          {ions.map((path, i) => (
            <Flow key={i} t={t} path={path} kind="copper" count={4} start={(emergency ? 1.9 : 0.2) + (i % 12) * 0.24} gap={3.2} travel={2.5} s={0.3} />
          ))}
          <path d="M392 184C420 156 440 148 470 141" fill="none" stroke={INK.soft} strokeWidth="1.6" strokeDasharray="1 5" strokeLinecap="round" opacity={0.8 * last} />
          <Egg paint={paint} x={egg.x} y={egg.y} s={0.44} o={seg(t, close + 0.4, close + 1.1)} />
        </Cam>
        <Lens paint={paint} name="fluid" from={{ x: cavity.x, y: cavity.y, r: 24 }} to={{ x: 584, y: 300, r: 206 }} k={lens}>
          <CopperField paint={paint} t={t} from={open + 0.2} />
        </Lens>
      </>
    ),
    labels: [
      emergency ? label("Copper IUD in place", top.x, top.y - 66, pulse(t, 1.7, 2.2, open - 0.3, open + 0.2)) : label("Copper wire", 590, 300, 1 - seg(t, 1.2, 1.8)),
      ...(emergency ? [label("Sperm in the uterus", 320, 540, 1 - seg(t, 1.4, 1.9))] : [label("Inside the uterus", top.x, top.y - 66, pulse(t, 2.8, 3.3, open, open + 0.4))]),
      label("Sperm slowed, enlarged", 584, 540, pulse(t, open + 1, open + 1.5, close - 0.3, close)),
      label("Egg", eggAt.x + 8, eggAt.y - 62, pulse(t, close + 1.3, close + 1.8, end, end + 0.4)),
      label("Sperm held back", few.x, few.y + 120, pulse(t, close + 1.5, close + 2, end, end + 0.4)),
    ],
  };
}
export const copperIud: Scene = (t, paint) => copper(t, paint, false);
export const emergencyCopper: Scene = (t, paint) => copper(t, paint, true);
