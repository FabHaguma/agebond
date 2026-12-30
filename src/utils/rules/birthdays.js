// Birthday calendars and ages in units smaller than years.
import { ageOn, birthdayAt, duration, formatDate, leapNote, listNames, nextBirthday } from '../ageMath.js';
import { toISO } from '../ageQuestionText.js';
import { AUX, WHEN, clarify, idsOf, one, peopleOf, person, rule, say } from '../ageRuleKit.js';

const DAY_MS = 86400000;
const WEEKDAY_FORMAT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' });
const yearOf = (date) => Number(date.slice(0, 4));
const monthDay = (date) => date.slice(5);
const dayOf = (date) => Number(date.slice(8));
const daysBetween = (start, end) => (Date.parse(end) - Date.parse(start)) / DAY_MS;
const weekday = (date) => WEEKDAY_FORMAT.format(new Date(date));
const weekend = (date) => ['Saturday', 'Sunday'].includes(weekday(date));
const onDate = (date) => `${weekday(date)}, ${formatDate(date)}`;
const monthName = (date) => formatDate(date).split(' ')[0];
const monthAndDay = (date) => formatDate(date).split(',')[0];
const inYear = (member, year) => year >= 1000 && year <= 9999 ? birthdayAt(member.dob, year - yearOf(member.dob)) : null;
const yesNo = (yes) => yes ? 'Yes.' : 'No.';
const countOf = (count, unit) => `${count.toLocaleString('en-US')} ${unit}${count === 1 ? '' : 's'}`;
const lines = (items) => items.length ? say(items.join('\n')) : [];
const byDate = (a, b) => a.date.localeCompare(b.date);

function shiftDays(date, amount) {
  const moved = new Date(Date.parse(date) + amount * DAY_MS);
  return toISO(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
}

function shiftMonths(date, amount) {
  const [year, month, day] = date.split('-').map(Number);
  const end = new Date(Date.UTC(year, month + amount, 0));
  return toISO(end.getUTCFullYear(), end.getUTCMonth() + 1, Math.min(day, end.getUTCDate()));
}

function yearFor(value, today) {
  const offsets = { 'last year': -1, 'this year': 0, 'next year': 1 };
  return Object.hasOwn(offsets, value) ? yearOf(today) + offsets[value] : Number(value.replace(/^in /, ''));
}

function validResult(date) {
  if (!date || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) clarify('That date is outside the supported calendar.');
  return date;
}

function selfOf(context) {
  const self = context.family.find((member) => member.relationship === 'self');
  if (!self) clarify('Please add yourself to the family first.');
  return person(context, self.id);
}

function birthdayFor(member, { age, year, which, when }, today) {
  if (age !== undefined) {
    if (age < 1 || age > 150) clarify('Please enter a whole birthday age from 1 to 150.');
    return validResult(birthdayAt(member.dob, age));
  }
  if (year) return validResult(inYear(member, yearFor(year, today)));
  const past = which === 'last' || (!which && ['was', 'were', 'did'].includes(when));
  if (!past) return validResult(nextBirthday(member.dob, today));
  const years = ageOn(member.dob, which === 'last' ? validResult(shiftDays(today, -1)) : today);
  return years >= 1 ? birthdayAt(member.dob, years) : null;
}

const NTH = '<age:n>(?:st|nd|rd|th)';
const YEAR = '<year=(?:in )?[1-9]\\d{3}|this year|next year|last year>';
const WEEKDAY = '(?:what|which) (?:weekday|day of the week)';
const BIRTHDAY_DAY = `(?:${WEEKDAY}|(?:what|which) (?:day|date))`;
const WEEKEND = '(?:on|at) (?:a |the )?weekend';
const BE = '<when=is|are|was|were|will>';
const BDAY = [
  "<who:g>'s (?:(?:<which=next|last>) )?birthdays?",
  `<who:g>'s birthdays? ${YEAR}`,
  `<who:g>'s ${YEAR} birthdays?`,
  `<who:g>'s ${NTH} birthdays?`,
  `(?:the )?birthdays? of <who:g> ${YEAR}`,
];

function describeBirthdayDay(slots, context) {
  const { today } = context;
  return lines(peopleOf(context, slots.who).map((member) => {
    const date = birthdayFor(member, slots, today);
    const prefix = slots.kind ? 'No. ' : '';
    if (!date) return `${prefix}${member.name} hasn't had a birthday yet.`;
    if (date <= member.dob) return `${prefix}${member.name} had yet to celebrate a birthday in ${yearOf(date)}.`;
    const matches = slots.kind === 'weekend' ? weekend(date) : monthDay(date) === '02-29';
    const verdict = slots.kind ? `${yesNo(matches)} ` : '';
    const verb = date < today ? 'was' : date === today ? 'is' : 'will be';
    return `${verdict}${member.name}'s birthday ${verb} on ${onDate(date)}.${leapNote(member, date)}`;
  }));
}

function birthWeekends({ who, select }, context) {
  const members = peopleOf(context, who);
  if (!members.length) return [];
  const describe = (member) => `${member.name} was born on ${onDate(member.dob)}.`;
  if (!select) return lines(members.map((member) => `${yesNo(weekend(member.dob))} ${describe(member)}`));
  const matches = members.filter((member) => weekend(member.dob));
  return matches.length ? lines(matches.map(describe)) : say('Nobody in that group was born on a weekend.');
}

function confirmBirthday({ who, other, when }, context) {
  const { today } = context;
  const member = person(context, one(who));
  if (other && one(other) !== member.id) return null;
  const date = validResult(shiftDays(today, { tomorrow: 1, today: 0, yesterday: -1 }[when]));
  const upcoming = validResult(nextBirthday(member.dob, today));
  const isBirthday = date > member.dob && date === inYear(member, yearOf(date));
  const target = isBirthday ? date : upcoming;
  return [
    say(`${yesNo(isBirthday)} ${member.name}'s ${isBirthday ? 'birthday' : 'next birthday'} ${target < today ? 'was' : 'is'} ${formatDate(target)}.${leapNote(member, target)}`),
    ...(other ? [{ type: 'birthday', ids: [member.id], age: ageOn(member.dob, target) }] : []),
  ];
}

const same = (kind, a, b) => kind === 'month'
  ? a.dob.slice(5, 7) === b.dob.slice(5, 7)
  : monthDay(a.dob) === monthDay(b.dob);
const birthPart = (kind, member) => kind === 'month' ? monthName(member.dob) : monthAndDay(member.dob);
const SAME_BIRTH = "<kind=month|day|date>";
const SHARE = '(?:share|shares|have|has)';

function sharedBirthdays({ kind, who, owner, mine }, context) {
  const members = peopleOf(context, who);
  const target = mine ? selfOf(context) : owner ? person(context, one(owner)) : null;
  const matching = members.filter((member) => target
    ? member.id !== target.id && same(kind, target, member)
    : members.some((other) => other.id !== member.id && same(kind, other, member)));
  if (!matching.length) {
    const part = kind === 'month' ? 'birth month' : 'birthday';
    return say(target
      ? `Nobody else in that group shares ${target.name}'s ${part} (${birthPart(kind, target)}).`
      : `Nobody in that group shares a ${part}.`);
  }
  return lines(matching.map((member) => `${member.name}: ${birthPart(kind, member)}.`));
}

const monthOf = (name) => Array.from({ length: 12 }, (_, i) => i + 1)
  .find((month) => monthName(toISO(2000, month, 1)).toLowerCase().startsWith(name.slice(0, 3)));

function bornIn({ who, month, year }, context) {
  const number = month && monthOf(month);
  const found = peopleOf(context, who).filter(({ dob }) => (month ? Number(dob.slice(5, 7)) === number : yearOf(dob) === year));
  if (!found.length) return say(`Nobody${who ? ' in that group' : ' in the family'} was born in ${month ? monthName(toISO(2000, number, 1)) : year}.`);
  return lines(found.sort((a, b) => a.dob.localeCompare(b.dob)).map(({ name, dob }) => `${name} was born on ${formatDate(dob)}.`));
}

function birthdayPair(context, ...refs) {
  const members = peopleOf(context, ...refs);
  if (members.length !== 2) clarify('Please name two different people to compare.');
  return members;
}

function compareBirthdays({ who, a, b, kind }, context) {
  const [first, second] = birthdayPair(context, who, a, b);
  return say(`${yesNo(same(kind, first, second))} ${first.name}: ${birthPart(kind, first)}. ${second.name}: ${birthPart(kind, second)}.`);
}

// Compare the dates in the chosen year, including the short path into the following year.
function calendarGap(first, second, year) {
  const dates = [
    { member: first, date: validResult(inYear(first, year)) },
    { member: second, date: validResult(inYear(second, year)) },
  ].sort(byDate);
  const [early, late] = dates;
  const straight = daysBetween(early.date, late.date);
  const next = inYear(early.member, year + 1);
  const across = next ? daysBetween(late.date, next) : Infinity;
  return across < straight
    ? { days: across, from: late, to: { member: early.member, date: next } }
    : { days: straight, from: early, to: late };
}

const gapText = ({ days, from, to }) =>
  `${from.member.name}'s birthday (${formatDate(from.date)}) and ${to.member.name}'s birthday (${formatDate(to.date)}) are ${countOf(days, 'day')} apart.`;

function birthdayGap({ who, a, b, year }, context) {
  const [first, second] = birthdayPair(context, who, a, b);
  const annual = year ? yearFor(year, context.today) : yearOf(context.today);
  const unborn = year ? [first, second].filter((member) => yearOf(member.dob) >= annual) : [];
  if (unborn.length) return say(`${listNames(unborn)} had yet to have a first birthday in ${annual}.`);
  return say(gapText(calendarGap(first, second, annual)));
}

function nearBirthdays({ who, a, b, amount, week }, context) {
  const members = peopleOf(context, who, a, b);
  if ((a || b) && members.length !== 2) clarify('Please name two different people to compare.');
  const limit = week ? 7 : amount;
  const year = yearOf(context.today);
  const pairs = members.flatMap((member, i) => members.slice(i + 1).map((other) => calendarGap(member, other, year)));
  const close = pairs.filter(({ days }) => days <= limit).sort((a, b) => a.days - b.days);
  if (members.length === 2) return say(`${yesNo(close.length > 0)} ${gapText(pairs[0])}`);
  if (!close.length) return say(`No. No two birthdays in that group are within ${countOf(limit, 'day')} of each other.`);
  return say(`Yes. ${close.map(gapText).join('\n')}`);
}

function weekdayPair({ a, b, who, year, confirm }, context) {
  const [first, second] = birthdayPair(context, a, b, who);
  const start = year ? yearFor(year, context.today) : yearOf(context.today);
  const end = confirm ? start + 1 : Math.min(10000, start + 401);
  for (let y = start; y < end; y++) {
    const f = validResult(inYear(first, y));
    const s = validResult(inYear(second, y));
    const match = f > first.dob && s > second.dob && weekday(f) === weekday(s);
    const dates = `${first.name}'s birthday is ${onDate(f)}. ${second.name}'s birthday is ${onDate(s)}.`;
    if (confirm && (f <= first.dob || s <= second.dob)) {
      const unborn = [first, second].filter((member) => yearOf(member.dob) >= y);
      return say(`No. ${listNames(unborn)} had yet to have a first birthday in ${y}.`);
    }
    if (confirm) return say(`${yesNo(match)} ${dates}`);
    if (f >= context.today && s >= context.today && match) return say(`In ${y}. ${dates}`);
  }
  const scope = end === 10000 ? ' in the rest of the supported calendar' : ' in the same year';
  return say(`${first.name}'s and ${second.name}'s birthdays never fall on the same weekday${scope}.`);
}

function calendarList({ who }, context) {
  return lines(peopleOf(context, who).map((member) => ({
    member,
    date: validResult(nextBirthday(member.dob, context.today)),
  })).sort(byDate).map(({ member, date }) => `${member.name}: ${formatDate(date)}.${leapNote(member, date)}`));
}

function halfBirthday({ who, when, which, year }, context) {
  const { today } = context;
  return lines(peopleOf(context, who).map((member) => {
    const afterBirthday = (year) => {
      const anniversary = inYear(member, year);
      return anniversary ? shiftMonths(anniversary, 6) : null;
    };
    const halfInYear = (year) => afterBirthday(year - (Number(member.dob.slice(5, 7)) > 6 ? 1 : 0));
    const y = year ? yearFor(year, today) : yearOf(today);
    const first = validResult(shiftMonths(member.dob, 6));
    let date = halfInYear(y);
    const past = which === 'last' || (!which && when === 'was');
    if (!year && past && (date > today || (which === 'last' && date === today))) date = halfInYear(y - 1);
    if (!year && !past && (!date || date < today)) date = halfInYear(y + 1);
    if (!date && y === 1000 && first > today) date = first;
    date = validResult(date);
    if (date < first) return `${member.name}'s first half birthday is ${formatDate(first)}.`;
    return `${member.name}'s half birthday ${date < today ? 'was' : 'is'} ${formatDate(date)}.`;
  }));
}

const MONTH = '<month=january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec>';
const ORDINAL_DAY = '<day:n>(?:st|nd|rd|th)?';
const LEAP_DAY = '(?:a |the )?(?:real )?leap day';
const LEAP_DATE = `(?:${LEAP_DAY}|feb(?:ruary)? (?:the )?29(?:th)?|(?:the )?29(?:th)? of feb(?:ruary)?)`;
const BIRTHDAY_COUNT = 'how many birthdays <when=has|have|had|did|will> <who:g> (?:have had|have celebrated|have|had|celebrat(?:e|ed))';

function datesBetween(start, end, month, day) {
  const dates = [];
  for (let year = yearOf(start); year <= yearOf(end); year++) {
    const date = toISO(year, month, day);
    if (date && date >= start && date <= end) dates.push(date);
  }
  return dates;
}

function birthdaysHad({ who, month, day, leap, when }, context) {
  const end = context.date ?? context.today;
  if (when === 'will' && !context.date) clarify('By what date? Try "How many birthdays will I have had by 2030?"');
  const monthNumber = leap ? 2 : month ? monthOf(month) : null;
  const date = monthNumber ? toISO(2000, monthNumber, leap ? 29 : day) : null;
  if ((leap || month) && !date) clarify('Please give a valid month and day.');
  return lines(peopleOf(context, who).map((member) => {
    if (end < member.dob) return `${member.name} was not born yet on ${formatDate(end)}.`;
    const years = ageOn(member.dob, end);
    let count = years;
    if (date) {
      const wanted = monthDay(date);
      count = 0;
      for (let age = 1; age <= years; age++) {
        if (monthDay(birthdayAt(member.dob, age)) === wanted) count++;
      }
    }
    const label = `birthday${count === 1 ? '' : 's'}${date ? ` on ${monthAndDay(date)}` : ''}`;
    const verb = end > context.today ? 'will have had' : end === context.today ? 'has had' : 'had had';
    return `By ${formatDate(end)}, ${member.name} ${verb} ${count} ${label}.`;
  }));
}

function leapBirthdays({ who, other, when, confirm }, context) {
  const { today } = context;
  const end = context.date ?? today;
  const again = confirm || when === 'next';
  if (other) {
    const ids = idsOf(who);
    if (ids.length !== 1 || ids[0] !== one(other)) return null;
  }
  return lines(peopleOf(context, who).map((member) => {
    if (monthDay(member.dob) !== '02-29') {
      return `${confirm ? 'No. ' : ''}${member.name} was born on ${formatDate(member.dob)} and has no February 29 birthdays.`;
    }
    const past = datesBetween(validResult(shiftDays(member.dob, 1)), end, 2, 29).at(-1);
    let next;
    for (let year = yearOf(end); again && year <= Math.min(9999, yearOf(end) + 8); year++) {
      const date = toISO(year, 2, 29);
      if (date && date >= end && date > member.dob) {
        next = date;
        break;
      }
    }
    const lastAnswer = past ? `${member.name}'s last February 29 birthday was ${formatDate(past)}.`
      : `${member.name} has had no February 29 birthdays since birth on ${formatDate(member.dob)}.`;
    const nextAnswer = next ? `${member.name}'s next February 29 birthday is ${formatDate(next)}.`
      : `There is no later February 29 birthday in the supported calendar for ${member.name}.`;
    if (confirm) return `${yesNo(Boolean(past))} ${lastAnswer} ${nextAnswer}`;
    return when === 'next' ? nextAnswer : lastAnswer;
  }));
}

function countCalendarDays({ who, kind }, context) {
  const end = context.date ?? context.today;
  const leap = kind === 'leap days';
  return lines(peopleOf(context, who).map((member) => {
    if (end < member.dob) return `${member.name} was not born yet on ${formatDate(end)}.`;
    const start = leap ? validResult(shiftDays(member.dob, 1)) : member.dob;
    const count = datesBetween(start, end, leap ? 2 : 1, leap ? 29 : 1).length;
    return `From ${formatDate(member.dob)} to ${formatDate(end)}, ${member.name} ${end > context.today ? 'will have lived' : 'lived'} through ${countOf(count, leap ? 'leap day' : "New Year's Day")}.`;
  }));
}

function nearNewYear({ who, other }, context) {
  if (other && one(other) !== one(who)) return null;
  const member = person(context, one(who));
  const date = validResult(nextBirthday(member.dob, context.today));
  const after = validResult(shiftDays(date, 1));
  const yes = monthDay(after) === '01-01';
  return say(`${yesNo(yes)} ${member.name}'s birthday is ${formatDate(date)}. The next day is ${yes ? "New Year's Day, " : ''}${formatDate(after)}.`);
}

const UNIT = '<unit=days|weeks|months|hours|minutes|seconds>';
const AGE_UNIT = '<unit=day|days|week|weeks|month|months>';
const GAP_UNIT = '<unit=days|weeks|months>';
const SINCE_BIRTH = "(?:been alive|lived|been around|lived since birth)";
const HOUR_SCALE = { hours: 24, minutes: 1440, seconds: 86400 };
const approx = 'Approximate, counting from the start of the birth day.';

function ageInUnits({ who, unit }, context) {
  if (!Object.hasOwn(HOUR_SCALE, unit)) return { type: 'ages', ids: idsOf(who), unit };
  const end = context.date ?? context.today;
  const verb = end < context.today ? 'was' : end > context.today ? 'will be' : 'is';
  return lines(peopleOf(context, who).map((member) => {
    if (end < member.dob) return `${member.name} was not born yet on ${formatDate(end)}.`;
    const count = daysBetween(member.dob, end) * HOUR_SCALE[unit];
    return `On ${formatDate(end)}, ${member.name} ${verb} about ${countOf(count, unit.slice(0, -1))} old. ${approx}`;
  }));
}

function ageMilestone({ who, amount, unit }, context) {
  const granularity = unit.replace(/s$/, '');
  const members = who ? peopleOf(context, who) : [selfOf(context)];
  return lines(members.map((member) => {
    const date = validResult(granularity === 'month'
      ? shiftMonths(member.dob, amount) : shiftDays(member.dob, amount * (granularity === 'week' ? 7 : 1)));
    const verb = date < context.today ? 'was' : date === context.today ? 'is' : 'will be';
    return `${member.name} ${verb} ${countOf(amount, granularity)} old on ${formatDate(date)}.`;
  }));
}

function ageGap({ who, a, b, unit, direction, yes }, context) {
  const [first, second] = birthdayPair(context, who, a, b);
  if (first.dob === second.dob) {
    return say(`${yes ? 'No. ' : ''}${first.name} and ${second.name} were born on the same day, ${formatDate(first.dob)}.`);
  }
  const older = first.dob < second.dob;
  const [start, end] = older ? [first.dob, second.dob] : [second.dob, first.dob];
  return say(`${yes ? `${yesNo(direction === (older ? 'older' : 'younger'))} ` : ''}${first.name} is ${duration(start, end, unit)} ${older ? 'older' : 'younger'} than ${second.name} (born ${formatDate(first.dob)} and ${formatDate(second.dob)}).`);
}

function birthdayCountdown({ who, which, unit }, context) {
  if (which === 'after' && !context.date) return null;
  const from = context.date ?? context.today;
  const start = which === 'after' ? validResult(shiftDays(from, 1)) : from;
  return lines(peopleOf(context, who).map((member) => {
    const date = validResult(nextBirthday(member.dob, start));
    const hours = unit === 'hours';
    const count = daysBetween(from, date) * (hours ? 24 : 1);
    return `${member.name}'s birthday on ${formatDate(date)} is ${hours ? 'about ' : ''}${countOf(count, hours ? 'hour' : 'day')} from ${hours ? 'the start of ' : ''}${formatDate(from)}.${leapNote(member, date)}`;
  }));
}

function goldenBirthday({ who, age, day, when, year, select, timing }, context) {
  if (age !== undefined && age !== day) return null;
  if (age === 0 || age > 31) clarify('A golden birthday means turning the same age as the day of the month, from 1 to 31.');
  const future = when === 'next' || timing === 'will' || timing === 'will have';
  const past = when === 'last' || ['did', 'had', 'was'].includes(timing);
  const matches = peopleOf(context, who).map((member) => {
    const number = age ?? dayOf(member.dob);
    return { member, number, date: validResult(birthdayAt(member.dob, number)) };
  }).filter(({ number, date }) => monthDay(date).endsWith(`-${String(number).padStart(2, '0')}`)
    && (!year || yearOf(date) === yearFor(year, context.today))
    && (!future || date >= context.today)
    && (!past || date <= context.today)).sort(byDate);
  const describe = ({ member, number, date }) => {
    const verb = date < context.today ? 'turned' : date === context.today ? 'turns' : 'will turn';
    return `${member.name} ${verb} ${number} on ${formatDate(date)}, their golden birthday.`;
  };
  if (!matches.length) {
    const name = who && idsOf(who).length === 1 ? person(context, idsOf(who)[0]).name : null;
    const period = year ? ` in ${yearFor(year, context.today)}` : future ? ' coming up' : past ? ' so far' : '';
    const subject = name ?? 'Nobody in that group';
    return say(`${select ? '' : 'No. '}${subject} ${name ? "doesn't have" : 'has'} ${age === undefined ? 'a golden birthday' : `a birthday turning ${age} on day ${day} of the month`}${period}.`);
  }
  const results = (when ? [when === 'last' ? matches.at(-1) : matches[0]] : matches).map(describe);
  return say(`${select ? '' : 'Yes. '}${results.join('\n')}`);
}

const NEW_YEAR = "new year(?:'?s)?(?: day)?";
const AGE_GAP = '(?:age (?:gap|difference)|difference in ages?)';
const CLOSE = 'within (?:<week=a week|1 week>|<amount:n> days?) of each other';
const GAP_PAIR = "<a:p>'s birthday and <b:p>'s(?: birthday)?";
const COUNTDOWN = '(?:until|till|til|to|before)';
const WEEKDAY_PAIR = "the same weekday as <b:p>'s(?: birthday)?";
const LEAP_KIND = '<kind=(?:a |the )?(?:real )?leap day|feb(?:ruary)? (?:the )?29(?:th)?|(?:the )?29(?:th)? of feb(?:ruary)?>';

export const BIRTHDAYS = [
  rule(({ who }) => idsOf(who).map((id) => ({ type: 'birthday', ids: [id], age: 0 })), [
    `${WEEKDAY} (?:was|were) <who:g> born(?: on)?`,
    `on ${WEEKDAY} (?:was|were) <who:g> born`,
  ]),
  rule(birthWeekends, [
    `(?:was|were) <who:g> born ${WEEKEND}`,
    `<select=who> (?:in <who:g> )?(?:was|were) born ${WEEKEND}`,
    `<select=which>(?: of)? <who:g> (?:was|were) born ${WEEKEND}`,
  ]),
  rule(describeBirthdayDay, BDAY.flatMap((birthday) => [
    `${BIRTHDAY_DAY} ${BE} ${birthday}(?: (?:be|on|be on))?`,
    `${WEEKDAY} <when=does|did|will> ${birthday} fall(?: on)?`,
    `${BE} ${birthday}(?: be)? (?:on|at) (?:a |the )?<kind=weekend>`,
    `${BE} ${birthday}(?: be)? on ${LEAP_KIND}`,
  ]).concat([
    `${BIRTHDAY_DAY} ${BE} <who:g>'s birthdays? (?:be|fall) ${YEAR}`,
    `${WEEKDAY} <when=does|did|will> <who:g>'s birthdays? fall(?: on)? ${YEAR}`,
    `${BE} <who:g>'s birthdays?(?: be)? (?:on|at) (?:a |the )?<kind=weekend> ${YEAR}`,
    `${BE} <who:g>'s birthdays?(?: be)? on ${LEAP_KIND} ${YEAR}`,
  ]), { raw: true }),
  rule(confirmBirthday, [
    "<who:p>'s birthday (?:is|was) <when=today|tomorrow|yesterday> (?:right|correct)(?: (?:and )?how old (?:will|would) <other:p> be)?",
    "(?:is|was) <who:p>'s birthday <when=today|tomorrow|yesterday>(?: (?:right|correct))?(?: (?:and )?how old (?:will|would) <other:p> be)?",
  ], { raw: true }),
  rule(bornIn, [MONTH, '(?:the year )?<year:n>'].flatMap((when) => [
    `who (?:in <who:g> )?(?:was|were|is|are) born in ${when}`,
    `which of <who:g> (?:was|were) born in ${when}`,
  ]).concat([
    `who (?:in <who:g> )?(?:has|have) (?:a |an |their )?birthdays? in ${MONTH}`,
    `whose birthdays? (?:is|are|falls?) in ${MONTH}`,
    `(?:is|are) (?:there )?any(?:one's| of <who:g>'s)? birthdays? in ${MONTH}`,
  ]), { raw: true }),
  rule(sharedBirthdays, [
    `who(?: in <who:g>)? ${SHARE} <owner:p>'s birthday(?: ${SAME_BIRTH})?`,
    `who(?: in <who:g>)? ${SHARE} <owner:p>'s birth <kind=month>`,
    `who(?: in <who:g>)? ${SHARE} (?:the same birth(?:day)? ${SAME_BIRTH} as|a birthday with) <owner:p>`,
    `who(?: in <who:g>)? ${SHARE} <mine=mine>(?: ${SAME_BIRTH})?`,
    `who (?:was|were) born in the same <kind=month> as <owner:p>`,
    `who(?: else)? (?:was|were) born in <owner:p>'s birth(?:day)? <kind=month>`,
    `who (?:was|were) born on the same <kind=day|date> as (?:someone|somebody) else(?: in <who:g>)?`,
    `who (?:was|were) born in the same <kind=month> as (?:someone|somebody) else(?: in <who:g>)?`,
    `who(?: in <who:g>)? (?:was|were) born on the same <kind=day|date> as <owner:p>`,
    `who(?: in <who:g>)? ${SHARE} (?:a|the same) birthday(?: ${SAME_BIRTH})?(?: with each other| with someone else)?`,
    `who(?: in <who:g>)? ${SHARE} (?:a|the same) birth <kind=month>(?: with each other| with someone else)?`,
  ]),
  rule(compareBirthdays, [
    `(?:is it true )?(?:do )?<who:g> (?:have|share) the same birthday(?: ${SAME_BIRTH})?`,
    `(?:do|does) <a:p> ${SHARE} (?:the same birthday(?: ${SAME_BIRTH})? (?:as|with)|a birthday with) <b:p>`,
    `(?:were|was) <who:g> born (?:on|in) the same ${SAME_BIRTH}`,
  ]),
  rule(birthdayGap, [
    `how many days (?:are there |are )?between ${GAP_PAIR}(?: ${YEAR})?`,
    `how (?:many days|far) apart (?:are|is) <who:g>'s birthdays?(?: ${YEAR})?`,
    `how (?:many days|far) apart (?:are|is) ${GAP_PAIR}(?: ${YEAR})?`,
  ], { raw: true }),
  rule(nearBirthdays, [
    `(?:are )?(?:any of )?(?:<who:g>'s |the )?birthdays ${CLOSE}`,
    `(?:are )?${GAP_PAIR} ${CLOSE}`,
  ]),
  rule(weekdayPair, [
    `(?:next time|when) <a:p>'s birthday (?:is|falls?) (?:on )?${WEEKDAY_PAIR}(?: when is that)?`,
    `when (?:will|does) <a:p>'s birthday (?:be|fall) (?:on )?${WEEKDAY_PAIR}`,
    "when will <who:g>'s birthdays (?:fall on|be on|share) the same weekday",
    `<confirm=are|were|will> <who:g>'s birthdays(?: be)? on the same weekday(?: ${YEAR})?`,
    `<confirm=is|was|will> <a:p>'s birthday(?: be)? (?:on )?${WEEKDAY_PAIR}(?: ${YEAR})?`,
  ], { raw: true }),
  rule(calendarList, [
    "(?:(?:list|show|sort) )?(?:all (?:of )?(?:the )?)?(?:<who:g>'s )?birthdays(?: in (?:(?:calendar|date) )?order)?",
    '(?:(?:list|show|sort) )?(?:all (?:of )?(?:the )?)?birthdays(?: in (?:(?:calendar|date) )?order)? (?:for|of|in) <who:g>',
  ]),
  rule(halfBirthday, [
    `${WHEN} ${BE} <who:g>'s (?:<which=next|last> )?half birthdays?(?: be)?(?: ${YEAR})?`,
    `${WHEN} ${BE} (?:the )?(?:<which=next|last> )?half birthday of <who:g>(?: be)?(?: ${YEAR})?`,
  ], { raw: true }),
  rule(birthdaysHad, [
    `${BIRTHDAY_COUNT}(?: (?:so far|in total|already))?(?: leap or not)?`,
  ], { dated: true }),
  rule(birthdaysHad, [
    `${BIRTHDAY_COUNT}(?: (?:that were |that fell )?on) ${MONTH} (?:the )?${ORDINAL_DAY}`,
    `${BIRTHDAY_COUNT}(?: (?:that were |that fell )?on) (?:the )?${ORDINAL_DAY}(?: of)? ${MONTH}`,
    `${BIRTHDAY_COUNT}(?: (?:that were |that fell )?on) <leap=${LEAP_DAY}>`,
    'how many <leap=leap day|february 29|feb 29> birthdays (?:has|have|did) <who:g> (?:have|had|celebrat(?:e|ed))(?: so far)?',
  ], { raw: true }),
  rule(leapBirthdays, [
    `when (?:was|is|will be) the <when=last|next> (?:time )?<who:g>'s birthday (?:was|is|will be|falls?) (?:on )?${LEAP_DATE}`,
    `when (?:was|is|will) <who:g>'s <when=last|next> ${LEAP_DATE} birthday(?: be)?`,
    `<confirm=did|has|have> <who:g> (?:really |ever )?(?:have|had|celebrat(?:e|ed)) a birthday on ${LEAP_DATE}(?: or do <other:p> have to wait 4 years)?`,
  ], { raw: true }),
  rule(countCalendarDays, [
    "how many <kind=leap days> (?:have happened|have passed|have there been|were there) since <who:g> (?:was|were) born",
    `how many <kind=leap days|${NEW_YEAR}> (?:have|has|had|did|will) <who:g> (?:lived(?: through)?|live(?: through)?|been alive(?: for)?|seen)`,
  ], { raw: true, dated: true }),
  rule(nearNewYear, [
    `(?:is|was) the day after <who:p>'s birthday (?:on )?${NEW_YEAR}(?: so do(?:es)? <other:p> get 2 celebrations)?`,
  ], { raw: true }),
  rule(ageInUnits, [
    `how many ${UNIT} (?:have|has|had) <who:g> ${SINCE_BIRTH}`,
    `how many ${UNIT} (?:did|will|would) <who:g> (?:live|have lived|have been alive)`,
    `how many <unit=hours|minutes|seconds> old (?:am|is|are|was|were|will) <who:g>(?: be)?`,
    `how old (?:am|is|are|was|were|will) <who:g>(?: be)? in <unit=hours|minutes|seconds>`,
    `(?:what (?:is|are|was|were|will|would) )?<who:g>'s age(?: be)? in ${UNIT}`,
    `(?:what (?:is|are|was|were|will|would) )?(?:the )?age of <who:g>(?: be)? in ${UNIT}`,
  ], { dated: true }),
  rule(ageMilestone, [
    `${WHEN} ${AUX} <who:g> (?:be|become|turn|reach|hit) <amount:n> ${AGE_UNIT}(?: old)?`,
    `${WHEN} (?:am|is|are|was|were) <who:g> <amount:n> ${AGE_UNIT} old`,
    `(?:what is )?<amount:n> ${AGE_UNIT} old and when (?:do|does|will) <who:g> get there`,
    `<amount:n> ${AGE_UNIT} old(?: for)? <who:g>`,
    `<amount:n> ${AGE_UNIT} old`,
  ]),
  rule(ageGap, [
    `(?:(?:what (?:is|was)|how big is) )?(?:the )?${AGE_GAP} (?:between|of|for) <who:g> in ${GAP_UNIT}`,
    `how many ${GAP_UNIT} (?:are|is|were) <who:g> apart in age`,
    `how many ${GAP_UNIT} <direction=older|younger> (?:is|are|am|was|were) <a:p> than <b:p>`,
    `<yes=is|are|am|was|were> <a:p> <direction=older|younger> than <b:p>(?: and)? by how many ${GAP_UNIT}`,
  ]),
  rule(birthdayCountdown, [
    `how many <unit=hours> ${COUNTDOWN} <who:g>'s (?:next )?birthday(?: <which=after>)?`,
    `how many <unit=days> ${COUNTDOWN} <who:g>'s (?:next )?birthday <which=after>`,
  ], { dated: true }),
  rule(goldenBirthday, [
    `<timing=is|was|will|did> <who:g>(?: be)? (?:turning|turn) <age:n> on the ${ORDINAL_DAY}(?: ${YEAR})?`,
    `<timing=is|was|will|did> <who:g>(?: be)? (?:having|celebrating|have|celebrate) a golden birthday(?: ${YEAR})?`,
    `<select=when|what date> (?:is|was|will) <who:g>'s golden birthdays?(?: be)?(?: ${YEAR})?`,
    `<select=who>(?: in <who:g>)? <timing=has|had|will have|is having> (?:the |a )?(?:<when=next|last> )?golden birthday(?: ${YEAR})?`,
  ], { raw: true }),
];
