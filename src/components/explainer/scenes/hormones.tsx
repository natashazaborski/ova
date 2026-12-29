"use client";

import { memo, type ReactNode } from "react";
import { clamp01, lerp, lin, pulse, route, scatter, seg, type CameraKey, type Pt } from "@/lib/explainer/motion";
import { PillPackObject } from "../../art/objects";
import { At, BrainAndOvary, Cam, Capillaries, CAPILLARY, Cells, Flow, INK, inView, JOIN, Lens, Mucus, NEXT, Ovary, pastJoin, project, Signal, Skin, SKIN_VESSEL, taper, TaperedVessel, Uterus, Vessel, type AxisState, type Label, type Paint, type Scene, type SignalKind } from "../kit";

const BOTH: SignalKind[] = ["estrogen", "progestin"];
const ONE: SignalKind[] = ["progestin"];

const label = (text: string, x: number, y: number, show: number): Label => ({ text, x, y, show });

/** The shared ending: signals quieten, and the egg stays in its follicle. */
function quiet(t: number, arrive: number, kinds: SignalKind[], growth: number): AxisState {
  return {
    arrive,
    kinds,
    signal: 1 - seg(t, arrive + 1.7, arrive + 3.6),
    ovary: { growth: lerp(growth * 0.7, growth, seg(t, arrive, arrive + 3)), others: 0.25, held: seg(t, arrive + 2.6, arrive + 4) },
  };
}

/** From the local picture, along the vessel, to the brain, then to the ovary. */
const journey = (leave: number, brain: number, ovary: number): CameraKey[] => [
  { t: leave, x: 400, y: 300, z: 1 },
  { t: brain, x: NEXT + 400, y: 292, z: 1 },
  { t: ovary, x: NEXT + 400, y: 292, z: 1 },
  { t: ovary + 1.7, x: NEXT + 590, y: 372, z: 1.42 },
];

function endLabels(t: number, keys: CameraKey[], brain: number, ovary: number, end: number): Label[] {
  const pituitary = project(t, keys, NEXT + 130, 40), signal = project(t, keys, NEXT + 392, 172), egg = project(t, keys, NEXT + 566, 548);
  return [
    label("Brain", pituitary.x, pituitary.y, pulse(t, brain - 0.4, brain + 0.2, ovary, ovary + 0.5)),
    label("LH signal", signal.x, signal.y, pulse(t, brain - 0.2, brain + 0.4, ovary, ovary + 0.5)),
    label("Egg stays in the ovary", egg.x, egg.y, pulse(t, ovary + 1.2, ovary + 1.8, end, end + 0.4)),
  ];
}

/* ---------- Patch ---------- */

const patchRoutes = Array.from({ length: 8 }, (_, i) => {
  const x = 292 + i * 32 + scatter(i) * 8, join = i < 4 ? 3 : 7;
  const enter: Pt[] = [[x, 150], [x + (scatter(i, 2) - 0.5) * 24, 208], [lerp(x, CAPILLARY[join][0], 0.6), 256], CAPILLARY[join]];
  return route([...enter, ...CAPILLARY.slice(join + 1), [600, 482], [720, 478], [860, 470], JOIN]);
});

const PatchOnSkin = memo(function PatchOnSkin({ paint }: { paint: Paint }) {
  return (
    <g strokeLinejoin="round">
      <path d="M246 172L556 172L632 104L320 104Z" fill={INK.plum} opacity=".1" />
      <path d="M252 152H540L540 164H252Z" fill="#CDA98F" />
      <path d="M540 152L604 96V107L540 164Z" fill="#BD977C" />
      <path d="M252 152L318 96H604L540 152Z" fill={paint.url("patch")} stroke="#D3B196" strokeWidth="1.5" />
      <path d="M300 142L342 107H560L520 142Z" fill="#fff" opacity=".55" stroke="#E2C5AE" />
      <path d="M262 160H532" stroke={INK.progestin} strokeWidth="4" strokeLinecap="round" strokeDasharray="2 9" opacity=".75" />
    </g>
  );
});

export const patch: Scene = (t, paint) => {
  const keys: CameraKey[] = [{ t: 0, x: 400, y: 268, z: 1.12 }, { t: 1, x: 400, y: 268, z: 1.12 }, { t: 3, x: 420, y: 320, z: 1.3 }, ...journey(4.7, 6.8, 10.2)];
  const on = project(t, keys, 590, 74), vessel = project(t, keys, 214, 536);
  return {
    art: (
      <Cam t={t} keys={keys}>
        {inView(t, keys, -100, 900) && <Skin paint={paint} />}
        <Vessel d={SKIN_VESSEL.d} w={44} cap="butt" />
        <Capillaries />
        <Cells t={t} path={SKIN_VESSEL} count={24} seconds={8} spread={22} />
        <PatchOnSkin paint={paint} />
        {patchRoutes.concat(patchRoutes).map((path, i) => (
          <Flow key={i} t={t} path={path} kind={BOTH[i % 2]} count={1} start={0.7 + i * 0.26} gap={1} travel={5} s={0.95} />
        ))}
        {inView(t, keys, NEXT - 60, NEXT + 1000) && (
          <At x={NEXT}>
            <BrainAndOvary paint={paint} t={t} state={quiet(t, 5.9, BOTH, 0.3)} />
          </At>
        )}
      </Cam>
    ),
    labels: [label("Patch on the skin", on.x, on.y, pulse(t, -1, -0.5, 4.6, 5.2)), label("Small blood vessels", vessel.x, vessel.y, pulse(t, 2, 2.6, 4.6, 5.2)), ...endLabels(t, keys, 6.8, 10.2, 14.4)],
  };
};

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
    { t: 4.2, x: 396, y: 350, z: 1.75 },
    { t: 5.4, x: 650, y: 330, z: 1.25 },
    { t: 6.9, x: NEXT + 400, y: 292, z: 1 },
    { t: 10.2, x: NEXT + 400, y: 292, z: 1 },
    { t: 11.9, x: NEXT + 590, y: 372, z: 1.42 },
  ];
  const liver = project(t, keys, 262, 264), intestine = project(t, keys, 402, 520);
  return {
    art: (
      <Cam t={t} keys={keys}>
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
          <Flow key={i} t={t} path={path} kind={BOTH} count={2} start={2.4 + i * 0.16} gap={0.95} travel={4.2} s={0.62} />
        ))}
        {/* The liver breaks some of it down, so these go no further. */}
        {toLiver.map((path, i) => {
          const u = lin(t, 2.5 + i * 0.2, 4.3 + i * 0.2), p = path.at(u);
          return <Signal key={i} kind={BOTH[i % 2]} x={p.x + (i * 7 - 18) * u ** 6} y={p.y + (i % 3) * 5 * u ** 6} s={0.62 * (1 - seg(t, 4.1 + i * 0.2, 4.8 + i * 0.2) * 0.7)} o={Math.min(1, u * 10) * (1 - seg(t, 4.1 + i * 0.2, 4.8 + i * 0.2))} />;
        })}
        {inView(t, keys, NEXT - 60, NEXT + 1000) && (
          <At x={NEXT}>
            <BrainAndOvary paint={paint} t={t} state={quiet(t, 6.1, BOTH, 0.3)} />
          </At>
        )}
      </Cam>
    ),
    labels: [label("Liver", liver.x, liver.y, pulse(t, 2.7, 3.2, 4.6, 5.1)), label("Gut", intestine.x, intestine.y, pulse(t, 2.3, 2.8, 4.6, 5.1)), ...endLabels(t, keys, 6.9, 10.2, 14.4)],
  };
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
            <Flow key={i} t={t} path={path} kind="progestin" count={2} start={2 + i * 0.12} gap={0.7} travel={2.6} s={lerp(0.62, 0.28, seg(t, 3.4, 4.8))} o={1 - seg(t, 3.5, 4.3)} />
          ))}
        </Cam>
        <Lens paint={paint} name="mucus" from={{ x: c.x, y: c.y, r: 26 }} to={{ x: 560, y: 300, r: 212 }} k={open}>
          <Mucus paint={paint} t={t} thickens={[6.7, 8.5]} from={3.4} />
          {Array.from({ length: 7 }, (_, i) => (
            <Signal key={i} kind="progestin" x={(i % 2 ? 1 : -1) * lerp(180, 104, seg(t, 5.6 + i * 0.12, 7 + i * 0.12))} y={-150 + i * 50} s={1.35} o={pulse(t, 5.5 + i * 0.12, 6 + i * 0.12, 7.6 + i * 0.1, 8.4 + i * 0.1)} />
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
      label("Progestin only", project(t, keys, 402, 520).x, project(t, keys, 402, 250).y - 100, 0),
      label("Cervix", c.x - 74, c.y + 58, pulse(t, 4.9, 5.4, 9.7, 10.1)),
      label("Mucus, enlarged", 560, 546, pulse(t, 5.9, 6.4, 9.6, 9.9)),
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
    <g>
      <Skin paint={paint} fat={false} />
      <path d="M800 288L890 206V640H800Z" fill="#A55C61" />
      <path d="M800 288L890 206V290L800 372Z" fill="#D9B97F" />
      <path d="M-60 288H800V372H-60Z" fill="#EBCF9F" />
      {Array.from({ length: 14 }, (_, i) => (
        <ellipse key={i} cx={-28 + i * 62} cy={330 + (i % 2) * 7} rx="37" ry="36" fill={paint.url("fat")} stroke="#DDBE8A" strokeWidth="1.6" />
      ))}
      <path d="M-60 368H800V640H-60Z" fill={paint.url("muscle")} />
      <path d="M-60 368H800" stroke="#F1D9D0" strokeWidth="6" />
      {Array.from({ length: 7 }, (_, row) => (
        <g key={row}>
          <path d={`M-60 ${396 + row * 36}C140 ${384 + row * 36} 330 ${410 + row * 36} 520 ${394 + row * 36}S740 ${402 + row * 36} 800 ${396 + row * 36}`} fill="none" stroke="#A85F63" strokeWidth="3" opacity=".55" />
          <path d={`M-60 ${407 + row * 36}C140 ${396 + row * 36} 330 ${421 + row * 36} 520 ${405 + row * 36}S740 ${413 + row * 36} 800 ${407 + row * 36}`} fill="none" stroke="#EAB4AE" strokeWidth="7" opacity=".4" />
        </g>
      ))}
    </g>
  );
});

const shotVessel = pastJoin([[-60, 566], [120, 560], [300, 572], [460, 562], [620, 548], [760, 510], [880, 478], JOIN]);
const shotRoutes = Array.from({ length: 10 }, (_, i) => {
  const a = Math.PI * (0.06 + 0.88 * (i / 9));
  const from: Pt = [372 + Math.cos(a) * 58, 452 + Math.sin(a) * 40];
  return route([from, [372 + Math.cos(a) * 112, 452 + Math.sin(a) * 74], [lerp(from[0], 470, 0.5) + 30, 558], [620, 548], [760, 510], [880, 478], JOIN]);
});

export const shot: Scene = (t, paint) => {
  const keys: CameraKey[] = [{ t: 0.6, x: 400, y: 320, z: 1.06 }, { t: 2.4, x: 400, y: 420, z: 1.42 }, ...journey(5, 7.1, 10.4).slice(1)];
  keys.splice(2, 0, { t: 4.8, x: 410, y: 420, z: 1.42 });
  const size = lerp(1, 0.68, lin(t, 1.4, 8)), months = lin(t, 1.4, 5);
  const depot = project(t, keys, 372, 344), when = project(t, keys, 606, 350);
  return {
    art: (
      <Cam t={t} keys={keys}>
        {inView(t, keys, -100, 900) && <MuscleBlock paint={paint} />}
        <Vessel d={shotVessel.d} w={44} cap="butt" />
        <Cells t={t} path={shotVessel} count={24} seconds={9} spread={17} size={0.9} />
        <g transform={`translate(372 452) scale(${size})`}>
          <ellipse rx="128" ry="86" fill={paint.url("depot")} opacity=".7" />
          <path d="M-86 6C-92-26-58-52-20-50C18-62 74-46 86-12C98 18 72 48 30 50C-10 62-78 44-86 6Z" fill="#F7F1FA" stroke="#C6B1D8" strokeWidth="2.5" />
          {Array.from({ length: 19 }, (_, i) => {
            const a = i * 2.4, r = 12 * Math.sqrt(i);
            return <Signal key={i} kind="progestin" x={Math.cos(a) * r * 1.35} y={Math.sin(a) * r * 0.8} s={0.72} o={1 - seg(t, 1.2 + (18 - i) * 0.36, 2 + (18 - i) * 0.36) * 0.75} />;
          })}
        </g>
        {shotRoutes.map((path, i) => (
          <Flow key={i} t={t} path={path} kind="progestin" count={2} start={1.1 + i * 0.27} gap={2.6} travel={4.8} s={0.92} />
        ))}
        {/* Three months, filling slowly. */}
        <g transform="translate(606 440)" opacity={pulse(t, 0.8, 1.4, 5, 5.6)}>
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
        {inView(t, keys, NEXT - 60, NEXT + 1000) && (
          <At x={NEXT}>
            <BrainAndOvary paint={paint} t={t} state={quiet(t, 6.2, ONE, 0.36)} />
          </At>
        )}
      </Cam>
    ),
    labels: [label("Stored in the muscle", depot.x, depot.y, pulse(t, -1, -0.5, 5, 5.5)), label("Months pass", when.x, when.y + 28, pulse(t, 1.2, 1.8, 5, 5.5)), ...endLabels(t, keys, 7.1, 10.4, 14.6)],
  };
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
  const zoom = seg(t, 0.9, 2.7);
  const outer: CameraKey[] = [{ t: 0.9, x: 400, y: 300, z: 1 }, { t: 2.7, x: 400, y: 300, z: 5 }];
  // The same move, seen from inside the skin at a fifth of the scale.
  const keys: CameraKey[] = [{ t: 0.9, x: 400, y: 300, z: 0.2 }, { t: 2.7, x: 400, y: 300, z: 1 }, ...journey(4.9, 6.9, 10.2)];
  const near = seg(t, 2, 2.6);
  const lens = seg(t, 13.8, 14.9);
  const leaving = seg(t, 12.8, 13.3), plate = seg(t, 13.3, 13.9);
  const rod = project(t, keys, 400, 246), vessel = project(t, keys, 170, 530);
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
        <g opacity={near * (1 - leaving)}>
          <Cam t={t} keys={keys}>
            {inView(t, keys, -100, 900) && <Skin paint={paint} fat={false} />}
            <Vessel d={SKIN_VESSEL.d} w={44} cap="butt" />
            <Cells t={t} path={SKIN_VESSEL} count={24} seconds={8} spread={22} />
            <ellipse cx="400" cy="306" rx="196" ry="46" fill={paint.url("glow")} opacity={0.5 + 0.2 * Math.sin(t * 1.8)} />
            <rect x="250" y="286" width="300" height="34" rx="17" fill={INK.plum} opacity=".14" transform="translate(0 7)" />
            <rect x="250" y="284" width="300" height="34" rx="17" fill={paint.url("silicone")} stroke="#BBA99C" strokeWidth="1.6" />
            <path d="M268 292H530" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
            {rodRoutes.map((path, i) => (
              <Flow key={i} t={t} path={path} kind="progestin" count={2} start={2.5 + ((i * 5) % 12) * 0.2} gap={2.7} travel={4.3} s={0.92} />
            ))}
            {inView(t, keys, NEXT - 60, NEXT + 1000) && (
              <At x={NEXT}>
                <BrainAndOvary paint={paint} t={t} state={quiet(t, 6, ONE, 0.36)} />
              </At>
            )}
          </Cam>
        </g>
        {plate > 0 && (
          <g opacity={plate}>
            <At x={-88} y={-22} s={1.02}>
              <Uterus paint={paint} lining={seg(t, 14, 16.5)} />
            </At>
            <Lens paint={paint} name="mucus" from={{ x: 238, y: 360, r: 27 }} to={{ x: 570, y: 300, r: 206 }} k={lens}>
              <Mucus paint={paint} t={t} thickens={[14.8, 16.4]} from={11.9} />
            </Lens>
          </g>
        )}
      </>
    ),
    labels: [
      label("Upper arm", 400, 92, 1 - zoom),
      label("Implant under the skin", rod.x, rod.y, pulse(t, 2.7, 3.2, 4.9, 5.4)),
      label("Blood vessel", vessel.x, vessel.y, pulse(t, 3, 3.5, 4.9, 5.4)),
      ...endLabels(t, keys, 6.9, 10.2, 12.8),
      label("Mucus, enlarged", 570, 542, pulse(t, 14.4, 14.9, 17.4, 17.8)),
    ],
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
    <g>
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
      <rect x="690" y="-80" width="182" height="730" fill={paint.url("edge")} />
      <rect x="870" y="-80" width="60" height="730" fill="#F8F2EC" />
    </g>
  );
});

const ringRoutes = Array.from({ length: 10 }, (_, i) => {
  const x = 186 + i * 40;
  return route([[x, 160], [x + (scatter(i) - 0.5) * 22, 236], [x + 14, 330], [x + 40, 410], [x + 100, 480], [740, 478], [860, 470], JOIN]);
});

export const ring: Scene = (t, paint) => {
  const outer: CameraKey[] = [{ t: 0.2, x: 440, y: 300, z: 1.05 }, { t: 1.2, x: 446, y: 312, z: 1.25 }, { t: 3, x: 474, y: 350, z: 6 }];
  const keys: CameraKey[] = [{ t: 1.2, x: 400, y: 300, z: 0.24 }, { t: 3, x: 400, y: 300, z: 1 }, ...journey(5.4, 7.4, 10.8)];
  const near = seg(t, 2.35, 2.95);
  const where = project(t, outer, 330, 402);
  const body = project(t, keys, 400, 34), wall = project(t, keys, 170, 548);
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
        <g opacity={near}>
          <Cam t={t} keys={keys}>
            {inView(t, keys, -100, 860) && <Wall paint={paint} />}
            <Vessel d={SKIN_VESSEL.d} w={44} cap="butt" />
            <Cells t={t} path={SKIN_VESSEL} count={24} seconds={8} spread={22} />
            <g fill="none" strokeLinecap="round">
              <path d={RING_NEAR} stroke={INK.plum} strokeWidth="92" opacity=".1" transform="translate(0 9)" />
              <path d={RING_NEAR} stroke="#B9A89B" strokeWidth="88" />
              <path d={RING_NEAR} stroke="#EFE6DD" strokeWidth="83" />
              <path d={RING_SHINE} stroke="#fff" strokeWidth="26" opacity=".9" />
            </g>
            {ringRoutes.map((path, i) => (
              <Flow key={i} t={t} path={path} kind={BOTH[i % 2]} count={2} start={2.7 + ((i * 3) % 10) * 0.19} gap={2.3} travel={4.5} s={0.98} />
            ))}
            {inView(t, keys, NEXT - 60, NEXT + 1000) && (
              <At x={NEXT}>
                <BrainAndOvary paint={paint} t={t} state={quiet(t, 6.5, BOTH, 0.3)} />
              </At>
            )}
          </Cam>
        </g>
      </>
    ),
    labels: [
      label("Ring in the vagina", where.x, where.y, pulse(t, -1, -0.5, 1.4, 2)),
      label("Ring", body.x, body.y, pulse(t, 3, 3.5, 5.3, 5.8)),
      label("Vaginal wall", wall.x, wall.y, pulse(t, 3.2, 3.7, 5.3, 5.8)),
      ...endLabels(t, keys, 7.4, 10.8, 14.8),
    ],
  };
};
