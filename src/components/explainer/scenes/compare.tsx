"use client";

import { memo, type ReactNode } from "react";
import type { MethodId } from "@/lib/content/ids";
import { clamp01, lerp, scatter, seg } from "@/lib/explainer/motion";
import type { PairSpec } from "@/lib/explainer/steps";
import { IudObject, OBJECTS } from "../../art/objects";
import { INK, Uterus, type Label, type Paint, type Scene } from "../kit";
import { patchAlone, ring } from "./hormones";

/**
 * One film about two methods. The first is always on the left and the second
 * on the right, drawn at the same size and with the same marks, so a
 * difference in the picture is a difference between the methods.
 */
const BEAT = 8;
const X = [200, 600] as const;
/** The middle of the pictures. The board is wider than usual, 800 by 500. */
const MID = 214;
type Side = { art: ReactNode; words: string; /** Names on the drawing, placed from its centre. */ notes?: Label[] };

const iud = (id: string) => (id === "copper-iud" ? "copper" : id === "hormonal-iud" ? "hormonal" : null);
const Thing = memo(function Thing({ id, s = 1.5 }: { id: MethodId; s?: number }) {
  const Shape = OBJECTS[id];
  return (
    <g transform={`scale(${s})`}>
      <Shape />
    </g>
  );
});

/** The uterus, with whichever device belongs there. Centred on 0,0. */
function Womb({ id, paint }: { id: MethodId; paint: Paint }) {
  const kind = iud(id);
  return (
    <g transform="scale(.66) translate(-320 -296)">
      <Uterus paint={paint} />
      {kind && (
        <g transform="translate(320 252) scale(.8)">
          <IudObject kind={kind} strings={false} />
        </g>
      )}
      {id === "permanent" && [1, -1].map((side) => (
        <g key={side} transform={side < 0 ? "translate(640 0) scale(-1 1)" : undefined} stroke={INK.teal} strokeWidth="6" strokeLinecap="round">
          <path d="M443 128L454 160M464 122L474 154" />
        </g>
      ))}
    </g>
  );
}

/* ---------- Something to remember: the same four weeks for both ---------- */

const CELL = 44, GRID = { x: -154, y: -96 };
const dayAt = (d: number) => ({ x: GRID.x + (d % 7) * CELL + CELL / 2, y: GRID.y + Math.floor(d / 7) * CELL + CELL / 2 });
const ROUTINE: Record<string, { words: string; days: number[]; bands?: [number, number][] }> = {
  daily: { words: "Every day", days: Array.from({ length: 28 }, (_, i) => i) },
  weekly: { words: "A new one each week, then a week off", days: [0, 7, 14], bands: [[0, 6], [7, 13], [14, 20]] },
  ring: { words: "In for 3 weeks, then out for 1", days: [0], bands: [[0, 6], [7, 13], [14, 20]] },
  months: { words: "One shot, then about 3 months", days: [0], bands: [[0, 6], [7, 13], [14, 20], [21, 27]] },
  years: { words: "Works for years, with nothing to do each day", days: [], bands: [[0, 6], [7, 13], [14, 20], [21, 27]] },
  each: { words: "A new one each time you have sex", days: [] },
  once: { words: "Done once", days: [], bands: [[0, 6], [7, 13], [14, 20], [21, 27]] },
};
function routine(key: string, k: number): Side {
  const { words, days, bands = [] } = ROUTINE[key] ?? ROUTINE.each;
  return {
    words,
    art: (
      <g>
        <rect x={GRID.x - 12} y={GRID.y - 44} width={CELL * 7 + 24} height={CELL * 4 + 58} rx="20" fill="#fff" opacity=".9" />
        <path d={`M${GRID.x + 8} ${GRID.y - 6}H${GRID.x + CELL * 7 - 8}`} stroke={INK.plum} strokeWidth="2" opacity=".16" />
        {bands.map(([a, b], i) => {
          const from = dayAt(a), to = dayAt(b), grown = seg(k, i * 0.16, i * 0.16 + 0.34);
          return grown > 0 && <path key={a} d={`M${from.x} ${from.y}H${lerp(from.x, to.x, grown)}`} stroke={INK.teal} strokeWidth="26" strokeLinecap="round" opacity=".2" />;
        })}
        {Array.from({ length: 28 }, (_, d) => {
          const { x, y } = dayAt(d), at = days.indexOf(d), on = at < 0 ? 0 : seg(k, (at / Math.max(days.length, 4)) * 0.8, (at / Math.max(days.length, 4)) * 0.8 + 0.14);
          return (
            <g key={d}>
              <circle cx={x} cy={y} r="4" fill={INK.plum} opacity=".28" />
              {on > 0 && <circle cx={x} cy={y} r={14 * on} fill={INK.teal} />}
              {on > 0.7 && <path d={`M${x - 6} ${y}l4 4.500l8-9`} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
            </g>
          );
        })}
      </g>
    ),
  };
}

/* ---------- Getting started ---------- */

const START: Record<string, string> = { none: "No procedure", needle: "A needle each time", arm: "Put in and taken out by a professional", uterus: "Put in by a professional. It can hurt.", surgery: "An operation", loose: "Can come loose or irritate skin", self: "You put it in and take it out" };
function starting(key: string, id: MethodId, k: number, paint: Paint): Side {
  const inside = key === "uterus" || key === "surgery";
  return {
    words: START[key] ?? "",
    art: (
      <g opacity={0.25 + 0.75 * k}>
        {inside ? <Womb id={id} paint={paint} /> : <Thing id={id} s={1.65} />}
      </g>
    ),
  };
}

/* ---------- Periods: change beside the usual, never an amount ---------- */

const DROP = "M0-62C22-26 42-6 42 22A42 42 0 0 1-42 22C-42-6-22-26 0-62Z";
const PERIOD: Record<string, string> = { lighter: "Can get lighter", heavier: "Can get heavier, most at first", spotting: "A little bleeding between periods", unpredictable: "Hard to predict", "then-stop": "Hard to predict, then often stops", "spot-lighter": "Spotting first, then lighter or none", same: "No change" };
function period(key: string, k: number): Side {
  const late = seg(k, 0.45, 0.95);
  const size = key === "lighter" ? lerp(1, 0.58, k) : key === "heavier" ? lerp(1, 1.34, k) : key === "spot-lighter" ? lerp(1, 0.5, late) : key === "then-stop" ? lerp(1, 0.3, late) : 1;
  const fade = key === "then-stop" ? 1 - late * 0.9 : 1;
  const spots = key === "spotting" || key === "unpredictable" || key === "then-stop" || key === "spot-lighter" ? k * (key === "spotting" || key === "unpredictable" ? 1 : 1 - late * 0.85) : 0;
  return {
    words: PERIOD[key] ?? "",
    art: (
      <g>
        <path d={DROP} transform="translate(0 40) scale(1.5) translate(0 -62) translate(0 62)" fill="#fff" opacity=".55" />
        <g transform={`translate(0 ${40 + 96}) scale(${1.5 * size}) translate(0 -64)`} opacity={fade}>
          <path d={DROP} fill="#B8475B" />
          <path d="M-20 24A22 22 0 0 0-2 42" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity=".55" />
        </g>
        <path d={DROP} transform="translate(0 40) scale(1.5)" fill="none" stroke={INK.plum} strokeWidth="2" strokeDasharray="5 5" />
        {spots > 0 && Array.from({ length: 7 }, (_, i) => {
          const side = i % 2 ? 1 : -1;
          return <circle key={i} cx={side * (84 + scatter(i, 2) * 56)} cy={-40 + scatter(i, 4) * 170} r={5 + scatter(i, 6) * 5} fill="#B8475B" opacity={clamp01(spots * 1.8 - scatter(i, 8) * 0.8)} />;
        })}
      </g>
    ),
  };
}

/* ---------- Hormones ---------- */

/** Two different shapes, one under the other, each with its name beside it. */
function hormones(key: string, k: number): Side {
  const names = key === "two" ? ["Estrogen", "Progestin"] : key === "one" ? ["Progestin"] : [];
  return {
    words: names.length === 2 ? "Two hormones" : names.length === 1 ? "One hormone" : "No hormones",
    notes: names.map((text, i) => ({ text, x: 40, y: (i - (names.length - 1) / 2) * 104, show: seg(k, i * 0.25, 0.4 + i * 0.25) })),
    art: (
      <g>
        {names.length === 0 && (
          <g opacity={0.25 + 0.75 * k}>
            <circle r="66" fill="#fff" fillOpacity=".75" stroke={INK.plum} strokeWidth="3" strokeDasharray="8 9" />
            <path d="M-26 0H26" stroke={INK.plum} strokeWidth="8" strokeLinecap="round" opacity=".6" />
          </g>
        )}
        {names.map((name, i) => {
          const on = seg(k, i * 0.25, 0.4 + i * 0.25);
          return (
            <g key={name} transform={`translate(0 ${(i - (names.length - 1) / 2) * 104})`} opacity={0.2 + 0.8 * on}>
              <rect x="-138" y="-40" width="276" height="80" rx="40" fill="#fff" opacity=".9" />
              {name === "Estrogen" ? <circle cx="-94" r="22" fill={INK.teal} /> : <path transform="translate(-94 0)" d="M0-25L21.600-12.500V12.500L0 25L-21.600 12.500V-12.500Z" fill={INK.plum} />}
            </g>
          );
        })}
      </g>
    ),
  };
}

/* ---------- The way in, shown with each guide's own drawing ---------- */

function route(id: string, t: number, paint: Paint): Side {
  const draw = id === "ring" ? ring : patchAlone;
  return {
    words: id === "ring" ? "Through the wall of the vagina" : "Through your skin",
    art: (
      <g>
        <clipPath id={paint.id(`way-${id}`)}>
          <rect x="-184" y="-190" width="368" height="380" rx="28" />
        </clipPath>
        <g clipPath={paint.url(`way-${id}`)}>
          <rect x="-184" y="-190" width="368" height="380" fill="#FBF1EC" />
          <g transform="translate(0 -4) scale(.76) translate(-400 -296)">{draw(t, paint).art}</g>
        </g>
        <rect x="-184" y="-190" width="368" height="380" rx="28" fill="none" stroke="#fff" strokeWidth="4" />
      </g>
    ),
  };
}

export const compareScene = (pair: PairSpec): Scene => (time, paint) => {
  const index = Math.min(pair.beats.length - 1, Math.max(0, Math.floor(time / BEAT + 1e-6)));
  const t = time - index * BEAT, beat = pair.beats[index];
  const next = pair.beats[index + 1], before = pair.beats[index - 1], way = beat.picture.startsWith("delivery");
  // The way in stays on screen while the telling moves from one side to the other.
  const enters = index === 0 || (way && before?.picture.startsWith("delivery")) ? 1 : seg(t, 0, 0.4);
  const leaves = !next || (way && next.picture.startsWith("delivery")) ? 1 : 1 - seg(t, 7.75, 8);
  const show = Math.min(enters, leaves);
  const labels: Label[] = [];
  const sides = ([beat.a, beat.b] as const).map((key, i) => {
    const id = i ? pair.b : pair.a;
    // The left side is told first, then the right, as the words do.
    const first = index === 0 && i === 0;
    // The very first frame is also the poster, so it already shows something.
    const k = Math.max(first ? 0.42 : 0, seg(t, i ? 2.8 : 0.5, i ? 5.6 : 3.4));
    const side: Side =
      beat.picture === "routine" ? routine(key, k)
      : beat.picture === "procedure" ? starting(key, id, seg(t, i ? 1.6 : 0.2, i ? 3 : 1.4), paint)
      : beat.picture === "periods" ? period(key, k)
      : beat.picture === "hormones" ? hormones(key, k)
      : beat.picture === "recap" ? { words: "", art: <g opacity={0.3 + 0.7 * seg(t, 0, 1)}><Thing id={id} s={1.8} /></g> }
      : route(id, beat.picture === "delivery-a" ? (i ? 0 : 0.6 + t * 0.7) : i ? t * 0.8 : 6.2, paint);
    const turn = beat.picture === "delivery-b" ? (before?.picture === "delivery-a" ? seg(t, 0, 0.6) : 1) : 0;
    const telling = way ? (i ? 0.45 + 0.55 * turn : 1 - 0.55 * turn) : 1;
    if (side.words) labels.push({ text: side.words, x: X[i], y: MID + 236, show: show * (way ? telling : first ? 1 : seg(t, i ? 2.6 : 0.4, i ? 3.4 : 1.2)), wrap: true });
    for (const n of side.notes ?? []) labels.push({ ...n, x: X[i] + n.x, y: MID + n.y, show: show * n.show, plain: true });
    return (
      <g key={i} transform={`translate(${X[i]} ${beat.picture === "routine" ? MID + 14 : MID})`} opacity={telling}>
        {side.art}
      </g>
    );
  });
  if (beat.picture === "routine") for (const x of X) labels.push({ text: "4 weeks", x, y: MID - 108, show, plain: true });
  if (beat.picture === "periods") labels.push({ text: "Dashed line: a usual period", x: 400, y: 30, show });
  return {
    art: (
      <g opacity={show}>
        <path d={`M400 60V${MID + 180}`} stroke={INK.plum} strokeWidth="2" opacity=".14" />
        {sides}
      </g>
    ),
    labels,
  };
};
