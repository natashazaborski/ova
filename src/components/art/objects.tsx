"use client";

import type { MethodId } from "@/lib/content/ids";
import { useLit } from "./lit";

/** Schematic objects, centred on 0,0 and about 160 units across. */
const EDGE = "#B5A396";
const PLUM = "#35273E";
const TEAL = "#23685F";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

type IudProps = {
  kind: "copper" | "hormonal";
  strings?: boolean;
  /** Outlines the coil or reservoir. */
  highlight?: boolean;
};

export function IudObject({ kind, strings = true, highlight = false }: IudProps) {
  const { lit, defs } = useLit();
  const arms = "M-56-54C-34-66 34-66 56-54";
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {defs}
      {strings && (
        <g fill="none" stroke="#6F6069" strokeWidth="1.3">
          <path d="M-1 63C-2 78-6 92-12 105" />
          <path d="M1 63C2 78 5 93 9 107" />
        </g>
      )}
      <path d={arms} fill="none" stroke={EDGE} strokeWidth="12.6" />
      <path d={arms} fill="none" stroke="#DDD0C6" strokeWidth="11.8" />
      <path d="M-56-55C-34-67 34-67 56-55" fill="none" stroke="#F6F0EA" strokeWidth="9.4" />
      <path d="M-55-57C-34-68.5 30-68.5 52-57.5" fill="none" stroke="#fff" strokeWidth="3.6" />
      <path d="M-4.6-58H4.6V52A4.6 4.6 0 0 1-4.6 52Z" fill={lit("px")} stroke={EDGE} strokeWidth=".6" />
      <circle cy="58" r="4.6" fill="none" stroke={EDGE} strokeWidth="3.4" />
      <circle cy="58" r="4.6" fill="none" stroke="#F3EBE4" strokeWidth="2.2" />
      {kind === "copper" ? (
        <g>
          <rect x="-7.5" y="-37" width="15" height="82" rx="2" fill="#6B3C1D" />
          {range(24).map((i) => (
            <rect key={i} x="-9" y={-37 + i * 3.4} width="18" height="3" rx="1.5" fill={lit("copper")} transform={`rotate(-2.5 0 ${-35 + i * 3.4})`} />
          ))}
        </g>
      ) : (
        <g>
          <rect x="-10.5" y="-38" width="21" height="83" rx="5" fill={lit("px")} stroke={EDGE} strokeWidth=".7" />
          <path d="M-10-31H10M-10 38H10" stroke="#C9B8AC" strokeWidth=".6" />
          <path d="M-4.2-26V33" stroke="#fff" strokeWidth="2.6" opacity=".9" />
        </g>
      )}
      <rect
        x="-14"
        y="-42"
        width="28"
        height="91"
        rx="9"
        fill="none"
        stroke={TEAL}
        strokeWidth="1.8"
        style={{ opacity: highlight ? 1 : 0, transition: "opacity 300ms" }}
      />
    </g>
  );
}

export function RingObject() {
  const { lit, defs } = useLit();
  return (
    <g fill="none" strokeLinecap="round">
      {defs}
      <ellipse rx="60" ry="60" stroke={EDGE} strokeWidth="13.6" />
      <ellipse rx="60" ry="60" stroke={lit("py")} strokeWidth="12.6" />
      <circle r="63" stroke="#fff" strokeWidth="2.8" strokeDasharray="150 300" transform="rotate(168)" opacity=".95" />
      <circle r="56.5" stroke="#fff" strokeWidth="2.4" strokeDasharray="105 300" transform="rotate(8)" opacity=".75" />
      <circle r="56" stroke="#BCA99C" strokeWidth="1.6" strokeDasharray="120 300" transform="rotate(188)" opacity=".5" />
    </g>
  );
}

export function PillPackObject({ kind }: { kind: "combined" | "mini" }) {
  const { lit, defs } = useLit();
  const combined = kind === "combined";
  const r = combined ? 10 : 24;
  return (
    <g>
      {defs}
      <rect x="-78" y="-49" width="156" height="106" rx={r} fill="#CDBDB1" />
      <rect x="-78" y="-53" width="156" height="106" rx={r} fill={lit("panel")} stroke={EDGE} strokeWidth=".6" />
      <rect x="-72" y="-47" width="144" height="94" rx={r - 5} fill="none" stroke="#fff" strokeWidth="1.4" />
      {range(4).map((row) =>
        range(7).map((col) => (
          <g key={`${row}-${col}`} transform={`translate(${-55.5 + col * 18.5} ${-32 + row * 21.5})`}>
            <circle r="8.2" fill="#D9CBC0" />
            <circle r="7.9" cy=".7" fill="#F3EBE4" />
            {combined ? (
              <circle r="5.9" fill={lit(row < 3 ? "rose" : "white")} />
            ) : (
              <rect x="-6.6" y="-4.6" width="13.2" height="9.2" rx="4.6" fill={lit("sage")} />
            )}
            <path d="M-4.5-3.8A6 6 0 0 1-1-5.8" stroke="#fff" strokeWidth="1.3" fill="none" strokeLinecap="round" opacity=".85" />
          </g>
        )),
      )}
    </g>
  );
}

function PatchObject() {
  const { lit, defs } = useLit();
  return (
    <g transform="rotate(-7)" strokeLinejoin="round">
      {defs}
      <path d="M-46-58H24L60-22V44A15 15 0 0 1 45 59H-46A15 15 0 0 1-61 44V-43A15 15 0 0 1-46-58Z" fill="#CBA58E" transform="translate(0 4)" />
      <path d="M-46-58H24L60-22V44A15 15 0 0 1 45 59H-46A15 15 0 0 1-61 44V-43A15 15 0 0 1-46-58Z" fill={lit("skin")} />
      <rect x="-42" y="-20" width="80" height="60" rx="9" fill="#F8E9DE" opacity=".55" />
      <rect x="-42" y="-20" width="80" height="60" rx="9" fill="none" stroke="#fff" strokeWidth="1.3" opacity=".8" />
      <path d="M24-58C21-40 32-20 60-22Z" fill="#B88F78" opacity=".45" transform="translate(-3 4)" />
      <path d="M24-58C21-41 33-21 60-22Z" fill={lit("py")} stroke={EDGE} strokeWidth=".6" />
    </g>
  );
}

function ShotObject() {
  const { lit, defs } = useLit();
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {defs}
      <g transform="translate(-32 10)">
        <rect x="-46" y="-42" width="92" height="90" rx="11" fill="#CDBDB1" />
        <rect x="-46" y="-46" width="92" height="90" rx="11" fill={lit("panel")} stroke={EDGE} strokeWidth=".6" />
        <path d="M-46-24H46V-35A11 11 0 0 0 35-46H-35A11 11 0 0 0-46-35Z" fill="#D8A7AD" />
        <path d="M-22-52V-40M22-52V-40" stroke={PLUM} strokeWidth="3.6" />
        {range(12).map((i) => (
          <circle key={i} cx={-28.5 + (i % 4) * 19} cy={-8 + Math.floor(i / 4) * 18} r="4.2" fill={i === 5 ? TEAL : "#DDD0C6"} />
        ))}
      </g>
      <g transform="translate(46 -6) rotate(38)">
        <path d="M0 48V82" stroke="#8D7F88" strokeWidth="1.7" />
        <rect x="-5.5" y="38" width="11" height="13" rx="2.5" fill={lit("sage")} />
        <rect x="-3" y="-74" width="6" height="58" fill={lit("px")} stroke={EDGE} strokeWidth=".5" />
        <rect x="-15" y="-80" width="30" height="7" rx="3.5" fill={lit("px")} stroke={EDGE} strokeWidth=".6" />
        <rect x="-12.5" y="-37" width="25" height="77" rx="5" fill={lit("sheer")} stroke={EDGE} strokeWidth=".8" />
        <path d="M-11-6H11V33A5 5 0 0 1 6 38H-6A5 5 0 0 1-11 33Z" fill={lit("liquid")} />
        <rect x="-11.5" y="-14" width="23" height="8" rx="2" fill={PLUM} />
        <path d="M12 3H6M12 13H8M12 23H6" stroke="#74666F" strokeWidth="1.2" />
        <path d="M-7-32V32" stroke="#fff" strokeWidth="2.4" opacity=".8" />
        <rect x="-21" y="-41" width="42" height="6.5" rx="3.2" fill={lit("px")} stroke={EDGE} strokeWidth=".6" />
      </g>
    </g>
  );
}

function ImplantObject() {
  const { lit, defs } = useLit();
  return (
    <g strokeLinecap="round">
      {defs}
      <g mask={lit("ends")} transform="scale(.84 1)">
        <path d="M-125-34C-70-52-12-46 34-38C70-32 100-34 125-38V44C96 48 66 42 30 44C-20 48-80 56-125 46Z" fill={lit("skin")} />
      </g>
      <g transform="translate(-4 2) rotate(-5)">
        <rect x="-52" y="-14" width="104" height="28" rx="14" fill="#FBEFE6" opacity=".6" />
        <path d="M-36 3.5H36" stroke="#B98E77" strokeWidth="9" opacity=".45" />
        <rect x="-41" y="-5" width="82" height="10" rx="5" fill={lit("py")} stroke={EDGE} strokeWidth=".6" />
        <path d="M-35-2.2H33" stroke="#fff" strokeWidth="2" />
      </g>
    </g>
  );
}

function CondomObject() {
  const { lit, defs } = useLit();
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {defs}
      <g transform="translate(-48 14)">
        <circle r="38" cy="4" fill="#C2A67A" />
        <circle r="38" fill={lit("latexDome")} />
        <circle r="31" fill="none" stroke={lit("latex")} strokeWidth="8" />
        <circle r="35" fill="none" stroke="#FFF9EC" strokeWidth="1.4" strokeDasharray="80 200" transform="rotate(170)" />
        <circle r="24" fill={lit("latexDome")} stroke="#CDB183" strokeWidth=".8" />
        <circle r="9" fill={lit("latexDome")} stroke="#CDB183" strokeWidth=".8" />
      </g>
      <g transform="translate(46 0)">
        <path d="M-33-50C-28-8-27 24-21 46C-15 60 15 60 21 46C27 24 28-8 33-50Z" fill={lit("sheer")} stroke="#AEBDB5" strokeWidth=".9" />
        <path d="M-20-32C-17 0-16 22-12 40" fill="none" stroke="#fff" strokeWidth="4" />
        <ellipse cy="43" rx="17" ry="6" fill="none" stroke="#8FA99B" strokeWidth="3" />
        <ellipse cy="-50" rx="36" ry="12" fill="#E3EAE6" stroke={EDGE} strokeWidth="6.4" />
        <ellipse cy="-50" rx="36" ry="12" fill="none" stroke={lit("py")} strokeWidth="5.4" />
      </g>
    </g>
  );
}

function EmergencyObject() {
  const { lit, defs } = useLit();
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {defs}
      <g transform="translate(-16 10) rotate(-6)">
        <rect x="-60" y="-38" width="120" height="86" rx="11" fill="#CDBDB1" />
        <rect x="-60" y="-42" width="120" height="86" rx="11" fill={lit("panel")} stroke={EDGE} strokeWidth=".6" />
        <circle r="27" fill="#D9CBC0" />
        <circle r="26.4" cy="1.4" fill="#F3EBE4" />
        <circle r="16" cy="2" fill="#A86B76" />
        <circle r="16" fill={lit("rose")} />
        <path d="M-9 0H9" stroke="#B67883" strokeWidth="1.4" />
        <path d="M-20-13A24 24 0 0 1-8-22" fill="none" stroke="#fff" strokeWidth="2.2" />
      </g>
      <g transform="translate(56 -36)">
        <circle r="29" cy="3" fill="#CDBDB1" />
        <circle r="29" fill={lit("white")} stroke={PLUM} strokeWidth="2.6" />
        <path d="M0-22V-19M22 0H19M0 22V19M-22 0H-19" stroke={EDGE} strokeWidth="1.8" />
        <path d="M0 0V-14M0 0L10 6" stroke={TEAL} strokeWidth="2.8" />
      </g>
    </g>
  );
}

function PermanentObject() {
  const { lit, defs } = useLit();
  const side = (
    <g>
      <path d="M22-30C40-46 62-48 76-34" fill="none" stroke="#C48782" strokeWidth="9.6" />
      <path d="M22-30C40-46 62-48 76-34" fill="none" stroke="#E6B1AA" strokeWidth="7.6" />
      <path d="M90-22C98-13 99-4 93 6M88 8L83 16M93 9V18M99 7L103 14" fill="none" stroke="#DDA09A" strokeWidth="6" />
      <ellipse cx="72" cy="19" rx="17" ry="12" fill={lit("ovary")} />
      <path d="M71-21L90-41M78-14L97-33" stroke={TEAL} strokeWidth="2.4" />
    </g>
  );
  return (
    <g strokeLinecap="round" strokeLinejoin="round" transform="translate(0 2)">
      {defs}
      {side}
      <g transform="scale(-1 1)">{side}</g>
      <path d="M0-46C25-46 39-33 35-14C31 6 16 20 14 44C13 60-13 60-14 44C-16 20-31 6-35-14C-39-33-25-46 0-46Z" fill={lit("muscle")} />
      <path d="M-19-26C-7-21 7-21 19-26C14-6 5 8 3 30H-3C-5 8-14-6-19-26Z" fill="#A95865" />
      <path d="M-14-21C-5-18 5-18 14-21C10-4 3 9 1.5 30H-1.5C-3 9-10-4-14-21Z" fill="#F2DAD8" />
    </g>
  );
}

export const OBJECTS: Record<MethodId, () => React.ReactNode> = {
  "combined-pill": () => <PillPackObject kind="combined" />,
  patch: PatchObject,
  ring: RingObject,
  "mini-pill": () => <PillPackObject kind="mini" />,
  shot: ShotObject,
  implant: ImplantObject,
  "hormonal-iud": () => <IudObject kind="hormonal" />,
  "copper-iud": () => <IudObject kind="copper" />,
  condoms: CondomObject,
  emergency: EmergencyObject,
  permanent: PermanentObject,
};
