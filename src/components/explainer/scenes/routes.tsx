"use client";

import { memo } from "react";
import { clamp01, lerp, lin, pulse, route, scatter, seg, type CameraKey } from "@/lib/explainer/motion";
import { At, Cam, Cells, Egg, INK, Lens, Ovary, project, Signal, Sperm, Uterus, Vessel, type Label, type Paint, type Scene } from "../kit";

const label = (text: string, x: number, y: number, show: number): Label => ({ text, x, y, show });

/* ---------- Condoms ---------- */

const Passage = memo(function Passage({ paint }: { paint: Paint }) {
  return (
    <g strokeLinejoin="round">
      <path d="M36 196C160 186 330 190 520 196C540 170 584 150 628 154C704 160 764 212 764 300S704 440 628 446C584 450 540 430 520 404C330 410 160 414 36 404Z" fill={paint.url("organ")} stroke="#AE6B6F" strokeWidth="2.5" />
      <path d="M36 236C180 228 340 230 500 236C528 238 540 262 540 300S528 362 500 364C340 370 180 372 36 364Z" fill="#F6E2DF" />
      <path d="M36 236C180 228 340 230 500 236M36 364C180 372 340 370 500 364" fill="none" stroke="#C98990" strokeWidth="4" />
      {/* Cervix and the way into the uterus. */}
      <path d="M560 236C520 238 494 262 494 300S520 362 560 364C580 350 588 330 588 300S580 250 560 236Z" fill={paint.url("cervix")} stroke="#A2626C" strokeWidth="2" />
      <path d="M498 300H604" stroke="#F6E3E0" strokeWidth="10" strokeLinecap="round" />
      <path d="M598 300C620 262 690 244 726 256C736 284 736 316 726 344C690 356 620 338 598 300Z" fill={paint.url("lining")} />
      <path d="M610 300C634 278 680 268 708 274C714 292 714 308 708 326C680 332 634 322 610 300Z" fill={paint.url("cavity")} />
    </g>
  );
});

function condom(t: number, paint: Paint, internal: boolean) {
  const grow = seg(t, 0.8, 3.6);
  const keys: CameraKey[] = [
    { t: 0.6, x: 330, y: 300, z: 1.12 },
    { t: 4.4, x: 330, y: 300, z: 1.12 },
    { t: 5.6, x: 380, y: 300, z: 1.55 },
    { t: 9.2, x: 390, y: 300, z: 1.55 },
    { t: 10.5, x: 410, y: 246, z: 0.98 },
  ];
  // External: a slim cover with a closed tip. Internal: a wide pouch that
  // lines the passage, with one ring outside and one by the cervix.
  const tip = internal ? lerp(110, 470, grow) : lerp(96, 438, grow);
  const half = internal ? lerp(38, 58, grow) : 40;
  const left = internal ? 40 : 84;
  const outline = internal
    ? `M${left} ${300 - half - 10}C${left + 40} ${300 - half} ${tip - 60} ${300 - half} ${tip - 22} ${300 - half + 4}C${tip + 6} ${300 - half * 0.6} ${tip + 6} ${300 + half * 0.6} ${tip - 22} ${300 + half - 4}C${tip - 60} ${300 + half} ${left + 40} ${300 + half} ${left} ${300 + half + 10}`
    : `M${left} ${300 - half}H${tip - 34}C${tip - 12} ${300 - half} ${tip - 6} ${300 - 17} ${tip + 4} ${300 - 14}C${tip + 26} ${300 - 12} ${tip + 26} ${300 + 12} ${tip + 4} ${300 + 14}C${tip - 6} ${300 + 17} ${tip - 12} ${300 + half} ${tip - 34} ${300 + half}H${left}`;
  const flow = seg(t, 4.6, 7.2);
  const front = lerp(left - 60, tip - (internal ? 16 : 2), flow);
  const touch = seg(t, 6.6, 7.6);
  const end = seg(t, 10.2, 11.4);
  const ovaryT = lin(t, 12, 13.6);
  const at = (x: number, y: number) => project(t, keys, x, y);
  return {
    art: (
      <>
        <Cam t={t} keys={keys}>
          <Passage paint={paint} />
          <path d={outline + "Z"} fill={paint.url("sheath")} />
          <clipPath id={paint.id("inside")}>
            <path d={outline + "Z"} />
          </clipPath>
          <g clipPath={paint.url("inside")}>
            {flow > 0 && (
              <path d={`M${left - 90} ${300 - 80}H${front - 26}C${front} ${300 - 60} ${front + 4 + Math.sin(t * 2.4) * 4} 300 ${front - 26} ${300 + 80}H${left - 90}Z`} fill={paint.url("fluid")} opacity=".92" />
            )}
            {Array.from({ length: 13 }, (_, i) => {
              const row = (scatter(i, 3) - 0.5) * (internal ? 78 : 54), lead = 26 + scatter(i, 4) * (internal ? 210 : 170);
              const nose = Math.min(front - 12, tip - (internal ? 26 : 16)) - lead * (1 - 0.5 * seg(t, 6.2, 9));
              return <Sperm key={i} x={nose} y={300 + row * (internal ? 1 : 1 - 0.45 * clamp01((nose - tip + 60) / 60)) + Math.sin(t * 2 + i) * 2} t={t} i={i} angle={Math.sin(t * 1.5 + i * 2) * 14} vigour={0.95} s={0.62} o={seg(t, 4.9 + scatter(i, 5) * 0.8, 5.6 + scatter(i, 5) * 0.8)} />;
            })}
          </g>
          {/* The barrier itself lights up where the fluid meets it. */}
          <path d={outline} fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
          <path d={outline} fill="none" stroke="#7FA395" strokeWidth="3.5" strokeLinecap="round" />
          <path d={outline} fill="none" stroke={INK.teal} strokeWidth="5" strokeLinecap="round" opacity={touch * (0.75 + 0.25 * Math.sin(t * 3))} />
          {internal ? (
            <>
              <ellipse cx={left} cy="300" rx="15" ry={half + 26} fill="none" stroke="#9DB6AA" strokeWidth="13" />
              <ellipse cx={left} cy="300" rx="15" ry={half + 26} fill="none" stroke="#F4F8F6" strokeWidth="8" />
              <ellipse cx={tip - 20} cy="300" rx="10" ry={half - 6} fill="none" stroke="#9DB6AA" strokeWidth="9" />
              <ellipse cx={tip - 20} cy="300" rx="10" ry={half - 6} fill="none" stroke="#F4F8F6" strokeWidth="5" />
            </>
          ) : (
            <>
              <ellipse cx={left} cy="300" rx={lerp(17, 9, grow)} ry="44" fill="none" stroke="#C9AE84" strokeWidth={lerp(20, 8, grow)} />
              <ellipse cx={left} cy="300" rx={lerp(17, 9, grow)} ry="44" fill="none" stroke="#F7EAD0" strokeWidth={lerp(13, 4, grow)} />
            </>
          )}
          <path d={`M${tip + 36} 300H590`} stroke={INK.soft} strokeWidth="3" strokeDasharray="1 10" strokeLinecap="round" opacity={0.75 * touch} />
        </Cam>
        <Lens paint={paint} name="ovary" from={{ x: at(690, 176).x, y: at(690, 176).y, r: 18 }} to={{ x: 560, y: 128, r: 118 }} k={end}>
          <At x={-34} y={46} s={0.78}>
            <Ovary paint={paint} t={t} state={{ growth: lerp(0.6, 1, seg(t, 10.4, 12)), others: 0.3, release: ovaryT }} />
          </At>
        </Lens>
      </>
    ),
    labels: [
      label(internal ? "Internal condom" : "External condom", at(internal ? 250 : 240, 0).x, at(0, 146).y, pulse(t, -1, -0.5, 4.3, 4.8)),
      label("Fluid stays inside", at(330, 0).x, at(0, 424).y, pulse(t, 6.4, 6.9, 9.2, 9.6)),
      label("Cervix", at(556, 0).x, at(0, 208).y, pulse(t, 6.8, 7.3, 9.2, 9.6)),
      label("Ovary carries on", 322, 128, pulse(t, 11.2, 11.7, 13.8, 14.2)),
      label("Barrier in place", at(260, 0).x, at(0, 462).y, pulse(t, 10.6, 11.1, 13.8, 14.2)),
    ],
  };
}
export const condomExternal: Scene = (t, paint) => condom(t, paint, false);
export const condomInternal: Scene = (t, paint) => condom(t, paint, true);

/* ---------- Tubal surgery ---------- */

const eggOut = route([[520, 250], [542, 234], [553, 212], [557, 184], [542, 160], [512, 143], [484, 139]]);
const eggLost = route([[520, 250], [540, 236], [552, 224], [558, 218]]);
const climb = Array.from({ length: 8 }, (_, i) => route([[320 + (scatter(i, 2) - 0.5) * 6, 420], [320, 350], [320 + (scatter(i, 4) - 0.2) * 16, 280], [338 + scatter(i, 5) * 10, 236], [356, 214], [374, 202]]));
const onward = climb.map((_, i) => route([[374, 202], [394, 185], [412, 170], [438 - i * 4.2, 149 + i * 2.4 + (i % 2 ? 2.4 : -2.4)]]));
/** With no tube, they stop inside the uterus, spread out so each can be seen. */
const waiting = climb.map((_, i) => route([[320 + (scatter(i, 2) - 0.5) * 6, 420], [320, 350], [322, 290], [328 + scatter(i, 5) * 14, 250], [318 + i * 5.6, 222 + scatter(i, 9) * 20 - i * 1.6]]));

/** From the corner of the uterus to the tube. */
const OPENING = "M372 203C386 192 396 183 412 170";

const Closed = memo(function Closed({ flip }: { flip?: boolean }) {
  return (
    <g transform={flip ? "translate(640 0) scale(-1 1)" : undefined} strokeLinecap="round">
      <path d="M447 144L466 138" stroke="#F3EDE7" strokeWidth="27" strokeLinecap="butt" />
      <g stroke="#BE7F7A" strokeWidth="2.2" fill="#E3ADA6">
        <path d="M449 134C440 138 441 152 452 154" />
        <path d="M464 129C473 132 474 146 466 149" />
      </g>
      <g stroke={INK.teal} strokeWidth="3.4">
        <path d="M443 131L452 157M462 126L470 151" />
      </g>
    </g>
  );
});

function tubal(t: number, paint: Paint, removed: boolean) {
  const keys: CameraKey[] = [
    { t: 1, x: 320, y: 292, z: 1.3 },
    { t: 3.2, x: 320, y: 292, z: 1.3 },
    { t: 5, x: 452, y: 200, z: 2.7 },
    { t: 9.4, x: 452, y: 200, z: 2.7 },
    { t: 10.8, x: 318, y: 296, z: 1.22 },
  ];
  const mark = removed ? seg(t, 0.8, 2.4) : seg(t, 1, 2);
  const eggT = seg(t, 4.6, 8.2), path = removed ? eggLost : eggOut, e = path.at(eggT);
  const rest = removed ? 1 - seg(t, 8.3, 9.4) * 0.6 : 1;
  const last = seg(t, 10.4, 11.5), ov = project(t, keys, 508, 262);
  const at = (x: number, y: number) => project(t, keys, x, y);
  return {
    art: (
      <>
        <Cam t={t} keys={keys}>
          {removed ? (
            <Uterus paint={paint} tubes={1 - mark} />
          ) : (
            <>
              <Uterus paint={paint} />
              {/* The tube's opening runs through the wall, so nothing seems to cross solid tissue. */}
              <g fill="none" strokeLinecap="round" opacity={seg(t, 3.2, 4.4)}>
                <path d={OPENING} stroke="#BE7F7A" strokeWidth="13" />
                <path d={OPENING} stroke="#F6DEDA" strokeWidth="9" />
              </g>
              <g opacity={mark}>
                <Closed />
                <Closed flip />
              </g>
            </>
          )}
          {climb.map((way, i) => {
            const u = seg(t, 3 + i * 0.22, 6.6 + i * 0.22), more = removed ? 0 : seg(t, 6.4 + i * 0.22, 8 + i * 0.2);
            const p = removed ? waiting[i].at(u) : more > 0 ? onward[i].at(more) : way.at(u);
            const halted = removed ? seg(t, 6.8 + i * 0.2, 7.6 + i * 0.2) : seg(t, 7.9 + i * 0.15, 8.6 + i * 0.15);
            return <Sperm key={i} x={p.x} y={p.y + Math.sin(t * 2 + i) * 1.2} t={t} i={i} angle={p.angle} vigour={1 - halted * 0.45} s={0.24} o={Math.min(1, u * 8)} />;
          })}
          <Egg paint={paint} x={e.x} y={e.y + Math.sin(t * 1.4) * 0.8} s={0.42} o={seg(t, 4.4, 5) * rest} />
        </Cam>
        <Lens paint={paint} name="ovary" from={{ x: ov.x, y: ov.y, r: 46 }} to={{ x: 606, y: 400, r: 168 }} k={last}>
          <At x={-34} y={46} s={0.78}>
            <Ovary paint={paint} t={t} tube={!removed} state={{ growth: lerp(0.5, 1, seg(t, 10.6, 12.6)), others: 0.35, release: removed ? lin(t, 12.7, 14) * 0.4 : lin(t, 12.7, 13.9) * 0.86 }} />
          </At>
        </Lens>
      </>
    ),
    labels: [
      label(removed ? "Both tubes removed" : "Both tubes closed", 400, 54, pulse(t, 1.6, 2.1, 3.6, 4.1)),
      label("Fallopian tubes", 400, 54, 1 - seg(t, 0.8, 1.3)),
      label("Egg", at(e.x, 0).x + (removed ? 70 : 0), at(0, e.y).y - (removed ? 40 : 62), pulse(t, 5.4, 5.9, 9.3, 9.7)),
      label("Sperm", at(384, 0).x - 40, at(0, 214).y + (removed ? 118 : 36), pulse(t, 6.6, 7.1, 9.3, 9.7)),
      label("Ovary carries on", 606, 588, pulse(t, 11.3, 11.8, 14, 14.4)),
    ],
  };
}
export const tubalBlocked: Scene = (t, paint) => tubal(t, paint, false);
export const tubalRemoved: Scene = (t, paint) => tubal(t, paint, true);

/* ---------- Emergency pills ---------- */

/** The blood vessel that brings the LH signal. It ends at the ovary. */
const TO_OVARY = route([[-30, 34], [40, 62], [104, 112], [150, 166], [196, 214]]);
const LINE = { from: 90, to: 710, y: 520 };

function Example({ t, paint, start, pillAt, works, ulipristal }: { t: number; paint: Paint; start: number; pillAt: number; works: boolean; ulipristal: boolean }) {
  const rise = 400, due = 540;
  const now = lerp(LINE.from, 640, lin(t, start + 1.4, start + (works ? 7.6 : 4)));
  const taken = seg(t, start + 0.4, start + 1.3);
  const passed = now > pillAt ? 1 : 0;
  const delay = works ? seg(t, start + 1.4 + (6.2 * (pillAt - LINE.from)) / 550 + 0.4, start + 1.4 + (6.2 * (pillAt - LINE.from)) / 550 + 2) : 0;
  const eggAt = lerp(due, 676, delay);
  const lh = clamp01((now - rise) / 60) * (works ? 1 - delay : 1);
  const release = works ? 0 : clamp01((now - due) / 90);
  const growth = lerp(0.72, 0.95, clamp01((now - LINE.from) / 300));
  const old = seg(t, start + 5, start + 8.4);
  return (
    <g>
      <Vessel d={TO_OVARY.d} w={40} cap="butt" />
      <Cells t={t} path={TO_OVARY} count={6} seconds={5} spread={14} size={0.8} o={0.5} />
      <At x={300} y={262} s={1.02}>
        <Ovary paint={paint} t={t} state={{ growth, others: 0.3, release, held: delay }} />
      </At>
      {Array.from({ length: 6 }, (_, i) => {
        const u = ((i / 6 + t * 0.2) % 1 + 1) % 1, p = TO_OVARY.at(u);
        return (
          <Signal key={i} kind="lh" x={p.x} y={p.y} r={p.angle} s={0.95} o={lh * Math.min(1, u * 8, (1 - u) * 8)} />
        );
      })}
      {/* Sperm waiting in the tube. They do not last. */}
      {Array.from({ length: 7 }, (_, i) => (
        <Sperm key={i} x={566 + i * 15 + Math.sin(t * 1.3 + i) * 4} y={48 + scatter(i, 5) * 24} t={t} i={i} angle={180 + Math.sin(t + i * 2) * 24} vigour={1 - (works ? old * 0.95 : 0.1)} s={0.62} o={works ? 1 - old * 0.82 : 1} />
      ))}
      {/* An example line of time, with no dates on it. */}
      <g strokeLinecap="round">
        <path d={`M${LINE.from} ${LINE.y}H${LINE.to}`} stroke="#D9CFD6" strokeWidth="12" />
        <path d={`M${LINE.from} ${LINE.y}H${Math.max(LINE.from + 0.1, now)}`} stroke="#B7A8C2" strokeWidth="12" />
        <path d={`M${rise} ${LINE.y}H${lerp(due - 24, eggAt - 24, delay)}`} stroke={INK.lh} strokeWidth="12" opacity={lerp(0.85, 0.16, delay)} />
        {delay > 0 && <path d={`M${lerp(rise, eggAt - 90, delay)} ${LINE.y}H${eggAt - 24}`} stroke={INK.lh} strokeWidth="12" opacity={0.85 * delay} />}
        <circle cx={due} cy={LINE.y} r="19" fill="none" stroke="#B7A8C2" strokeWidth="2.5" strokeDasharray="3 6" opacity={delay} />
        <circle cx={eggAt} cy={LINE.y} r="21" fill="#fff" stroke="#D9AE5C" strokeWidth="2.5" />
        <Egg paint={paint} x={eggAt} y={LINE.y} s={0.72} />
        <g transform={`translate(${pillAt} ${lerp(LINE.y - 130, LINE.y, taken)})`} opacity={clamp01(taken * 3)}>
          <circle r={20 + passed * 3} fill="#fff" stroke={INK.plum} strokeWidth="2.5" />
          {ulipristal ? <path d="M-9 7L0-10L9 7Z" fill={INK.progestin} stroke={INK.progestin} strokeWidth="4" strokeLinejoin="round" /> : <circle r="10.5" fill="#DBA6AD" stroke="#B67883" strokeWidth="2" />}
        </g>
        <path d={`M${now} ${LINE.y - 26}V${LINE.y + 26}`} stroke={INK.plum} strokeWidth="3.5" />
      </g>
    </g>
  );
}

function emergencyPill(t: number, paint: Paint, ulipristal: boolean) {
  const out = seg(t, 9.6, 10.05), swap = seg(t, 10.1, 10.6), pillAt = ulipristal ? 436 : 268, late = ulipristal ? 616 : 470;
  return {
    art: (
      <>
        {out < 1 && (
          <g opacity={1 - out}>
            <Example t={t} paint={paint} start={0} pillAt={pillAt} works ulipristal={ulipristal} />
          </g>
        )}
        {swap > 0 && (
          <g opacity={swap}>
            <Example t={t} paint={paint} start={9.6} pillAt={late} works={false} ulipristal={ulipristal} />
          </g>
        )}
      </>
    ),
    labels: [
      label("Pill taken", pillAt, 574, pulse(t, 0.9, 1.4, 6.6, 7.1)),
      label("Sperm waiting", 628, 116, 1 - seg(t, 1.7, 2.2)),
      label("Blood vessel", 96, 196, pulse(t, 1.7, 2.2, 6.4, 6.9)),
      label("LH rise: the signal", 470, 472, pulse(t, 1.7, 2.2, 6.4, 6.9)),
      label("Egg stays for now", 300, 424, pulse(t, 7, 7.5, 9.4, 9.8)),
      label("Release moves later", 640, 574, pulse(t, 7.2, 7.7, 9.4, 9.8)),
      label(ulipristal ? "Pill taken after release" : "Pill taken after the rise", late - 20, 574, pulse(t, 11, 11.5, 14.6, 15)),
      label("A different example", 300, 424, pulse(t, 10.4, 10.8, 14.6, 15)),
      label("Egg released", 566, 206, pulse(t, 12.9, 13.4, 14.6, 15)),
    ],
  };
}
export const emergencyLevonorgestrel: Scene = (t, paint) => emergencyPill(t, paint, false);
export const emergencyUlipristal: Scene = (t, paint) => emergencyPill(t, paint, true);
