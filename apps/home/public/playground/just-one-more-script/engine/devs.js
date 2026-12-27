// The devs you can play. Each is strong at one layer and weak at another.
// coding: 5 makes fixes that cost 2 or more cost 1 less. charisma: turns in a negotiation
// (charisma minus 1, from 1 to 3); at 5 a fitting argument counts double.
export const DEVS = {
  average: { label: 'Generalist', coding: 3, charisma: 3, goodwill: 100, power: null, note: 'No strengths, no weaknesses.' },
  coder: {
    label: 'Great Coder', coding: 5, charisma: 2, goodwill: 100, power: 'narrow',
    note: 'Sees every fix description all quarter. Fixes that cost 2 or more cost 1 less. Gets one turn in an argument, so bring data: findings land harder for them.',
    powerLabel: 'Narrow it down', powerNote: 'Once a quarter: hides the fake fixes and half the wrong ones on this request.',
  },
  marketer: {
    label: 'Marketing Dev', coding: 3, charisma: 5, goodwill: 100, power: 'lunch',
    note: 'Talks people round, and sees the full story on requests from marketing\'s side of the building. Everything else: descriptions for 3 sprints at most, then hints.',
    powerLabel: 'Take them to lunch', powerNote: 'Once a quarter: the rule on this request doesn\'t apply this sprint.',
  },
};

export const dev = (g) => DEVS[g.dev] || DEVS.average;
