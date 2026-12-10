// GENERATED from worker/src/remotion/clinical/diagrams.tsx by scripts/sync-remotion.mjs — do not edit here.
// Edit the worker file and re-run the script; web/src/remotion/sync.test.ts checks they match.
import React from "react";
import type { Roles } from "./roles";
import { INK } from "./roles";
import type { ArchZone, DiagramId } from "./topic";

/**
 * Code-drawn diagrams for the clinical look (spec section 7): a tooth arch with
 * zones, a brush at 45 degrees to the gumline, floss in a C around a tooth. Drawn
 * in brandInk, the brand darkened to 4.5:1 on white, never the raw brand: a yellow
 * or pale clinic colour vanished on the white card (KM-203 for graphics, KM-210).
 * Tints (the gum, the ridge) may stay light. No stock imagery. Each needs a dentist's one-time sign-off before a
 * clinic's video may carry it (topic.ts DIAGRAMS); until then only sample review
 * renders draw them.
 *
 * Badges pop in over 8 frames each, at the frame their list item arrives.
 */

const TOOTH = "#FFFFFF";
const TOOTH_EDGE = "#B9C4C2";
const BADGE_R = 34;

export type DiagramProps = {
  id: DiagramId;
  roles: Roles;
  frame: number;
  /** Arch only: which zone each list item names, in item order. */
  zones?: (ArchZone | undefined)[];
  /** Frame each zone / mark appears. */
  at?: number[];
  width: number;
};

function pop(frame: number, at: number | undefined): number {
  if (at === undefined) return 1;
  const t = Math.min(1, Math.max(0, (frame - at) / 8));
  return 1 - (1 - t) ** 3;
}

const Badge: React.FC<{ x: number; y: number; n: number; roles: Roles; p: number }> = ({ x, y, n, roles, p }) => (
  <g transform={`translate(${x} ${y}) scale(${0.6 + 0.4 * p})`} opacity={p}>
    <circle r={BADGE_R} fill={roles.brandInk} stroke="#FFFFFF" strokeWidth={6} />
    <text textAnchor="middle" dy="0.36em" fontFamily='"Inter", sans-serif' fontWeight={800} fontSize={38} fill="#FFFFFF">
      {n}
    </text>
  </g>
);

export const Diagram: React.FC<DiagramProps> = (p) => {
  switch (p.id) {
    case "arch":
      return <Arch {...p} />;
    case "brush45":
      return <Brush45 {...p} />;
    case "floss":
      return <Floss {...p} />;
  }
};

// MARK: - Tooth arch (upper arch seen from below; incisors at the top)

/** Tooth widths along the arch from the midline back, one side (mm-like units). */
const WIDTHS = [48, 40, 46, 48, 48, 68, 66];
const DEPTHS = [32, 32, 42, 50, 52, 66, 66];

type Placed = { x: number; y: number; angle: number; w: number; d: number; i: number; side: -1 | 1 };

/** Ellipse point and tangent angle at parameter t (0 = midline top, 1 = the back of the arch). */
function archPoint(t: number, rx: number, ry: number, cx: number, cy: number): { x: number; y: number; angle: number } {
  const a = (Math.PI / 2) * (1 - t) + 0.08 * t; // from the top (pi/2) down toward the back
  const x = rx * Math.cos(a);
  const y = -ry * Math.sin(a);
  const dx = -rx * Math.sin(a);
  const dy = -ry * Math.cos(a);
  return { x: cx + x, y: cy + y, angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

/** Teeth placed by arc length so neighbours never overlap (a 6-unit gap between each). */
export function placeTeeth(rx = 280, ry = 300, cx = 400, cy = 400): Placed[] {
  const N = 600;
  const pts = Array.from({ length: N + 1 }, (_, k) => archPoint(k / N, rx, ry, cx, cy));
  const cum = [0];
  for (let k = 1; k <= N; k++) cum.push(cum[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y));
  const at = (s: number) => {
    const k = Math.max(0, cum.findIndex((c) => c >= s));
    return pts[k] ?? pts[N];
  };
  const out: Placed[] = [];
  for (const side of [-1, 1] as const) {
    let s = 3;
    WIDTHS.forEach((w, i) => {
      const p = at(s + w / 2);
      out.push({ x: side === 1 ? p.x : 2 * cx - p.x, y: p.y, angle: side === 1 ? p.angle : 180 - p.angle, w, d: DEPTHS[i], i, side });
      s += w + 6;
    });
  }
  return out;
}

/** Path along the arch at an offset from the centre line (negative: inside), from t0 to t1, both sides. */
function archPath(offset: number, t0: number, t1: number, rx = 280, ry = 300, cx = 400, cy = 400): string {
  const seg = (side: 1 | -1) => {
    const pts: string[] = [];
    for (let k = 0; k <= 40; k++) {
      const t = t0 + ((t1 - t0) * k) / 40;
      const p = archPoint(t, rx + offset, ry + offset, cx, cy);
      pts.push(`${(side === 1 ? p.x : 2 * cx - p.x).toFixed(1)},${p.y.toFixed(1)}`);
    }
    return pts;
  };
  const right = seg(1);
  const left = seg(-1).reverse();
  return `M${[...left, ...right].join(" L")}`;
}

const Arch: React.FC<DiagramProps> = ({ roles, frame, zones = [], at = [], width }) => {
  const teeth = placeTeeth();
  const zoneAt = (z: ArchZone) => {
    const i = zones.indexOf(z);
    return i < 0 ? undefined : { n: i + 1, p: pop(frame, at[i]) };
  };
  const molars = zoneAt("molars");
  const lingual = zoneAt("lingual");
  const gum = zoneAt("gumline");
  // Back three teeth each side are the molars zone (second premolar is i=4; molars i=5,6).
  const isMolar = (t: Placed) => t.i >= 5;
  const backL = teeth.find((t) => t.side === -1 && t.i === 6)!;
  return (
    <svg viewBox="0 30 800 440" width={width} height={(width * 440) / 800} style={{ display: "block", overflow: "visible" }}>
      {/* The gum ridge the teeth stand in. */}
      <path d={archPath(0, 0, 1)} fill="none" stroke={roles.brandTint} strokeWidth={118} strokeLinecap="round" strokeLinejoin="round" />
      {/* Along the gums: the gingival margin on the outer (cheek and lip) side of every tooth. */}
      {gum ? <path d={archPath(40, 0, 1)} fill="none" stroke={roles.brandInk} strokeWidth={9} strokeLinecap="round" opacity={gum.p} /> : null}
      {/* Inside fronts: the lingual (tongue-side) surfaces of the six front teeth. */}
      {lingual ? <path d={archPath(-30, 0, 0.36)} fill="none" stroke={roles.brandInk} strokeWidth={12} strokeLinecap="round" opacity={lingual.p} /> : null}
      {teeth.map((t, k) => {
        const hit = molars && isMolar(t);
        return (
          <g key={k} transform={`translate(${t.x} ${t.y}) rotate(${t.angle})`}>
            <rect
              x={-t.w / 2}
              y={-t.d / 2}
              width={t.w}
              height={t.d}
              rx={Math.min(t.w, t.d) * 0.42}
              fill={hit ? mixOpacity(roles.brandInk, molars!.p * 0.85) : TOOTH}
              stroke={hit ? roles.brandInk : TOOTH_EDGE}
              strokeWidth={3}
            />
          </g>
        );
      })}
      {molars ? <Badge x={backL.x - 62} y={backL.y - 6} n={molars.n} roles={roles} p={molars.p} /> : null}
      {molars ? <Badge x={800 - backL.x + 62} y={backL.y - 6} n={molars.n} roles={roles} p={molars.p} /> : null}
      {lingual ? <Badge x={400} y={170} n={lingual.n} roles={roles} p={lingual.p} /> : null}
      {gum ? <Badge x={400 + 205} y={95} n={gum.n} roles={roles} p={gum.p} /> : null}
    </svg>
  );
};

/** The brand fill fading in with its badge (a hex with alpha). */
function mixOpacity(hex: string, p: number): string {
  const a = Math.round(Math.min(1, Math.max(0, p)) * 255).toString(16).padStart(2, "0");
  return `${hex}${a}`;
}

// MARK: - Brush at 45 degrees to the gumline (side view of one tooth)

const Brush45: React.FC<DiagramProps> = ({ roles, frame, at = [], width }) => {
  const p = pop(frame, at[0] ?? 10);
  // Contact point: where the crown meets the gum on the tooth's outer side.
  const P = { x: 424, y: 300 };
  const d = { x: -Math.SQRT1_2, y: Math.SQRT1_2 }; // bristle direction: down and in, 45 degrees to the long axis
  const n = { x: Math.SQRT1_2, y: Math.SQRT1_2 }; // across the bristles
  const LEN = 92;
  const offs = [-12, 0, 12, 24, 36, 48, 60]; // tips along the gum margin, the first just on the crown
  const mid = (offs[0] + offs[offs.length - 1]) / 2;
  const head = { x: P.x + n.x * mid - d.x * (LEN + 30), y: P.y + n.y * mid - d.y * (LEN + 30) };
  const R = 236; // the angle arc clears the brush head
  const gum = mixOpacity(roles.brand, 0.24);
  return (
    <svg viewBox="0 40 800 470" width={width} height={(width * 470) / 800} style={{ display: "block", overflow: "visible" }}>
      {/* Tooth in side view: crown above the gum, root below it. */}
      <path
        d="M246 300 C 236 220, 240 140, 270 100 C 296 70, 370 70, 396 100 C 424 140, 430 220, 424 300 C 420 380, 392 470, 352 500 C 340 508, 326 508, 314 500 C 276 470, 250 380, 246 300 Z"
        fill="#FBFCFC"
        stroke="#7F918E"
        strokeWidth={6}
        strokeLinejoin="round"
      />
      {/* The gum over the root; its edge on the tooth is the gumline. */}
      <path d="M130 316 C 190 304, 226 292, 248 300 L 422 300 C 446 292, 490 302, 560 316 L 560 510 L 130 510 Z" fill={gum} />
      <path d="M130 316 C 190 304, 226 292, 248 300 M 422 300 C 446 292, 490 302, 560 316" fill="none" stroke={roles.brandInk} strokeWidth={7} strokeLinecap="round" />
      {/* The tooth's long axis, the reference for the angle. */}
      <line x1={P.x} y1={P.y - R - 6} x2={P.x} y2={P.y + 8} stroke={INK} strokeOpacity={0.4} strokeWidth={4} strokeDasharray="10 10" />
      <g opacity={p} transform={`translate(${(1 - p) * 40} ${(1 - p) * -40})`}>
        {offs.map((o, k) => {
          const tip = { x: P.x + n.x * o, y: P.y + n.y * o };
          const root = { x: tip.x - d.x * LEN, y: tip.y - d.y * LEN };
          return <line key={k} x1={root.x} y1={root.y} x2={tip.x} y2={tip.y} stroke={INK} strokeOpacity={0.62} strokeWidth={8} strokeLinecap="round" />;
        })}
        {/* The brush head, seen end on (the handle runs along the teeth, out of the picture). */}
        <rect x={head.x - 70} y={head.y - 36} width={140} height={72} rx={22} fill={roles.brandInk} transform={`rotate(45 ${head.x} ${head.y})`} />
        {/* The bristle line extended, and the 45 degree arc from the long axis to it. */}
        <line x1={P.x} y1={P.y} x2={P.x + R * Math.SQRT1_2} y2={P.y - R * Math.SQRT1_2} stroke={roles.brandInk} strokeWidth={4} strokeDasharray="10 10" />
        <path d={`M ${P.x} ${P.y - R} A ${R} ${R} 0 0 1 ${P.x + R * Math.SQRT1_2} ${P.y - R * Math.SQRT1_2}`} fill="none" stroke={roles.brandInk} strokeWidth={6} strokeLinecap="round" />
        <text x={P.x + (R + 26) * Math.sin(Math.PI / 8)} y={P.y - (R + 26) * Math.cos(Math.PI / 8)} fontFamily='"Inter", sans-serif' fontWeight={800} fontSize={48} fill={roles.brandInk}>
          45°
        </text>
      </g>
    </svg>
  );
};

// MARK: - Floss in a C around one tooth

const Floss: React.FC<DiagramProps> = ({ roles, frame, at = [], width }) => {
  const p = pop(frame, at[0] ?? 10);
  const crown = (x: number) =>
    `M${x} 330 C ${x - 6} 250, ${x + 4} 160, ${x + 40} 130 C ${x + 70} 108, ${x + 110} 108, ${x + 140} 130 C ${x + 176} 160, ${x + 186} 250, ${x + 180} 330 Z`;
  return (
    <svg viewBox="0 0 800 480" width={width} height={(width * 480) / 800} style={{ display: "block", overflow: "visible" }}>
      <rect x={150} y={330} width={500} height={150} rx={30} fill={roles.brandTint} />
      <path d={crown(210)} fill={TOOTH} stroke={TOOTH_EDGE} strokeWidth={4} />
      <path d={crown(410)} fill={TOOTH} stroke={TOOTH_EDGE} strokeWidth={4} />
      <path d="M150 330 C 300 318, 500 318, 650 330" fill="none" stroke={roles.brandInk} strokeWidth={6} />
      {/* The floss hugs the side of the right tooth in a C, just under the gumline. */}
      <path
        d="M 400 40 L 404 300 C 406 352, 470 360, 520 350"
        fill="none"
        stroke={roles.brandInk}
        strokeWidth={9}
        strokeLinecap="round"
        strokeDasharray="700"
        strokeDashoffset={700 * (1 - p)}
      />
    </svg>
  );
};
