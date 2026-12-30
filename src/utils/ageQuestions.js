// Deterministic English question parser: text -> intent(s) -> calculateAge().
// Every rule must match the whole question, so unsupported wording gets a clarification
// instead of a guess. To support a new phrasing, add a pattern to RULES below,
// or to the matching file in rules/. ageRuleKit.js explains how rules and patterns work.
import { ageOn, calculateAge, nextBirthday, todayISO } from './ageMath.js';
import { extractDate, normalize, stripPoliteness, toISO } from './ageQuestionText.js';
import { readQuestion } from './ageQuestionPeople.js';
import {
  AUX, COPULA, Clarify, UNTIL, WHEN, around, before, clarify, each, eventFor, everyoneOr, idsOf, one, person, rule, weddingOf,
} from './ageRuleKit.js';
import { FAMILY_EVENTS } from './rules/familyEvents.js';
import { BIRTHDAYS } from './rules/birthdays.js';
import { MILESTONES } from './rules/milestones.js';
import { RANKINGS } from './rules/rankings.js';
import { FUN_FACTS } from './rules/funFacts.js';
import { AGE_SUMS } from './rules/ageSums.js';

const EXAMPLES = '"How old is Mom?", "When will I turn 40?", "What is the age gap between me and Dad?" or "Who has the next birthday?"';
const UNSUPPORTED = `I couldn't understand that question. Try ${EXAMPLES}`;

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
    first === second
      ? { type: 'birthday', ids: [first], age }
      : { type: 'atBirthday', ids: [first, second], age }
  )));
}

// "How old was everyone when I was born?" includes the newborn, whose own line gives the birth date.
function ageAtBirth({ who, child }) {
  return idsOf(child).flatMap((born) => each(idsOf(who), (id) => (
    id === born ? { type: 'birthday', ids: [id], age: 0 } : { type: 'atBirthday', ids: [id, born], age: 0 }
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

const atEvent = ({ who, owner, event }, context) => {
  const { id } = eventFor(event, owner, context);
  return each(idsOf(who), (first) => ({ type: 'atEvent', ids: [first], eventId: id }));
};

const VERB_TITLES = [[/^graduat/, /graduat/], [/^retire/, /retire/]];

function atLifeEvent({ who, owner, verb }, context) {
  const answerFor = (eventId) => each(idsOf(who), (first) => ({ type: 'atEvent', ids: [first], eventId }));
  if (/married/.test(verb)) return answerFor(weddingOf(context, owner).id);
  const member = person(context, one(owner));
  const [, title] = VERB_TITLES.find(([pattern]) => pattern.test(verb));
  const matches = (member.events ?? []).filter((item) => title.test(String(item.title || item.name).toLowerCase()));
  if (!matches.length && /^retire/.test(verb)) return null; // milestones.js uses the usual age.
  if (matches.length !== 1) {
    clarify(`${matches.length ? 'More than one event fits' : "I couldn't find a saved event"} for when ${member.name} ${verb}. Name the event, or add it under "Add an Event".`);
  }
  return answerFor(matches[0].id);
}

function missingEvent({ name }, context) {
  const saved = context.family.flatMap((member) => (member.events ?? []).map((item) => `${member.name}'s ${item.title}`));
  clarify(`I couldn't find a saved event called "${name}". ${saved.length ? `Saved events: ${saved.join(', ')}.` : 'Add it under "Add an Event" first.'}`);
}

const sameAge = ({ a, b }) => ({ type: 'sameAge', ids: [one(a), one(b)] });

const sameAgeAtEvent = ({ a, b, owner, event }, context) => ({
  type: 'sameAge', ids: [one(a), one(b)], eventId: eventFor(event, owner, context).id,
});

function sameAgeWhenBorn({ a, b, child }, context) {
  const parent = person(context, one(b));
  const born = person(context, one(child));
  const age = ageOn(parent.dob, born.dob);
  if (age < 0) clarify(`${parent.name} wasn't born yet when ${born.name} was born.`);
  return { type: 'birthday', ids: [one(a)], age };
}

function combined({ a, b, c }) {
  const target = one(c);
  const group = idsOf(a, b).filter((id) => id !== target);
  if (group.length < 2) clarify('Combined age questions need at least two people, such as "me and my sister".');
  return { type: 'combined', ids: [...group, target] };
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

const NTH = '<age:n>(?:st|nd|rd|th)';
const GAP = '(?:age (?:gap|difference)|difference in ages?|gap in ages?)';
const SUP = '<sup=oldest|youngest|eldest>';
const TOTAL = '(?:equals?|match(?:es)?|be equal to|be the same as|is the same as|add up to|reach(?:es)?|be)(?: that of)?';
const SAME = '(?:(?:the )?(?:same )?age (?:as |that )?|as old as )';

// --- Rules: first match wins ----------------------------------------------

const RULES = [
  // At someone's birth or birthday
  rule(ageAtBirth, [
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
  rule(atLifeEvent, around('when <owner:g> <verb=graduated|graduates|graduate|got married|gets married|get married|were married|was married|retired|retires|retire>')),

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
];

const LAST_RULES = [
  rule(missingEvent, before("(?:at|during) (?:(?:the|<owner:p>'s) )?<name=[a-z0-9' ]+>")),
];

const ALL_RULES = [...RULES, ...FAMILY_EVENTS, ...BIRTHDAYS, ...MILESTONES, ...RANKINGS, ...FUN_FACTS, ...AGE_SUMS, ...LAST_RULES];

// --- Matching -------------------------------------------------------------

const VOCABULARY = new Set(
  ALL_RULES.flatMap(({ patterns }) => patterns.flatMap(({ source }) => source.replace(/<\w+[:=]/g, ' ').match(/[a-z]+/g))),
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

function explainNoMatch({ skeleton, unread, refs }) {
  const problem = refs.find((ref) => ref.problem)?.problem;
  if (problem) return problem;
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
function plan(reading, context, rawOnly) {
  const { date } = context;
  for (const { build, dated, raw, patterns } of ALL_RULES) {
    if (rawOnly && !raw) continue;
    for (const { regex, slots } of patterns) {
      const match = reading.skeleton.match(regex);
      if (!match) continue;
      const built = build(slotValues(slots, match, reading), context);
      if (!built) continue;
      const intents = [built].flat();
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
  const results = intents.map((intent) => (intent.description ? intent : calculate(intent, family, today)));
  const lines = [...new Set(results.map((result) => result.description ?? result.error))].join('\n');
  // "Iris was not born yet at the wedding" is the answer, not a problem with the question.
  return results.every((result) => result.error && !/ not born yet /.test(result.error)) ? { error: lines } : { description: lines };
}

// Answers one question or one clause. Returns { result, refs }.
function answerOne(question, family, today, earlier = []) {
  const previous = [...new Set(earlier.flatMap((ref) => ref.ids))];
  const dated = extractDate(question, today);
  const plans = new Map();
  let firstProblem;
  let readings;

  const collect = (text, date, rawOnly) => {
    readings = readQuestion(text, family, today, earlier);
    for (const reading of readings) {
      try {
        const intents = plan(reading, { family, today, date, previous }, rawOnly);
        if (intents) plans.set(JSON.stringify(intents), intents);
      } catch (error) {
        if (!(error instanceof Clarify)) throw error;
        firstProblem ??= error.message;
      }
    }
  };

  // "This year" or "on leap day" can be part of the question itself, not a date to calculate for.
  if (dated.error || dated.text !== question) collect(question, undefined, true);
  if (!plans.size && !firstProblem && !dated.error) collect(dated.text, dated.date, false);
  const { skeleton, refs } = readings.at(-1);
  const fail = (error, reason) => ({ result: { error, reason, skeleton }, refs });

  if (plans.size > 1) return fail('That could mean more than one thing. Please use full names and rephrase.', 'ambiguous');
  if (plans.size === 1) {
    const result = run([...plans.values()][0], family, today);
    return result.error ? fail(result.error, 'calculation') : { result, refs };
  }
  // "needs-detail": a rule matched but a person, event or date was missing. "not-understood": no rule matched.
  if (firstProblem) return fail(firstProblem, 'needs-detail');
  if (dated.error) return { result: { error: dated.error, reason: 'date' }, refs };
  return fail(explainNoMatch(readings.at(-1)), 'not-understood');
}

const QUESTION_WORD = 'how|what|when|who|whose|which|is|are|am|was|were|will|would|did|do|does|has|have|can|could|list|show|make|sort';
const CLAUSE_BREAK = new RegExp(`[?!;,.]+\\s+|\\s+(?=(?:because|cuz|cos|coz) )|\\s+and\\s+(?=(?:by )?(?:${QUESTION_WORD}|whats|whos|whens)\\b)`, 'i');
const ASKS = new RegExp(`^(?:${QUESTION_WORD})\\b`);
// Remarks that change nothing about the answer. Anything else left over stops the whole question.
const ASIDE = /^(?:(?:its|it is) (?:prob|probably|maybe) .+|(?:i am )?not that .+|just curious|i think .+|because .+|since i am .+|i (?:am|was) born in .+|\w+ says .+|leap or not|(?:rounded|roughly|approximately|about|a guess)(?: is fine| is ok)?|or what|or not|right|ok|in total|(?:and )?what is the (?:exact )?date)$/;

// "How old am I, and when is my birthday?" becomes two answers. Every clause has to be answered,
// be an opening statement ("I turn 10 tomorrow!") or be a known kind of remark.
function answerClauses(text, family, today) {
  const clauses = text.split(CLAUSE_BREAK).map((clause) => stripPoliteness(normalize(clause).replace(/,$/, ''))).filter(Boolean);
  if (clauses.length < 2 || clauses.length > 6) return null;
  const answers = [];
  let refs = [];
  let opening = true;

  for (const [index, clause] of clauses.entries()) {
    if (ASIDE.test(clause)) continue;
    const asks = ASKS.test(clause);
    const next = answerOne(clause, family, today, refs);
    if (!next.result.error) {
      answers.push(next.result.description);
      opening = false;
    } else {
      const states = opening && !asks && next.refs.length > refs.length && /^(?:@|my |our )/.test(next.result.skeleton ?? '')
        && !/\b(?:then|that|there|it)\b/.test(clauses.slice(index + 1).join(' '));
      if (!states) return null;
    }
    refs = next.refs;
  }
  return answers.length ? { description: [...new Set(answers)].join('\n') } : null;
}

/**
 * Answer a plain-English question about `family` (the familyStore array).
 * `today` is a local 'YYYY-MM-DD' date. Returns { description } or { error, reason, skeleton? }.
 * `reason` says which stage failed; `skeleton` is the question as the rules saw it.
 */
export function answerQuestion(text, family, today = todayISO()) {
  const typed = String(text ?? '').replace(/\b\d{1,3}(?:,\d{3})+\b/g, (number) => number.replaceAll(',', ''));
  if (/\d[.,]\d|(?:^|\s)[−-]\s*\d/.test(typed)) {
    return { error: 'Use whole, positive numbers. For example, try “in 18 months” or “10 years ago”.', reason: 'number-format' };
  }
  const question = stripPoliteness(normalize(typed));
  if (!question) return { error: `Please type a question, such as ${EXAMPLES}`, reason: 'empty' };
  if (/[@~]\d/.test(question)) return { error: UNSUPPORTED, reason: 'reserved-characters' };
  if (!Array.isArray(family) || !family.length) return { error: 'Add yourself and your family first, then ask again.', reason: 'no-family' };
  if (!toISO(...String(today).split('-').map(Number))) return { error: "Today's date is not valid.", reason: 'invalid-today' };

  const { result } = answerOne(question, family, today);
  if (!result.error || result.reason === 'calculation') return result;
  return answerClauses(typed, family, today) ?? result;
}
