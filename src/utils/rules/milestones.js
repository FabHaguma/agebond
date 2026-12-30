// Ages with a meaning, such as driving, voting and retiring.
// ../ageRuleKit.js explains how rules and patterns work.
import { ageOn, birthdayAt, duration, formatDate, leapNote, listNames } from '../ageMath.js';
import { around, clarify, each, idsOf, one, peopleOf, person, rule, say } from '../ageRuleKit.js';

// These ages differ by country, so answers that use one of them say so.
const ACTIONS = {
  drive: { age: 18, note: 'This uses 18 for driving. Some places allow 16 or 17.' },
  vote: { age: 18, note: 'This uses 18 for voting. A few countries use 16 or another age.' },
  drink: { age: 18, note: 'This uses 18 for drinking alcohol. In the United States it is 21.' },
  retire: { age: 65, note: 'This uses 65 for retiring. It differs by country.' },
  'start school': { age: 6, note: 'This uses 6 for starting school. It differs by country.' },
};
const ACTION = '(?:legally )?<action=drive|vote|drink|retire|start school>(?: (?:a car|alcohol|beer|wine))?';
const AGE = '(?: (?:at|when (?:@\\d+ )?(?:is|am|are|turns?))(?: age)? <age:n>)?';

function milestoneOf({ action: typed, age }) {
  const action = typed.replace(/^(retire|start)s/, '$1');
  if (age !== undefined && (age < 1 || age > 150)) clarify('Please enter a whole age from 1 to 150.');
  return { target: age ?? ACTIONS[action].age, notes: age === undefined ? [ACTIONS[action].note] : [] };
}

const timing = (date, today, unit) => {
  if (date === today) return 'today';
  return date > today ? `${duration(today, date, unit)} away` : `${duration(date, today, unit)} ago`;
};

function whenAllowed(slots, context) {
  const { who, other, unit } = slots;
  if (other && one(who) !== one(other)) clarify('Please ask about one person at a time.');
  const { target, notes } = milestoneOf(slots);
  const lines = peopleOf(context, who).map((member) => {
    const date = birthdayAt(member.dob, target);
    const verb = date < context.today ? 'turned' : date === context.today ? 'turns' : 'will turn';
    return `${member.name} ${verb} ${target} on ${formatDate(date)}, ${timing(date, context.today, unit)}.${leapNote(member, date)}`;
  });
  return say([...lines, ...notes].join('\n'));
}

function isAllowed(slots, context) {
  const { target, notes } = milestoneOf(slots);
  const lines = peopleOf(context, slots.who).map((member) => {
    const date = birthdayAt(member.dob, target);
    return date <= context.today
      ? `Yes. ${member.name} is ${ageOn(member.dob, context.today)}, and turned ${target} on ${formatDate(date)}.`
      : `Not yet. ${member.name} is ${ageOn(member.dob, context.today)}, and will turn ${target} on ${formatDate(date)}.`;
  });
  return say([...lines, ...notes].join('\n'));
}

function whoIsAllowed(slots, context) {
  const { target, notes } = milestoneOf(slots);
  const allowed = peopleOf(context, slots.who).filter(({ dob }) => ageOn(dob, context.today) >= target);
  const answer = allowed.length
    ? `${listNames(allowed)} ${allowed.length === 1 ? 'is' : 'are'} ${target} or older.`
    : `Nobody is ${target} yet.`;
  return say([answer, ...notes].join('\n'));
}

// --- Teenagers and adults -------------------------------------------------

function stageOf({ dob }, stage) {
  const teen = /^teen/.test(stage);
  return { name: teen ? 'a teenager' : 'an adult', from: birthdayAt(dob, teen ? 13 : 18), until: teen ? birthdayAt(dob, 20) : null };
}

const lines = (context, who, describe) => say(peopleOf(context, who).map(describe).join('\n'));

const inStage = (member, stage, { today }) => {
  const { from, until } = stageOf(member, stage);
  return from <= today && (!until || today < until);
};

const isInStage = ({ who, stage }, context) => lines(context, who, (member) => (
  `${inStage(member, stage, context) ? 'Yes' : 'No'}. ${member.name} is ${ageOn(member.dob, context.today)}.`
));

function whoIsInStage({ who, stage }, context) {
  const found = peopleOf(context, who).filter((member) => inStage(member, stage, context));
  if (!found.length) return say(`Nobody is ${stageOf({ dob: context.today }, stage).name} today.`);
  return say(found.map(({ name, dob }) => `${name}: ${ageOn(dob, context.today)}`).join('\n'));
}

// "When will all my kids be over 18?" is answered per person, so the last date is easy to see.
const passesAge = ({ who, age }) => peopleBirthdays(who, age + 1);

const howLongInStage = ({ who, stage, unit }, context) => lines(context, who, (member) => {
  const { name, from, until } = stageOf(member, stage);
  if (from > context.today) return `${member.name} is not ${name} yet. That starts on ${formatDate(from)}.`;
  if (until && until <= context.today) {
    return `${member.name} was ${name} for 7 years, from ${formatDate(from)} until turning 20 on ${formatDate(until)}.`;
  }
  if (from === context.today) return `${member.name} becomes ${name} today.`;
  return `${member.name} has been ${name} for ${duration(from, context.today, unit)}, since ${formatDate(from)}.`;
});

const endOfTeens = ({ who, unit }, context) => lines(context, who, (member) => {
  const { from, until } = stageOf(member, 'teenager');
  const verb = until < context.today ? 'stopped' : until === context.today ? 'stops' : 'will stop';
  const start = from > context.today ? ` ${member.name} will become one on ${formatDate(from)}.` : '';
  return `${member.name} ${verb} being a teenager on ${formatDate(until)}, at 20. That is ${timing(until, context.today, unit)}.${start}`;
});

const peopleBirthdays = (who, age, unit) => (
  each(idsOf(who), (id) => ({ type: 'birthday', ids: [id], age, ...(unit && { countdown: unit }) }))
);

// "How old will the kids be when I retire?" The saved event, if there is one, is used before this.
function agesAtMilestone({ who, of, ...slots }, context) {
  const { target, notes } = milestoneOf(slots);
  const member = person(context, one(of));
  const ages = idsOf(who).map((id) => (id === member.id ? { type: 'birthday', ids: [id], age: target }
    : { type: 'atBirthday', ids: [id, member.id], age: target }));
  return [...ages, ...notes.map(say)];
}

// --- Short forms ----------------------------------------------------------

function untilMyAge({ age, unit }, context) {
  const self = context.family.find((member) => member.relationship === 'self');
  if (!self) clarify('Please add yourself first (relationship "Yourself"), then ask again.');
  return { type: 'birthday', ids: [person(context, self.id).id], age, countdown: unit ?? 'long' };
}

const HOW_LONG = 'how (?:long|many <unit=years|months|weeks|days|sleeps>)(?: more)?(?: is it| are there| will it be)?';
const UNTIL = '(?:until|till|til|before)';
const STAGE = 'an? <stage=teenager|teen|adult>';

export const MILESTONES = [
  rule(whenAllowed, [
    `${HOW_LONG} ${UNTIL} <who:g> (?:can|could|will|(?:is|am|are|will be) (?:able|allowed|old enough) to) ${ACTION}${AGE}`,
    `${HOW_LONG} ${UNTIL} <who:g> ${ACTION}${AGE}`,
    `(?:when|what year|in what year) (?:can|could|will|would|does|do|did) <who:g> (?:be (?:able|allowed|old enough) to |get to )?${ACTION}${AGE}`,
    `(?:when|what year) (?:is|am|are) <who:g> (?:able|allowed|old enough) to ${ACTION}${AGE}`,
    `when (?:do|does|will|can) <who:g> ${ACTION} (?:and )?how old (?:will|would) <other:p> be(?: then)?`,
  ]),
  rule(isAllowed, [
    `(?:is|are|am) <who:g> (?:already )?(?:old enough|allowed|able) to ${ACTION}${AGE}(?: (?:yet|already))?`,
    `can <who:g> (?:already )?${ACTION}${AGE}(?: (?:yet|already))?`,
  ]),
  rule(whoIsAllowed, [
    `who (?:can|could|is (?:old enough|allowed|able) to)(?: already)? ${ACTION}(?: in <who:g>)?(?: (?:yet|already))?`,
    `who in <who:g> (?:can|is (?:old enough|allowed|able) to)(?: already)? ${ACTION}(?: (?:yet|already))?`,
  ]),
  rule(isInStage, [`(?:is|are|am) <who:g> (?:already |still )?${STAGE}(?: (?:yet|already|now))?`]),
  rule(whoIsInStage, [`who (?:in <who:g> )?(?:is|are) (?:already |still )?${STAGE}(?: in <who:g>)?`]),
  rule(passesAge, ['(?:when|what year) will <who:g> (?:all |both )?be (?:over|older than) (?:the age of )?<age:n>']),
  rule(howLongInStage, [`${HOW_LONG} (?:have|has) <who:g> been ${STAGE}`]),
  rule(endOfTeens, [
    `when (?:does|do|did|will) <who:g> stop being ${STAGE.replace('|adult', '')}`,
    `${HOW_LONG} (?:will|can) <who:g> (?:still )?be ${STAGE.replace('|adult', '')}`,
    `${HOW_LONG} ${UNTIL} <who:g> (?:stops?|is no longer|am no longer) (?:being )?${STAGE.replace('|adult', '')}`,
  ]),
  rule(({ who, stage, unit }) => peopleBirthdays(who, /^teen/.test(stage) ? 13 : 18, unit), [
    `(?:when|what year) (?:does|do|did|will) <who:g> (?:all |both )?(?:become|turn|be) ${STAGE}`,
    `(?:when|what year) will <who:g> (?:all |both )?be <stage=teenagers|adults|grownups>`,
    `${HOW_LONG} ${UNTIL} <who:g> (?:is|am|are|becomes?|will be) ${STAGE}`,
  ]),
  rule(untilMyAge, [`(?:how old|${HOW_LONG}) ${UNTIL} <age:n>`]),
  rule(agesAtMilestone, around(`when <of:p> (?:can|is (?:allowed|old enough) to|starts to)? ?${ACTION.replace('retire|start school', 'retires?|starts? school')}${AGE}`)),
  // "Naomi says she turns 40 soon. When exactly is that?"
  rule(({ who, age }) => peopleBirthdays([who], age), [
    '(?:@\\d+ (?:says|said|thinks) )?<who:p> (?:turns?|is turning|am turning|will turn|will be) <age:n> soon when (?:exactly )?(?:is|will) that(?: be)?',
  ]),
];
