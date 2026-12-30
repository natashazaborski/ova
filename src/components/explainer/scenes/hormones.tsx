"use client";

import { memo, type ReactNode } from "react";
import { clamp01, lerp, lin, pulse, route, scatter, seg, type CameraKey, type Pt } from "@/lib/explainer/motion";
import { PillPackObject } from "../../art/objects";
import { At, AXIS, Cam, Cells, Fade, Flow, GlandAndOvary, H, INK, inView, JOIN, Lens, LhLine, Mucus, NEXT, Ovary, pastJoin, project, Signal, Skin, SKIN_VESSEL, Sperm, SURFACE, taper, TaperedVessel, Uterus, Vessel, W, type Label, type Paint, type Scene } from "../kit";

const label = (text: string, x: number, y: number, show: number): Label => ({ text, x, y, show });

/* ---------- The story every method in the blood shares ---------- */

/** When each part starts. The registry's steps use the same moments. */
const AT = { messenger: 7, ovary: 13.5, outcome: 20.5, end: 28 };

/** From the local picture, along the vessel, to the gland, then in on the ovary. */
const journey: CameraKey[] = [
  { t: AT.messenger - 0.4, x: 400, y: 300, z: 1 },
  { t: AT.messenger + 1.7, x: NEXT + 400, y: 292, z: 1 },
  { t: AT.ovary, x: NEXT + 400, y: 292, z: 1 },
  { t: AT.ovary + 1.7, x: NEXT + 590, y: 414, z: 1.72 },
];

const climb = Array.from({ length: 6 }, (_, i) => route([[330 + scatter(i, 2) * 12, 250], [356, 216], [386, 190], [412, 170], [440, 150], [468 + i * 8, 141 + (i % 2 ? 4 : -3)]]));

/** Sperm in the tube, and a dotted space where an egg could have been. */
function NoEgg({ t, paint }: { t: number; paint: Paint }) {
  const from = AT.outcome;
  return (
    <g transform={`translate(${W / 2} ${H / 2}) scale(1.75) translate(-438 -224)`}>
      <Uterus paint={paint} lining={0.5} />
      {/* The way through the wall, so nothing crosses solid tissue. */}
      <g fill="none" strokeLinecap="round">
        <path d="M372 203C386 192 396 183 412 170" stroke="#BE7F7A" strokeWidth="13" />
        <path d="M372 203C386 192 396 183 412 170" stroke="#F6DEDA" strokeWidth="9" />
      </g>
      {climb.map((way, i) => {
        const u = seg(t, from + 0.3 + i * 0.25, from + 3.6 + i * 0.25), p = way.at(u);
        return <Sperm key={i} x={p.x + Math.sin(t * 1.1 + i) * 1.2} y={p.y + Math.sin(t * 1.7 + i * 2) * 1.1} t={t} i={i} angle={p.angle + Math.sin(t + i) * 8} vigour={0.85} s={0.3} o={Math.min(1, u * 6)} />;
      })}
      <circle cx="542" cy="160" r={9 + Math.sin(t * 2) * 0.5} fill="#fff" fillOpacity=".75" stroke={INK.teal} strokeWidth="1.8" strokeDasharray="3 3.500" opacity={seg(t, from + 2, from + 3)} />
    </g>
  );
}

type Local = { art: ReactNode; labels: Label[] };

/** Joins a method's own opening to the shared story. */
function throughBlood(t: number, paint: Paint, keys: CameraKey[], enters: number, local: Local): ReturnType<Scene> {
  const last = seg(t, AT.outcome - 0.3, AT.outcome + 0.5);
  const at = (x: number, y: number) => project(t, keys, NEXT + x, y);
  const gland = at(AXIS.gland.x + 254, 150), brain = at(AXIS.gland.x, 46), ovary = at(AXIS.ovary.x, 512), stays = at(AXIS.ovary.x + 34, 348), vessel = at(82, 512);
  const near = (from: number, to: number) => pulse(t, from, from + 0.6, to, to + 0.5);
  return {
    art: (
      <>
        {last < 1 && (
          <g opacity={1 - last}>
            <Cam t={t} keys={keys}>
              {local.art}
              {inView(t, keys, NEXT - 60, NEXT + 1000) && (
                <At x={NEXT}>
                  <GlandAndOvary paint={paint} t={t} state={{ arrive: enters, lh: null, ovary: { growth: 0.34, others: 0.2, held: seg(t, AT.ovary + 1, AT.ovary + 2.4) } }} />
                </At>
              )}
            </Cam>
          </g>
        )}
        {last > 0 && <g opacity={last}><NoEgg t={t} paint={paint} /></g>}
      </>
    ),
    labels: [
      ...local.labels,
      label("Pituitary gland", gland.x, gland.y, near(AT.messenger + 1.5, AT.ovary)),
      label("Bottom of the brain", brain.x, brain.y, near(AT.messenger + 1.5, AT.ovary)),
      label("Blood vessel", vessel.x + 20, vessel.y, near(AT.messenger + 1.7, AT.ovary)),
      label("Ovary", ovary.x, ovary.y + 26, near(AT.messenger + 1.7, AT.outcome - 0.4)),
      label("Egg stays here", stays.x, stays.y, near(AT.ovary + 1.4, AT.outcome - 0.4)),
      label("Sperm", 420, 82, near(AT.outcome + 2.2, AT.end)),
      label("No egg here", 610, 270, near(AT.outcome + 2.2, AT.end)),
      label("Uterus", 180, 330, near(AT.outcome + 0.6, AT.end)),
    ],
  };
}

/* ---------- The science version ---------- */

/** A quick rise of LH, then back down. The shape is an example only. */
const usualLh = (t: number) => 0.21 + 0.79 * Math.min(seg(t, 3.2, 5.6), 1 - seg(t, 6.1, 8));
const heldLh = () => 0.21;

function science(t: number, paint: Paint, noun: string): ReturnType<Scene> {
  const held = t >= 11;
  // One example clears before the next begins, so the egg never seems to go back.
  const show = held ? seg(t, 11.05, 11.8) : 1 - seg(t, 10.4, 10.95);
  const keys: CameraKey[] = [{ t: 18.5, x: 400, y: 292, z: 1 }, { t: 20.2, x: 590, y: 414, z: 1.72 }, { t: 25, x: 590, y: 414, z: 1.72 }];
  const last = seg(t, 24.7, 25.6), lens = seg(t, 25.4, 26.6);
  const near = (from: number, to: number) => pulse(t, from, from + 0.5, to, to + 0.4);
  const both = Math.max(near(0.2, 10.4), near(11.4, 18.4));
  const stays = project(t, keys, AXIS.ovary.x + 34, 348);
  return {
    art: (
      <>
        {last < 1 && (
          <g opacity={(1 - last) * show}>
            <Cam t={t} keys={keys}>
              <GlandAndOvary
                paint={paint}
                t={t}
                state={held
                  ? { arrive: 5, lh: heldLh, ovary: { growth: 0.34, others: 0.2, held: seg(t, 13.5, 15) } }
                  : { arrive: null, lh: usualLh, ovary: { growth: lerp(0.62, 1, seg(t, 0.5, 6.6)), others: 0.3, release: lin(t, 7.6, 10.2) * 0.92 } }}
              />
              <LhLine t={t} from={held ? 11.6 : 0.6} to={held ? 17.6 : 9.4} level={held ? heldLh : usualLh} ghost={held ? (at) => usualLh(0.6 + ((at - 11.6) / 6) * 8.8) : undefined} />
            </Cam>
          </g>
        )}
        {last > 0 && (
          <g opacity={last}>
            <At x={-88} y={-22} s={1.02}>
              <Uterus paint={paint} lining={seg(t, 27.5, 31)} />
            </At>
            <Lens paint={paint} name="mucus" from={{ x: 238, y: 360, r: 27 }} to={{ x: 570, y: 300, r: 206 }} k={lens}>
              <Mucus paint={paint} t={t - 13} thickens={[14.2, 17]} from={9.5} />
            </Lens>
          </g>
        )}
      </>
    ),
    labels: [
      label(held ? `Example: with ${noun}` : `Example: without ${noun}`, 400, 574, Math.max(near(-1, 10.3), near(11.3, 18.4))),
      label("Pituitary gland", AXIS.gland.x + 196, 152, both),
      label("LH in the blood", 668, 32, both),
      label(held ? "Only a little LH" : "LH", held ? 366 : 380, held ? 262 : 262, both),
      label(`Hormones from ${noun}`, 172, 506, near(11.8, 18.4)),
      label("The egg comes out", 668, 236, near(8.4, 10.3)),
      label("Egg stays here", stays.x, stays.y, near(19.6, 24.6)),
      label("Fluid at the cervix, enlarged", 570, 542, near(26.3, 33)),
      label("Thinner lining", 220, 60, near(29, 33)),
    ],
  };
}
export const sciencePill: Scene = (t, paint) => science(t, paint, "the pill");
export const sciencePatch: Scene = (t, paint) => science(t, paint, "the patch");
export const scienceRing: Scene = (t, paint) => science(t, paint, "the ring");
export const scienceShot: Scene = (t, paint) => science(t, paint, "the shot");
export const scienceImplant: Scene = (t, paint) => science(t, paint, "the implant");

/* ---------- Patch ---------- */

const PATCH_VESSEL: Pt[] = [[-60, 446], [60, 474], [170, 474], [300, 432], [420, 402], [540, 424], [680, 466], [860, 470], JOIN];
const patchVessel = pastJoin(PATCH_VESSEL);
/** Narrows after the skin, so it meets the next vessel at the same width. */
const patchShape = taper(patchVessel, 66, 46, 0.68);
/** Each marker leaves the patch, crosses the skin, and enters the vessel. */
const patchRoutes = Array.from({ length: 9 }, (_, i) => {
  const x = 262 + i * 30 + (scatter(i) - 0.5) * 10, enters = x < 330 ? 4 : x < 450 ? 5 : 6, [vx, vy] = PATCH_VESSEL[enters];
  const down: Pt[] = [[x, SURFACE + 2], [x + (scatter(i, 2) - 0.5) * 14, SURFACE + 70], [lerp(x, vx, 0.35), SURFACE + 140], [lerp(x, vx, 0.75), vy - 22]];
  return { crossing: route(down).length, path: route([...down, ...PATCH_VESSEL.slice(enters)]) };
});

const PatchOnSkin = memo(function PatchOnSkin({ paint }: { paint: Paint }) {
  const y = SURFACE;
  return (
    <g strokeLinejoin="round">
      <path d={`M214 ${y - 13}Q206 ${y - 1} 222 ${y - 1}H508Q524 ${y - 1} 534 ${y - 11}L596 ${y - 78}Q603 ${y - 86} 600 ${y - 95}Z`} fill="#CB8F6B" />
      <path d={`M306 ${y - 100}Q314 ${y - 106} 326 ${y - 106}H584Q606 ${y - 106} 596 ${y - 90}L528 ${y - 16}Q520 ${y - 8} 508 ${y - 8}H224Q208 ${y - 8} 218 ${y - 20}Z`} fill={paint.url("patch")} stroke="#DDA57F" strokeWidth="2" />
      <path d={`M328 ${y - 92}H572L506 ${y - 22}H244Z`} fill="none" stroke="#FFFDF6" strokeWidth="2.600" strokeDasharray="8 6" strokeLinecap="round" />
    </g>
  );
});

function patchScene(t: number, paint: Paint, pointers: boolean): ReturnType<Scene> {
  const keys: CameraKey[] = [{ t: 0, x: 400, y: 300, z: 1 }, ...journey];
  const on = project(t, keys, 420, 52), vessel = project(t, keys, 128, 378), hormones = project(t, keys, 640, 316);
  const near = pulse(t, -1, -0.5, 6.4, 7.2), touch = PATCH_VESSEL[2];
  return throughBlood(t, paint, keys, 4.6, {
    art: (
      <>
        {inView(t, keys, -100, 900) && <Skin paint={paint} />}
        <TaperedVessel shape={patchShape} />
        <Cells t={t} path={patchVessel} count={20} seconds={11} spread={26} size={1.25} />
        <PatchOnSkin paint={paint} />
        <g stroke={INK.plum} strokeWidth="1.800" fill="none" opacity={pointers ? near : 0}>
          <path d={`M160 392L${touch[0] + 20} ${touch[1] - 18}`} />
          <path d="M572 316H528L492 300" opacity={seg(t, 1.4, 2)} />
        </g>
        {patchRoutes.concat(patchRoutes, patchRoutes).map(({ path, crossing }, i) => {
          const began = ((i * 5) % 9) * 0.34 + Math.floor(i / 9) * 3 - 1.2;
          const far = Math.max(0, t - began) * 92, u = far / path.length;
          if (far <= 0 || u >= 1) return null;
          const p = path.at(u), tail = path.at(Math.max(0, far - 34) / path.length);
          return (
            <g key={i}>
              {far < crossing + 10 && <path d={`M${tail.x} ${tail.y}L${p.x} ${p.y}`} stroke={INK.progestin} strokeWidth="2.200" strokeDasharray="4 5" strokeLinecap="round" />}
              <Signal kind="hormone" x={p.x} y={p.y} s={1.1} o={Math.min(1, far / 14, ((1 - u) * path.length) / 20)} />
            </g>
          );
        })}
      </>
    ),
    labels: [label("Patch", on.x, on.y, near), label("Blood vessel", vessel.x, vessel.y, near), label("Hormones", hormones.x, hormones.y, pulse(t, 1.4, 2, 6.4, 7))],
  });
}
export const patch: Scene = (t, paint) => patchScene(t, paint, true);
/** Without lines to its labels, for places that show the drawing alone. */
export const patchAlone: Scene = (t, paint) => patchScene(t, paint, false);

/* ---------- Pills: shared body and digestive route ---------- */

const GUT_PATH: Pt[] = [[400, 372], [330, 398], [402, 410], [474, 404], [478, 436], [400, 440], [326, 446], [330, 480], [402, 478], [470, 484]];
const gut = route(GUT_PATH);
const pillPath = route([[150, 336], [214, 210], [320, 112], [394, 104], [402, 176], [412, 258], [452, 306]]);
/** The vein from the gut to the liver. Hormones are only ever inside something. */
const PORTAL: Pt[] = [[366, 484], [366, 443], [367, 403], [366, 384], [364, 350], [356, 318]];
const portal = route(PORTAL);
const absorbed = ([
  [3, [452, 306], [440, 344], [408, 362], [398, 373]],
  [2, [452, 306], [440, 344], [408, 362], [398, 373], [352, 386], [334, 397]],
  [2, [452, 408], [402, 410]],
  [1, [462, 438], [402, 440]],
  [1, [330, 456], [342, 445]],
  [0, [448, 481], [402, 478]],
] as [number, ...Pt[]][]).map(([joins, ...inGut]) => [...inGut, ...PORTAL.slice(joins)]);
const toBrain = absorbed.map((p) => route([...p, [384, 268], [420, 226], [520, 226], [650, 300], [770, 400], [880, 456], JOIN]));
const toLiver = absorbed.map((p) => route([...p, [334, 306], [316, 304]]));
const toPelvis = absorbed.map((p) => route([...p, [384, 268], [404, 250], [404, 340], [402, 440], [400, 520], [400, 552]]));
const outflow = route([[362, 312], [384, 268], [420, 226], [520, 226], [650, 300], [770, 400], [880, 456], JOIN]);
const outShape = taper(pastJoin([[362, 312], [384, 268], [420, 226], [520, 226], [650, 300], [770, 400], [880, 456], JOIN]), 20, 44, 0.3);
const downflow = route([[362, 312], [384, 268], [404, 250], [404, 340], [402, 440], [400, 530]]);

/** The womb inside the body, small enough to zoom into. */
const PELVIS = { x: 336, y: 492, s: 0.2 };
const inPelvis = (x: number, y: number) => ({ x: PELVIS.x + x * PELVIS.s, y: PELVIS.y + y * PELVIS.s });

const Body = memo(function Body({ paint }: { paint: Paint }) {
  return (
      <path
        d="M400 14C436 14 458 40 458 76C458 102 448 122 434 134V160C470 174 528 180 550 216C566 246 566 310 562 372L552 640H248L238 372C234 310 234 246 250 216C272 180 330 174 366 160V134C352 122 342 102 342 76C342 40 364 14 400 14Z"
        fill={paint.url("body")}
        stroke="#D2B39F"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
  );
});

/** Food pipe, stomach, gut and liver. The vessel passes behind the liver. */
const Organs = memo(function Organs({ paint, children }: { paint: Paint; children: ReactNode }) {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M400 104C402 150 402 200 412 256" fill="none" stroke="#C98C80" strokeWidth="15" />
      <path d="M400 104C402 150 402 200 412 256" fill="none" stroke="#EDC0B4" strokeWidth="9" />
      <path d="M412 250C440 240 492 256 494 300C496 344 446 362 412 366C398 368 394 356 402 350C430 340 442 322 432 304C424 290 408 280 412 250Z" fill={paint.url("gut")} stroke="#C08A7F" strokeWidth="2" />
      <path d={gut.d} fill="none" stroke="#BF867B" strokeWidth="27" />
      <path d={gut.d} fill="none" stroke="#EBBBAE" strokeWidth="22" />
      <path d={gut.d} fill="none" stroke="#F6D9D0" strokeWidth="8" opacity=".8" />
      <Vessel d={portal.d} w={15} />
      {children}
      <path d="M292 268C330 250 400 254 424 270C420 300 392 322 356 330C326 338 296 344 288 326C282 306 284 284 292 268Z" fill={paint.url("liver")} stroke="#8E554E" strokeWidth="2" opacity=".93" />
      <path d="M306 280C334 268 372 266 398 272" fill="none" stroke="#E3B1A5" strokeWidth="5" opacity=".7" />
    </g>
  );
});

const Pack = memo(function Pack({ kind }: { kind: "combined" | "mini" }) {
  return <PillPackObject kind={kind} />;
});

function Pill({ t, paint, sage }: { t: number; paint: Paint; sage?: boolean }) {
  const u = seg(t, 0.4, 2.3), p = pillPath.at(u), gone = seg(t, 2.2, 2.9);
  if (gone >= 1) return null;
  const s = lerp(1.5, 0.95, u);
  return (
    <g transform={`translate(${p.x} ${p.y}) rotate(${u * 200}) scale(${s * (1 - gone * 0.6)})`} opacity={1 - gone}>
      {sage ? <rect x="-10" y="-7" width="20" height="14" rx="7" fill="#9DB9AA" stroke="#6F8D7D" strokeWidth="1.5" /> : <circle r="9" fill="#DBA6AD" stroke="#B67883" strokeWidth="1.5" />}
      <path d="M-5-3A6 6 0 0 1 1-5.5" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle r="1" fill={paint.url("egg")} opacity="0" />
    </g>
  );
}

export const combinedPill: Scene = (t, paint) => {
  const keys: CameraKey[] = [
    { t: 0.5, x: 330, y: 300, z: 1 },
    { t: 2.6, x: 396, y: 360, z: 1.75 },
    { t: 5.9, x: 396, y: 350, z: 1.75 },
    { t: 7.2, x: 650, y: 330, z: 1.25 },
    ...journey.slice(1),
  ];
  const intestine = project(t, keys, 402, 520), blood = project(t, keys, 552, 196);
  return throughBlood(t, paint, keys, 5.2, {
    art: (
      <>
        <Body paint={paint} />
        <Organs paint={paint}>
          <TaperedVessel shape={outShape} />
        </Organs>
        <Cells t={t} path={outflow} count={26} seconds={7} spread={7} size={0.6} o={0.6 * seg(t, 1.5, 3)} />
        <At x={136} y={390} s={1.02} r={-7}>
          <Pack kind="combined" />
        </At>
        <Pill t={t} paint={paint} />
        {toBrain.map((path, i) => (
          <Flow key={i} t={t} path={path} kind="hormone" count={4} start={2.4 + i * 0.16} gap={1.05} travel={4.6} s={0.62} />
        ))}
        {/* The liver breaks some of it down, so these go no further. */}
        {toLiver.map((path, i) => {
          const u = lin(t, 2.5 + i * 0.2, 4.3 + i * 0.2), p = path.at(u);
          return <Signal key={i} kind="hormone" x={p.x + (i * 7 - 18) * u ** 6} y={p.y + (i % 3) * 5 * u ** 6} s={0.62 * (1 - seg(t, 4.1 + i * 0.2, 4.8 + i * 0.2) * 0.7)} o={Math.min(1, u * 10) * (1 - seg(t, 4.1 + i * 0.2, 4.8 + i * 0.2))} />;
        })}
      </>
    ),
    labels: [label("Gut", intestine.x, intestine.y, pulse(t, 2.3, 2.8, 5.9, 6.4)), label("Blood vessel", blood.x, blood.y, pulse(t, 3, 3.5, 5.9, 6.4))],
  });
};

/* ---------- Progestin-only pill ---------- */

function miniPill(t: number, paint: Paint, usuallyStops: boolean) {
  const keys: CameraKey[] = [
    { t: 0.4, x: 330, y: 300, z: 1 },
    { t: 2.2, x: 396, y: 380, z: 1.5 },
    { t: 3.2, x: 398, y: 420, z: 1.5 },
    { t: 4.9, x: 446, y: 548, z: 4.3 },
    { t: 9.8, x: 446, y: 548, z: 4.3 },
    { t: 11, x: 452, y: 540, z: 3.9 },
  ];
  const cervix = inPelvis(320, 374), c = project(t, keys, cervix.x, cervix.y);
  const side = inPelvis(508, 262), v = project(t, keys, side.x, side.y);
  const open = seg(t, 5, 6.1) * (1 - seg(t, 9.8, 10.5));
  const last = seg(t, 10.4, 11.5);
  const cycle = (release: number, growth: number, held: number) => ({ growth, release, held, others: 0.2 });
  const grown = lerp(0.3, 0.92, seg(t, 10.8, 12.6)), out = lin(t, 12.7, 14.3);
  return {
    art: (
      <>
        <Cam t={t} keys={keys}>
          <Body paint={paint} />
          {/* The rest of the body steps back as the view closes in. */}
          <g opacity={1 - seg(t, 3.3, 4.3) * 0.94}>
            <Organs paint={paint}>
              <Vessel d={downflow.d} w={16} />
            </Organs>
          </g>
          <At x={PELVIS.x} y={PELVIS.y} s={PELVIS.s}>
            <Uterus paint={paint} lining={0.4} />
          </At>
          <Cells t={t} path={downflow} count={11} seconds={4} spread={6} size={0.55} o={0.6 * (1 - seg(t, 3.2, 4))} />
          <At x={136} y={390} s={1.02} r={-7}>
            <Pack kind="mini" />
          </At>
          <Pill t={t} paint={paint} sage />
          {toPelvis.map((path, i) => (
            <Flow key={i} t={t} path={path} kind="hormone" count={2} start={2 + i * 0.12} gap={0.7} travel={2.6} s={lerp(0.62, 0.28, seg(t, 3.4, 4.8))} o={1 - seg(t, 3.5, 4.3)} />
          ))}
        </Cam>
        <Lens paint={paint} name="mucus" from={{ x: c.x, y: c.y, r: 26 }} to={{ x: 560, y: 300, r: 212 }} k={open}>
          <Mucus paint={paint} t={t} thickens={[6.7, 8.5]} from={3.4} />
          {Array.from({ length: 7 }, (_, i) => (
            <Signal key={i} kind="hormone" x={(i % 2 ? 1 : -1) * lerp(180, 104, seg(t, 5.6 + i * 0.12, 7 + i * 0.12))} y={-150 + i * 50} s={1.35} o={pulse(t, 5.5 + i * 0.12, 6 + i * 0.12, 7.6 + i * 0.1, 8.4 + i * 0.1)} />
          ))}
        </Lens>
        {usuallyStops ? (
          <Lens paint={paint} name="ovary" from={{ x: v.x, y: v.y, r: 40 }} to={{ x: 505, y: 292, r: 232 }} k={last}>
            <At x={-14} y={18} s={0.98}>
              <Ovary paint={paint} t={t} tube={false} state={{ growth: 0.34, others: 0.2, held: seg(t, 11.4, 12.4) }} />
            </At>
          </Lens>
        ) : (
          <>
            <Lens paint={paint} name="held" from={{ x: v.x, y: v.y, r: 40 }} to={{ x: 236, y: 196, r: 168 }} k={last}>
              <At x={-8} y={22} s={0.92}>
                <Ovary paint={paint} t={t} tube={false} state={cycle(0, 0.34, seg(t, 11.4, 12.4))} />
              </At>
            </Lens>
            <Lens paint={paint} name="released" from={{ x: v.x, y: v.y, r: 40 }} to={{ x: 566, y: 372, r: 200 }} k={last}>
              <At x={-34} y={42} s={0.78}>
                <Ovary paint={paint} t={t + 2} state={cycle(out, grown, 0)} />
              </At>
            </Lens>
          </>
        )}
      </>
    ),
    labels: [
      label("Cervix", c.x - 74, c.y + 58, pulse(t, 4.9, 5.4, 9.7, 10.1)),
      label("Fluid at the cervix, enlarged", 560, 546, pulse(t, 5.9, 6.4, 9.6, 9.9)),
      ...(usuallyStops
        ? [label("Egg stays in the ovary", 505, 556, pulse(t, 11.6, 12.1, 14.8, 15.1))]
        : [label("One cycle: egg stays", 236, 388, pulse(t, 11.4, 11.9, 14.8, 15.1)), label("Another: egg released", 566, 584, pulse(t, 11.8, 12.3, 14.8, 15.1))]),
    ],
  };
}
export const miniNorethindrone: Scene = (t, paint) => miniPill(t, paint, false);
export const miniDrospirenone: Scene = (t, paint) => miniPill(t, paint, true);

/* ---------- Shot ---------- */

const MuscleBlock = memo(function MuscleBlock({ paint }: { paint: Paint }) {
  return (
    <Fade paint={paint} name="muscle">
      <rect x="-60" y="166" width="960" height="130" fill={paint.url("dermis")} />
      <rect x="-60" y="166" width="960" height="46" fill={paint.url("epidermis")} />
      <path d="M-60 166H900" stroke="#DFA883" strokeWidth="3" />
      <path d="M-60 288H900V372H-60Z" fill="#EBCF9F" />
      {Array.from({ length: 16 }, (_, i) => (
        <ellipse key={i} cx={-28 + i * 62} cy={330 + (i % 2) * 7} rx="37" ry="36" fill={paint.url("fat")} stroke="#DDBE8A" strokeWidth="1.6" />
      ))}
      <path d="M-60 368H900V640H-60Z" fill={paint.url("muscle")} />
      <path d="M-60 368H900" stroke="#F1D9D0" strokeWidth="6" />
      {Array.from({ length: 7 }, (_, row) => (
        <g key={row}>
          <path d={`M-60 ${396 + row * 36}C140 ${384 + row * 36} 330 ${410 + row * 36} 520 ${394 + row * 36}S840 ${402 + row * 36} 900 ${396 + row * 36}`} fill="none" stroke="#A85F63" strokeWidth="3" opacity=".55" />
          <path d={`M-60 ${407 + row * 36}C140 ${396 + row * 36} 330 ${421 + row * 36} 520 ${405 + row * 36}S840 ${413 + row * 36} 900 ${407 + row * 36}`} fill="none" stroke="#EAB4AE" strokeWidth="7" opacity=".4" />
        </g>
      ))}
    </Fade>
  );
});

const shotVessel = pastJoin([[-60, 566], [120, 560], [300, 572], [460, 562], [620, 548], [760, 510], [880, 478], JOIN]);
const shotRoutes = Array.from({ length: 10 }, (_, i) => {
  const a = Math.PI * (0.06 + 0.88 * (i / 9));
  const from: Pt = [372 + Math.cos(a) * 58, 452 + Math.sin(a) * 40];
  return route([from, [372 + Math.cos(a) * 112, 452 + Math.sin(a) * 74], [lerp(from[0], 470, 0.5) + 30, 558], [620, 548], [760, 510], [880, 478], JOIN]);
});

export const shot: Scene = (t, paint) => {
  const keys: CameraKey[] = [{ t: 0.6, x: 400, y: 320, z: 1.06 }, { t: 2.4, x: 400, y: 420, z: 1.42 }, { t: 6.2, x: 410, y: 420, z: 1.42 }, ...journey.slice(1)];
  const size = lerp(1, 0.68, lin(t, 1.4, 8)), months = lin(t, 1.4, 6.2);
  const depot = project(t, keys, 372, 344), when = project(t, keys, 606, 350);
  return throughBlood(t, paint, keys, 5.4, {
    art: (
      <>
        {inView(t, keys, -100, 900) && <MuscleBlock paint={paint} />}
        <Vessel d={shotVessel.d} w={44} cap="butt" />
        <Cells t={t} path={shotVessel} count={24} seconds={9} spread={17} size={0.9} />
        <g transform={`translate(372 452) scale(${size})`}>
          <ellipse rx="128" ry="86" fill={paint.url("depot")} opacity=".7" />
          <path d="M-86 6C-92-26-58-52-20-50C18-62 74-46 86-12C98 18 72 48 30 50C-10 62-78 44-86 6Z" fill="#F7F1FA" stroke="#C6B1D8" strokeWidth="2.5" />
          {Array.from({ length: 19 }, (_, i) => {
            const a = i * 2.4, r = 12 * Math.sqrt(i);
            return <Signal key={i} kind="hormone" x={Math.cos(a) * r * 1.35} y={Math.sin(a) * r * 0.8} s={0.72} o={1 - seg(t, 1.2 + (18 - i) * 0.36, 2 + (18 - i) * 0.36) * 0.75} />;
          })}
        </g>
        {shotRoutes.map((path, i) => (
          <Flow key={i} t={t} path={path} kind="hormone" count={3} start={1.1 + i * 0.27} gap={2.6} travel={4.8} s={0.92} />
        ))}
        {/* Three months, filling slowly. */}
        <g transform="translate(606 440)" opacity={pulse(t, 0.8, 1.4, 6.2, 6.8)}>
          <circle r="42" fill="#fff" opacity=".94" />
          {[0, 1, 2].map((m) => {
            const from = -Math.PI / 2 + (m * Math.PI * 2) / 3 + 0.12, span = ((Math.PI * 2) / 3 - 0.24) * clamp01(months * 3 - m);
            const at = (a: number) => `${Math.cos(a) * 29} ${Math.sin(a) * 29}`;
            return (
              <g key={m} fill="none" strokeWidth="9" strokeLinecap="round">
                <path d={`M${at(from)}A29 29 0 0 1 ${at(from + (Math.PI * 2) / 3 - 0.24)}`} stroke="#E9E4F2" />
                {span > 0.02 && <path d={`M${at(from)}A29 29 0 0 1 ${at(from + span)}`} stroke={INK.progestin} />}
              </g>
            );
          })}
        </g>
      </>
    ),
    labels: [label("Stored in the muscle", depot.x, depot.y, pulse(t, -1, -0.5, 6.2, 6.7)), label("Months pass", when.x, when.y + 28, pulse(t, 1.2, 1.8, 6.2, 6.7))],
  });
};

/* ---------- Implant ---------- */

const rodRoutes = Array.from({ length: 12 }, (_, i) => {
  const x = 262 + i * 25;
  return route([[x, 322], [x + (scatter(i) - 0.5) * 26, 372], [lerp(x, x + 60, 0.7), 440], [x + 90, 484], [720, 478], [860, 470], JOIN]);
});

const Arm = memo(function Arm({ paint }: { paint: Paint }) {
  return (
    <g strokeLinejoin="round">
      <path d="M-80 150C40 96 130 120 230 158C330 194 470 190 620 184C720 180 800 176 900 168V430C800 432 720 440 610 440C470 442 340 456 240 470C120 486 40 560-80 600Z" fill={paint.url("body")} stroke="#CFAE9A" strokeWidth="3" />
      <path d="M150 470C168 430 176 380 168 330" fill="none" stroke="#CFA48C" strokeWidth="4" strokeLinecap="round" opacity=".7" />
      <path d="M690 236C712 270 712 330 692 372" fill="none" stroke="#CFA48C" strokeWidth="4" strokeLinecap="round" opacity=".6" />
      <path d="M250 214C360 240 480 236 600 226" fill="none" stroke="#FBEFE6" strokeWidth="26" strokeLinecap="round" opacity=".7" />
      <path d="M370 303H430" stroke="#A98C7C" strokeWidth="8" strokeLinecap="round" opacity=".35" />
      <path d="M370 300H430" stroke="#FFFDF9" strokeWidth="6.4" strokeLinecap="round" />
      <circle cx="400" cy="300" r="56" fill="none" stroke={INK.teal} strokeWidth="2" opacity=".7" />
    </g>
  );
});

export const implant: Scene = (t, paint) => {
  const zoom = seg(t, 1.1, 2.9);
  const outer: CameraKey[] = [{ t: 1.1, x: 400, y: 300, z: 1 }, { t: 2.9, x: 400, y: 300, z: 5 }];
  // The same move, seen from inside the skin at a fifth of the scale.
  const keys: CameraKey[] = [{ t: 1.1, x: 400, y: 300, z: 0.2 }, { t: 2.9, x: 400, y: 300, z: 1 }, ...journey];
  const near = seg(t, 2.2, 2.8), rod = project(t, keys, 400, 240), vessel = project(t, keys, 170, 530);
  const inside = throughBlood(t, paint, keys, 5.2, {
    art: (
      <>
        {inView(t, keys, -100, 900) && <Skin paint={paint} />}
        <Vessel d={SKIN_VESSEL.d} w={46} cap="butt" />
        <Cells t={t} path={SKIN_VESSEL} count={24} seconds={8} spread={22} />
        <ellipse cx="400" cy="306" rx="196" ry="46" fill={paint.url("glow")} opacity={0.5 + 0.2 * Math.sin(t * 1.8)} />
        <rect x="250" y="286" width="300" height="34" rx="17" fill={INK.plum} opacity=".14" transform="translate(0 7)" />
        <rect x="250" y="284" width="300" height="34" rx="17" fill={paint.url("silicone")} stroke="#BBA99C" strokeWidth="1.6" />
        <path d="M268 292H530" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
        {rodRoutes.map((path, i) => (
          <Flow key={i} t={t} path={path} kind="hormone" count={3} start={2.5 + ((i * 5) % 12) * 0.2} gap={2.5} travel={4.6} s={0.92} />
        ))}
      </>
    ),
    labels: [label("Implant under the skin", rod.x, rod.y, pulse(t, 2.9, 3.4, 6.3, 6.8)), label("Blood vessel", vessel.x, vessel.y + 6, pulse(t, 3.2, 3.7, 6.3, 6.8))],
  });
  return {
    art: (
      <>
        {near < 1 && (
          <g opacity={1 - near}>
            <Cam t={t} keys={outer}>
              <Arm paint={paint} />
            </Cam>
          </g>
        )}
        <g opacity={near}>{inside.art}</g>
      </>
    ),
    labels: [label("Upper arm", 400, 92, 1 - zoom), ...inside.labels],
  };
};

/* ---------- Ring ---------- */

const RING_AT: Pt = [452, 334];

const SideView = memo(function SideView({ paint }: { paint: Paint }) {
  const canal = "M452 296C462 344 486 402 520 470C536 502 548 540 552 620";
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M150-40C96 60 86 170 118 280C142 366 214 430 300 470C352 494 390 540 404 640H700C760 520 770 400 730 290C700 200 704 80 730-40Z" fill={paint.url("body")} stroke="#CFAE9A" strokeWidth="3" />
      <path d="M212 330C220 286 282 270 322 292C354 312 350 356 318 376C282 396 206 384 212 330Z" fill="#F4E8DA" stroke="#D9C2AB" strokeWidth="2.5" />
      <path d="M640 80C600 160 640 230 610 300C592 350 610 420 628 640" fill="none" stroke="#DDB9A5" strokeWidth="58" opacity=".75" />
      <path d="M640 80C600 160 640 230 610 300C592 350 610 420 628 640" fill="none" stroke="#F0DACB" strokeWidth="40" opacity=".75" />
      <path d={canal} fill="none" stroke="#B97C82" strokeWidth="78" />
      <path d={canal} fill="none" stroke="#D69B9F" strokeWidth="73" />
      <path d={canal} fill="none" stroke="#F3DAD8" strokeWidth="40" />
      <path d="M470 300C486 276 482 246 452 228C410 170 322 148 268 180C222 208 226 256 270 268C330 282 380 276 414 296C432 318 456 320 470 300Z" fill={paint.url("organ")} stroke="#AE6B6F" strokeWidth="2.5" />
      <path d="M458 284C430 252 350 212 286 216C330 236 408 262 442 298Z" fill={paint.url("lining")} />
      <path d="M456 288C420 256 356 228 306 222" fill="none" stroke="#F6E3E0" strokeWidth="5" />
    </g>
  );
});

const RingSide = ({ paint, front }: { paint: Paint; front: boolean }) => (
  <g transform={`translate(${RING_AT[0]} ${RING_AT[1]}) rotate(-18)`} fill="none" strokeLinecap="round">
    {front ? (
      <>
        <path d="M-37 0A37 15 0 0 0 37 0" stroke="#A9988C" strokeWidth="13" />
        <path d="M-37 0A37 15 0 0 0 37 0" stroke={paint.url("silicone")} strokeWidth="11" />
        <path d="M-37 0A37 15 0 0 0 37 0" stroke="#fff" strokeWidth="3.5" />
      </>
    ) : (
      <>
        <path d="M-37 0A37 15 0 0 1 37 0" stroke="#A9988C" strokeWidth="13" />
        <path d="M-37 0A37 15 0 0 1 37 0" stroke="#E6DAD0" strokeWidth="11" />
      </>
    )}
  </g>
);

/** The ring close up: part of one true circle, running off both sides. */
const RING_NEAR = "M-200-318A617 617 0 0 0 1000-318", RING_SHINE = "M-180-318A597 597 0 0 0 980-318";

const Wall = memo(function Wall({ paint }: { paint: Paint }) {
  let top = "M-60 206";
  for (let x = -60; x < 860; x += 86) top += `C${x + 18} 176 ${x + 34} 176 ${x + 46} 204C${x + 56} 228 ${x + 74} 226 ${x + 86} 206`;
  return (
    <Fade paint={paint} name="wall">
      <rect x="-60" y="-80" width="920" height="320" fill="#FBF1EC" />
      <path d={`${top}V640H-60Z`} fill="#D69B9F" />
      <path d={`${top}V300H-60Z`} fill="#EDC3C0" />
      <path d={top} fill="none" stroke="#BE7F84" strokeWidth="3.5" />
      <path d="M-60 300C100 288 260 312 420 300S760 292 880 302" fill="none" stroke="#C98990" strokeWidth="2.5" opacity=".6" />
      <g stroke="#C08087" strokeWidth="2.2" fill="none" opacity=".45" strokeLinecap="round">
        {Array.from({ length: 30 }, (_, i) => {
          const x = -40 + scatter(i, 2) * 800, y = 330 + scatter(i, 6) * 250;
          return <path key={i} d={`M${x} ${y}c18-9 30 7 50-3`} />;
        })}
      </g>
    </Fade>
  );
});

const ringRoutes = Array.from({ length: 10 }, (_, i) => {
  const x = 186 + i * 40;
  return route([[x, 160], [x + (scatter(i) - 0.5) * 22, 236], [x + 14, 330], [x + 40, 410], [x + 100, 480], [740, 478], [860, 470], JOIN]);
});

export const ring: Scene = (t, paint) => {
  const outer: CameraKey[] = [{ t: 0.4, x: 440, y: 300, z: 1.05 }, { t: 1.8, x: 446, y: 312, z: 1.25 }, { t: 3.6, x: 474, y: 350, z: 6 }];
  const keys: CameraKey[] = [{ t: 1.8, x: 400, y: 300, z: 0.24 }, { t: 3.6, x: 400, y: 300, z: 1 }, ...journey];
  const near = seg(t, 2.95, 3.55), where = project(t, outer, 330, 402);
  const body = project(t, keys, 400, 34), wall = project(t, keys, 170, 330), vessel = project(t, keys, 190, 548);
  const inside = throughBlood(t, paint, keys, 5.4, {
    art: (
      <>
        {inView(t, keys, -100, 860) && <Wall paint={paint} />}
        <Vessel d={SKIN_VESSEL.d} w={46} cap="butt" />
        <Cells t={t} path={SKIN_VESSEL} count={24} seconds={8} spread={22} />
        <Fade paint={paint} name="ring">
          <g fill="none" strokeLinecap="round">
            <path d={RING_NEAR} stroke={INK.plum} strokeWidth="92" opacity=".1" transform="translate(0 9)" />
            <path d={RING_NEAR} stroke="#B9A89B" strokeWidth="88" />
            <path d={RING_NEAR} stroke="#EFE6DD" strokeWidth="83" />
            <path d={RING_SHINE} stroke="#fff" strokeWidth="26" opacity=".9" />
          </g>
        </Fade>
        {ringRoutes.map((path, i) => (
          <Flow key={i} t={t} path={path} kind="hormone" count={3} start={2.9 + ((i * 3) % 10) * 0.19} gap={2.1} travel={4.6} s={0.98} />
        ))}
      </>
    ),
    labels: [label("Ring", body.x, body.y, pulse(t, 3.6, 4.1, 6.4, 6.9)), label("Wall of the vagina", wall.x, wall.y, pulse(t, 3.8, 4.3, 6.4, 6.9)), label("Blood vessel", vessel.x, vessel.y, pulse(t, 4, 4.5, 6.4, 6.9))],
  });
  return {
    art: (
      <>
        {near < 1 && (
          <g opacity={1 - near}>
            <Cam t={t} keys={outer}>
              <SideView paint={paint} />
              <RingSide paint={paint} front={false} />
              <RingSide paint={paint} front />
              <circle cx={RING_AT[0]} cy={RING_AT[1]} r="62" fill="none" stroke={INK.teal} strokeWidth="2" opacity=".7" />
            </Cam>
          </g>
        )}
        <g opacity={near}>{inside.art}</g>
      </>
    ),
    labels: [label("Ring in the vagina", where.x, where.y, pulse(t, -1, -0.5, 2, 2.6)), ...inside.labels],
  };
};
