// Saved events: weddings, moving in, graduation, school, and how long ago or how long for.
// ../ageRuleKit.js explains how rules and patterns work.
import { ageOn, ageText, birthdayAt, duration, formatDate, leapNote, listNames, nextBirthday, years } from '../ageMath.js';
import { readQuestion } from '../ageQuestionPeople.js';
import { normalize, toISO } from '../ageQuestionText.js';
import { WHEN, clarify, eventFor, idsOf, one, partnerOf, peopleOf, person, rule, say, weddingOf } from '../ageRuleKit.js';

const UNITS = 'days|weeks|months|years|sleeps';
const HOW_LONG = `how (?:long|many <unit=${UNITS}>)`;
const MARRY = '(?:get(?:s|ting)? married|got married|marry|marr(?:ies|ied|ying))';
const MOVE = '(?:mov(?:e|es|ed|ing) (?:in|into (?:this|the) (?:house|home)))';
const IS_MOVE = /\bmov(?:e|es|ed|ing) (?:in\b|into\b)/;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAY = `<weekday=${WEEKDAYS.join('|').toLowerCase()}>`;
const BORN = '(?:was|were|is|are) born';
const NTH = '<count:n>(?:st|nd|rd|th)';
const AGE = [
  '(?:how old|what age) (?:was|were|is|are|am|will|would) <who:g>(?: (?:be|going to be))?',
  "what (?:is|are|was|were|will|would) <who:g>'s ages?(?: be)?",
  'how many <days=days> old (?:was|were|is|are|am|will|would) <who:g>(?: be)?',
];
const AT = '(?:when|on the day|the day|at the time|on the day that|at the time that)';

function asRef(...groups) {
  const refs = groups.flat().filter(Boolean);
  const ids = idsOf(refs);
  if (refs.length <= 1) return refs[0];
  return { ids, label: refs.map((ref) => ref.label).join(' and ') };
}

function savedDate({ date, title }) {
  if (typeof date !== 'string' || toISO(...date.split('-').map(Number)) !== date) {
    clarify(`The event "${title}" needs a valid date.`);
  }
  return date;
}

const yearOf = (date) => Number(date.slice(0, 4));
const weekdayOf = (date) => WEEKDAYS[new Date(date).getUTCDay()];
const shown = ({ label, date }) => `${label} (${formatDate(date)})`;
const daysBetween = (start, end) => (Date.parse(end) - Date.parse(start)) / 86400000;
const tense = (date, today, past, present, future) => date < today ? past : date > today ? future : present;

function unitText(start, end, unit) {
  if (unit === 'years') return years(ageOn(start, end));
  if (unit === 'weeks') {
    const count = Math.floor(daysBetween(start, end) / 7);
    return `${count} week${count === 1 ? '' : 's'}`;
  }
  if (unit === 'months') return duration(start, end, unit).match(/^\d+ months?\b/)?.[0] ?? '0 months';
  if (unit === 'sleeps') return duration(start, end, 'days').replace('day', 'sleep');
  return duration(start, end, unit);
}

function wedding(context, owner, other) {
  const otherIds = idsOf(other);
  if (idsOf(owner).some((id) => otherIds.includes(id))) {
    clarify('Please name two different people for the wedding.');
  }
  const ref = asRef(owner, other);
  const self = context.family.find((member) => member.relationship === 'self');
  const ids = ref?.we && ref.everyone && self ? [self.id] : idsOf(ref);
  if (ids.length < 1 || ids.length > 2) clarify('Whose wedding? Please name one or both of the people who got married.');
  const partners = ids.map((id) => partnerOf(context, id));
  if (ids.length === 2 && partners.some((id) => id && !ids.includes(id))) {
    clarify('I couldn’t match that couple to a saved wedding. Please check their relationships or name the event.');
  }
  const event = weddingOf(context, { ...ref, ids });
  const people = [...new Set([...ids, ...partners.filter(Boolean)])].map((id) => person(context, id));
  const date = savedDate(event);
  if (people.some((member) => member.dob > date)) clarify(`The wedding date ${formatDate(date)} is before one person's birth. Please check the saved dates.`);
  return { date, label: `${listNames(people)}'s wedding`, people };
}

function savedEvent(context, event, owner) {
  if (owner) idsOf(owner);
  if (owner && /^(?:(?:the )?wedding(?: day)?|marriage)$/.test(event.title)) return wedding(context, owner);
  const item = eventFor(event, owner, context);
  return { date: savedDate(item), label: `${item.owner.name}'s "${item.title}"` };
}

function moveIn(context, groups, event) {
  const refs = groups.flat().filter(Boolean);
  const ids = idsOf(refs);
  const explicitIds = idsOf(refs.filter((ref) => !ref.everyone));
  const people = (explicitIds.length ? explicitIds : ids).map((id) => person(context, id));
  const matches = (event?.matches ?? people.flatMap((owner) => (
    (owner.events ?? []).map((item) => ({ ...item, owner, title: item.title || item.name || '' }))
  ))).filter((item) => people.includes(item.owner) && IS_MOVE.test(normalize(item.title)));
  if (!matches.length) {
    clarify(`I couldn't find a move-in date for ${listNames(people) || 'those people'}. Add a "Moved in" event to one of them.`);
  }
  if (new Set(matches.map((item) => item.date)).size > 1) {
    clarify(`More than one move-in date fits for ${listNames(people)}. Please say whose move-in event you mean.`);
  }
  const [item] = matches;
  return { date: savedDate(item), label: `${item.owner.name}'s "${item.title}"` };
}

function nextAnniversary(date, today) {
  const count = Math.max(1, ageOn(date, today));
  const candidate = birthdayAt(date, count);
  return candidate >= today ? candidate : birthdayAt(date, count + 1);
}

function anniversary({ owner, count, period }, context) {
  const { date: weddingDate, people } = wedding(context, owner);
  if (count === 0 || (count !== undefined && yearOf(weddingDate) + count > 9999)) {
    clarify('Please give a wedding anniversary number of at least 1 that falls within the calendar.');
  }
  const date = period
    ? birthdayAt(weddingDate, yearOf(context.today) - yearOf(weddingDate))
    : count === undefined ? nextAnniversary(weddingDate, context.today) : birthdayAt(weddingDate, count);
  if (yearOf(date) < 1000 || date.length !== 10) clarify('That wedding anniversary is outside the calendar.');
  if (date <= weddingDate) clarify(`${listNames(people)}'s first wedding anniversary is on ${formatDate(birthdayAt(weddingDate, 1))}.`);
  return { date, label: `${listNames(people)}'s wedding anniversary`, count: ageOn(weddingDate, date) };
}

function anniversaryAnswer(slots, context) {
  const { label, date, count } = anniversary(slots, context);
  const verb = tense(date, context.today, 'was', 'is', 'will be');
  const ordinal = new Intl.PluralRules('en-US', { type: 'ordinal' }).select(count);
  const suffix = { one: 'st', two: 'nd', few: 'rd', other: 'th' }[ordinal];
  return say(`${label} (${count}${suffix}) ${verb} on ${weekdayOf(date)}, ${formatDate(date)}.`);
}

function weddingDate({ who, other }, context) {
  const { date, people } = wedding(context, who, other);
  const verb = tense(date, context.today, 'got married', people.length === 1 ? 'gets married' : 'get married', 'will get married');
  return say(`${listNames(people)} ${verb} on ${weekdayOf(date)}, ${formatDate(date)}.`);
}

function togetherDuration(slots, context) {
  const { who, other, since, moveOwner, event, born, unit, precision, lived, here } = slots;
  if (precision === 'years and months' && unit && unit !== 'years') return null;
  const birth = born && person(context, one(born));
  const until = birth?.dob ?? context.date ?? context.today;
  if (birth && context.date) clarify('Please ask for the duration at the birth or on a specific date.');
  if (here) one(who); // Someone else's move-in date says nothing about the rest of the family.
  const start = lived ? moveIn(context, [who, other, since, moveOwner], event) : wedding(context, who, other);
  const participants = start.people ?? peopleOf(context, who);
  const others = other && lived ? peopleOf(context, other) : [];
  const broadCompanions = asRef(other)?.everyone;
  const companions = broadCompanions ? others.filter((member) => !participants.includes(member)) : others;
  const subjects = participants.filter((member) => !companions.includes(member));
  if (!subjects.length || (lived && !here && (other ? !companions.length : subjects.length < 2))) {
    clarify('Please name different people for the living-together duration.');
  }
  const names = listNames(subjects);
  const reference = birth ? `${birth.name}'s birth on ${formatDate(until)}` : formatDate(until);
  const asOf = until === context.today ? '' : ` as of ${reference}`;
  const withWhom = here ? ' here' : lived ? other ? ` with ${listNames(companions)}` : ' together' : '';
  if (start.date > until) return say(`${shown(start)} ${start.date > context.today ? 'is scheduled after' : 'was after'} ${reference}.`);
  const amount = precision && (!unit || unit === 'years')
    ? new Intl.ListFormat('en-GB').format(duration(start.date, until).match(/\d+ (?:years?|months?)\b/g) ?? ['0 months'])
    : unitText(start.date, until, unit);
  const verb = tense(until, context.today,
    'had', subjects.length === 1 ? 'has' : 'have', 'will have',
  );
  return say(`${names} ${verb} ${lived ? 'lived' : 'been married'}${withWhom} for ${amount}${asOf}, since ${formatDate(start.date)}.`);
}

function atEventAge({ who, owner, other, event, married, move, days }, context) {
  const people = peopleOf(context, who);
  if (!move && !married && other && !IS_MOVE.test(event.title)) return null;
  const occasion = married ? wedding(context, owner, other)
    : move || other ? moveIn(context, [owner, other], event)
      : savedEvent(context, event, asRef(owner));
  const verb = tense(occasion.date, context.today, 'was', 'is', 'will be');
  return people.map((member) => {
    if (member.dob > occasion.date) return say(`${member.name} ${verb} not born yet at ${shown(occasion)}.`);
    const age = days ? duration(member.dob, occasion.date, 'days') : ageText(ageOn(member.dob, occasion.date));
    return say(`${member.name} ${verb} ${age}${days ? ' old' : ''} at ${shown(occasion)}.${days ? '' : leapNote(member, occasion.date)}`);
  });
}

function eventWeekday({ owner, event, weekday }, context) {
  const { label, date } = savedEvent(context, event, asRef(owner));
  const actual = weekdayOf(date);
  const verdict = weekday ? (weekday === actual.toLowerCase() ? 'Yes. ' : 'No. ') : '';
  return say(`${verdict}${label} ${tense(date, context.today, 'was', 'is', 'will be')} on ${actual}, ${formatDate(date)}.`);
}

function elapsed({ owner, event, unit, couple, weddingOwner, anniversaryOwner }, context) {
  const occasion = anniversaryOwner ? anniversary({ owner: anniversaryOwner }, context)
    : couple || weddingOwner ? wedding(context, couple ?? weddingOwner)
      : savedEvent(context, event, asRef(owner));
  const { date } = occasion;
  const { today } = context;
  if (date === today) return say(`${shown(occasion)} is today.`);
  const amount = date < today ? unitText(date, today, unit) : unitText(today, date, unit);
  return say(`${shown(occasion)} ${date < today ? `was ${amount} ago` : `is in ${amount}`}.`);
}

const endpoint = (key) => `(?:(?:(?:the )?<${key}Owner:g>'s )?(?:the )?<${key}Event:e>|<${key}Wedding:g> ${MARRY}(?: (?:to )?<${key}Partner:p>)?|<${key}Born:p>(?:'s birth| ${BORN})|<${key}Birthday:p>'s (?:(?:next )|(?:<${key}Age:n>(?:st|nd|rd|th) ))?birthday|<${key}Anniversary:g>'s (?:next )?(?:wedding )?anniversary|<${key}Today=today|now>)`;

function point(slots, key, context) {
  const get = (suffix) => slots[key + suffix];
  if (get('Today')) return { date: context.today, label: 'today' };
  if (get('Wedding')) return wedding(context, get('Wedding'), get('Partner'));
  if (get('Event')) return savedEvent(context, get('Event'), asRef(get('Owner')));
  if (get('Anniversary')) return anniversary({ owner: get('Anniversary') }, context);
  const ref = get('Born') ?? get('Birthday');
  const member = person(context, one(ref));
  if (get('Born')) return { date: member.dob, label: `${member.name}'s birth` };
  const age = get('Age');
  if (age !== undefined && (age < 1 || yearOf(member.dob) + age > 9999)) clarify('Please give a birthday number of at least 1 that falls within the calendar.');
  return {
    date: age === undefined ? nextBirthday(member.dob, context.today) : birthdayAt(member.dob, age),
    label: `${member.name}'s ${age === undefined ? 'next ' : ''}birthday`,
  };
}

function eventGap(slots, context) {
  if (!['first', 'second'].some((key) => ['Event', 'Wedding', 'Anniversary'].some((kind) => slots[key + kind]))) return null;
  if (slots.waiter) one(slots.waiter);
  const first = point(slots, 'first', context);
  const second = point(slots, 'second', context);
  const [earlier, later] = first.date <= second.date ? [first, second] : [second, first];
  const amount = unitText(earlier.date, later.date, slots.unit ?? (slots.far ? 'days' : undefined));
  const directional = slots.order && slots.order !== 'before or after' && slots.order !== 'after or before';
  const agrees = slots.order === 'before' ? first.date < second.date : first.date > second.date;
  const verdict = directional ? (agrees ? 'Yes. ' : 'No. ') : '';
  if (first.date === second.date) return say(`${verdict}${shown(first)} and ${shown(second)} fall on the same day.`);
  if (slots.order || slots.which) {
    const verb = tense(earlier.date, context.today, 'came', 'comes', 'will come');
    return say(`${verdict}${shown(earlier)} ${verb} ${amount} before ${shown(later)}.`);
  }
  return say(`${shown(earlier)} and ${shown(later)} are ${amount} apart.`);
}

function birthdaysSince({ who, owner, event, couple, weddingOwner }, context) {
  const people = peopleOf(context, who);
  const occasion = couple || weddingOwner ? wedding(context, couple ?? weddingOwner) : savedEvent(context, event, asRef(owner));
  if (occasion.date > context.today) return say(`${shown(occasion)} is still ahead.`);
  return people.map((member) => {
    const count = ageOn(member.dob, context.today) - Math.max(0, ageOn(member.dob, occasion.date));
    return say(`${member.name} has had ${count} birthday${count === 1 ? '' : 's'} since ${shown(occasion)}.`);
  });
}

const PARENT_WORD = 'mom|mum|mother|mommy|mummy|momma|mama|maman|dad|daddy|father|papa|parent';

function parentSince(member, context) {
  const phrase = member.relationship === 'self' ? 'my children' : `${normalize(member.name)}'s children`;
  const [{ refs }] = readQuestion(phrase, context.family, context.today);
  if (refs.length !== 1) clarify(`Please add ${member.name}'s children to the family first.`);
  const children = peopleOf(context, refs[0]);
  const oldest = children.map((child) => child.dob).sort()[0];
  return { date: oldest, label: "the oldest child's birth" };
}

function lifeFraction({ who, subject, other, role, parent, married, lived, year }, context) {
  // The reader can tokenize "dad" in "been a dad" as a person. Here it names a role.
  if (role && !new RegExp(`^(?:${PARENT_WORD})$`).test(role.label)) return null;
  const group = asRef(who);
  const together = married ? wedding(context, subject ?? who, other)
    : lived ? moveIn(context, [subject ?? who, other])
      : null;
  const members = married && group?.we && group.everyone ? together.people : peopleOf(context, who);
  if (subject) {
    const subjectIds = married ? together.people.map((member) => member.id) : idsOf(subject);
    if ((!together && subjectIds.length !== members.length) || !members.every((member) => subjectIds.includes(member.id))) {
      clarify('Whose life should I use for the percentage?');
    }
  }
  const until = context.date ?? context.today;
  return members.map((member) => {
    const start = together ?? parentSince(member, context);
    if (year && year !== yearOf(start.date)) clarify(`The saved move-in date is ${formatDate(start.date)}. Please check the year.`);
    if (start.date < member.dob) clarify(`${shown(start)} is before ${member.name}'s birth. Please check the saved dates.`);
    if (until <= member.dob) clarify(`Use a date after ${member.name}'s birth to calculate a percentage of their life.`);
    const activity = parent || role ? 'as a parent' : married ? 'married' : lived === 'lived in' ? 'living there' : 'living together';
    const lifetime = duration(member.dob, until);
    const began = start.date <= until;
    const spent = began ? duration(start.date, until) : '0 days';
    const percent = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(
      began ? 100 * daysBetween(start.date, until) / daysBetween(member.dob, until) : 0,
    );
    const verb = tense(until, context.today, 'had', 'has', 'will have');
    return say(`${until === context.today ? '' : `As of ${formatDate(until)}, `}${member.name} ${verb} spent ${percent}% of their life ${activity}: ${spent} out of ${lifetime}. This counts from ${shown(start)}${began ? '.' : ', which is after that date.'}`);
  });
}

const EVENT = "(?:(?:<owner:g>'s )?(?:the )?<event:e>)";
const COUPLE = `<couple:g> ${MARRY}`;
const WEDDING = "<weddingOwner:g>'s (?:wedding(?: day)?|marriage)";
const ANNIVERSARY = "<anniversaryOwner:g>'s (?:next )?(?:wedding )?anniversary";
const FIRST = endpoint('first');
const SECOND = endpoint('second');
const LIFE = "(?:what (?:fraction|percent(?:age)?|proportion|part)|how much) of <who:g>'s (?:life|lives)";

export const FAMILY_EVENTS = [
  rule(anniversaryAnswer, [
    `${WHEN} (?:will|did|do|does) <owner:g> (?:hit|reach|celebrate|mark|make it to|have) <count:n> years (?:of marriage|married)`,
    `${WHEN} (?:will|would|had) <owner:g> (?:have been|been) married(?: for)? <count:n> years`,
    `${WHEN} (?:is|was|will) <owner:g>'s ${NTH} (?:wedding )?anniversary(?: be)?`,
    `(?:${WHEN}|what day of the week) (?:is|was|will) <owner:g>'s (?:next )?(?:wedding )?anniversary(?: be)?(?: <period=this year>)?`,
    `${WHEN} (?:is|was|will) (?:the )?next (?:wedding )?anniversary (?:of|for) <owner:g>(?: be)?`,
  ], { raw: true }),
  rule(weddingDate, [
    `(?:${WHEN}|what day of the week) (?:did|do|does|will|would) <who:g> ${MARRY}(?: (?:to )?<other:p>)?`,
    `${WHEN} (?:is|was|will) <who:g>'s (?:wedding(?: day)?|marriage)(?: be)?`,
  ]),
  rule(togetherDuration, [
    `${HOW_LONG} (?:have|has|had|was|were|will|would) <who:g> (?:(?:have been|been|be) )?married(?: to <other:p>)?(?: before <born:p> ${BORN}| as of today)?(?: in <precision=years and months>)?`,
    `${HOW_LONG} (?:have|has) <who:g> been married(?: to <other:p>)? <precision=exactly>`,
    `${HOW_LONG} (?:have|has|had|did|will|would) <who:g> (?:have )?<lived=lived|live|been living|be living> with <other:g>(?: since (?:(?:<since:g>'s )?(?:the )?<event:e>|<moveOwner:g> ${MOVE}))?`,
    `${HOW_LONG} (?:have|had|did|will|would) <who:g> (?:have )?<lived=lived|live|been living|be living> together`,
    `${HOW_LONG} (?:have|has|had) <who:p> <lived=lived|been living> <here=here|in (?:this|the) (?:house|home)>`,
  ], { dated: true, raw: true }),
  rule(atEventAge, AGE.flatMap((age) => [
    `${age} ${AT} <owner:g> <married=${MARRY}>(?: (?:to )?<other:p>)?`,
    `${age} ${AT} <owner:g> (?:(?:was|were|is|are|will be) )?<move=${MOVE}>(?: with <other:g>)?`,
    `${age} ${AT} (?:(?:<owner:g>'s )?(?:the )?)?<event:e>(?: with <other:g>)?`,
    `${age} (?:at|on|during) (?:the )?(?:(?:day|time) of )?${EVENT}`,
    `<owner:g> (?:is|are|was|were|will be) <event:e> ${age} then`,
    `${AT} (?:<owner:g> )?<event:e> ${age}`,
  ])),
  rule(eventWeekday, [
    `(?:when|what (?:day(?: of the week)?|weekday|date)|which weekday) (?:was|is|will) ${EVENT}(?: (?:be|fall))?(?: on)?`,
    `when (?:did|does|will) ${EVENT} (?:happen|take place)`,
    `(?:was|is|will) ${EVENT}(?: be)? on (?:a )?${WEEKDAY}`,
    `(?:did|does|will) ${EVENT} fall on (?:a )?${WEEKDAY}`,
  ]),
  rule(birthdaysSince, [
    `how many birthdays (?:have|has|had) <who:g> had since (?:${EVENT}|${COUPLE}|${WEDDING})`,
  ]),
  rule(elapsed, [
    `${HOW_LONG} (?:(?:is|was|will) it (?:be )?)?(?:since|until|till|til|before) (?:${EVENT}|${COUPLE}|${WEDDING}|${ANNIVERSARY})`,
    `${HOW_LONG} ago (?:was|were) ${EVENT}`,
    `${HOW_LONG} (?:has|have) (?:it been )?since (?:${EVENT}|${COUPLE})`,
  ]),
  rule(eventGap, [
    `${HOW_LONG} (?:(?:did <waiter:p> wait|is it|was it|will it be|was|is|were|are|are there|were there|will there be) )?between ${FIRST} and ${SECOND}`,
    `${HOW_LONG} (?:(?:is it|was it|will it be) )?from ${FIRST} (?:to|until|till) ${SECOND}`,
    `how far <far=apart> (?:are|were|will) ${FIRST} and ${SECOND}(?: be)?`,
    `(?:was|is|will) ${FIRST}(?: be)? <order=before or after|after or before|before|after> ${SECOND}(?: and by how much)?`,
    `<which=what|which(?: event| one)?> (?:was|is|came|comes|will come) 1st ${FIRST} or ${SECOND}(?: and by how much)?`,
  ], { raw: true }),
  rule(lifeFraction, [
    `${LIFE} (?:(?:has|have|had) <subject:g> been|(?:was|were) <subject:g>) <married=married>(?: to <other:p>)?`,
    `${LIFE} (?:has|have|had) <subject:g> been (?:a |an )?(?:<parent=${PARENT_WORD}>|<role:p>)`,
    `${LIFE} (?:has|have|had) <subject:g> <lived=lived with> <other:g>`,
    `${LIFE} (?:has|have|had) <subject:g> <lived=lived together>(?: with <other:g>)?`,
    `${LIFE} (?:has|have|had) <subject:g> <lived=lived in> (?:this|the) (?:house|home)(?: since <year:n>)?`,
    `${LIFE} (?:was|is|has been) spent (?:<married=married>|as (?:a |an )?(?:<parent=${PARENT_WORD}>|<role:p>)|<lived=living together> with <other:g>)`,
  ], { dated: true }),
];
