// ============================================
// Companion — what matters right now, in the order it matters
// Plain rules over the person's own records. No AI, so nothing is made up and nothing leaves our server.
// ============================================

import { minutesOf } from '../reminder/doses';

export interface Lab {
  name: string;
  date: string;
  value: number;
  unit: string;
  referenceRange: string;
  isAbnormal: boolean;
}

export interface Line {
  kind: 'dose' | 'next' | 'sugar' | 'food' | 'water' | 'supply' | 'papers' | 'start';
  text: string;
  urgent?: boolean;
  action?: { label: string; href?: string; say?: string };
}

export interface Dose {
  name: string;
  time: string;
  taken: boolean;
  snoozed: boolean;
}

export interface Day {
  /** Minutes since midnight, on the person's own clock */
  clock: number;
  doses: Dose[];
  hasMedicines: boolean;
  tracks: string[];
  kcal: number;
  target: number | null;
  meals: number;
  dietNotes: string | null;
  water: { ml: number; dueMl: number; goalMl: number };
  sugar: { value: number; status: string }[];
  order: { name: string; daysLeft: number | null; expired: boolean }[];
  labs: Lab[];
}

const GRACE = 30;
const and = (list: string[]) =>
  list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;

export function whatNow(d: Day): Line[] {
  const lines: Line[] = [];
  const camera = { label: 'Camera', href: '/check' };

  const open = d.doses.filter((x) => !x.taken && !x.snoozed);
  const late = open.filter((x) => d.clock >= minutesOf(x.time) + GRACE);
  const due = open.filter((x) => Math.abs(d.clock - minutesOf(x.time)) < GRACE && !late.includes(x));
  if (late.length)
    lines.push({
      kind: 'dose',
      urgent: true,
      text: `${and(late.map((x) => `${x.name} (${x.time})`))} ${late.length === 1 ? 'is' : 'are'} still open.`,
      action: camera,
    });
  if (due.length)
    lines.push({ kind: 'dose', text: `Time for ${and(due.map((x) => x.name))}.`, action: camera });

  const low = d.sugar[0];
  if (low?.status === 'LOW' || low?.status === 'CRITICAL')
    lines.push({
      kind: 'sugar',
      urgent: true,
      text: `Your last sugar was ${low.value}. Measure again.`,
      action: { label: 'Add it', say: 'My sugar is ' },
    });
  else if (d.tracks.includes('sugar') && !d.sugar.length)
    lines.push({
      kind: 'sugar',
      text: 'No sugar reading yet today.',
      action: { label: 'Add it', say: 'My sugar is ' },
    });

  if (d.tracks.includes('food')) {
    const plan = d.dietNotes ? ` Your diet plan says: ${short(d.dietNotes)}` : '';
    const say = { label: 'Add food', say: 'I had ' };
    if (!d.meals && d.clock >= 9 * 60)
      lines.push({ kind: 'food', text: `Nothing written down for food today.${plan}`, action: say });
    else if (d.meals && d.target)
      lines.push({
        kind: 'food',
        text:
          d.kcal <= d.target
            ? `About ${d.target - d.kcal} kcal left of ${d.target}.${plan}`
            : `About ${d.kcal - d.target} kcal over ${d.target} for today.${plan}`,
        action: say,
      });
    else if (d.meals)
      lines.push({
        kind: 'food',
        text: `About ${d.kcal} kcal so far.${plan}`,
        action: { label: 'Set a goal', href: '/daily' },
      });
  }

  if (d.tracks.includes('water') && d.water.ml < d.water.dueMl)
    lines.push({
      kind: 'water',
      text: `${d.water.ml} of ${d.water.goalMl} ml of water. Time for a glass.`,
      action: { label: 'Drank one', say: 'I drank a glass of water' },
    });

  if (d.order.length)
    lines.push({
      kind: 'supply',
      text: d.order
        .map((s) =>
          s.expired
            ? `${s.name} is past its date.`
            : s.daysLeft
              ? `${s.name} lasts ${s.daysLeft} more ${s.daysLeft === 1 ? 'day' : 'days'}.`
              : `${s.name} may have run out.`,
        )
        .join(' '),
      action: { label: 'Order', say: 'Order my medicines' },
    });

  const off = d.labs.filter((l) => l.isAbnormal);
  if (off.length)
    lines.push({
      kind: 'papers',
      text: `From your papers, outside the usual range: ${and(off.slice(0, 3).map((l) => `${l.name} ${l.value}`))}${off.length > 3 ? ` and ${off.length - 3} more` : ''}. Talk about it with your doctor.`,
      action: { label: 'Papers', href: '/records' },
    });

  const next = open
    .filter((x) => minutesOf(x.time) - d.clock >= GRACE)
    .sort((a, b) => minutesOf(a.time) - minutesOf(b.time));
  if (next[0]) {
    const same = next.filter((x) => x.time === next[0]!.time);
    lines.push({ kind: 'next', text: `Next: ${and(same.map((x) => x.name))} at ${next[0].time}.` });
  }

  if (!d.hasMedicines)
    lines.push({
      kind: 'start',
      text: 'No medicines on your list yet. Add a prescription and I read it for you.',
      action: { label: 'Add a paper', href: '/reports/upload' },
    });
  return lines;
}

const short = (text: string) => {
  const line = text.trim().replace(/\s+/g, ' ');
  return line.length > 90 ? `${line.slice(0, 87).trimEnd()}...` : /[.!?]$/.test(line) ? line : `${line}.`;
};

/** "what is my HbA1c": the value from the papers, or null if the papers do not have it */
export function labAnswer(asked: string, readings: Lab[]): string | null {
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const want = key(asked);
  if (want.length < 2) return null;
  const all = readings.filter((r) => key(r.name) === want);
  const found = all.length ? all : readings.filter((r) => want.length > 3 && key(r.name).includes(want));
  const names = new Set(found.map((r) => r.name.toLowerCase()));
  if (!found.length || names.size > 3) return null;
  return [...names]
    .map((n) => {
      const list = found.filter((r) => r.name.toLowerCase() === n);
      const now = list.at(-1)!;
      const before = list.at(-2);
      return (
        `${now.name}: ${now.value} ${now.unit}`.trim() +
        `, from ${now.date}.` +
        (before ? ` Before that ${before.value}, from ${before.date}.` : '') +
        (now.referenceRange ? ` Usual range on the paper: ${now.referenceRange}.` : '') +
        (now.isAbnormal ? ' That is outside the usual range, so talk about it with your doctor.' : '')
      );
    })
    .join('\n');
}
