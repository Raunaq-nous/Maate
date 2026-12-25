// ============================================
// The lines a person reads to make their voice
// New words every time, so an old recording of somebody else does not pass
// ============================================

import { randomInt } from 'crypto';

export type Language = 'en' | 'hi';

const WORDS: Record<Language, string[]> = {
  en: ['mango', 'river', 'window', 'garden', 'pillow', 'candle', 'orange', 'mountain', 'carpet', 'monkey', 'bottle', 'summer'],
  hi: ['आम', 'नदी', 'खिड़की', 'बगीचा', 'तकिया', 'पहाड़', 'संतरा', 'बंदर', 'बोतल', 'गर्मी', 'चावल', 'किताब'],
};

const LINES: Record<Language, (words: string) => string> = {
  en: (w) =>
    `This is my own voice. Maate may make a copy of it, to read my health notes to me and to nobody else. Today's words are ${w}.`,
  hi: (w) =>
    `यह मेरी अपनी आवाज़ है। माते इसकी नकल बनाकर मुझे, और सिर्फ़ मुझे, मेरी सेहत की बातें पढ़कर सुना सकता है। आज के शब्द हैं ${w}।`,
};

export function newStatement(language: Language): { text: string; words: string[] } {
  const left = [...WORDS[language]];
  const words = [1, 2, 3].map(() => left.splice(randomInt(left.length), 1)[0]!);
  return { text: LINES[language](words.join(', ')), words };
}
