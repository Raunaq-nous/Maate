export const PASSWORD_RULES: [label: string, rule: RegExp][] = [
  ['8+ chars', /.{8}/],
  ['Lowercase', /[a-z]/],
  ['Uppercase', /[A-Z]/],
  ['Number', /[0-9]/],
  ['Symbol', /[^A-Za-z0-9]/],
];
