/**
 * Generic glyphs on a 20×20 field, one stroke weight. The project's icon set
 * carries no brand marks, so a known technology gets a glyph for what it does.
 */
const GLYPHS: Record<string, string> = {
  key: "M7.5 12.5a4 4 0 1 1 3.5-2l6 6M14 13.5l2-2",
  spark: "M10 2.5l1.8 5.7 5.7 1.8-5.7 1.8L10 17.5l-1.8-5.7L2.5 10l5.7-1.8z",
  browser: "M2.5 4h15v12h-15zM2.5 7.5h15M5 5.8h.1M7.2 5.8h.1",
  form: "M4 2.5h12v15H4zM7 7l1 1 2-2M12 7.2h1.5M7 12l1 1 2-2M12 12.2h1.5",
  shield: "M10 2.5l6 2v5c0 4-2.6 6.500-6 8-3.400-1.500-6-4-6-8v-5zM7.300 9.800l2 2 3.500-3.800",
  filter: "M3 4h14l-5.500 6.500v5.500l-3-1.500v-4z",
  api: "M7 5l-4 5 4 5M13 5l4 5-4 5M11.200 4l-2.400 12",
  pulse: "M2 10.500h4l2-6 3.500 11 2.500-5H18",
  chart: "M3 17h14M5.500 14V9.500M10 14V4M14.500 14V7",
  plug: "M7 2.500v4M13 2.500v4M5 6.500h10v3a5 5 0 0 1-10 0zM10 14.500v3",
  queue: "M3 4h14v3.300H3zM3 9h14v3.300H3zM5 15.500h10",
  inbox: "M3 11l2.500-7h9l2.500 7v5H3zM3 11h4l1 2h4l1-2h4",
  pipeline: "M4 6.500a2 2 0 1 0 0-.1M12 6.500a2 2 0 1 0 0-.1M8 6.500h4M14 8.500v3M12 13.500a2 2 0 1 0 0-.1",
  cloud: "M6 15.500a3.500 3.500 0 0 1-.3-7A4.500 4.500 0 0 1 14.300 8a3.800 3.800 0 0 1 0 7.500z",
  gear: "M10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM10 2.500V5M10 15v2.500M2.500 10H5M15 10h2.500M4.700 4.700l1.800 1.800M13.500 13.500l1.800 1.800M15.300 4.700l-1.800 1.800M6.500 13.500l-1.800 1.800",
  graph: "M10 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM4.500 13a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM15.500 13a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM9 6.800L5.500 13M11 6.800l3.500 6.200M6.500 15h7",
  send: "M2.500 9.500L17.500 3l-5 14.500-3-6zM9.500 11.500L17.500 3",
  database: "M4 5c0-3.300 12-3.300 12 0s-12 3.300-12 0v10c0 3.300 12 3.300 12 0V5M4 10c0 3.300 12 3.300 12 0",
  gauge: "M3.500 15a7.500 7.500 0 1 1 13 0M10 12l3.500-4.500M10 12h.1",
  book: "M10 5C8 3.500 5.500 3.300 3 3.500v12c2.500-.2 5 0 7 1.500 2-1.500 4.500-1.700 7-1.500v-12c-2.500-.2-5 0-7 1.500zM10 5v12",
  contract: "M5 2.500h7l3.500 3.500v11.500H5zM12 2.500V6h3.500M7.500 10h5.500M7.500 13.500h3.500",
};

export const ARCHITECTURE_ICONS = Object.keys(GLYPHS);

export function ArchitectureIcon({
  name,
  x = 0,
  y = 0,
  size = 20,
}: {
  name: string;
  x?: number;
  y?: number;
  size?: number;
}) {
  return (
    <svg
      x={x}
      y={y}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={GLYPHS[name]} />
    </svg>
  );
}
