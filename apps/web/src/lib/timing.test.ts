import { mealFrom, timesFrom } from './timing';

describe('from a doctor’s words to times', () => {
  it.each([
    ['Twice daily after meals', ['08:00', '20:00']],
    ['Once daily at night', ['22:00']],
    ['Once daily morning', ['08:00']],
    ['midday', ['14:00']],
    ['1-0-1', ['08:00', '20:00']],
    ['0 - 0 - 1', ['20:00']],
    ['morning and evening', ['08:00', '19:00']],
    ['twice daily, 10am, 10 pm', ['10:00', '22:00']],
    ['once daily, empty stomach, 6am', ['06:00']],
    ['once, at bed time', ['22:00']],
    ['TDS', ['08:00', '14:00', '20:00']],
  ])('%s', (words, times) => expect(timesFrom(words)).toEqual(times));

  it('does not guess when it is not clear', () => {
    expect(timesFrom('as needed')).toEqual([]);
    expect(timesFrom('SOS, at bed time, 10pm')).toEqual([]);
    expect(timesFrom('')).toEqual([]);
    expect(timesFrom('for a fortnight')).toEqual([]);
  });

  it('reads the meal', () => {
    expect(mealFrom('Twice daily after meals')).toBe('AFTER_MEAL');
    expect(mealFrom('before food')).toBe('BEFORE_MEAL');
    expect(mealFrom('on an empty stomach')).toBe('EMPTY_STOMACH');
    expect(mealFrom('at night')).toBe('ANY');
  });
});
