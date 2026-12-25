import { pieces } from './own-voice';

jest.mock('@/lib/api', () => ({ __esModule: true, default: {} }));

describe('pieces', () => {
  it('starts with one sentence, then groups', () => {
    expect(pieces('Your sugar is 7.2 today. Drink water. Walk a little. Sleep well.')).toEqual([
      'Your sugar is 7.2 today.',
      'Drink water. Walk a little. Sleep well.',
    ]);
  });
  it('splits Hindi and lines, and drops empty ones', () => {
    expect(pieces('आपकी शुगर ठीक है। पानी पीजिए।\n\n—\nबस।')).toEqual([
      'आपकी शुगर ठीक है।',
      'पानी पीजिए। बस।',
    ]);
    expect(pieces(' \n — ')).toEqual([]);
  });
  it('never loses a word or goes over the limit', () => {
    const long = Array.from({ length: 300 }, (_, i) => `word${i}`).join(' ') + '. End.';
    const out = pieces(long);
    expect(out.join(' ')).toBe(long);
    expect(Math.max(...out.map((p) => p.length))).toBeLessThanOrEqual(220);
    expect(pieces('x'.repeat(500)).join('')).toHaveLength(500);
  });
});
