const paths = {
  arrow: "M5 12h14M13 6l6 6-6 6",
  back: "M19 12H5M11 6l-6 6 6 6",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16 16l4.5 4.5",
  check: "M5 12.5l4.5 4.5L19 7.5",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  chevron: "M6 9l6 6 6-6",
  alert: "M12 4 2.8 19.5h18.4L12 4ZM12 10v4.5M12 17.2v.1",
  print: "M7 9V4h10v5M7 17H4v-6.5A1.5 1.5 0 0 1 5.5 9h13a1.5 1.5 0 0 1 1.5 1.5V17h-3M7 14h10v6H7z",
  swap: "M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4",
  play: "M8 5.5v13l10.5-6.5L8 5.5Z",
  pause: "M8.5 5.5v13M15.5 5.5v13",
  previous: "M17 6l-8 6 8 6V6ZM6.5 6v12",
  next: "M7 6l8 6-8 6V6ZM17.5 6v12",
  loop: "M5 11V10a3.5 3.5 0 0 1 3.5-3.5H18M15 3.5l3 3-3 3M19 13v1a3.5 3.5 0 0 1-3.5 3.5H6M9 20.5l-3-3 3-3",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  minus: "M5 12h14",
  reset: "M4.5 12a7.5 7.5 0 1 0 2.200-5.300L4 9.400M4 4.5v4.900h4.900",
  tag: "M4 5h8M4 12h5M4 19h8M12 5l8 7-8 7",
  parts: "M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1",
  hand: "M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1V4.5a1.5 1.5 0 0 1 3 0V11m0-.5V6.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7c-3 0-4.5-1.5-6-4l-2-3.5a1.5 1.5 0 0 1 2.5-1.600L9 14",
  ask: "M20 11.5a7.500 7.500 0 0 1-11 6.600L4.500 19.500l1.400-4A7.500 7.500 0 1 1 20 11.500ZM12.500 8.200v6.600M9.200 11.500h6.600",
  mic: "M12 14.500a3 3 0 0 0 3-3v-5a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3ZM6 11.500a6 6 0 0 0 12 0M12 17.500V21M9 21h6",
  stop: "M7.500 7.500h9v9h-9z",
  sound: "M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4ZM15.500 9a4 4 0 0 1 0 6M18 6.500a7.700 7.700 0 0 1 0 11",
  mute: "M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4ZM16 9.500l5 5M21 9.500l-5 5",
  target: "M12 18.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5",
  bars: "M4 10v4M8 6.500v11M12 3.500v17M16 7v10M20 10v4",
  more: "M5 12h.1M12 12h.1M19 12h.1",
  menu: "M4 7h16M4 12h16M4 17h16",
  external: "M9 5H5v14h14v-4M13 5h6v6M19 5l-9 9",
} as const;

export function Icon({ name, className = "" }: { name: keyof typeof paths; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
