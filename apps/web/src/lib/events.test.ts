import { byYear, eventGroup, eventReading, eventSource, matches, StoryEvent } from './events';

const event = (extra: Partial<StoryEvent>): StoryEvent => ({
  id: '1',
  eventType: 'LAB_RESULT',
  title: 'Blood test',
  occurredAt: '2025-06-01T10:00:00Z',
  isPinned: false,
  ...extra,
});

describe('events', () => {
  it('groups by year, newest first', () => {
    const list = ['2023-06-01', '2025-06-01', '2025-07-01'].map((d) => event({ occurredAt: d }));
    expect(byYear(list).map(([y, e]) => [y, e.length])).toEqual([
      ['2025', 2],
      ['2023', 1],
    ]);
  });

  it('reads metadata as an object or as text, and survives a broken one', () => {
    const metadata = { value: 132, valueSecondary: 84, unit: 'mmHg', doctorName: 'Dr Rao' };
    expect(eventReading(event({ metadata }))).toBe('132/84 mmHg');
    expect(eventSource(event({ metadata: JSON.stringify(metadata) }))).toBe('Dr Rao');
    expect(eventSource(event({ metadata: '{oops' }))).toBe('');
    expect(eventReading(event({ metadata: null }))).toBe('');
  });

  it('keeps a reading of zero', () => {
    expect(eventReading(event({ metadata: { value: 0 } }))).toBe('0');
  });

  it('finds by title, words, or doctor', () => {
    const e = event({ metadata: { doctorName: 'Dr Rao' }, description: 'Sugar is lower' });
    expect(['blood', 'SUGAR', 'rao', ''].every((q) => matches(e, q))).toBe(true);
    expect(matches(e, 'wrist')).toBe(false);
  });

  it('puts unknown kinds with the routine ones', () => {
    expect(eventGroup('SOMETHING_NEW')).toBe('reminder');
  });
});
