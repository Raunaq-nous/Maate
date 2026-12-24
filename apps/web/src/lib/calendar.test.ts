import { calendarFile } from './calendar';

describe('the calendar file', () => {
  const now = new Date(2026, 5, 10, 9);
  const file = calendarFile(
    [
      {
        id: 'a',
        medicineName: 'One, two',
        dosage: '5 mg',
        instructions: 'with water',
        timesOfDay: ['08:00', '20:00'],
      },
      { id: 'b', medicineName: 'Weekly', timesOfDay: ['09:00'], daysOfWeek: [1, 7] },
    ],
    [{ mealType: 'DINNER', scheduledTime: '19:30' }],
    now,
  );

  it('has one repeating event for each time', () => {
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(4);
    expect(file).toContain('DTSTART:20260610T080000');
    expect(file).toContain('DTSTART:20260610T200000');
    expect(file).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,SU');
    expect(file).toContain('SUMMARY:Dinner');
  });

  it('escapes commas and ends lines the way calendars expect', () => {
    expect(file).toContain('SUMMARY:One\\, two');
    expect(file.split('\n').every((l) => l === '' || l.endsWith('\r'))).toBe(true);
  });
});
