// Playful facts: zodiac signs, generations, dog years and number patterns.
// ../ageRuleKit.js explains how rules and patterns work.
import { ageOn, birthdayAt, formatDate } from '../ageMath.js';
import { clarify, peopleOf, person, rule, say } from '../ageRuleKit.js';

const yearOf = ({ dob }) => Number(dob.slice(0, 4));
const monthOf = ({ dob }) => Number(dob.slice(5, 7)) - 1;
const eachLine = (people, describe) => say(people.map(describe).join('\n'));

// --- Zodiac ---------------------------------------------------------------

// Each sign starts on this day of the month, from Aquarius on January 20.
const SIGNS = [
  ['Aquarius', 20], ['Pisces', 19], ['Aries', 21], ['Taurus', 20], ['Gemini', 21], ['Cancer', 21],
  ['Leo', 23], ['Virgo', 23], ['Libra', 23], ['Scorpio', 23], ['Sagittarius', 22], ['Capricorn', 22],
];

function signOf(member) {
  const month = monthOf(member);
  const started = Number(member.dob.slice(8)) >= SIGNS[month][1];
  return SIGNS[started ? month : (month + 11) % 12][0];
}

const starSigns = ({ who }, context) => eachLine(peopleOf(context, who), (member) => (
  `${member.name}'s star sign is ${signOf(member)} (born ${formatDate(member.dob)}).`
));

const ANIMALS = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];
const chineseYear = new Intl.DateTimeFormat('en-US-u-ca-chinese', { year: 'numeric', timeZone: 'UTC' });

// The Chinese year starts in January or February, so the birth year alone can be one too late.
function animalOf({ dob }) {
  const year = Number(chineseYear.formatToParts(new Date(dob)).find(({ type }) => type === 'relatedYear').value);
  return ANIMALS[(((year - 4) % 12) + 12) % 12];
}

const chineseSigns = ({ who }, context) => eachLine(peopleOf(context, who), (member) => (
  `${member.name}'s Chinese zodiac animal is the ${animalOf(member)} (born ${formatDate(member.dob)}).`
));

// "Is it the same as Theo's?" follows a question about someone else.
function sameSign({ who, other, kind }, context) {
  const others = peopleOf(context, other ?? who);
  const people = who && other ? [...peopleOf(context, who), ...others]
    : other ? [...context.previous.map((id) => person(context, id)), ...others] : others;
  if (new Set(people).size < 2) clarify('Please name two people to compare, such as "me and Mom".');
  const read = kind?.startsWith('chinese') ? animalOf : signOf;
  const isSame = new Set(people.map(read)).size === 1;
  return say(`${isSame ? 'Yes' : 'No'}. ${people.map((member) => `${member.name}: ${read(member)}`).join(', ')}.`);
}

// --- Generations and seasons ----------------------------------------------

const GENERATIONS = [
  ['the Silent Generation', 1928], ['the Baby Boomers', 1946], ['Gen X', 1965], ['the Millennials', 1981],
  ['Gen Z', 1997], ['Gen Alpha', 2013], ['Gen Beta', 2025],
];
const GENERATION_WORDS = {
  silent: 'the Silent Generation', boomer: 'the Baby Boomers', x: 'Gen X', millennial: 'the Millennials', y: 'the Millennials',
  z: 'Gen Z', zoomer: 'Gen Z', alpha: 'Gen Alpha', beta: 'Gen Beta',
};

function generations({ who, asked, second }, context) {
  const wanted = asked && !second ? GENERATION_WORDS[Object.keys(GENERATION_WORDS).find((word) => new RegExp(`\\b${word}`).test(asked))] : null;
  return eachLine(peopleOf(context, who), (member) => {
    const year = yearOf(member);
    const index = GENERATIONS.findLastIndex(([, start]) => year >= start);
    if (index < 0) return `${member.name} was born in ${year}, before the generations that have a common name.`;
    const [name, start] = GENERATIONS[index];
    const isEdge = year === start || year + 1 === GENERATIONS[index + 1]?.[1];
    return `${wanted ? `${wanted === name ? 'Yes' : 'No'}. ` : ''}${member.name} belongs to ${name}, born in ${year}.${isEdge ? ' The exact years vary a little by source.' : ''}`;
  });
}

const SEASONS = ['winter', 'spring', 'summer', 'autumn'];
const seasons = ({ who }, context) => eachLine(peopleOf(context, who), (member) => {
  const index = Math.floor(((monthOf(member) + 1) % 12) / 3);
  return `${member.name}'s birthday, ${formatDate(member.dob).replace(/, \d+$/, '')}, is in ${SEASONS[index]} in the northern hemisphere and ${SEASONS[(index + 2) % 4]} in the southern.`;
});

const STONES = ['garnet', 'amethyst', 'aquamarine', 'diamond', 'emerald', 'pearl', 'ruby', 'peridot', 'sapphire', 'opal', 'topaz', 'turquoise'];
const FLOWERS = ['carnation', 'violet', 'daffodil', 'daisy', 'lily of the valley', 'rose', 'larkspur', 'gladiolus', 'aster', 'marigold', 'chrysanthemum', 'narcissus'];
const birthMonthFact = ({ who, kind }, context) => eachLine(peopleOf(context, who), (member) => (
  `${member.name}'s birth ${kind} is ${(kind === 'stone' ? STONES : FLOWERS)[monthOf(member)]}.`
));

// --- Pets -----------------------------------------------------------------

function petYears({ who, number, pet }, context) {
  const convert = (age) => (age === 0 ? 0 : age === 1 ? 15 : 24 + (age - 2) * (pet === 'dog' ? 5 : 4));
  const note = `This is a rule of thumb: 15 for a ${pet}'s first year, 9 for the second, then ${pet === 'dog' ? 5 : 4} a year.`;
  if (number !== undefined) return say(`A ${number}-year-old ${pet} is about ${convert(number)} in human years. ${note}`);
  const lines = peopleOf(context, who).map(({ name, dob }) => {
    const age = ageOn(dob, context.today);
    return `A ${pet} aged ${age}, like ${name}, would be about ${convert(age)} in human years.`;
  });
  return say([...lines, note].join('\n'));
}

// --- Number patterns ------------------------------------------------------

const reversed = (number) => [...String(number)].reverse().join('');
const PATTERNS = {
  prime: ['a prime number', (n) => n > 1 && Array.from({ length: Math.floor(Math.sqrt(n)) }, (_, i) => i + 1).every((i) => i === 1 || n % i)],
  palindrome: ['a palindrome', (n) => n > 9 && reversed(n) === String(n)],
  square: ['a perfect square', (n) => Number.isInteger(Math.sqrt(n))],
  even: ['even', (n) => n % 2 === 0],
  odd: ['odd', (n) => n % 2 === 1],
};

function checkNumber(number, pattern, other) {
  const one = (name) => `${number} is ${PATTERNS[name][1](number) ? '' : 'not '}${PATTERNS[name][0]}.`;
  return other ? `${one(pattern)} ${one(other)}` : `${PATTERNS[pattern][1](number) ? 'Yes' : 'No'}. ${one(pattern)}`;
}

function agePattern({ who, number, pattern, other, reverse }, context) {
  if (number !== undefined) return say(checkNumber(number, pattern, other) + (reverse ? ` Reversed, it is ${reversed(number)}.` : ''));
  const people = peopleOf(context, who);
  return eachLine(people, ({ name, dob }) => `${people.length > 1 ? `${name}: ` : ''}${checkNumber(ageOn(dob, context.today), pattern, other)}`);
}

function whoHasPattern({ who, pattern, yesNo }, context) {
  const [label, fits] = PATTERNS[pattern];
  const found = peopleOf(context, who).filter(({ dob }) => fits(ageOn(dob, context.today)));
  const names = found.map(({ name, dob }) => `${name} (${ageOn(dob, context.today)})`).join(', ');
  if (!found.length) return say(`${yesNo ? 'No. ' : ''}Nobody's age is ${label} today.`);
  return say(`${yesNo ? 'Yes. ' : ''}An age that is ${label}: ${names}.`);
}

function mirroredPairs(people, date) {
  const ages = people.map(({ name, dob }) => ({ name, age: ageOn(dob, date) }));
  return ages.flatMap((a, index) => ages.slice(index + 1)
    .filter((b) => Math.min(a.age, b.age) > 9 && Math.max(a.age, b.age) < 100 && a.age !== b.age && reversed(a.age) === String(b.age))
    .map((b) => `${a.name} (${a.age}) and ${b.name} (${b.age})`));
}

// Ages only change on birthdays, so walking from birthday to birthday finds the next pair.
function mirroredAges({ who }, context) {
  const people = peopleOf(context, who);
  if (people.length < 2) clarify('Reversed ages need at least two people.');
  const today = mirroredPairs(people, context.today);
  if (today.length) return say(`Yes. ${today.join(', ')}.`);
  const limit = birthdayAt(context.today, 50);
  let date = context.today;
  while (date <= limit) {
    const after = date;
    date = people.map(({ dob }) => birthdayAt(dob, ageOn(dob, after) + 1)).sort()[0];
    const pairs = mirroredPairs(people, date);
    if (pairs.length) return say(`Not today. The next time is ${formatDate(date)}: ${pairs.join(', ')}.`);
  }
  return say('Not today, and not in the next 50 years.');
}

// --- Rules ----------------------------------------------------------------

const BE = '(?:is|are|am|was|were)';
const SIGN = '(?:star|zodiac|astrological|sun|birth) ?signs?|zodiacs?|horoscopes?';
const ANIMAL = 'chinese (?:zodiac|horoscope)(?: (?:animals?|signs?))?|chinese (?:animals?|signs?)|chinese new year animals?';
const GENERATION = '(?:an? )?(?:gen(?:eration)? (?:x|y|z|alpha|beta)|millennials?|(?:baby )?boomers?|zoomers?|silent generation)';
const PATTERN = '(?:an? )?(?:perfect )?<pattern=prime|palindrome|square|even|odd>(?: number| age)?';
const OR_PATTERN = '(?: or (?:an? )?(?:perfect )?<other=prime|palindrome|square|even|odd>(?: number| age)?)?';
const MIRRORED = '(?:flipped|reversed|mirrored|swapped|the reverse of each other)';

export const FUN_FACTS = [
  rule(sameSign, [
    `(?:do|does) <who:g> (?:have|share) (?:the )?same <kind=${SIGN}|${ANIMAL}>(?: as <other:g>)?`,
    `(?:is|are) <who:g>'s (?:${SIGN}|${ANIMAL}) the same(?: as <other:g>'s)?`,
    "(?:is|are) (?:it|that|they) (?:the )?same as <other:g>'s(?: sign)?",
  ]),
  rule(chineseSigns, [
    `what ${BE} <who:g>'s (?:${ANIMAL})`,
    `(?:what|which) (?:${ANIMAL}) ${BE} <who:g>`,
    `what year of the chinese zodiac ${BE} <who:g>(?: born)?(?: in)?`,
  ]),
  rule(starSigns, [
    `what ${BE} <who:g>'s (?:${SIGN})`,
    `(?:what|which) (?:${SIGN}) ${BE} <who:g>`,
    `(?:list |show |what are )?(?:all )?(?:the )?(?:${SIGN}) (?:of|for) <who:g>`,
    `(?:list |show )?<who:g>'s (?:${SIGN})`,
  ]),
  rule(generations, [
    `(?:is|am|are) <who:g> <asked=${GENERATION}>(?: or <second=${GENERATION}>)?(?: or what)?`,
    `(?:what|which) generation ${BE} <who:g>(?: (?:in|from|part of))?(?: <asked=${GENERATION}> or <second=${GENERATION}>)?`,
    `(?:what|which) generation (?:do|does) <who:g> belong to`,
    `what ${BE} <who:g>'s generation`,
  ]),
  rule(seasons, [
    `(?:what|which|in what|in which) season ${BE} <who:g>'s birthdays?(?: in)?`,
    `(?:what|which|in what|in which) season ${BE} <who:g> born(?: in)?`,
  ]),
  rule(birthMonthFact, [`what ${BE} <who:g>'s birth ?<kind=stone|flower>s?`]),
  rule(petYears, [
    '(?:how old|what age) (?:is|am|are|would|will) <who:g>(?: be)? in <pet=dog|cat> years',
    "what (?:is|are) <who:g>'s ages? in <pet=dog|cat> years",
    '(?:what is|is|how old is|how much is) <number:n>(?: years)?(?: old| a lot)? in <pet=dog|cat> years',
  ]),
  rule(agePattern, [
    `${BE} <who:g>'s ages? ${PATTERN}${OR_PATTERN}`,
    `${BE} <number:n> ${PATTERN}${OR_PATTERN}(?: and does it <reverse=reverse>(?: into anything)?)?`,
  ]),
  rule(whoHasPattern, [
    `<yesNo=does|do> <who:g>(?: here)? (?:have|has) (?:an age that is )?${PATTERN}`,
    `who(?: (?:in|of) <who:g>)? (?:has|have) (?:an age that is )?${PATTERN}`,
    `whose age is ${PATTERN}`,
  ]),
  rule(mirroredAges, [
    `(?:any|are there any|do any|which) 2 of <who:g>(?: (?:with|have))?(?: ages)?(?: that are)? ${MIRRORED}(?: (?:digits|ages))?(?: like \\d+ and \\d+)?`,
    `(?:does|do) <who:g> have ${MIRRORED} ages`,
    `(?:who|which people)(?: in <who:g>)? (?:has|have) ${MIRRORED} ages`,
  ]),
];
