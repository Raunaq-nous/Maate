// ============================================
// Maate Web — From a doctor's words to clock times
// Says nothing when the words are not clear, so a person decides
// ============================================

const WORDS: [RegExp, string[]][] = [
  [/four times|\bqid\b|\bqds\b/, ['08:00', '14:00', '19:00', '22:00']],
  [/three times|thrice|\btds\b|\btid\b/, ['08:00', '14:00', '20:00']],
  [/twice|two times|\bbd\b|\bbid\b/, ['08:00', '20:00']],
];
const PARTS: [RegExp, string][] = [
  [/morning|breakfast/, '08:00'],
  [/midday|noon|lunch/, '14:00'],
  [/evening|dinner/, '19:00'],
  [/\bnight|bed ?time|before bed/, '22:00'],
];

export function timesFrom(words: string): string[] {
  const text = words.toLowerCase();
  // Taken when needed: a clock must not ask for it
  if (/\b(?:sos|prn)\b|as (?:needed|required)|when (?:needed|required)/.test(text)) return [];
  // "10am-10pm": the paper names the hours itself
  const hours = [...text.matchAll(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/g)]
    .filter((m) => +m[1]! >= 1 && +m[1]! <= 12)
    .map(
      (m) =>
        `${String((+m[1]! % 12) + (m[3] === 'pm' ? 12 : 0)).padStart(2, '0')}:${m[2] ?? '00'}`,
    );
  if (hours.length) return [...new Set(hours)].sort();
  // 1-0-1: morning, midday, night
  const dashes = text.match(/\b([0-9])\s*-\s*([0-9])\s*-\s*([0-9])\b/);
  if (dashes)
    return ['08:00', '14:00', '20:00'].filter((_, i) => Number(dashes[i + 1]) > 0);
  const named = PARTS.filter(([re]) => re.test(text)).map(([, t]) => t);
  const count = WORDS.find(([re]) => re.test(text))?.[1];
  if (count && named.length !== count.length) return count;
  return named;
}

export function mealFrom(words: string): string {
  const text = words.toLowerCase();
  if (/empty stomach/.test(text)) return 'EMPTY_STOMACH';
  const m = text.match(/(before|after|with)\s+(?:a |the )?(?:meal|food|breakfast|lunch|dinner)/);
  return m ? `${m[1]!.toUpperCase()}_MEAL` : 'ANY';
}
