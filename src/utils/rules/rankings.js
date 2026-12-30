// Counting, ranking, sorting and comparing people by age.
// ../ageRuleKit.js explains how rules and patterns work.
import { ageOn, ageText, duration, formatDate, listNames, nextBirthday } from '../ageMath.js';
import { clarify, idsOf, one, peopleOf, person, rule, say } from '../ageRuleKit.js';

const oldestFirst = (a, b) => a.dob.localeCompare(b.dob);
const days = (a, b) => Math.abs(Date.parse(a.dob) - Date.parse(b.dob));
const gapText = (a, b) => (a.dob === b.dob ? 'born on the same day' : duration(...[a.dob, b.dob].sort()));
const verb = (people) => (people.length === 1 ? 'is' : 'are');
const opening = ({ date, today }) => (date && date !== today ? `On ${formatDate(date)}: ` : '');

const withAges = (people, at) => new Intl.ListFormat('en-GB').format(people.map(({ name, dob }) => `${name} (${ageText(ageOn(dob, at))})`));

// An age group can be empty, which is an answer for counting.
const isEmpty = (who) => Boolean(who) && [who].flat().every((ref) => ref.empty);
const membersOf = (context, who) => (isEmpty(who) ? [] : peopleOf(context, who));
const groupName = (context, people) => (people.length === context.family.length ? 'the family' : listNames(people));

function groupOf(context, ref, least = 2) {
  const people = membersOf(context, ref);
  if (people.length < least) clarify(`That question needs at least ${least} people. Name them, or say "my family".`);
  return people;
}

// --- Counting -------------------------------------------------------------

const LIMITS = [
  [/^(?:under|below|younger than|less than)$/, (age, n) => age < n],
  [/^(?:over|above|older than|more than|past)$/, (age, n) => age > n],
  [/^at least$/, (age, n) => age >= n],
  [/^at most$/, (age, n) => age <= n],
];

function matcher({ limit, n, to }) {
  if (to !== undefined) return { fits: (age) => age >= Math.min(n, to) && age <= Math.max(n, to), text: `from ${n} to ${to}` };
  if (!limit) return { fits: (age) => age === n, text: String(n) };
  return { fits: (age) => LIMITS.find(([pattern]) => pattern.test(limit))[1](age, n), text: `${limit} ${n}` };
}

function matching(slots, context) {
  const { fits, text } = matcher(slots);
  const at = context.date ?? context.today;
  const people = membersOf(context, slots.who).filter(({ dob }) => dob <= at);
  const found = people.filter(({ dob }) => fits(ageOn(dob, at)));
  return { people, found, names: withAges(found, at), text };
}

function countByAge(slots, context) {
  const { people, found, names, text } = matching(slots, context);
  if (!found.length) return say(`${opening(context)}None of the ${people.length} are ${text}.`);
  return say(`${opening(context)}${found.length} of ${people.length} ${verb(found)} ${text}: ${names}.`);
}

function whoByAge(slots, context) {
  const { found, names, text } = matching(slots, context);
  return say(opening(context) + (found.length ? `${names} ${verb(found)} ${text}.` : `Nobody is ${text}.`));
}

function isAge(slots, context) {
  const { people, found, names, text } = matching(slots, context);
  if (people.length === 1) {
    return say(`${opening(context)}${found.length ? 'Yes' : 'No'}. ${people[0].name} is ${ageText(ageOn(people[0].dob, context.date ?? context.today))}.`);
  }
  if (slots.who.some((ref) => ref.everyone)) return say(opening(context) + (found.length ? `Yes. ${names} ${verb(found)} ${text}.` : `No. Nobody is ${text}.`));
  return say(`${opening(context)}${found.length === people.length ? 'Yes' : 'No'}. ${people.map(({ name, dob }) => `${name}: ${ageText(ageOn(dob, context.today))}`).join(', ')}.`);
}

function countGroup({ who, owner }, context) {
  // "How many cousins do I have" is known, but another person's cousins are not saved as such.
  if (owner && !owner.isSelf) return null;
  const people = membersOf(context, who);
  return say(people.length ? `${people.length}: ${listNames(people)}.` : who[0].problem);
}

const isMinor = (context) => ({ dob }) => ageOn(dob, context.today) < 18;

function ratioOfKids({ first }, context) {
  const everyone = peopleOf(context);
  const kids = everyone.filter(isMinor(context)).length;
  const adults = everyone.length - kids;
  const kidsFirst = /kids|children/.test(first.label);
  const counts = kidsFirst ? [kids, adults] : [adults, kids];
  const divisor = (a, b) => (b ? divisor(b, a % b) : a);
  const by = divisor(...counts) || 1;
  const names = [`${kids} under 18`, `${adults} aged 18 or over`];
  return say(`${counts[0] / by} to ${counts[1] / by} (${(kidsFirst ? names : names.reverse()).join(' and ')}).`);
}

// --- Ranking --------------------------------------------------------------

function ranked({ who, position, order }, context) {
  const people = groupOf(context, who).sort(oldestFirst);
  if (/^(?:young|last)/.test(order)) people.reverse();
  const picked = people[position - 1];
  if (!picked) clarify(`There are only ${people.length} people in that group.`);
  const same = people.filter(({ dob }) => dob === picked.dob);
  const ordinal = { 1: '', 2: 'second ', 3: 'third ', 4: 'fourth ', 5: 'fifth ' }[position] ?? `number ${position} `;
  const tie = same.length > 1 ? ' They were born on the same day.' : '';
  return say(`${listNames(same)} ${verb(same)} the ${ordinal}${/^(?:young|last)/.test(order) ? 'youngest' : 'oldest'}, age ${ageText(ageOn(picked.dob, context.today))} (born ${formatDate(picked.dob)}).${tie}`);
}

function middle({ who }, context) {
  const people = groupOf(context, who, 3).sort(oldestFirst);
  const half = people.length / 2;
  const picked = people.slice(Math.ceil(half) - 1, Math.floor(half) + 1);
  return say(`${listNames(picked)} ${verb(picked)} in the middle of ${withAges(people, context.today)}.`);
}

function isExtreme({ who, order, pool }, context) {
  if (pool && !order && !pool.superlative) return null;
  const target = person(context, one(who));
  const kind = pool?.superlative ?? (order === 'youngest' ? 'youngest' : 'oldest');
  const group = pool?.superlative ? pool.pool.map((id) => person(context, id)) : peopleOf(context, pool);
  if (pool?.problem && pool.superlative) clarify(pool.problem);
  if (!group.some(({ id }) => id === target.id)) return say(`No. ${target.name} is not in that group: ${listNames(group)}.`);
  const dobs = group.map(({ dob }) => dob).sort();
  const dob = kind === 'oldest' ? dobs[0] : dobs.at(-1);
  const winners = group.filter((member) => member.dob === dob);
  return say(`${target.dob === dob ? 'Yes' : 'No'}. ${listNames(winners)} ${verb(winners)} the ${kind} of ${groupName(context, group)}, age ${ageText(ageOn(dob, context.today))}.`);
}

function bothEnds({ who }, context) {
  const people = groupOf(context, who).sort(oldestFirst);
  const line = (label, dob) => {
    const same = people.filter((member) => member.dob === dob);
    return `${label}: ${listNames(same)}, age ${ageText(ageOn(dob, context.today))} (born ${formatDate(dob)})`;
  };
  return say([line('Oldest', people[0].dob), line('Youngest', people.at(-1).dob), `Age gap: ${gapText(people[0], people.at(-1))}`].join('\n'));
}

function olderOrYounger({ order, than, who }, context) {
  const anchor = person(context, one(than));
  const found = peopleOf(context, who)
    .filter(({ dob }) => (order === 'older' ? dob < anchor.dob : dob > anchor.dob)).sort(oldestFirst);
  return say(found.length ? `${withAges(found, context.today)} ${verb(found)} ${order} than ${anchor.name} (${ageText(ageOn(anchor.dob, context.today))}).`
    : `Nobody is ${order} than ${anchor.name}.`);
}

// "Who was born first?" after "me and Rosa" is about those two.
function bornFirst({ which, who }, context) {
  const named = context.previous.length > 1 && !who ? context.previous.map((id) => person(context, id)) : peopleOf(context, who);
  const people = named.sort(oldestFirst);
  const { dob } = which === 'last' ? people.at(-1) : people[0];
  const found = people.filter((member) => member.dob === dob);
  return say(`${listNames(found)} ${found.length === 1 ? 'was' : 'were'} born ${which === 'last' ? 'last' : 'first'}, on ${formatDate(dob)}.`);
}

// --- Lists ----------------------------------------------------------------

const list = ({ who, order }, context) => {
  const people = peopleOf(context, who).sort(oldestFirst);
  if (order && /^(?:young|asc)/.test(order)) people.reverse();
  return say(people.map(({ name, dob }) => `${name}: ${ageText(ageOn(dob, context.today))} (born ${formatDate(dob)})`).join('\n'));
};

const table = ({ who }, context) => say(peopleOf(context, who).sort(oldestFirst).map(({ name, dob }) => (
  `${name}: ${ageText(ageOn(dob, context.today))}, next birthday ${formatDate(nextBirthday(dob, context.today))}`
)).join('\n'));

function bornBy({ who }, context) {
  if (!context.date) return null;
  const people = peopleOf(context, who).sort(oldestFirst);
  const born = people.filter(({ dob }) => dob <= context.date);
  if (!born.length) return say(`Nobody was born yet on ${formatDate(context.date)}.`);
  return say(`By ${formatDate(context.date)}: ${withAges(born, context.date)}.`);
}

// --- Gaps between pairs ---------------------------------------------------

function extremeGap({ kind, who }, context) {
  const people = groupOf(context, who).sort(oldestFirst);
  const pairs = people.flatMap((a, index) => people.slice(index + 1).map((b) => ({ a, b, days: days(a, b) })));
  const gaps = pairs.map((pair) => pair.days);
  const isWide = /^(?:big|large|great|wide|long|far)/.test(kind);
  const goal = isWide ? Math.max(...gaps) : Math.min(...gaps);
  return say(pairs.filter((pair) => pair.days === goal)
    .map(({ a, b }) => `${a.name} and ${b.name} are ${isWide ? 'furthest apart' : 'closest'} in age: ${gapText(a, b)}.`).join('\n'));
}

function closestTo({ who, pool, born }, context) {
  const target = person(context, one(who));
  const at = born ? person(context, one(born)).dob : context.today;
  if (target.dob > at) return say(`${target.name} was not born yet on ${formatDate(at)}.`);
  const others = peopleOf(context, pool).filter(({ id, dob }) => id !== target.id && dob <= at);
  if (!others.length) clarify(`There is nobody to compare with ${target.name}.`);
  const least = Math.min(...others.map((other) => days(other, target)));
  const found = others.filter((other) => days(other, target) === least);
  const lines = found.map((other) => (other.dob === target.dob ? `${other.name} was born on the same day as ${target.name}.`
    : `${other.name} ${born ? 'was' : 'is'} closest in age to ${target.name}: ${gapText(other, target)} ${other.dob < target.dob ? 'older' : 'younger'}.`));
  return say(lines.join('\n'));
}

// The order of two people never changes, so "will I ever be older than Zuri" has one answer.
function everOlder({ order, a, b }, context) {
  const [first, second] = [person(context, one(a)), person(context, one(b))];
  if (first.dob === second.dob) return say(`Never. ${first.name} and ${second.name} were born on the same day.`);
  const isOlder = first.dob < second.dob;
  const holds = isOlder === (order === 'older');
  return say(`${holds ? 'Always' : 'Never'}. ${first.name} is ${gapText(first, second)} ${isOlder ? 'older' : 'younger'} than ${second.name}, and that stays the same.`);
}

function closerPair({ a, b }, context) {
  const pairs = [peopleOf(context, a), peopleOf(context, b)];
  if (pairs.some((pair) => pair.length !== 2)) clarify('Please name two people on each side, such as "me and Mom".');
  const [first, second] = pairs.map((pair) => days(...pair));
  const facts = pairs.map((pair) => `${listNames(pair)}: ${gapText(...pair)}`).join('\n');
  return say(`${first < second ? 'Yes' : first === second ? 'No, the gaps are the same' : 'No'}.\n${facts}`);
}

// --- Rules ----------------------------------------------------------------

const LIMIT = '<limit=under|below|younger than|less than|over|above|older than|more than|past|at least|at most>';
const BY_AGE = `(?:${LIMIT} )?(?:the age of |age )?<n:n>(?: years old)?`;
const BETWEEN = '(?:aged? )?(?:between|from) (?:the ages of )?<n:n> (?:and|to) <to:n>(?: years old)?';
const BE = '(?:is|are|am|was|were|will be)';
const IN = '(?:in|of|among|out of|between|from)';
const ORDER = '<order=oldest|eldest|youngest>';
const PERSON = '(?: (?:person|1|member|kid|child|family member))?';

const CLOSEST = "who (?:is|was) (?:the )?(?:closest|nearest)(?: in age)? to <who:p>(?:'s age)?(?: in age)?";
const WHEN_BORN = '(?: when <born:p> was born)?';

export const RANKINGS = [
  // "Me vs Zuri" and "is Naomi older than me or younger?"
  rule(({ a, b }) => ({ type: 'gap', ids: [one(a), one(b)] }), [
    '<a:p> (?:vs|versus|v|compared (?:to|with)) <b:p>',
    `${BE} <a:p> (?:older|younger) (?:or (?:older|younger) )?than <b:p>`,
    `${BE} <a:p> (?:older|younger) than <b:p> or (?:older|younger)`,
  ]),
  rule(({ who }) => ({ type: 'gap', ids: idsOf(who) }), ['<who:g> who is (?:the )?(?:older|younger|oldest|youngest)']),
  rule(everOlder, [
    '(?:will|can|could) <a:p> ever (?:be|become|get) <order=older|younger> than <b:p>',
    'when (?:will|does|do|is|am) <a:p> (?:be|become|get|getting)? ?<order=older|younger> than <b:p>',
  ]),
  rule(isExtreme, [
    `${BE} <who:p> <pool:p>`,
    `${BE} <who:p> (?:the )?${ORDER}${PERSON}(?: ${IN} <pool:g>)?`,
  ]),

  rule(countByAge, [
    ...[BY_AGE, BETWEEN].flatMap((ages) => [
      `how many (?:people )?(?:${IN} )?<who:g> (?:are|were|will be) ${ages}`,
      `how many (?:people|family members) (?:are|were|will be) ${ages}(?: ${IN} <who:g>)?`,
    ]),
  ], { dated: true }),
  rule(countGroup, [
    `how many <who:g>(?: (?:are|live))?(?: there)?(?: ${IN} @\\d+)?`,
    `how many (?:people|family members) (?:are|live)(?: there)? ${IN} <who:g>`,
    'how many <who:g> (?:do|does) <owner:p> have',
  ]),
  rule(whoByAge, [BY_AGE, BETWEEN].flatMap((ages) => [
    `who ${BE} ${ages}(?: ${IN} <who:g>)?`,
    `who ${IN} <who:g> ${BE} ${ages}`,
    `which of <who:g> ${BE} ${ages}`,
  ]), { dated: true }),
  rule(isAge, [
    `(?:is|are|am) <who:g> (?:like |about |already |really )?${BY_AGE}(?: (?:yet|already))?`,
    `(?:is|are|am) <who:g> ${BETWEEN}`,
  ]),
  rule(ratioOfKids, [
    '(?:what is )?(?:the )?ratio of <first:p> to <second:p>',
  ]),

  rule(ranked, [
    `who (?:is|are) (?:the )?<position:n>(?:st|nd|rd|th) ${ORDER}${PERSON}(?: ${IN} <who:g>)?`,
    `who ${IN} <who:g> is (?:the )?<position:n>(?:st|nd|rd|th) ${ORDER}`,
  ]),
  rule(middle, [
    `who is (?:the )?middle${PERSON}(?: ${IN} <who:g>)?`,
    `who is (?:in )?the middle(?: 1| kid| child)?(?: ${IN} <who:g>)?`,
  ]),
  rule(bothEnds, [
    `(?:who|what) (?:are|is) (?:the )?(?:oldest and (?:the )?youngest|youngest and (?:the )?oldest)(?: people| members)?(?: ${IN} <who:g>)?(?: and (?:what is )?(?:the )?(?:age )?(?:gap|difference) between @\\d+)?`,
  ]),
  rule(olderOrYounger, [
    'who (?:is|are) <order=older|younger> than <than:p>',
    `who ${IN} <who:g> (?:is|are) <order=older|younger> than <than:p>`,
    'which of <who:g> (?:is|are) <order=older|younger> than <than:p>',
  ]),
  rule(bornFirst, [`who (?:was|is|were) born <which=1st|last>(?: ${IN} <who:g>)?`]),

  rule(list, [
    `(?:(?:list|sort|show|order|rank|name|put) )?<who:g> (?:in order )?(?:from |by )?<order=oldest|youngest>(?: to (?:the )?(?:oldest|youngest)| 1st)`,
    '(?:(?:list|sort|show|order|rank|put) )<who:g> (?:by|in order of|in) age(?: order)?',
    "(?:list|show) <who:g>'s ages?",
  ]),
  rule(table, [
    "(?:(?:make|show|give|create|list) )?(?:(?:me )?(?:a )?(?:table|list|chart) of )?<who:g>'s ages? and (?:next )?birthdays?",
  ]),
  rule(bornBy, [
    `who ${BE} (?:already born|born yet|(?:already )?alive)(?: ${IN} <who:g>)?`,
    `(?:who|which) ${IN} <who:g> ${BE} (?:already born|born yet|(?:already )?alive)`,
  ], { dated: true }),

  rule(extremeGap, [
    `(?:(?:what|who) (?:is|has) )?(?:the )?<kind=biggest|largest|greatest|widest|smallest|shortest|closest> (?:age )?(?:gap|difference)(?: in age)?(?: ${IN} <who:g>)?`,
    '(?:who|which 2(?: people)?) (?:of <who:g> )?(?:is|are) (?:the )?<kind=closest|furthest|farthest>(?: apart)?(?: in age)?',
    `(?:who|which 2(?: people)?) ${IN} <who:g> (?:is|are) (?:the )?<kind=closest|furthest|farthest>(?: apart)?(?: in age)?`,
  ]),
  rule(closestTo, [
    `${CLOSEST}(?: ${IN} <pool:g>)?${WHEN_BORN}`,
    `${CLOSEST.replace('who', `(?:who|which)(?: 1)? ${IN} <pool:g>`)}${WHEN_BORN}`,
  ]),
  rule(closerPair, [`(?:is|are) <a:g> closer in age than <b:g>(?: ${BE})?`]),
];
