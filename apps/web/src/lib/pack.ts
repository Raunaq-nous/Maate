// ============================================
// Maate Web — Is this the right medicine?
// Compares what the camera read on a pack with the person's own list.
// Plain rules only, so they can be tested. When in doubt it says so.
// ============================================

import type { Box, Dose, Medicine } from './boxes';

export interface Word {
  text: string;
  confidence: number;
}

/** What one picture of the pack said */
export interface Reading {
  /** Ids of the medicines on the list whose name is on the pack */
  meds: string[];
  /** Strengths in mg */
  strengths: number[];
  /** Letters after the name that make it another medicine, such as SR or AM */
  variants: string[];
  expiry: string | null;
  /** Enough clear words to call it a readable pack */
  clear: boolean;
}

export type Verdict =
  | { kind: 'reading' }
  | { kind: 'right'; dose: Dose; noStrength: boolean; read: number[]; late: boolean }
  | { kind: 'expired'; med: Medicine; expiry: string }
  | { kind: 'strength'; med: Medicine; listed: number; read: number[] }
  | { kind: 'extra'; med: Medicine; read: number[] }
  | { kind: 'variant'; med: Medicine; read: string[]; listed: string[] }
  | { kind: 'taken'; med: Medicine }
  | { kind: 'early'; med: Medicine; time: string }
  | { kind: 'notToday'; med: Medicine }
  | { kind: 'several'; meds: Medicine[] }
  | { kind: 'unknown' };

const SURE = 60;
const SHARP = 80;
/** A finding counts once this many pictures agree on it */
const AGREE = 2;
const UNKNOWN_AFTER = 4;
/** A dose may be taken this long before its time */
export const EARLY_MINUTES = 60;
const LATE_MINUTES = 120;

const COMMON = new Set(
  `tablet tablets capsule capsules syrup injection suspension drops cream hydrochloride
   sodium potassium calcium maleate besylate tartrate succinate phosphate sulphate sulfate acid
   film coated uncoated each contains with prolonged sustained extended release modified
   morning night daily after before food take dose once twice medicine strip`.split(/\s+/),
);
const VARIANTS = new Set(
  `sr xr er xl cr mr od la am av h hct ct mt ln ds forte plus gp gp1 gp2 trio duo m d`.split(' '),
);
const VARIANT_WORDS: [RegExp, string][] = [
  [/\b(sustained|prolonged|extended)[\s-]+release\b/i, 'slow release'],
];
const SLOW = new Set(['sr', 'xr', 'er', 'xl', 'cr', 'mr']);

const tokens = (s: string) => s.toLowerCase().match(/[a-z]+\d*|\d+(?:\.\d+)?/g) ?? [];
/** SR, XR and ER are different brands' letters for the same thing */
const asVariant = (t: string) => (SLOW.has(t) ? 'slow release' : t.toUpperCase());

const nameWords = (med: Medicine) =>
  tokens(med.medicineName).filter((t) => /^[a-z]{4,}$/.test(t) && !COMMON.has(t));

function variantsOf(text: string): string[] {
  const words = tokens(text)
    .filter((t) => VARIANTS.has(t))
    .map(asVariant);
  const long = VARIANT_WORDS.filter(([r]) => r.test(text)).map(([, v]) => v);
  return [...new Set([...words, ...long])];
}

/** 0.05 mg and 50 mcg are the same strength */
export function strengthsIn(text: string): number[] {
  const found = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(mg|mcg|µg|ug|gm|g)\b/gi)].map(
    ([, n, unit]) => {
      const u = unit!.toLowerCase();
      return Number(n) * (u === 'mg' ? 1 : u === 'g' || u === 'gm' ? 1000 : 0.001);
    },
  );
  return [...new Set(found)].filter((n) => n > 0);
}

/** The strength on the list. A bare number after the name counts: "Dolo 650". */
export function listedStrengths(med: Medicine): number[] {
  const written = strengthsIn(`${med.medicineName} ${med.dosage ?? ''}`);
  if (written.length) return written;
  const bare = med.medicineName.match(/[a-z]\s+(\d+(?:\.\d+)?)\s*$/i)?.[1];
  return bare ? [Number(bare)] : [];
}

function oneLetterOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}
/** One wrong letter is a misread, but only in a long name. In a short one it is another medicine. */
const same = (read: string, name: string) =>
  read === name || (name.length >= 8 && oneLetterOff(read, name));

const EXPIRY =
  /\b(?:exp(?:iry)?|use\s+before)\b[^\d a-z]*\s*(?:date)?[^\da-z]*(\d{1,2}|[a-z]{3})[a-z]*[\s./-]*(20\d\d|\d\d)\b/i;
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

/** "EXP. 08/2028" and "Exp AUG 28" become "2028-08" */
export function expiryIn(text: string): string | null {
  const m = text.match(EXPIRY);
  if (!m) return null;
  const month = /\d/.test(m[1]!) ? Number(m[1]) : MONTHS.indexOf(m[1]!.toLowerCase()) + 1;
  const year = Number(m[2]!.length === 2 ? `20${m[2]}` : m[2]);
  if (month < 1 || month > 12 || year < 2015 || year > 2045) return null;
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Only a pack that was really read may be called "not on your list".
 * On a slanted picture the small print comes through while the name breaks into scraps like "etformip".
 */
function isClear(words: Word[], meds: Medicine[]): boolean {
  const long = words.flatMap((w) =>
    tokens(w.text)
      .filter((t) => /^[a-z]{4,}$/.test(t))
      .map((text) => ({ text, sharp: w.confidence >= SHARP })),
  );
  const sharp = long.filter((w) => w.sharp).length;
  const scraps = long.filter((w) => !w.sharp && w.text.length >= 5);
  const looksListed = meds.flatMap(nameWords).some((n) => scraps.some((s) => share(s.text, n)));
  return sharp >= 3 && sharp >= long.length * 0.6 && !looksListed;
}

/** Five letters in a row that are the same */
const share = (a: string, b: string) =>
  [...a].some((_, i) => i + 5 <= a.length && b.includes(a.slice(i, i + 5)));

/** "Metformin m ydrochloride": the letter is the start of the next word, read badly */
const isTorn = (letter: string, next: string[]) =>
  letter.length === 1 && [...COMMON].some((w) => w.length > 6 && next.includes(w.slice(1)));
/** Also when the end of it was not read: "hydrochlori" */
const isCommon = (t: string) =>
  COMMON.has(t) || (t.length > 6 && [...COMMON].some((w) => w.startsWith(t)));

export function readPack(words: Word[], meds: Medicine[]): Reading {
  const sure = words.filter((w) => w.confidence >= SURE).map((w) => w.text);
  const text = sure.join(' ');
  const list = tokens(text);
  const onPack = meds.filter((m) => {
    const names = nameWords(m);
    return names.length > 0 && names.every((n) => list.some((t) => same(t, n)));
  });

  const strengths = strengthsIn(text);
  const variants = new Set<string>();
  const known = onPack.flatMap(nameWords);
  list.forEach((t, i) => {
    // The brand name carries its strength without a unit: "GLYCIPHAGE 500"
    const beforeNumber = list[i - 1];
    const isName = !!beforeNumber && /^[a-z]{4,}$/.test(beforeNumber) && !isCommon(beforeNumber);
    const afterIP = beforeNumber === 'ip' || beforeNumber === 'bp' || beforeNumber === 'usp';
    if (
      /^\d+(\.\d+)?$/.test(t) &&
      (afterIP || (isName && known.some((n) => same(beforeNumber!, n))))
    )
      strengths.push(Number(t));
    // Only right behind a name, so a stray letter elsewhere means nothing
    if (VARIANTS.has(t) && isName && !isTorn(t, list.slice(i + 1, i + 3)))
      variants.add(asVariant(t));
  });
  for (const [r, v] of VARIANT_WORDS) if (r.test(text)) variants.add(v);

  return {
    meds: onPack.map((m) => m.id),
    strengths: [...new Set(strengths)],
    variants: [...variants],
    expiry: expiryIn(text),
    clear: isClear(words, meds),
  };
}

function agreed<T>(lists: T[][]): T[] {
  const count = new Map<T, number>();
  for (const list of lists) for (const x of new Set(list)) count.set(x, (count.get(x) ?? 0) + 1);
  return [...count].filter(([, n]) => n >= AGREE).map(([x]) => x);
}

const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export function judge(readings: Reading[], meds: Medicine[], boxes: Box[], now: Date): Verdict {
  const ids = agreed(readings.map((r) => r.meds));
  let found = meds.filter((m) => ids.includes(m.id));
  if (!found.length)
    return readings.filter((r) => r.clear && !r.meds.length).length >= UNKNOWN_AFTER
      ? { kind: 'unknown' }
      : { kind: 'reading' };

  // What was read while one of them was in the picture
  const about = readings.filter((r) => r.meds.some((id) => ids.includes(id)));
  const strengths = agreed(about.map((r) => r.strengths));
  const variants = agreed(about.map((r) => r.variants));

  if (found.length > 1) {
    // The same medicine twice on the list, in two strengths: the strength says which
    const fits = found.filter((m) => listedStrengths(m).some((s) => strengths.includes(s)));
    if (fits.length === 1) found = fits;
    else if (new Set(found.map((m) => nameWords(m).join(' '))).size === 1 && !strengths.length)
      return { kind: 'reading' };
    else return { kind: 'several', meds: found };
  }
  const med = found[0]!;

  const expiry = agreed(about.map((r) => (r.expiry ? [r.expiry] : [])))[0];
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (expiry && expiry < thisMonth) return { kind: 'expired', med, expiry };

  const listed = listedStrengths(med);
  const missing = listed.find((s) => !strengths.includes(s));
  if (missing !== undefined) {
    if (strengths.length) return { kind: 'strength', med, listed: missing, read: strengths };
    // The name alone is not enough when the list gives a strength
    return { kind: 'reading' };
  }

  // Two strengths on one pack are often two medicines in one tablet
  const extra = listed.length ? strengths.filter((s) => !listed.includes(s)) : strengths.slice(1);
  if (extra.length) return { kind: 'extra', med, read: strengths };

  const own = variantsOf(`${med.medicineName} ${med.dosage ?? ''}`);
  if (
    variants.some((v) => !own.includes(v)) ||
    (own.length && !own.every((v) => variants.includes(v)))
  )
    return { kind: 'variant', med, read: variants, listed: own };

  const doses = boxes.flatMap((b) => b.doses).filter((d) => d.med.id === med.id);
  if (!doses.length) return { kind: 'notToday', med };
  const open = doses.filter((d) => !d.taken).sort((a, b) => minutes(a.time) - minutes(b.time));
  if (!open.length) return { kind: 'taken', med };
  const clock = now.getHours() * 60 + now.getMinutes();
  // With several doses open, the one whose time is nearest
  const dose = open.reduce((a, b) =>
    Math.abs(minutes(b.time) - clock) < Math.abs(minutes(a.time) - clock) ? b : a,
  );
  if (minutes(dose.time) - clock > EARLY_MINUTES) return { kind: 'early', med, time: dose.time };
  return {
    kind: 'right',
    dose,
    noStrength: !listed.length,
    read: strengths,
    late: clock - minutes(dose.time) > LATE_MINUTES,
  };
}

/** The dose to show next: due by now and not taken. Null when there is none. */
export function nextDue(boxes: Box[], now: Date): Dose | null {
  const clock = now.getHours() * 60 + now.getMinutes();
  return (
    boxes
      .flatMap((b) => b.doses)
      .filter((d) => !d.taken && !d.before && minutes(d.time) - clock <= EARLY_MINUTES)
      .sort((a, b) => minutes(a.time) - minutes(b.time))[0] ?? null
  );
}

/** Only a full match at the right time goes on by itself. Anything else waits for the person. */
export const goesOn = (v: Verdict) => v.kind === 'right' && !v.noStrength && !v.late;

const plain = (n: number) => `${Number(n.toFixed(3))} mg`;
const and = (list: string[]) => list.join(' and ');

/** What to show and to say. `ok` decides the colour and whether the person can go on. */
export function words(v: Verdict): { title: string; text: string; ok: boolean } | null {
  switch (v.kind) {
    case 'reading':
      return null;
    case 'right':
      return {
        ok: true,
        title: `This is ${v.dose.med.medicineName}`,
        text: [
          `It matches your list for ${v.dose.time}.`,
          v.dose.med.dosage && `Your list says: ${v.dose.med.dosage}.`,
          v.dose.med.instructions && `${v.dose.med.instructions}.`,
          v.noStrength &&
            (v.read.length
              ? `The pack says ${and(v.read.map(plain))}. Your list gives no strength, so check that this is right.`
              : 'Your list gives no strength, so check the mg yourself.'),
          v.late &&
            'That time is well past. Check the leaflet or ask your pharmacist if you should still take it.',
        ]
          .filter(Boolean)
          .join(' ')
          .replace(/\.\./g, '.'),
      };
    case 'expired':
      return {
        ok: false,
        title: 'This pack is out of date',
        text: `${v.med.medicineName}, expiry ${v.expiry.slice(5)}/${v.expiry.slice(0, 4)}. Do not take it. Get a new pack.`,
      };
    case 'strength':
      return {
        ok: false,
        title: 'The strength is different',
        text: `Your list says ${plain(v.listed)}. This pack says ${and(v.read.map(plain))}. Do not take it before you ask your doctor or pharmacist.`,
      };
    case 'extra':
      return {
        ok: false,
        title: 'This may hold a second medicine',
        text: `The pack says ${and(v.read.map(plain))}, which is more than your list has for ${v.med.medicineName}. If light is shining on it I may have misread, so tilt it and check again. If it still says this, ask your pharmacist.`,
      };
    case 'variant':
      return {
        ok: false,
        title: 'This may be another kind',
        text: `${v.read.length ? `The pack says ${and(v.read)} after the name` : 'The pack has only the plain name'}. Your list says ${v.listed.length ? and(v.listed) : 'only the plain name'}. Ask your pharmacist if it is the same medicine.`,
      };
    case 'taken':
      return {
        ok: false,
        title: 'Already taken today',
        text: `Every dose of ${v.med.medicineName} for today is marked as taken. Do not take it twice.`,
      };
    case 'early':
      return {
        ok: false,
        title: 'Not yet',
        text: `This is ${v.med.medicineName}. The next one is at ${v.time}.`,
      };
    case 'notToday':
      return {
        ok: false,
        title: 'Not for today',
        text: `${v.med.medicineName} is on your list, but not for today.`,
      };
    case 'several':
      return {
        ok: false,
        title: 'I see more than one',
        text: `${and(v.meds.map((m) => m.medicineName))}. Show me one pack at a time.`,
      };
    case 'unknown':
      return {
        ok: false,
        title: 'I cannot find this on your list',
        text: 'I can read the pack, but none of your medicines are on it. It may carry another brand name. Do not take it until you have checked with your pharmacist or your family.',
      };
  }
}
