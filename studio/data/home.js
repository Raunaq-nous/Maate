// Two invented people. Nothing here is medical advice, and the medicines have no names on purpose.
// pills: what it is for, colour, which boxes (0 morning, 1 midday, 2 evening, 3 night). week: seven days of four boxes. now: hour of the day.
export const BOX = [['Morning', '8:00', 8, '#f59bab'], ['Midday', '14:00', 14, '#f8c94f'], ['Evening', '19:00', 19, '#7cc9bd'], ['Night', '22:00', 22, '#b49be0']];
export const CASES = [
  { id: 'amma', title: 'Amma, 68', who: 'Lives 400 km from you', call: 'Amma', she: 'She', her: 'her', now: 14.7, day: 'Tuesday', water: [4, 8], taken: [1, 0, 0, 0],
    pills: [['Blood pressure', '#fffaf2', [0]], ['Sugar', '#f2935c', [0, 1, 2]], ['Bones', '#fff0a8', [1]], ['Sleep', '#8fb6e8', [3]]],
    week: [[1, 1, 1, 1], [1, 0, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1], [1, 0, 1, 1], [1, 1, 1, 0], [1, 1, 1, 1]], days: ['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon'], pattern: 'Both times at midday. That is when she naps.',
    paper: { n: 'Dr Rao’s note', d: '9 September', lines: [['Blood pressure', 'one, in the morning', 0.97], ['Sugar', 'one, three times a day, with food', 0.94], ['Bones', 'one, at midd—', 0.58, 'midday', 'midnight'], ['Sleep', 'one, at night, if needed', 0.91]] },
    story: [['2019', 'Blood pressure first noticed', 'Clinic, Hill Road'], ['2021', 'Sugar too high', 'Blood test, March'], ['2023', 'Broke a wrist in the garden', 'Hospital, two days'], ['Last spring', 'Sugar under control', 'Blood test, April'], ['9 September', 'New note from Dr Rao', 'Four medicines']],
    sugar: [9.4, 8.8, 8.1, 7.6, 7.2, 7.0], sname: 'Sugar, last six tests',
    ask: [['Is her sugar better than last year?', 'better sugar test', 'Yes. It was 8.1 last April and 7.0 this April.', 'Blood tests, April and April'], ['What did Dr Rao change?', 'change changed rao new doctor', 'One new medicine, for bones. The other three stayed the same.', 'Dr Rao’s note, line 3'], ['When did she break her wrist?', 'wrist break broke hand', 'In June 2023, in the garden.', 'Hospital letter, page 1'], ['Can she take them with tea?', 'tea food milk eat', 'Nothing in her papers says. Ask Dr Rao.', '']],
    people: [['You', 'Everything', 1, 1, 1], ['Your brother', 'Today, not the papers', 1, 0, 0], ['Mrs Pillai next door', 'Only if you ask her', 0, 0, 1], ['Amma', 'Everything. It is hers', 1, 1, 1]], doctor: 'the new heart doctor' },
  { id: 'nils', title: 'Dad, after a new hip', who: 'Home for eleven days', call: 'Dad', she: 'He', her: 'him', now: 19.6, day: 'Friday', water: [5, 7], taken: [1, 1, 0, 0],
    pills: [['Pain', '#fffaf2', [0, 1, 2]], ['Blood', '#f2935c', [2]], ['Stomach', '#fff0a8', [0]]],
    week: [[1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 0, 1], [1, 1, 1, 1], [1, 1, 0, 1], [1, 1, 0, 1], [1, 1, 1, 1]], days: ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'], pattern: 'Three times in the evening. The news is on.',
    paper: { n: 'Going home letter', d: '2 March', lines: [['Pain', 'one, three times a day', 0.96], ['Blood', 'one, in the ev—ing', 0.61, 'evening', 'morning'], ['Stomach', 'one, before breakfast', 0.93]] },
    story: [['2016', 'The hip starts to hurt', 'Family doctor'], ['2022', 'Cannot climb stairs', 'X-ray, October'], ['27 February', 'New hip', 'Hospital, four days'], ['2 March', 'Comes home', 'Letter, two pages'], ['Yesterday', 'Walked to the shop', 'He told you']],
    sugar: [40, 120, 260, 400, 650, 900], sname: 'Steps, last six days',
    ask: [['How far should he walk?', 'walk far steps', 'The letter says a little more each day. It gives no number.', 'Going home letter, page 2'], ['When is the check?', 'check appointment when', 'On 14 April at ten.', 'Going home letter, page 1'], ['What is the blood one for?', 'blood what for', 'To stop clots after the operation. Five weeks.', 'Going home letter, line 2'], ['Can he drive?', 'drive car', 'Nothing in his papers says. Ask the ward.', '']],
    people: [['You', 'Everything', 1, 1, 1], ['Mum', 'Everything', 1, 1, 1], ['The nurse', 'Until 30 April', 1, 1, 0], ['Dad', 'Everything. It is his', 1, 1, 1]], doctor: 'the physiotherapist' },
];
