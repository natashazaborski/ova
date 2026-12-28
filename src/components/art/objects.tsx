/**
 * Hand-drawn schematic objects, centred on 0,0. Shading is built from flat
 * shapes, not gradients, so there are no shared SVG IDs to collide when
 * several pages are kept in the DOM.
 */
const C = {
  white: "#FFFDF9",
  porcelain: "#F3ECE5",
  edge: "#B7A79E",
  soft: "#DCD0C7",
  plum: "#35273E",
  copper: "#B87543",
  copperLight: "#E3AC7C",
  copperDark: "#8C5630",
  rose: "#D8A7AD",
  roseDeep: "#BE838C",
  sage: "#A8BEB1",
  sageDeep: "#7F9C8C",
  teal: "#23685F",
  string: "#74666F",
};

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

export function IudObject({ kind, strings = true }: { kind: "copper" | "hormonal"; strings?: boolean }) {
  const arms = "M-56-54C-34-65 34-65 56-54";
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {strings && (
        <g fill="none" stroke={C.string} strokeWidth="1.8">
          <path d="M-1 63C-2 78-7 92-14 104" />
          <path d="M1 63C2 78 6 93 10 106" />
        </g>
      )}
      <rect x="-5" y="-60" width="10" height="116" rx="5" fill={C.white} stroke={C.edge} strokeWidth="1.2" />
      <path d="M2.4-48V52" stroke={C.soft} strokeWidth="2.4" />
      <path d={arms} fill="none" stroke={C.edge} strokeWidth="14.4" />
      <path d={arms} fill="none" stroke={C.soft} strokeWidth="12" />
      <path d="M-56-55.4C-34-66.4 34-66.4 56-55.4" fill="none" stroke={C.white} strokeWidth="9.2" />
      <circle cy="58" r="5" fill="none" stroke={C.edge} strokeWidth="3.4" />
      {kind === "copper" ? (
        <g>
          <rect x="-8" y="-37" width="16" height="82" rx="3" fill={C.copperDark} />
          {range(17).map((i) => (
            <g key={i} transform={`translate(0 ${-36 + i * 4.8})`}>
              <rect x="-9.5" width="19" height="3.9" rx="1.95" fill={C.copper} />
              <rect x="-6" y=".7" width="7" height="1.3" rx=".65" fill={C.copperLight} />
            </g>
          ))}
        </g>
      ) : (
        <g>
          <rect x="-11.5" y="-38" width="23" height="82" rx="6" fill={C.white} stroke={C.edge} strokeWidth="1.3" />
          <path d="M7-31V37" stroke={C.soft} strokeWidth="5" />
          <path d="M-6-30V36" stroke="#fff" strokeWidth="3" />
        </g>
      )}
    </g>
  );
}

export function RingObject() {
  return (
    <g fill="none">
      <ellipse rx="57" ry="53" stroke={C.edge} strokeWidth="15.5" />
      <ellipse rx="57" ry="53" stroke={C.porcelain} strokeWidth="13.5" />
      <ellipse rx="59" ry="55" stroke={C.white} strokeWidth="5" />
      <path d="M-46 26A52 48 0 0 0 40 32" stroke={C.soft} strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

export function PillPackObject({ kind }: { kind: "combined" | "mini" }) {
  const combined = kind === "combined";
  const pill = (row: number) => (combined ? (row < 3 ? C.rose : C.white) : C.sage);
  const edge = (row: number) => (combined ? (row < 3 ? C.roseDeep : C.edge) : C.sageDeep);
  return (
    <g>
      <rect x="-74" y="-50" width="148" height="104" rx={combined ? 12 : 26} fill={C.soft} />
      <rect x="-74" y="-54" width="148" height="104" rx={combined ? 12 : 26} fill={C.white} stroke={C.edge} strokeWidth="1.2" />
      {range(4).map((row) =>
        range(7).map((col) => (
          <g key={`${row}-${col}`} transform={`translate(${-54 + col * 18} ${-34 + row * 21.5})`}>
            <circle r="7.8" fill={C.porcelain} />
            {combined ? (
              <circle r="5.6" fill={pill(row)} stroke={edge(row)} strokeWidth=".9" />
            ) : (
              <rect x="-6.4" y="-4.4" width="12.8" height="8.8" rx="4.4" fill={pill(row)} stroke={edge(row)} strokeWidth=".9" />
            )}
          </g>
        )),
      )}
    </g>
  );
}

function PatchObject() {
  return (
    <g>
      <path d="M-120 78C-92 30-88-16-104-100H40C74-60 92 6 92 100H-120Z" fill="#E6C2AC" />
      <path d="M40-100C74-60 92 6 92 100" fill="none" stroke="#CFA48C" strokeWidth="2" />
      <g transform="translate(-14 -6) rotate(-8)">
        <rect x="-41" y="-38" width="82" height="82" rx="14" fill="#C99D85" />
        <path d="M14-42H41V-15Z" fill="#E6C2AC" stroke="#E6C2AC" strokeWidth="2" />
        <path d="M-27-42H14L41-15V27A14 14 0 0 1 27 41H-27A14 14 0 0 1-41 27V-28A14 14 0 0 1-27-42Z" fill="#F6E7DA" stroke={C.edge} strokeWidth="1.2" />
        <path d="M14-42C13-29 20-16 41-15Z" fill={C.white} stroke={C.edge} strokeWidth="1.2" strokeLinejoin="round" />
        <rect x="-29" y="-10" width="52" height="38" rx="8" fill="none" stroke={C.soft} strokeWidth="2" strokeDasharray="2 5" strokeLinecap="round" />
      </g>
    </g>
  );
}

function ShotObject() {
  return (
    <g>
      <g transform="translate(-34 8)">
        <rect x="-48" y="-46" width="96" height="92" rx="12" fill={C.soft} />
        <rect x="-48" y="-50" width="96" height="92" rx="12" fill={C.white} stroke={C.edge} strokeWidth="1.2" />
        <path d="M-48-26H48V-38A12 12 0 0 0 36-50H-36A12 12 0 0 0-48-38Z" fill={C.rose} />
        <path d="M-24-57V-43M24-57V-43" stroke={C.plum} strokeWidth="4" strokeLinecap="round" />
        {range(12).map((i) => (
          <circle key={i} cx={-30 + (i % 4) * 20} cy={-10 + Math.floor(i / 4) * 19} r="4.6" fill={i === 5 ? C.teal : C.soft} />
        ))}
      </g>
      <g transform="translate(48 -4) rotate(38)" strokeLinecap="round" strokeLinejoin="round">
        <path d="M0 48V80" stroke={C.string} strokeWidth="2" />
        <rect x="-6" y="38" width="12" height="13" rx="3" fill={C.sage} stroke={C.sageDeep} strokeWidth="1.2" />
        <path d="M0-72V-20" stroke={C.edge} strokeWidth="6" />
        <path d="M-13-74H13" stroke={C.edge} strokeWidth="7" />
        <rect x="-13" y="-36" width="26" height="76" rx="6" fill={C.white} stroke={C.edge} strokeWidth="1.4" />
        <path d="M-11.5-6H11.5V33A5 5 0 0 1 6.5 38H-6.500A5 5 0 0 1-11.5 33Z" fill="#DDE6EC" />
        <rect x="-11.5" y="-13" width="23" height="8" rx="2" fill={C.plum} />
        <path d="M12 2H5M12 13H7M12 24H5" stroke={C.string} strokeWidth="1.6" />
        <path d="M-20-37H20" stroke={C.edge} strokeWidth="6" />
      </g>
    </g>
  );
}

function ImplantObject() {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M-130-42C-70-60-10-50 34-44C70-40 104-44 130-50V46C98 52 66 46 30 48C-20 52-80 62-130 48Z" fill="#E6C2AC" />
      <path d="M-130 48C-80 62-20 52 30 48C66 46 98 52 130 46" fill="none" stroke="#CFA48C" strokeWidth="2" />
      <path d="M44-10C56-2 58 12 50 24" fill="none" stroke="#CFA48C" strokeWidth="2.4" />
      <g transform="translate(-34 6) rotate(-5)">
        <rect x="-48" y="-15" width="96" height="30" rx="15" fill="#EFD3C1" />
        <path d="M-32 2H32" stroke={C.edge} strokeWidth="11" />
        <path d="M-32 0H32" stroke={C.white} strokeWidth="9" />
        <path d="M-30 2.600H30" stroke={C.soft} strokeWidth="2" />
      </g>
    </g>
  );
}

function CondomObject() {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <g transform="translate(-52 4)">
        <circle r="40" cy="3" fill={C.soft} />
        <circle r="40" fill="#F4E3C8" stroke="#C9AE84" strokeWidth="1.4" />
        <circle r="31" fill="none" stroke="#DCC49E" strokeWidth="6" />
        <circle r="21" fill="#FAF0DD" stroke="#DCC49E" strokeWidth="1.2" />
        <circle r="8.5" fill="#F4E3C8" stroke="#C9AE84" strokeWidth="1.4" />
      </g>
      <g transform="translate(52 0)">
        <path d="M-32-52C-28-10-26 24-20 48C-14 62 14 62 20 48C26 24 28-10 32-52Z" fill={C.white} stroke={C.edge} strokeWidth="1.4" />
        <path d="M14-34C13-4 11 22 7 42" fill="none" stroke={C.soft} strokeWidth="5" />
        <ellipse cy="-52" rx="35" ry="12" fill={C.porcelain} stroke={C.edge} strokeWidth="6.5" />
        <ellipse cy="-52" rx="35" ry="12" fill="none" stroke={C.white} strokeWidth="4" />
        <ellipse cy="44" rx="17" ry="6" fill="none" stroke={C.sageDeep} strokeWidth="3.5" />
      </g>
    </g>
  );
}

function EmergencyObject() {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <g transform="translate(-26 8) rotate(-7)">
        <rect x="-56" y="-38" width="112" height="84" rx="12" fill={C.soft} />
        <rect x="-56" y="-42" width="112" height="84" rx="12" fill={C.white} stroke={C.edge} strokeWidth="1.2" />
        <circle r="25" fill={C.porcelain} stroke={C.soft} strokeWidth="1.5" />
        <circle r="15" cy="1.5" fill={C.roseDeep} />
        <circle r="15" fill={C.rose} />
        <path d="M-8 0H8" stroke={C.roseDeep} strokeWidth="1.8" />
      </g>
      <g transform="translate(56 -28)">
        <circle r="33" cy="3" fill={C.soft} />
        <circle r="33" fill={C.white} stroke={C.plum} strokeWidth="4" />
        <path d="M0-24V-20M24 0H20M0 24V20M-24 0H-20" stroke={C.edge} strokeWidth="2.5" />
        <path d="M0 0V-15M0 0L11 7" stroke={C.teal} strokeWidth="4" />
      </g>
    </g>
  );
}

function PermanentObject() {
  const side = (
    <g>
      <path d="M22-30C40-44 60-46 74-34" fill="none" stroke="#DDA09A" strokeWidth="9" />
      <path d="M88-22C97-13 98-4 92 6" fill="none" stroke="#DDA09A" strokeWidth="9" />
      <path d="M86 8L82 16M92 9V18M98 7L102 14" stroke="#DDA09A" strokeWidth="4" />
      <ellipse cx="72" cy="17" rx="17" ry="12" fill="#E8C3AA" stroke="#CFA48C" strokeWidth="1.4" />
      <path d="M70-20L90-39M76-13L96-32" stroke={C.teal} strokeWidth="3" />
    </g>
  );
  return (
    <g strokeLinecap="round" strokeLinejoin="round" transform="translate(0 4)">
      {side}
      <g transform="scale(-1 1)">{side}</g>
      <path d="M0-44C24-44 38-32 34-14C30 6 16 20 14 42C13 60-13 60-14 42C-16 20-30 6-34-14C-38-32-24-44 0-44Z" fill="#CD8888" stroke="#B27074" strokeWidth="1.4" />
      <path d="M-17-24C-6-20 6-20 17-24C12-6 4 8 2.5 28H-2.500C-4 8-12-6-17-24Z" fill="#EBC4C2" />
    </g>
  );
}

export const OBJECTS = {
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
