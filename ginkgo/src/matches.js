export const david = { name: 'David', key: 'david', first: 3, last: 7, invitation: '2' };
export const tom = { name: 'Tom', key: 'tom', first: 9, last: 18, invitation: '8B' };
const matches = [david, tom];
export const matchFor = (n) => matches.find((m) => Number(n) >= m.first && Number(n) <= m.last);
export const invitationFor = (n) => matches.find((m) => m.invitation === n);
