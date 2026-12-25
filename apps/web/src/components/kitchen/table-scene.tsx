// ============================================
// Maate Web — The kitchen table
// Four boxes for a day, a glass of water, a cup of tea
// ============================================

'use client';

import { Box, BOXES } from '@/lib/boxes';
import { cn } from '@/lib/utils';
import * as React from 'react';

const PILLS = ['#fffaf2', '#f2935c', '#fff0a8', '#8fb6e8', '#f7b6c2', '#9ed6b8'];

interface SceneProps {
  boxes?: Box[];
  /** How full the glass is, 0 to 1. */
  water?: number;
  onBox?: (box: Box) => void;
  onGlass?: () => void;
  /** Colour of each medicine, so it looks the same in every box. */
  pillIndex?: (medicineId: string) => number;
  decorative?: boolean;
  /** Always use the two-by-two table. */
  tall?: boolean;
  className?: string;
}

const stateWord = (b: Box) =>
  b.state === 'late'
    ? 'Still full'
    : b.state === 'taken'
      ? 'Taken'
      : b.state === 'empty'
        ? 'Nothing in it'
        : b.time;

export function Pillbox({
  box,
  x,
  y,
  w = 200,
  onClick,
  pillIndex,
}: {
  box: Box;
  x: number;
  y: number;
  w?: number;
  onClick?: () => void;
  pillIndex?: (id: string) => number;
}) {
  const { name, color } = BOXES[box.index]!;
  const open = box.state === 'taken';
  const pills = box.doses.slice(0, 4);
  const gap = pills.length > 3 ? 40 : 50;
  const act = box.doses.length ? onClick : undefined;
  return (
    <g
      transform={`translate(${x} ${y})`}
      className={cn(act && 'pillbox', box.state === 'late' && 'pillbox late')}
      {...(act && {
        role: 'button',
        tabIndex: 0,
        'aria-pressed': open,
        'aria-label': `${name} box, ${stateWord(box)}. ${box.doses.map((d) => d.med.medicineName).join(', ')}. ${open ? 'Mark as not taken' : 'Mark as taken'}`,
        onClick: act,
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            act();
          }
        },
      })}
    >
      <ellipse
        cx={w / 2 + 14}
        cy="176"
        rx={w * 0.62}
        ry="20"
        fill="var(--scene-shadow)"
        opacity=".32"
      />
      <rect
        className="ring"
        x="-16"
        y="4"
        width={w + 32}
        height="186"
        rx="30"
        fill="none"
        stroke="var(--scene-glow)"
        strokeWidth="6"
        opacity="0"
      />
      <rect y="40" width={w} height="134" rx="20" fill={color} />
      <rect x="12" y="52" width={w - 24} height="110" rx="12" fill="#fff" opacity=".34" />
      {pills.map((d, i) => {
        const px = w / 2 + (i - (pills.length - 1) / 2) * gap;
        return (
          <g key={d.med.id + d.time} className="pill" opacity={d.taken ? 0 : 1}>
            <ellipse cx={px + 2} cy="136" rx="23" ry="15" fill="#7a2c12" opacity=".2" />
            <circle
              cx={px}
              cy="124"
              r={pills.length > 3 ? 18 : 22}
              fill={PILLS[(pillIndex?.(d.med.id) ?? i) % PILLS.length]}
            />
            <path
              d={`M${px - 12} 124H${px + 12}`}
              stroke="#7a2c12"
              strokeOpacity=".25"
              strokeWidth="3"
            />
          </g>
        );
      })}
      <g
        className="lid"
        style={{ transform: `translate(0px, ${open ? 32 : 40}px) rotate(${open ? -34 : 0}deg)` }}
      >
        <rect y="-26" width={w} height="34" rx="14" fill={color} />
        <rect y="-26" width={w} height="34" rx="14" fill="#fff" opacity=".38" />
        <rect x={w / 2 - 20} width="40" height="13" rx="6" fill={color} />
      </g>
      <text
        x={w / 2}
        y="222"
        textAnchor="middle"
        fontSize="25"
        letterSpacing="-.9"
        fill="var(--scene-ink)"
      >
        {name}
      </text>
      <text x={w / 2} y="247" textAnchor="middle" fontSize="18" fill="var(--scene-ink-2)">
        {stateWord(box)}
      </text>
    </g>
  );
}

function Glass({ x, y, k, onClick }: { x: number; y: number; k: number; onClick?: () => void }) {
  return (
    <g
      transform={`translate(${x} ${y})`}
      onClick={onClick}
      style={onClick && { cursor: 'pointer' }}
      aria-hidden="true"
    >
      <ellipse cx="66" cy="196" rx="70" ry="13" fill="var(--scene-shadow)" opacity=".3" />
      <path d="M0 0H116L102 196H14Z" fill="#fff" opacity=".32" />
      {k > 0 && (
        <path
          d={`M${14 - 13.3 * k} ${196 - 186 * k}H${102 + 13.3 * k}L102 196H14Z`}
          fill="#a9dbe6"
          opacity=".82"
        />
      )}
      <path d="M14 14L24 176" stroke="#fff" strokeWidth="7" opacity=".7" strokeLinecap="round" />
      <path d="M0 0H116L102 196H14Z" fill="none" stroke="#fff" strokeWidth="3" opacity=".75" />
    </g>
  );
}

function Cup({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} aria-hidden="true">
      <ellipse cx="80" cy="178" rx="88" ry="15" fill="var(--scene-shadow)" opacity=".34" />
      <path d="M0 14L18 170Q75 190 132 170L150 14Z" fill="url(#steel)" />
      <ellipse cx="75" cy="14" rx="75" ry="19" fill="#d9ccc5" />
      <ellipse cx="75" cy="16" rx="66" ry="14" fill="#c58a57" />
      <ellipse cx="58" cy="14" rx="34" ry="6" fill="#dcab7b" />
      {[0, 1].map((i) => (
        <path
          key={i}
          className="steam"
          style={{ animationDelay: `${i * -1.7}s` }}
          d={`M${58 + i * 34} -14q-14 -26 0 -48t0 -46`}
          stroke="#fff6e6"
          strokeWidth="7"
          fill="none"
          strokeLinecap="round"
          opacity=".38"
        />
      ))}
    </g>
  );
}

function Marigold({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      {(
        [
          [44, 14, '#ee8a16'],
          [32, 12, '#f7a324'],
          [19, 9, '#fdbb3c'],
        ] as const
      ).map(([r, n, fill]) =>
        Array.from({ length: n }, (_, i) => (
          <ellipse
            key={`${r}-${i}`}
            cx={r * 0.62}
            rx={r * 0.5}
            ry={r * 0.24}
            fill={fill}
            stroke="#d97508"
            strokeOpacity=".35"
            transform={`rotate(${Math.round((i * 360) / n + r)})`}
          />
        )),
      )}
      <circle r="8" fill="#d97508" />
    </g>
  );
}

/** The whole picture. Fills its parent; the table always sits at the bottom. */
export function TableScene({
  boxes,
  water = 0.5,
  onBox,
  onGlass,
  pillIndex,
  decorative,
  tall,
  className,
}: SceneProps) {
  const phone = useNarrow();
  const narrow = tall || phone;
  const list = boxes ?? DEMO;
  const view = narrow ? '0 0 500 960' : '0 0 1440 800';
  return (
    <svg
      viewBox={view}
      preserveAspectRatio="xMidYMax meet"
      className={className}
      role={decorative ? undefined : 'group'}
      aria-label={decorative ? undefined : 'Today’s four boxes'}
      aria-hidden={decorative}
    >
      <defs>
        <linearGradient id="scene-wall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--scene-wall-a)" />
          <stop offset="1" stopColor="var(--scene-wall-b)" />
        </linearGradient>
        <linearGradient id="scene-table" x1="0" x2="1">
          <stop offset="0" stopColor="var(--scene-table-a)" />
          <stop offset="1" stopColor="var(--scene-table-b)" />
        </linearGradient>
        <radialGradient id="scene-lamp">
          <stop offset="0" stopColor="#ffb469" stopOpacity=".75" />
          <stop offset="1" stopColor="#ffb469" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="steel" x1="0" x2="1">
          <stop offset="0" stopColor="#8d7f79" />
          <stop offset=".22" stopColor="#f3ebe6" />
          <stop offset=".45" stopColor="#b3a49d" />
          <stop offset=".72" stopColor="#efe6e1" />
          <stop offset="1" stopColor="#7d6e68" />
        </linearGradient>
      </defs>
      {narrow ? (
        <>
          <Wall edge={390} />
          {/* The narrow table has words above it, so only the flower stays */}
          <Marigold x={474} y={424} />
          {list.map((b, i) => (
            <Pillbox
              key={b.index}
              box={b}
              x={34 + (i % 2) * 232}
              y={430 + Math.floor(i / 2) * 258}
              onClick={onBox && (() => onBox(b))}
              pillIndex={pillIndex}
            />
          ))}
        </>
      ) : (
        <>
          <Wall edge={540} />
          <Cup x={84} y={520} s={0.84} />
          <Marigold x={262} y={690} />
          <Glass x={334} y={450} k={water} onClick={onGlass} />
          {list.map((b, i) => (
            <Pillbox
              key={b.index}
              box={b}
              x={470 + i * 236}
              y={508}
              onClick={onBox && (() => onBox(b))}
              pillIndex={pillIndex}
            />
          ))}
        </>
      )}
    </svg>
  );
}

function Wall({ edge }: { edge: number }) {
  return (
    <g aria-hidden="true">
      <path d={`M-1600 -1200H3200V${edge}H-1600Z`} fill="url(#scene-wall)" />
      <path
        d={`M1169 -600H1478L1010 ${edge}H640ZM1518 -600H1637L1210 ${edge}H1070Z`}
        fill="var(--scene-beam)"
        style={{ opacity: 'var(--scene-beam-o)' }}
      />
      <circle
        cx={edge * 1.75}
        cy={edge * 0.5}
        r={edge * 1.1}
        fill="url(#scene-lamp)"
        style={{ opacity: 'var(--scene-lamp-o)' }}
      />
      <path d={`M-1600 ${edge}H3200V2400H-1600Z`} fill="url(#scene-table)" />
      <path d={`M-1600 ${edge}H3200`} stroke="var(--scene-edge)" strokeWidth="3" opacity=".5" />
    </g>
  );
}

function useNarrow() {
  const [narrow, setNarrow] = React.useState(false);
  React.useEffect(() => {
    const q = window.matchMedia('(max-width: 760px)');
    const on = () => setNarrow(q.matches);
    on();
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return narrow;
}

const pill = (id: string, time: string, taken = false) => ({
  med: { id, medicineName: '' },
  time,
  taken,
  snoozed: false,
  before: false,
  checked: false,
  seen: false,
});
/** Used only where the table is a picture: sign in, sign up. */
const DEMO: Box[] = [
  { index: 0, state: 'taken', time: '08:00', doses: [pill('1', '08:00', true)] },
  { index: 1, state: 'later', time: '14:00', doses: [pill('1', '14:00'), pill('2', '14:00')] },
  { index: 2, state: 'later', time: '19:00', doses: [pill('1', '19:00')] },
  { index: 3, state: 'later', time: '22:00', doses: [pill('3', '22:00')] },
];
