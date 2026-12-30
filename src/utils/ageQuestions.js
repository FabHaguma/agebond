// Deterministic English question parser: text -> intent(s) -> calculateAge().
// Every rule must match the whole question, so unsupported wording gets a clarification
// instead of a guess. To support a new phrasing, add a pattern to RULES below.
//
// Pattern slots: <name:p> one person, <name:g> people joined by and/or, <name:n> number,
// <name:e> saved event, <name=a|b> a captured word. A "'s" in a pattern is optional.
import { ageOn, calculateAge, nextBirthday, todayISO } from './ageMath.js';
import { extractDate, normalize, stripPoliteness, toISO } from './ageQuestionText.js';
import { readQuestion } from './ageQuestionPeople.js';

const EXAMPLES = '"How old is Mom?", "When will I turn 40?", "What is the age gap between me and Dad?" or "Who has the next birthday?"';
const UNSUPPORTED = `I couldn't understand that question. Try ${EXAMPLES}`;

class Clarify extends Error {}

const clarify = (message) => {
  throw new Clarify(message);
};

// --- Helpers used by the rules --------------------------------------------

function idsOf(...lists) {
  const refs = lists.flat().filter(Boolean);
  const problem = refs.find((ref) => ref.problem);
  if (problem) clarify(problem.problem);
  return [...new Set(refs.flatMap((ref) => ref.ids))];
}

function one(ref) {
  const ids = idsOf(ref);
  if (ids.length !== 1) clarify(`That question needs one person, but "${ref.label}" means ${ids.length}. Please use a name.`);
  return ids[0];
}

function person(context, id) {
  const member = context.family.find((item) => item.id === id);
  if (!toISO(...String(member.dob).split('-').map(Number))) clarify(`Please add a valid birth date for ${member.name}.`);
  return member;
}

const everyoneOr = (context, ...lists) => {
  const refs = lists.flat().filter(Boolean);
  return refs.length ? idsOf(refs) : context.family.map((member) => member.id);
};

const each = (ids, build) => ids.map((id) => build(id));

function ages({ who }, context) {
  const ids = everyoneOr(context, who);
  return { type: 'ages', ids };
}

function futureAges(slots, context) {
  if (!context.date) clarify('For what date? For example "in 10 years", "next Christmas" or "on May 1, 2030".');
  return ages(slots, context);
}

const birthdays = (who, age) => each(idsOf(who), (id) => ({ type: 'birthday', ids: [id], age }));

const nextFor = (ids) => ({ type: 'nextBirthday', ids });

function ageAtBirthday(who, childOrPerson, age) {
  return idsOf(childOrPerson).flatMap((second) => each(idsOf(who), (first) => (
    first === second && age > 0
      ? { type: 'birthday', ids: [first], age }
      : { type: 'atBirthday', ids: [first, second], age }
  )));
}

function onNextBirthday({ who, of }, context) {
  const ids = idsOf(who);
  if (!of) return each(ids, (id) => nextFor([id]));
  const target = one(of);
  if (ids.length === 1 && ids[0] === target) return nextFor(ids);
  const { dob } = person(context, target);
  const age = ageOn(dob, nextBirthday(dob, context.today));
  return each(ids, (first) => ({ type: 'atBirthday', ids: [first, target], age }));
}

function eventFor(event, owner) {
  const ownerId = owner ? one(owner) : null;
  const matches = ownerId ? event.matches.filter((item) => item.owner.id === ownerId) : event.matches;
  const describe = (items) => items.map((item) => `${item.owner.name}'s ${item.title} (${item.date})`).join(', ');
  if (!matches.length) clarify(`I couldn't find that event for ${owner.label}. Saved: ${describe(event.matches)}.`);
  if (matches.length > 1) {
    clarify(`More than one saved event is called "${event.title}": ${describe(matches)}. Say whose, such as "Mom's ${event.title}", or give each a different title.`);
  }
  return matches[0];
}

const atEvent = ({ who, owner, event }) => {
  const { id } = eventFor(event, owner);
  return each(idsOf(who), (first) => ({ type: 'atEvent', ids: [first], eventId: id }));
};

const VERB_TITLES = [[/^graduat/, /graduat/], [/married/, /wedding|marri/], [/^retire/, /retire/]];

function atLifeEvent({ who, owner, verb }, context) {
  const member = person(context, one(owner));
  const [, title] = VERB_TITLES.find(([pattern]) => pattern.test(verb));
  const matches = (member.events ?? []).filter((item) => title.test(String(item.title || item.name).toLowerCase()));
  if (matches.length !== 1) {
    clarify(`${matches.length ? 'More than one event fits' : "I couldn't find a saved event"} for when ${member.name} ${verb}. Name the event, or add it under "Add an Event".`);
  }
  return each(idsOf(who), (first) => ({ type: 'atEvent', ids: [first], eventId: matches[0].id }));
}

function missingEvent({ name }, context) {
  const saved = context.family.flatMap((member) => (member.events ?? []).map((item) => `${member.name}'s ${item.title}`));
  clarify(`I couldn't find a saved event called "${name}". ${saved.length ? `Saved events: ${saved.join(', ')}.` : 'Add it under "Add an Event" first.'}`);
}

const sameAge = ({ a, b }) => ({ type: 'sameAge', ids: [one(a), one(b)] });

const sameAgeAtEvent = ({ a, b, owner, event }) => ({
  type: 'sameAge', ids: [one(a), one(b)], eventId: eventFor(event, owner).id,
});

function sameAgeWhenBorn({ a, b, child }, context) {
  const parent = person(context, one(b));
  const born = person(context, one(child));
  const age = ageOn(parent.dob, born.dob);
  if (age < 0) clarify(`${parent.name} wasn't born yet when ${born.name} was born.`);
  return { type: 'birthday', ids: [one(a)], age };
}

function combined({ a, b, c }) {
  const pair = idsOf(a, b);
  if (pair.length !== 2) clarify('Combined age questions need exactly two people, such as "me and my sister".');
  return { type: 'combined', ids: [...pair, one(c)] };
}

const twice = ({ a, b }) => ({ type: 'twice', ids: [one(a), one(b)] });

function gap({ who, other }, context) {
  let ids = idsOf(who, other);
  if (ids.length < 2) clarify('An age gap needs two different people, such as "between me and Mom".');
  // A lone group ("my kids") is compared from its oldest member.
  if (!other && who.length === 1) ids = [...ids].sort((x, y) => person(context, x).dob.localeCompare(person(context, y).dob));
  return { type: 'gap', ids };
}

function extreme({ sup, who, who2 }, context) {
  const type = sup === 'youngest' || sup === 'younger' ? 'youngest' : 'oldest';
  const ids = everyoneOr(context, who, who2);
  // "Who is older, me or Sam?" is best answered with the gap between the two.
  const comparing = sup === 'older' || sup === 'younger';
  if (comparing && ids.length < 2) clarify('Who should I compare? Name two people, such as "me or Mom".');
  return comparing && ids.length === 2 && !context.date ? { type: 'gap', ids } : { type, ids };
}

function whoIsSuperlative({ who }) {
  idsOf(who);
  if (!who.superlative) clarify(UNSUPPORTED);
  return { type: who.superlative, ids: who.pool };
}

const aggregate = ({ who, kind }, context) => ({
  type: kind === 'average' ? 'average' : 'total', ids: everyoneOr(context, who),
});

// --- Pattern fragments ----------------------------------------------------

const WHEN = '(?:when|what (?:year|date|day)|on what (?:date|day)|in what year)';
const AUX = '(?:will|would|did|does|do)';
const COPULA = '(?:is|am|are)';
const UNTIL = 'how (?:long|many (?:years|months|weeks|days|sleeps)) (?:is it |are there )?(?:until|till|til|before)';
const NTH = '<age:n>(?:st|nd|rd|th)';
const GAP = '(?:age (?:gap|difference)|difference in ages?|gap in ages?)';
const SUP = '<sup=oldest|youngest|eldest>';
const TOTAL = '(?:equals?|match(?:es)?|be equal to|be the same as|is the same as|add up to|reach(?:es)?|be)(?: that of)?';
const SAME = '(?:(?:the )?(?:same )?age (?:as |that )?|as old as )';

const ASK = [
  '(?:how old|what age) (?:was|were|is|are|am|will|would) <who:g>(?: be| have been| going to be)?',
  "what (?:is|was|will|would) <who:g>'s age(?: be)?",
];
const before = (clause) => ASK.map((ask) => `${ask} ${clause}`);
const around = (clause) => [...before(clause), ...ASK.map((ask) => `${clause} ${ask}`)];

// --- Rules: first match wins ----------------------------------------------

const rule = (build, patterns, { dated = false } = {}) => ({ build, dated, patterns: patterns.map(compile) });

const SLOTS = { p: '@\\d+', g: "@\\d+(?:(?:'s)? (?:and|or) @\\d+)*", n: '\\d+', e: '~\\d+' };

function compile(source) {
  const slots = [];
  const body = source
    .replaceAll("'s", "(?:'s)?")
    .replace(/<(\w+)(?::(\w)|=([^>]+))>/g, (_, name, kind, words) => {
      slots.push({ name, kind });
      return `(${kind ? SLOTS[kind] : words})`;
    });
  return { regex: new RegExp(`^${body}$`), slots, source };
}

const RULES = [
  // At someone's birth or birthday
  rule(({ who, child }) => ageAtBirthday(who, child, 0), [
    ...around('(?:when|on the day|the day|at the time) <child:g> (?:was|were|is|am|are) born'),
    ...around("at (?:the time of )?<child:g>'s birth"),
    ...around('when <parent:g> (?:had|gave birth to) <child:g>'),
  ]),
  rule(({ who, of, age }) => ageAtBirthday(who, of, age), [
    ...around('when <of:p> (?:turns?|turned|is|am|are|was|were|will be|reaches|reached|hits?)(?: age)? <age:n>(?: years old)?'),
    ...around(`(?:on|at) <of:p>'s ${NTH} birthday`),
  ]),
  rule(onNextBirthday, [
    "how old (?:will|would|is|am|are) <who:g> (?:be |turn |turning )?(?:on|at) <of:p>'s (?:next )?birthday",
    'how old (?:am|is|are) <who:g> turning(?: next)?',
    'how old will <who:g> turn(?: next)?',
    'what age (?:will|am|is|are) <who:g> (?:turn|turning)(?: next)?',
  ]),

  // Saved events
  rule(atEvent, [
    ...around("(?:at|during|on|for|as of) (?:the )?(?:(?:time|day) of )?(?:<owner:p>'s )?(?:the )?<event:e>"),
    ...around('when (?:(?:<owner:p>|we) )?<event:e>'),
  ]),
  rule(atLifeEvent, around('when <owner:p> <verb=graduated|graduates|graduate|got married|gets married|get married|retired|retires|retire>')),

  // Same age, twice, combined
  rule(sameAge, [
    `${WHEN} ${AUX} <a:p> (?:be|reach|become|turn|hit) (?:the )?(?:same )?age (?:as |that )?<b:p> ${COPULA}`,
    `${WHEN} ${AUX} <a:p> (?:be|reach|become|turn) (?:(?:the )?same age as|as old as) <b:p>(?: ${COPULA})?`,
    `${WHEN} ${AUX} <a:p> (?:be|reach|become|turn) <b:p>'s (?:current )?age`,
    `when (?:was|is|am) <a:p> (?:the )?(?:same )?age (?:as |that )?<b:p> ${COPULA}`,
    `when (?:was|is|am) <a:p> <b:p>'s (?:current )?age`,
    `when (?:was|is|am) <a:p> (?:as old as|the same age as) <b:p>(?: ${COPULA})?`,
  ]),
  rule(sameAgeAtEvent, [
    `when (?:will|would|did|does|was|is|am) <a:p> (?:(?:be|reach|become|turn) )?${SAME}<b:p> (?:was|were|is|am|will be) (?:at|during|on) (?:the )?(?:<owner:p>'s )?(?:the )?<event:e>`,
  ]),
  rule(sameAgeWhenBorn, [
    `when (?:will|would|did|does|was|is|am) <a:p> (?:(?:be|reach|become|turn) )?${SAME}<b:p> (?:was|were) when <child:p> (?:was|were) born`,
    `when (?:will|would|did|does|was|is|am) <a:p> (?:(?:be|reach|become|turn) )?${SAME}<b:p> (?:was|were) when <parent:p> had <child:p>`,
  ]),
  rule(twice, [
    `when (?:will|would|did|does|do|was|is|am) <a:p> (?:(?:be|become|turn|reach) )?(?:twice|double|2 times)(?: (?:as old as|the age of))? <b:p>(?: ${COPULA})?`,
    `when (?:will|would|did|does|do|was|is|am) <a:p> (?:(?:be|become|turn|reach) )?(?:twice|double|2 times)(?: the)? <b:p>'s age`,
    "when (?:will|is|was) <a:p>'s age (?:be )?(?:twice|double) <b:p>'s(?: age)?",
  ]),
  rule(combined, [
    `when ${AUX} <a:g>'s (?:combined|total) ages? ${TOTAL} <c:p>'s(?: age)?`,
    `when ${AUX} (?:the )?(?:combined|total) ages? of <a:g> ${TOTAL} <c:p>'s(?: age)?`,
    `when ${AUX} <a:p>'s (?:combined|total) ages? with <b:p> ${TOTAL} <c:p>'s(?: age)?`,
    `when ${AUX} <a:g> (?:together )?(?:have|reach) (?:the same|a) (?:combined|total) age (?:as|of) <c:p>(?:'s age)?`,
    `when ${AUX} <a:p>'s age (?:plus|and) <b:p>'s(?: age)?(?: (?:together|combined))? ${TOTAL} <c:p>'s(?: age)?`,
    'when (?:will|would) <a:g> (?:together|combined) be as old as <c:p>',
    'when (?:will|would) <a:g> be as old as <c:p> (?:together|combined)',
  ]),

  // Birthdays
  rule(({ who, age }) => birthdays(who, age), [
    `${WHEN} ${AUX} <who:g> (?:turn|be|become|reach|hit)(?: age)? <age:n>(?: years old| years of age| years)?`,
    `${WHEN} <who:g> will (?:turn|be) <age:n>(?: years old)?`,
    `${WHEN} ${COPULA} <who:g> (?:going to (?:be|turn)|turning|due to turn) <age:n>(?: years old)?`,
    `${WHEN} (?:was|were|is|am) <who:g> <age:n>(?: years old)?`,
    `${UNTIL} <who:g> (?:turns?|is|am|are|be|becomes?|reach(?:es)?|hits?) <age:n>(?: years old)?`,
    `(?:${WHEN} (?:(?:is|was|will) )?|${UNTIL} )<who:g>'s ${NTH} birthday(?: be)?`,
  ]),
  rule(({ who }) => birthdays(who, 0), [`(?:when|what (?:year|date|day(?: of the week)?)) (?:was|were) <who:g> born`]),
  rule(({ who, stage }) => birthdays(who, stage === 'a teenager' ? 13 : 18), [
    `${WHEN} ${AUX} <who:g> (?:be|become) <stage=a teenager|an adult>`,
  ]),
  rule(({ who }) => birthdays(who, 18), [`${WHEN} ${AUX} <who:g> come of age`]),
  rule(({ who, who2 }, context) => nextFor(everyoneOr(context, who, who2)), [
    'who (?:is|has|gets|is having|will have|is celebrating|celebrates|is got|has got) (?:the )?(?:next|upcoming) birthday(?: (?:in|among|of) <who:g>)?',
    'whose birthday is (?:next|coming up|coming up next|coming next|the next 1|soonest|closest)(?: (?:in|among) <who:g>)?',
    'whose is the next birthday(?: (?:in|among) <who:g>)?',
    '(?:when|what (?:date|day)) is (?:the )?(?:next|upcoming) (?:<who2:g> )?birthday(?: (?:in|among|of) <who:g>)?',
    `${UNTIL} the next birthday(?: (?:in|among|of) <who:g>)?`,
  ]),
  rule(({ who, plural }) => (plural === 'birthdays' ? each(idsOf(who), (id) => nextFor([id])) : nextFor(idsOf(who))), [
    "(?:when|what (?:date|day)) (?:is|are) <who:g>'s (?:next )?<plural=birthdays|birthday>",
    "(?:when|what (?:date|day)) (?:is|are) (?:the )?(?:next )?<plural=birthdays|birthday> of <who:g>",
    `${UNTIL} <who:g>'s (?:next )?birthday`,
  ]),

  // Age gaps
  rule(gap, [
    `(?:(?:what (?:is|was|will|would|are)|how (?:big|large) is) )?(?:the )?${GAP} (?:between|of|for) <who:g>(?: be)?`,
    `(?:what (?:is|was|will be) )?<who:g>'s ${GAP}(?: (?:with|to|from) <other:g>)?`,
    'how many years (?:apart|between)(?: in age)? (?:are|is|were) <who:g>',
    'how many years (?:are|is|were) <who:g> apart(?: in age)?',
    'how many years (?:are (?:there )?)?between <who:g>',
    'how far apart(?: in age)? (?:are|were) <who:g>(?: in age)?',
    'how (?:much|many years) (?:older|younger) (?:is|am|are|was) <who:p> than <other:g>',
    'how (?:much|many years) (?:older|younger) than <other:g> (?:is|am|are|was) <who:p>',
    '(?:is|am|are|was) <who:p> (?:older|younger) than <other:p>',
  ], { dated: true }),

  // Oldest, youngest, average
  rule(extreme, [
    `who (?:is|was|will be) (?:the )?${SUP}(?: (?:person|member|1|family member))?(?: (?:in|of|among|out of|between) <who:g>)?`,
    `which (?:person|1|family member)(?: (?:in|of|among) <who:g>)? is (?:the )?${SUP}(?: (?:in|of|among) <who2:g>)?`,
    `which (?:of )?<who:g> is (?:the )?${SUP}`,
    'who is (?:the )?<sup=older|younger> <who:g>',
  ], { dated: true }),
  rule(whoIsSuperlative, ['who is <who:p>'], { dated: true }),
  rule(aggregate, [
    '(?:what (?:is|was|will be|will|would be|would) )?(?:the )?<kind=average|combined|total> ages? (?:of|in|for|among) <who:g>(?: be)?',
    "(?:what (?:is|was|will be|will|would) )?<who:g>'s <kind=average|combined|total> ages?(?: be)?",
    '(?:what (?:is|was|will be|will|would) )?(?:the )?<kind=average|combined|total> ages?(?: be)?',
  ], { dated: true }),

  // Plain ages (the broadest wording, so they come last)
  rule(({ who, unit }) => ({ type: 'ages', ids: idsOf(who), unit }), [
    'how many <unit=days|weeks|months> old (?:am|is|are|was|were) <who:g>',
    'how old (?:am|is|are|was|were|will) <who:g>(?: be)? in <unit=days|weeks|months>',
  ], { dated: true }),
  rule(ages, [
    'how old (?:am|is|are|was|were) <who:g>(?: going to be)?',
    'how old <who:g> (?:is|am|are|was|were)',
    'what age (?:is|am|are|was|were) <who:g>',
    "(?:what (?:is|are|was|were) )?<who:g>'s (?:current )?ages?",
    '(?:what (?:is|are|was|were|will be|will|would) )?(?:(?:list|all|of|the|current) )*ages(?: (?:of|for|in) <who:g>)?(?: be)?',
    '(?:what (?:is|are|was|were|will be|will|would) )?(?:(?:all|the|current) )*age (?:of|for) <who:g>(?: be)?',
  ], { dated: true }),
  rule(futureAges, [
    '(?:how old|what age) (?:will|would) <who:g> be',
    'how old <who:g> (?:will|would) be',
    "what (?:will|would) <who:g>'s ages? be",
    'how old (?:am|is|are) <who:g> going to be',
  ], { dated: true }),

  rule(missingEvent, before("(?:at|during) (?:(?:the|<owner:p>'s) )?<name=[a-z0-9' ]+>")),
];

// --- Matching -------------------------------------------------------------

const VOCABULARY = new Set(
  RULES.flatMap(({ patterns }) => patterns.flatMap(({ source }) => source.replace(/<\w+[:=]/g, ' ').match(/[a-z]+/g))),
);

function slotValues(slots, match, { refs, events }) {
  const refAt = (token) => refs[Number(token.slice(1))];
  return Object.fromEntries(slots.map(({ name, kind }, index) => {
    const text = match[index + 1];
    if (text === undefined) return [name, undefined];
    if (kind === 'p') return [name, refAt(text)];
    if (kind === 'g') return [name, text.match(/@\d+/g).map(refAt)];
    if (kind === 'e') return [name, events[Number(text.slice(1))]];
    return [name, kind === 'n' ? Number(text) : text];
  }));
}

function explainNoMatch({ skeleton, unread }) {
  if (/@\d+'s @\d+/.test(skeleton)) {
    return `I can't follow chains such as "my mom's brother" yet. Please use that person's name.`;
  }
  if (unread.some((word) => word === 'we' || word === 'us' || word === 'our')) {
    return 'Who do you mean by "we"? Name the people, such as "me and Mom", or say "everyone".';
  }
  if (/\bcombined\b/.test(skeleton)) {
    return 'For combined ages, name two people and who to compare them with, such as "When will my and my sister\'s combined age equal Mom\'s age?"';
  }
  const unknown = [...new Set(unread.filter((word) => /\p{L}/u.test(word) && !VOCABULARY.has(word)))];
  if (unknown.length && unknown.length <= 3) {
    return `I don't recognise ${unknown.map((word) => `"${word}"`).join(', ')}. If that's a person or event, check the spelling or add it first. Otherwise try ${EXAMPLES}`;
  }
  return UNSUPPORTED;
}

// Turns one reading into intents, or throws Clarify. Returns null when no rule matches.
function plan(reading, family, today, date) {
  for (const { build, dated, patterns } of RULES) {
    for (const { regex, slots } of patterns) {
      const match = reading.skeleton.match(regex);
      if (!match) continue;
      const intents = [build(slotValues(slots, match, reading), { family, today, date })].flat();
      if (date && !dated) {
        clarify("I can't combine that question with a date. Ask it without the date, or ask for ages on that date.");
      }
      if (!intents.length) clarify('There is nobody matching that in your family yet.');
      const countdown = reading.skeleton.match(/^how (?:long|many (days|sleeps|weeks|months|years)) /);
      if (countdown && intents.every(intent => ['birthday', 'nextBirthday'].includes(intent.type))) {
        return intents.map(intent => ({ ...intent, countdown: countdown[1] ?? 'long' }));
      }
      return date && dated ? intents.map((intent) => ({ ...intent, date })) : intents;
    }
  }
  return null;
}

// --- Answering ------------------------------------------------------------

const GROUP_TYPES = new Set(['oldest', 'youngest', 'average']);

// For a group on a past date, note who was not born yet instead of failing the whole answer.
function calculate(intent, family, today) {
  if (GROUP_TYPES.has(intent.type) && intent.date && intent.ids.length > 1) {
    const unborn = family.filter((member) => intent.ids.includes(member.id) && member.dob > intent.date);
    const ids = intent.ids.filter((id) => !unborn.some((member) => member.id === id));
    if (unborn.length && ids.length) {
      const result = calculateAge({ ...intent, ids }, family, today);
      if (result.error) return result;
      const notes = unborn.map((member) => `${member.name}: not born yet`);
      return { description: [result.description, ...notes].join('\n') };
    }
  }
  return calculateAge(intent, family, today);
}

function run(intents, family, today) {
  const results = intents.map((intent) => calculate(intent, family, today));
  const lines = [...new Set(results.map((result) => result.description ?? result.error))].join('\n');
  return results.every((result) => result.error) ? { error: lines } : { description: lines };
}

/**
 * Answer a plain-English question about `family` (the familyStore array).
 * `today` is a local 'YYYY-MM-DD' date. Returns { description } or { error, reason, skeleton? }.
 * `reason` says which stage failed; `skeleton` is the question as the rules saw it.
 */
export function answerQuestion(text, family, today = todayISO()) {
  if (/\d[.,]\d|(?:^|\s)[−-]\s*\d/.test(text)) {
    return { error: 'Use whole, positive numbers. For example, try “in 18 months” or “10 years ago”.', reason: 'number-format' };
  }
  const question = stripPoliteness(normalize(text));
  if (!question) return { error: `Please type a question, such as ${EXAMPLES}`, reason: 'empty' };
  if (/[@~]\d/.test(question)) return { error: UNSUPPORTED, reason: 'reserved-characters' };
  if (!Array.isArray(family) || !family.length) return { error: 'Add yourself and your family first, then ask again.', reason: 'no-family' };
  if (!toISO(...String(today).split('-').map(Number))) return { error: "Today's date is not valid.", reason: 'invalid-today' };

  const dated = extractDate(question, today);
  if (dated.error) return { error: dated.error, reason: 'date' };

  const plans = new Map();
  let firstProblem;
  const readings = readQuestion(dated.text, family);
  for (const reading of readings) {
    try {
      const intents = plan(reading, family, today, dated.date);
      if (intents) plans.set(JSON.stringify(intents), intents);
    } catch (error) {
      if (!(error instanceof Clarify)) throw error;
      firstProblem ??= error.message;
    }
  }

  const { skeleton } = readings.at(-1);
  if (plans.size > 1) {
    return { error: 'That could mean more than one thing. Please use full names and rephrase.', reason: 'ambiguous', skeleton };
  }
  if (plans.size === 1) {
    const result = run([...plans.values()][0], family, today);
    return result.error ? { ...result, reason: 'calculation', skeleton } : result;
  }
  // "needs-detail": a rule matched but a person, event or date was missing. "not-understood": no rule matched.
  return firstProblem
    ? { error: firstProblem, reason: 'needs-detail', skeleton }
    : { error: explainNoMatch(readings.at(-1)), reason: 'not-understood', skeleton };
}
