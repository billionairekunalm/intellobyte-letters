import { PAGE, type Line } from "../lib/letter.ts";

/** Draws exactly the lines the PDF will contain, at the same positions. */
export default function Preview({ lines }: { lines: Line[] }) {
  return (
    <svg className="sheet" viewBox={`0 0 ${PAGE.width} ${PAGE.height}`} role="img" aria-label={`Letter preview. ${lines.map((l) => l.text).join(" ")}`}>
      <image href="/letter/letterhead.png" width={PAGE.width} height={PAGE.height} preserveAspectRatio="none" />
      {lines.map((l, i) => (
        <text key={i} x={l.x - PAGE.x} y={PAGE.height - (l.y - PAGE.y)} style={{ fontSize: l.size, fontWeight: l.bold ? 700 : 400, letterSpacing: l.spacing }}>
          {l.text}
        </text>
      ))}
    </svg>
  );
}
