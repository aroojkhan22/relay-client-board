import type { CSSProperties } from "react";
const paths = {
  board: "M3 5h18v14H3z M9 5v14 M15 5v14",
  list: "M8 6h13 M8 12h13 M8 18h13 M3 6h1 M3 12h1 M3 18h1",
  pulse: "M2 13h5l3-8 4 15 3-9 2 2h3",
  plus: "M12 5v14 M5 12h14",
  chevron: "m8 10 4 4 4-4",
  right: "m9 5 7 7-7 7",
  search: "M19 19l-4.5-4.5 M16 10.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0",
  filter: "M3 7h8m4 0h6 M3 17h3m4 0h11 M13 4v6 M8 14v6",
  share:
    "M16 16h3a2 2 0 0 0 2-2v-1a4 4 0 0 0-3-4 M2 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2 M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 3a3 3 0 0 1 0 6",
  folder: "M3 7V5h6l2 2h10v12H3z",
  stack: "m12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5",
  calendar: "M4 6h16v15H4z M8 3v5 M16 3v5 M4 11h16",
  comment: "M3 4h18v13H9l-5 4v-4H3z",
  check: "m5 12 4 4L19 6",
  close: "m6 6 12 12 M18 6 6 18",
  copy: "M8 8h12v13H8z M5 16H3V3h12v2",
  menu: "M3 6h18 M3 12h18 M3 18h18",
  trash: "M3 6h18 M8 6V3h8v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v6l4 2",
  globe:
    "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M3 12h18 M12 3c-5 5-5 13 0 18 5-5 5-13 0-18",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v2",
  spark: "m12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8z",
  link: "m10 13 4-4 M8 16l-1 1a3.5 3.5 0 0 1-5-5l5-5a3.5 3.5 0 0 1 5 0 M16 8l1-1a3.5 3.5 0 1 1 5 5l-5 5a3.5 3.5 0 0 1-5 0",
};
export function Icon({
  n,
  size = 18,
  style,
}: {
  n: keyof typeof paths;
  size?: number;
  style?: CSSProperties;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
    >
      <path d={paths[n]} />
    </svg>
  );
}
