import { hint, look, Sight, START, watch } from './vision';

const W = 40;
const image = (f: (x: number, y: number) => number) => {
  const a = new Uint8ClampedArray(W * W * 4);
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) a.fill(f(x, y), (y * W + x) * 4, (y * W + x) * 4 + 3);
  return a;
};

describe('is the picture worth reading', () => {
  it('asks for light, for stillness and for a pack', () => {
    const stripes = image((x) => (x % 4 < 2 ? 220 : 60));
    const first = look(stripes, W);
    expect(hint(first)).toBe('');
    expect(hint(look(stripes, W, first.grey))).toBe('');
    expect(
      hint(
        look(
          image((x) => (x % 4 < 2 ? 60 : 220)),
          W,
          first.grey,
        ),
      ),
    ).toMatch(/still/);
    expect(
      hint(
        look(
          image(() => 10),
          W,
        ),
      ),
    ).toMatch(/dark/);
    expect(
      hint(
        look(
          image(() => 150),
          W,
        ),
      ),
    ).toMatch(/strip/);
  });
});

describe('the hand at the mouth', () => {
  const face = { width: 100, mouth: { x: 200, y: 200 } };
  const run = (frames: [number, Sight][]) => frames.reduce((w, [t, s]) => watch(w, s, t), START);
  const away: Sight = { face, fingers: [{ x: 400, y: 400 }] };
  const near: Sight = { face, fingers: [{ x: 210, y: 215 }] };

  it('counts when the hand stays and then leaves', () => {
    expect(
      run([
        [0, away],
        [100, near],
        [500, near],
      ]).state,
    ).toBe('atMouth');
    expect(
      run([
        [0, away],
        [100, near],
        [500, near],
        [600, away],
      ]).times,
    ).toBe(1);
  });

  it('does not count a quick pass, or a hand with no face', () => {
    expect(
      run([
        [0, away],
        [100, near],
        [200, away],
      ]).times,
    ).toBe(0);
    const none = { ...near, face: null };
    expect(
      run([
        [0, none],
        [900, none],
        [1000, none],
      ]),
    ).toMatchObject({ times: 0, state: 'noFace' });
  });

  it('keeps the face for a moment while the hand hides it', () => {
    const hidden = { ...near, face: null };
    expect(
      run([
        [0, away],
        [100, hidden],
        [600, hidden],
        [700, away],
      ]).times,
    ).toBe(1);
    expect(
      run([
        [0, near],
        [5000, hidden],
      ]).state,
    ).toBe('noFace');
  });
});
