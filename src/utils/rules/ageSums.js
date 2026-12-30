// Ages added together, multiples and fractions, three-person and what-if questions.
// ../ageRuleKit.js explains how rules and patterns work.
import { ageOn, ageText, birthdayAt, calculateAge, dayBefore, duration, formatDate, listNames, years } from '../ageMath.js';
import { holiday, shift, toISO } from '../ageQuestionText.js';
import { AUX, WHEN, around, clarify, each, eventFor, idsOf, one, peopleOf, person, rule, say } from '../ageRuleKit.js';

// --- Sums -----------------------------------------------------------------

const kindOf = (kind) => (kind === 'average' ? 'average' : 'total');

const sum = ({ who, other, kind }) => ({ type: kindOf(kind), ids: idsOf(who, other) });

function sumWhenAge({ who, other, kind, of, age }, context) {
  const { id, dob } = person(context, one(of));
  return [{ type: 'birthday', ids: [id], age }, { type: kindOf(kind), ids: idsOf(who, other), date: birthdayAt(dob, age) }];
}

// Walks from birthday to birthday, starting when the youngest was born, until the ages reach `goal`.
function sumReaches({ who, other, goal }, context) {
  const people = peopleOf(context, who, other);
  if (people.length < 2) clarify('Adding ages up needs at least two people, such as "me and Mom".');
  if (goal > people.length * 150) clarify(`${goal} is too high for ${people.length} people. Please try a lower number.`);
  const totalOn = (date) => people.reduce((total, { dob }) => total + ageOn(dob, date), 0);
  const names = `${listNames(people)}'s ages`;
  let date = people.map(({ dob }) => dob).sort().at(-1);
  if (totalOn(date) > goal) {
    return say(`${names} have never added up to ${goal}. They were already ${totalOn(date)} together when the youngest was born on ${formatDate(date)}.`);
  }
  while (totalOn(date) < goal) {
    const after = date;
    date = people.map(({ dob }) => birthdayAt(dob, ageOn(dob, after) + 1)).sort()[0];
  }
  const total = totalOn(date);
  const parts = people.map((member) => `${member.name}: ${ageText(ageOn(member.dob, date))}`);
  const verb = date > context.today ? 'will add up' : 'added up';
  const jump = total > goal ? ` They skip ${goal}, because more than one birthday falls on that day.` : '';
  const now = date > context.today ? ` Today they add up to ${totalOn(context.today)}.` : '';
  return say([`${names} ${verb} to ${total} on ${formatDate(date)}.${jump}${now}`, ...parts].join('\n'));
}

function sumEqualsNow({ who, target }, context) {
  const id = one(target);
  const { name, dob } = person(context, id);
  const people = peopleOf(context, who).filter((member) => member.id !== id);
  if (people.length < 2) clarify('Adding ages up needs at least two people, such as "me and my sister".');
  const total = people.reduce((all, member) => all + ageOn(member.dob, context.today), 0);
  const age = ageOn(dob, context.today);
  const facts = `${listNames(people)} are ${total} together, and ${name} is ${age}.`;
  if (total === age) return say(`Yes. ${facts}`);
  return [say(`No. ${facts}`), { type: 'combined', ids: [...people.map((member) => member.id), id] }];
}

// --- Multiples ------------------------------------------------------------

const TIMES = '(?:<times:n> times|<word=twice|double|2x|triple|thrice>)(?: (?:as old as|older than|the age of|the))?';
const PART = '(?:<half=half>|(?:a |1 )?<part:n>(?:rd|th)|(?:a |1 )?<quarter=quarter>)(?: (?:as old as|of the age of|the age of|of))?';

function multipleOf({ times, word, half, quarter, part }) {
  const value = times ?? part ?? (half ? 2 : quarter ? 4 : ['triple', 'thrice'].includes(word) ? 3 : 2);
  if (value < 2 || value > 100) clarify('Please use a multiple from 2 to 100, such as "3 times as old".');
  return value;
}

// "Zuri is half Caleb's age" is the same as "Caleb is twice Zuri's age".
function reachesMultiple(slots) {
  const { a, b, unit, long, half, quarter, part } = slots;
  const ids = half || quarter || part ? [one(b), one(a)] : [one(a), one(b)];
  if (ids[0] === ids[1]) clarify('That question needs two different people.');
  return { type: 'twice', ids, times: multipleOf(slots), countdown: unit ?? long };
}

const WORDS = { 'more than': 'more', over: 'more', 'less than': 'less', under: 'less', 'at least': 'least' };

function isMultiple(slots, context) {
  const { a, b, compare, half, quarter, part } = slots;
  const [first, second] = [person(context, one(a)), person(context, one(b))];
  if (first.id === second.id) clarify('That question needs two different people.');
  const times = multipleOf(slots);
  const [age, other] = [first, second].map(({ dob }) => ageOn(dob, context.today));
  const isPart = half || quarter || part;
  const goal = isPart ? other / times : other * times;
  const label = isPart ? { 2: 'half', 4: 'a quarter' }[times] ?? `1/${times}` : times === 2 ? 'twice' : `${times} times`;
  const holds = { more: age > goal, less: age < goal, least: age >= goal }[WORDS[compare]] ?? age === goal;
  const rounded = Math.round(goal * 10) / 10;
  return say(`${holds ? 'Yes' : 'No'}. ${first.name} is ${ageText(age)}, and ${label} ${second.name}'s age (${ageText(other)}) is ${rounded}.`);
}

function everSameAge({ who, other }, context) {
  const people = peopleOf(context, who, other);
  if (people.length !== 2) clarify('That question needs two people, such as "me and Mom".');
  const [older, younger] = [...people].sort((x, y) => x.dob.localeCompare(y.dob));
  if (older.dob === younger.dob) return say(`Yes. ${older.name} and ${younger.name} were born on the same day, so they are always the same age.`);
  const gap = duration(older.dob, younger.dob);
  if (ageOn(older.dob, younger.dob) > 0) return say(`No. ${older.name} will always be ${gap} older than ${younger.name}.`);
  const from = birthdayAt(younger.dob, Math.max(1, ageOn(younger.dob, context.today)));
  const next = birthdayAt(older.dob, ageOn(older.dob, from) + 1);
  const start = next > context.today ? from : birthdayAt(younger.dob, ageOn(younger.dob, from) + 1);
  const age = ageOn(younger.dob, start);
  const until = dayBefore(birthdayAt(older.dob, age + 1));
  return say(`Yes, for part of every year. ${older.name} is ${gap} older, so both are ${age} from ${formatDate(start)} to ${formatDate(until)}.`);
}

// --- Three people ---------------------------------------------------------

function whenAsOldAs({ who, a, b }, context) {
  const [mover, model] = [person(context, one(a)), person(context, one(b))];
  if (mover.id === model.id) clarify('That question needs two different people to compare.');
  const age = ageOn(model.dob, context.today);
  return each(idsOf(who), (id) => (
    id === mover.id ? { type: 'birthday', ids: [id], age } : { type: 'atBirthday', ids: [id, mover.id], age }
  ));
}

// --- What if --------------------------------------------------------------

const wouldBe = (name, born, today) => (born > today
  ? `${name} would not be born yet: that birth date would be ${formatDate(born)}.`
  : `${name} would be ${years(ageOn(born, today))} old, born on ${formatDate(born)}.`);

function same(a, c) {
  if (one(a) !== one(c)) clarify('Please ask about the same person in both parts, such as "If I was born when Mom was, how old would I be?"');
}

function ifBornWith({ a, b, c }, context) {
  same(a, c);
  return say(wouldBe(person(context, one(a)).name, person(context, one(b)).dob, context.today));
}

function ifBornShifted({ a, amount, unit, way, c }, context) {
  same(a, c);
  if (amount > 1000) clarify('Please use a smaller number.');
  const { name, dob } = person(context, one(a));
  const direction = way === 'later' || way === 'after' ? 1 : -1;
  const born = shift(dob, amount * direction, unit);
  if (!born) clarify("That doesn't give a real date. Please check it.");
  return say(`${wouldBe(name, born, context.today)} Really, ${name} is ${ageText(ageOn(dob, context.today))}.`);
}

function ifBornInYear({ a, year, c }, context) {
  same(a, c);
  const thisYear = Number(context.today.slice(0, 4));
  if (year < 1000 || year > thisYear) clarify('Please use a year in the past.');
  const { name } = person(context, one(a));
  return say(`Born in ${year}, ${name} would turn ${thisYear - year} in ${thisYear}.`);
}

function ifChildAt({ a, age, b }, context) {
  const [parent, other] = [person(context, one(a)), person(context, one(b))];
  if (age < 1 || age > 100) clarify('Please use an age from 1 to 100.');
  const [from, until] = [birthdayAt(parent.dob, age), dayBefore(birthdayAt(parent.dob, age + 1))];
  if (other.dob > from) clarify(`${other.name} was not born yet when ${parent.name} turned ${age}.`);
  const ages = [...new Set([ageOn(other.dob, from), ageOn(other.dob, until)])];
  return say(`If ${parent.name} had a child at ${age}, between ${formatDate(from)} and ${formatDate(until)}, ${other.name} would be ${ages.join(' or ')}.`);
}

function babyAtEvent({ owner, event }, context) {
  if (!context.date) clarify('When is the baby due? For example "due in March 2027".');
  const { title, date } = eventFor(event, owner, context);
  if (date < context.date) return say(`A baby born on ${formatDate(context.date)} would not be born yet at "${title}" on ${formatDate(date)}.`);
  return say(`A baby born on ${formatDate(context.date)} would be ${duration(context.date, date)} old at "${title}" on ${formatDate(date)}.`);
}

// --- Dates named in other ways --------------------------------------------

function ageAtHolidayNearBirth({ who, day, way, child }, context) {
  const { dob } = person(context, one(child));
  const date = holiday(dob, false, way === 'before' ? 'last' : 'next', day);
  return calculateAge({ type: 'ages', ids: idsOf(who), date }, context.family, context.today);
}

// "When the Berlin Wall fell in 1989": the date in the question says when, whatever happened.
const atDatedMoment = ({ who }, context) => (context.date ? { type: 'ages', ids: idsOf(who) } : null);

// "How old am I turning next year?" asks for the birthday in that calendar year.
function turningInYear({ who, way, year }, context) {
  const wanted = year ?? Number(context.today.slice(0, 4)) + (way === 'next' ? 1 : 0);
  if (!toISO(wanted, 1, 1)) return null;
  return peopleOf(context, who).map(({ id, name, dob }) => {
    const age = wanted - Number(dob.slice(0, 4));
    if (age < 0) return say(`${name} was not born yet in ${wanted}.`);
    return { type: 'birthday', ids: [id], age };
  });
}

// --- Rules ----------------------------------------------------------------

const TOGETHER = '(?:(?:all )?(?:together|combined|altogether|in total|(?:added|put|summed|totall?ed)(?: up)?(?: together)?))';
const REACH = '(?:reach|hit|equal|be|become|total|make|pass|add up to|sum to|sum up to|come to)';
const BIRTHDAY_AGE = '(?:will be|is|am|are|was|were|turns?|turned|reaches|reached|hits?|gets to)';
const AGES_OF = [
  "(?:the )?(?:<kind=average|combined|total>|sum of(?: the)?) ages? of <who:g>",
  "(?:the )?sum of <who:g>'s ages?",
  "(?:the )?sum of <who:p>'s age and <other:p>'s(?: age)?",
  "<who:p>'s age (?:and|plus) <other:p>'s(?: age)?",
  "<who:g>'s (?:<kind=average|combined|total> )?ages?",
];
const IS = '(?:is|was|will be|will|would be|would)';
const AS_OLD = '(?:as old as|the same age as|the age of|the age)';
const UNTIL_UNIT = 'how (?:<long=long>|many <unit=years|months|weeks|days>)(?: will it be| is it)? (?:until|till|til|before)';
const IF_BORN = 'if <a:p> (?:was|were|had been|is|got)';
const AGE_WOULD = '(?:how old|what age) (?:would|will) <c:p> be';
const FREE_WORD = "(?:[a-z0-9']+|@\\d+(?:'s)?)";
const FREE_TEXT = `(?!.*\\b(?:how|what|who|when|if|or|half|twice|times)\\b)${FREE_WORD}(?: ${FREE_WORD})*`;

export const AGE_SUMS = [
  rule(sum, [
    `how old (?:are|were|will|would) <who:g>(?: be)? ${TOGETHER}`,
    `(?:what (?:are|is|were|will|would) )?<who:g>'s ages?(?: be)? ${TOGETHER}`,
    '(?:add(?: up| together)?|sum(?: up)?|total(?: up)?|combine) (?:all )?(?:(?:of )?the )?ages? of <who:g>(?: together)?',
    "(?:add(?: up| together)?|sum(?: up)?|total(?: up)?|combine) (?:all )?(?:of )?<who:g>'s ages?(?: together)?",
    `(?:what ${IS} )?(?:the )?sum of(?: all)?(?: the)? ages? of <who:g>(?: be)?`,
    `(?:what ${IS} )?(?:the )?sum of <who:g>'s ages?(?: be)?`,
    `(?:what ${IS} )?(?:the )?sum of <who:p>'s age and <other:p>'s(?: age)?(?: be)?`,
    '(?:what (?:do|does|did|will|would) )<who:g>\'s ages (?:add up to|sum to|total|come to)',
    'what (?:do|does|did|will|would) (?:the )?ages of <who:g> (?:add up to|sum to|total|come to)',
  ], { dated: true }),
  rule(sumWhenAge, AGES_OF.flatMap((ages) => [
    `what (?:${IS}|are|were) ${ages}(?: be)? (?:when|once|by the time) <of:p> ${BIRTHDAY_AGE} <age:n>(?: years old)?`,
    `(?:when|once|by the time) <of:p> ${BIRTHDAY_AGE} <age:n>(?: years old)? what (?:${IS}|are|were) ${ages}(?: be)?`,
  ])),
  rule(sumReaches, [
    `${WHEN} ${AUX} <who:g>'s ages?(?: ${TOGETHER})? ${REACH} <goal:n>(?: years)?`,
    `${WHEN} ${AUX} <who:g>'s (?:combined|total) ages? ${REACH} <goal:n>(?: years)?`,
    `${WHEN} ${AUX} (?:the )?(?:combined ages?|total ages?|ages|sum of(?: the)? ages) of <who:g>(?: ${TOGETHER})? ${REACH} <goal:n>(?: years)?`,
    `${WHEN} ${AUX} <who:g> ${REACH} <goal:n>(?: years(?: old)?)? ${TOGETHER}`,
    `${WHEN} ${AUX} <who:g> ${TOGETHER} ${REACH} <goal:n>(?: years(?: old)?)?`,
  ]),
  rule(sumEqualsNow, [
    `(?:do|does|are|is) <who:g>'s ages?(?: ${TOGETHER})? (?:add up to|equal(?: to)?|sum to|total|make|the same as) <target:p>'s(?: age)?`,
    `(?:do|does) (?:the )?ages of <who:g>(?: ${TOGETHER})? (?:add up to|equal|sum to|total|make) <target:p>'s(?: age)?`,
    `are <who:g> ${TOGETHER} (?:as old as|the same age as) <target:p>`,
    `are <who:g> (?:as old as|the same age as) <target:p> ${TOGETHER}`,
  ]),

  rule(reachesMultiple, [TIMES, PART].flatMap((amount) => [
    `${WHEN} (?:${AUX}|was|were|is|am|are) <a:p> (?:(?:be|become|turn|reach|have been) )?${amount} <b:p>(?:'s age)?(?: (?:is|am|are|was|were|will be))?`,
    `${UNTIL_UNIT} <a:p> (?:is|am|are|will be|be|becomes?|turns?|reaches|reach) ${amount} <b:p>(?:'s age)?(?: (?:is|am|are|will be))?`,
  ])),
  rule(isMultiple, [TIMES, PART].map((amount) => (
    `(?:is|am|are) <a:p> (?:(?:exactly|already) )?(?:<compare=more than|less than|over|under|at least> )?${amount} <b:p>(?:'s age)?(?: (?:is|am|are))?`
  ))),
  rule(everSameAge, [
    '(?:will|can|could|would) <who:g> ever (?:be|become|have) (?:the )?same age',
    '(?:are|were|have) <who:g> ever (?:been )?(?:the )?same age',
    '(?:will|can|could|would) <who:p> ever (?:be|become) (?:the same age as|as old as) <other:p>',
  ]),

  rule(whenAsOldAs, around(`when <a:p> (?:is|am|are|will be|gets|get|turns|becomes|reaches|was|were) ${AS_OLD} <b:p>(?: (?:is|am|are))?`)),

  rule(ifBornWith, [
    `${IF_BORN} born (?:when|the day|on the day) <b:p>(?: (?:was|were|is))?(?: born)? ${AGE_WOULD}`,
    `${IF_BORN} born on <b:p>'s (?:birthday|birth date|date of birth|leap day|day) ${AGE_WOULD}`,
    `${IF_BORN} born (?:on )?the same (?:day|date|time) as <b:p>(?: (?:was|were))? ${AGE_WOULD}`,
  ]),
  rule(ifBornShifted, [
    `${IF_BORN} born <amount:n> <unit=day|week|month|year>s? <way=earlier|sooner|before|later|after> ${AGE_WOULD}(?: (?:today|now|right now))?`,
  ], { raw: true }),
  rule(ifBornInYear, [`${IF_BORN} born in <year:n> ${AGE_WOULD}(?: (?:today|now|right now))?`], { raw: true }),
  rule(ifChildAt, [
    'if <a:p> (?:has|had|have|gets|got) (?:a|his|her|their|my)?(?: 1st)? ?(?:kid|child|baby|son|daughter) (?:at|when)(?: age| (?:he|she) (?:is|was))? <age:n> how old (?:would|will) <b:p> be(?: then| when @\\d+ (?:becomes?|became) an? @\\d+)?',
  ]),
  rule(babyAtEvent, [
    "(?:if )?(?:the|our|my|a|@\\d+'s) (?:new )?baby (?:(?:that is |is )?(?:on the way|coming) )?(?:is )?due how old (?:(?:will|would) (?:it|the baby|he|she|@\\d+) be )?(?:at|on) (?:<owner:p>'s )?(?:the )?<event:e>",
  ], { dated: true }),

  rule(ageAtHolidayNearBirth, [
    '(?:how old|what age) (?:was|were|is|are|am|will) <who:g>(?: be)? (?:on |at )?(?:the )?<day=christmas eve|christmas|easter|halloween|new year> <way=before|after> <child:p> (?:was|were|is|am) born',
  ], { raw: true }),
  rule(turningInYear, [
    '(?:how old|what age) (?:am|is|are|will|do|does) <who:g> (?:be )?(?:turning|turn|going to turn) (?:<way=this|next> year|in <year:n>)',
  ], { raw: true }),
  rule(atDatedMoment, [
    `(?:how old|what age) (?:was|were|is|am|are|will|would) <who:g>(?: be)? (?:when|the day|the year|the time) ${FREE_TEXT}`,
  ], { dated: true }),
];
