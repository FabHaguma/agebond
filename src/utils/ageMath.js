// Deterministic calendar maths for family age questions.
// Dates are local 'YYYY-MM-DD' strings, so they also compare correctly as text.

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MAX_AGE = 150;

// How many people each question takes: [minimum, maximum].
const PEOPLE = {
  ages: [1, Infinity],
  gap: [2, Infinity],
  nextBirthday: [1, Infinity],
  oldest: [1, Infinity],
  youngest: [1, Infinity],
  average: [1, Infinity],
  total: [2, Infinity],
  birthday: [1, 1],
  atEvent: [1, 1],
  atBirthday: [2, 2],
  sameAge: [2, 2],
  twice: [2, 2],
  combined: [3, Infinity],
};

class InputError extends Error {}

const fail = (message) => {
  throw new InputError(message);
};

const pad = (number) => String(number).padStart(2, '0');

export function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function isDate(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10) === value;
}

export function dayBefore(date) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}

// The date someone turns `age`. February 29 birthdays fall on March 1 in non-leap years.
export function birthdayAt(dob, age) {
  const year = Number(dob.slice(0, 4)) + age;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDay = dob.slice(5) === '02-29' && !leap ? '03-01' : dob.slice(5);
  return `${year}-${monthDay}`;
}

/** Completed years on `date`. Negative before birth, NaN for an invalid date. */
export function ageOn(dob, date = todayISO()) {
  if (!isDate(dob) || !isDate(date)) return NaN;
  const years = Number(date.slice(0, 4)) - Number(dob.slice(0, 4));
  return date < birthdayAt(dob, years) ? years - 1 : years;
}

/** First birthday on or after `date`, or null for an invalid date. */
export function nextBirthday(dob, date = todayISO()) {
  if (!isDate(dob) || !isDate(date)) return null;
  const age = Math.max(1, ageOn(dob, date));
  const candidate = birthdayAt(dob, age);
  return candidate >= date ? candidate : birthdayAt(dob, age + 1);
}

export const formatDate = (date) =>
  `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8))}, ${date.slice(0, 4)}`;

export const ageText = (age) => (age === 0 ? 'under 1' : String(age));

export const years = (count) => `${count} year${count === 1 ? '' : 's'}`;

// Measure from an anniversary, then count calendar months and leftover days.
// Work in UTC so crossing a daylight saving boundary never changes the day count.
export function duration(start, end, unit) {
  const label = (n, name) => `${n} ${name}${n === 1 ? '' : 's'}`;
  const days = (from) => (Date.parse(end) - from) / 86400000;
  const parts = [];
  if (unit === 'days' || unit === 'sleeps') return label(days(Date.parse(start)), 'day');
  if (unit === 'weeks') {
    const total = days(Date.parse(start));
    if (total >= 7) parts.push(label(Math.floor(total / 7), 'week'));
    if (total % 7) parts.push(label(total % 7, 'day'));
  } else {
    const y = unit === 'months' ? 0 : ageOn(start, end);
    if (y) parts.push(years(y));
    const [year, month, day] = birthdayAt(start, y).split('-').map(Number);
    const [lastYear, lastMonth] = end.split('-').map(Number);
    let months = (lastYear - year) * 12 + lastMonth - month;
    const afterMonths = (n) => {
      const lastDay = new Date(Date.UTC(year, month + n, 0)).getUTCDate();
      return Date.UTC(year, month + n - 1, Math.min(day, lastDay));
    };
    if (afterMonths(months) > Date.parse(end)) months--;
    const remainder = days(afterMonths(months));
    if (months) parts.push(label(months, 'month'));
    if (remainder) parts.push(label(remainder, 'day'));
  }
  return parts.length ? new Intl.ListFormat('en-GB').format(parts) : '0 days';
}

export const listNames = (people) => {
  const names = people.map((person) => person.name);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
};

export const leapNote = (person, date) =>
  person.dob.slice(5) === '02-29' && date.slice(5) === '03-01'
    ? ' (Born on February 29, so March 1 counts in non-leap years.)'
    : '';

function selectPeople({ type, ids }, family, today) {
  if (!Object.hasOwn(PEOPLE, type)) fail("I can't answer that kind of question yet.");
  const [min, max] = PEOPLE[type];
  if (!Array.isArray(ids) || ids.length < min || ids.length > max) {
    fail(`Please choose ${max === Infinity ? 'at least ' : ''}${min} ${min === 1 ? 'person' : 'people'}.`);
  }
  if (new Set(ids).size !== ids.length) fail('Please choose each person only once.');

  return ids.map((id) => {
    const person = family.find((member) => member.id === id);
    if (!person) fail("I couldn't find one of those people in your family.");
    if (!isDate(person.dob)) fail(`Please add a valid birth date for ${person.name}.`);
    if (person.dob > today) fail(`${person.name}'s birth date is in the future. Please check it.`);
    return person;
  });
}

function findEvent(eventId, family) {
  const event = family.flatMap((person) => person.events ?? []).find((item) => item.id === eventId);
  if (!eventId || !event) fail('Please choose a saved event.');
  const title = event.title || event.name || 'that event';
  if (!isDate(event.date)) fail(`The event "${title}" needs a valid date.`);
  return { title, date: event.date };
}

function requireAge(age) {
  if (!Number.isInteger(age) || age < 0 || age > MAX_AGE) {
    fail(`Please enter a whole age from 0 to ${MAX_AGE}.`);
  }
  return age;
}

function ageOfBorn(person, date, occasion = `on ${formatDate(date)}`) {
  if (date < person.dob) fail(`${person.name} was not born yet ${occasion}.`);
  return ageOn(person.dob, date);
}

function describeGap(person, other) {
  if (person.dob === other.dob) return `${person.name} and ${other.name} were born on the same day.`;
  const isOlder = person.dob < other.dob;
  const amount = isOlder ? duration(person.dob, other.dob) : duration(other.dob, person.dob);
  return `${person.name} is ${amount} ${isOlder ? 'older' : 'younger'} than ${other.name}.`;
}

// Completed ages only change on birthdays, so walking them (from when the youngest
// was born) finds every date range that matches. `isOver` marks the point after
// which the ages can never match again.
function matchingRanges(people, matches, isOver) {
  const ranges = [];
  let open = null;
  let date = people.map((person) => person.dob).sort().at(-1);

  for (;;) {
    const ages = people.map((person) => ageOn(person.dob, date));
    if (matches(ages)) {
      open ??= { from: date };
    } else if (open) {
      ranges.push({ ...open, until: dayBefore(date) });
      open = null;
    }
    if (isOver(ages)) return ranges;
    date = people.map((person, i) => birthdayAt(person.dob, ages[i] + 1)).sort()[0];
  }
}

// Answers with the current or next matching range, otherwise the latest past one.
function describeRange(people, ranges, today, wording) {
  const range = ranges.find((item) => item.until >= today) ?? ranges.at(-1);
  if (!range) return { description: wording.never };

  const isFuture = range.from > today;
  const isPast = range.until < today;
  const date = isFuture || isPast ? range.from : today;
  const ages = people.map((person) => ageText(ageOn(person.dob, date)));
  const lasts = range.until > range.from;

  let description;
  if (isFuture) {
    description = wording.future(ages, formatDate(date));
  } else if (isPast) {
    description = wording.past(ages, formatDate(date));
    if (lasts) description += ` That stayed true through ${formatDate(range.until)}.`;
  } else {
    description = wording.present(ages);
    if (range.until > today) description += ` This stays true through ${formatDate(range.until)}.`;
  }
  return { description, date };
}

function answer(intent, family, today) {
  const people = selectPeople(intent, family, today);
  const [first, second] = people;
  const { type } = intent;
  if (intent.date && !isDate(intent.date)) fail('Please enter a valid date.');
  const at = intent.date || today;
  const tense = (date, past, present, future) => {
    if (date === today) return present;
    return date < today ? past : future;
  };

  switch (type) {
    case 'ages': {
      if (people.length === 1) {
        const age = ageOfBorn(first, at);
        const amount = intent.unit ? `${duration(first.dob, at, intent.unit)} old`
          : age === 0 ? 'under 1 year old' : `${years(age)} old`;
        const text = `${first.name} ${tense(at, 'was', 'is', 'will be')} ${amount}.`;
        return { description: at === today ? text : `On ${formatDate(at)}, ${text}`, age, date: at };
      }
      const heading = at === today ? 'Ages today:' : `Ages on ${formatDate(at)}:`;
      const lines = people.map(person => {
        if (person.dob > at) return `${person.name}: not born yet`;
        const amount = intent.unit ? duration(person.dob, at, intent.unit) : ageText(ageOn(person.dob, at));
        return `${person.name}: ${amount}`;
      });
      return { description: [heading, ...lines].join('\n'), date: at };
    }

    case 'gap':
      return { description: people.slice(1).map((other) => describeGap(first, other)).join('\n') };

    case 'birthday': {
      const age = requireAge(intent.age);
      const date = birthdayAt(first.dob, age);
      if (age === 0) {
        const weekday = new Date(date).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long' });
        return { description: `${first.name} was born on ${weekday}, ${formatDate(date)}.`, date, age };
      }
      const text = tense(
        date,
        `turned ${age} on ${formatDate(date)}`,
        `turns ${age} today, ${formatDate(date)}`,
        `will turn ${age} on ${formatDate(date)}`,
      );
      return { description: `${first.name} ${text}.${leapNote(first, date)}`, date, age };
    }

    case 'nextBirthday': {
      const upcoming = people.map((person) => ({ person, date: nextBirthday(person.dob, today) }));
      const date = upcoming.map((item) => item.date).sort()[0];
      const lines = upcoming
        .filter((item) => item.date === date)
        .map(({ person }) => {
          const age = ageOn(person.dob, date);
          return date === today
            ? `${person.name} turns ${age} today.`
            : `${person.name} will turn ${age} on ${formatDate(date)}.${leapNote(person, date)}`;
        });
      const heading = lines.length > 1 ? 'Next birthdays:\n' : 'Next birthday: ';
      return { description: heading + lines.join('\n'), date };
    }

    case 'oldest':
    case 'youngest': {
      people.forEach((person) => ageOfBorn(person, at));
      const dobs = people.map((person) => person.dob).sort();
      const dob = type === 'oldest' ? dobs[0] : dobs.at(-1);
      const matches = people.filter((person) => person.dob === dob);
      const age = ageOn(dob, at);
      const onDate = at === today ? '' : ` on ${formatDate(at)}`;
      const verb = matches.length > 1 ? tense(at, 'were', 'are', 'will be') : tense(at, 'was', 'is', 'will be');
      return {
        description: `${listNames(matches)} ${verb} the ${type}, age ${ageText(age)}${onDate} (born ${formatDate(dob)}).`,
        age,
      };
    }

    case 'total':
    case 'average': {
      const total = people.reduce((sum, person) => sum + ageOfBorn(person, at), 0);
      const age = type === 'total' ? total : Math.round((total / people.length) * 10) / 10;
      const opening = at === today ? 'The' : `On ${formatDate(at)}, the`;
      return {
        description: `${opening} ${type === 'total' ? 'combined' : 'average'} age of ${listNames(people)} ${tense(at, 'was', 'is', 'will be')} ${age}.`,
        age,
      };
    }

    case 'atBirthday': {
      const target = requireAge(intent.age);
      const date = birthdayAt(second.dob, target);
      const milestone = target === 0
        ? `${second.name} was born`
        : `${second.name} ${tense(date, 'turned', 'turns', 'turns')} ${target}`;
      const age = ageOfBorn(first, date, `when ${milestone} (${formatDate(date)})`);
      const description = date === today
        ? `${first.name} is ${ageText(age)}, and ${milestone} today.`
        : `${first.name} ${tense(date, 'was', 'is', 'will be')} ${ageText(age)} when ${milestone} on ${formatDate(date)}.`;
      return { description, age, date };
    }

    case 'sameAge': {
      const event = intent.eventId ? findEvent(intent.eventId, family) : null;
      const age = event
        ? ageOfBorn(second, event.date, `at "${event.title}" (${formatDate(event.date)})`)
        : ageOn(second.dob, today);
      const date = birthdayAt(first.dob, age);
      const compared = event
        ? `${second.name} ${tense(event.date, 'was', 'is', 'will be')} at "${event.title}"`
        : `${second.name} is now`;
      if (age === 0) {
        const subject = event
          ? `${second.name} ${tense(event.date, 'was', 'is', 'will be')} under 1 at "${event.title}"`
          : `${second.name} is under 1 now`;
        return {
          description: `${subject}. ${first.name} was first that age at birth, on ${formatDate(date)}.`,
          age,
          date,
        };
      }
      const description = tense(
        date,
        `${first.name} turned ${age}, the age ${compared}, on ${formatDate(date)}.`,
        `${first.name} turns ${age} today, the age ${compared}.`,
        `${first.name} will turn ${age}, the age ${compared}, on ${formatDate(date)}.`,
      );
      return { description: description + leapNote(first, date), age, date };
    }

    case 'atEvent': {
      const { title, date } = findEvent(intent.eventId, family);
      const age = ageOfBorn(first, date, `at "${title}" (${formatDate(date)})`);
      return {
        description: `${first.name} ${tense(date, 'was', 'is', 'will be')} ${ageText(age)} at "${title}" on ${formatDate(date)}.`,
        age,
        date,
      };
    }

    case 'combined': {
      // Everyone but the last person is added up and compared with the last.
      const group = people.slice(0, -1);
      const target = people.at(-1);
      const names = `${listNames(group)}'s combined ages`;
      const list = (items) => new Intl.ListFormat('en-GB').format(items);
      const when = (ages, verb) => list(people.map((person, i) => `${person.name}${i ? '' : ` ${verb}`} ${ages[i]}`));
      const excess = (ages) => ages.slice(0, -1).reduce((sum, age) => sum + age, 0) - ages.at(-1);
      // The sum minus the last age can dip by at most 1, so 2 or more is final.
      const ranges = matchingRanges(people, (ages) => excess(ages) === 0, (ages) => excess(ages) >= 2);
      return describeRange(people, ranges, today, {
        never: `Counting completed years, ${names} never equal ${target.name}'s age.`,
        present: (ages) =>
          `Right now, ${list(group.map((person, i) => `${person.name} (${ages[i]})`))} add up to ${target.name}'s age (${ages.at(-1)}).`,
        future: (ages, date) => `${names} will equal ${target.name}'s age on ${date}, when ${when(ages, 'will be')}.`,
        past: (ages, date) => `${names} last equaled ${target.name}'s age on ${date}, when ${when(ages, 'was')}.`,
      });
    }

    case 'twice': {
      const times = intent.times ?? 2;
      const multiple = times === 2 ? 'twice' : `${times} times`;
      // Age 0 is skipped: "twice 0" is not a useful answer.
      const ranges = matchingRanges(people, ([a, b]) => b > 0 && a === times * b, ([a, b]) => a - times * b <= -2);
      const reason = first.dob > second.dob ? `${first.name} is younger than ${second.name}, so ` : '';
      return describeRange(people, ranges, today, {
        never: `${reason}${first.name} is never ${multiple} ${second.name}'s age in completed years.`,
        present: ([a, b]) => `Right now, ${first.name} (${a}) is ${multiple} ${second.name}'s age (${b}).`,
        future: ([a, b], date) =>
          `${first.name} will be ${multiple} ${second.name}'s age on ${date}, when ${first.name} will be ${a} and ${second.name} ${b}.`,
        past: ([a, b], date) =>
          `${first.name} was last ${multiple} ${second.name}'s age on ${date}, when ${first.name} was ${a} and ${second.name} ${b}.`,
      });
    }

    default:
      return fail("I can't answer that kind of question yet.");
  }
}

/**
 * Answer an intent `{ type, ids, age?, date?, eventId?, times? }` about `family`.
 * Returns `{ description, date?, age? }`, or `{ error }` when it can't be answered.
 */
export function calculateAge(intent, family, today = todayISO()) {
  try {
    if (!isDate(today)) fail("Today's date is not valid.");
    if (!intent || !Array.isArray(family)) fail('Please choose a question first.');
    const result = answer(intent, family, today);
    if (intent.countdown && result.date && result.date !== today) {
      const future = result.date > today;
      const time = future ? duration(today, result.date, intent.countdown) : duration(result.date, today, intent.countdown);
      result.description += ` That’s ${time} ${future ? 'away' : 'ago'}.`;
    }
    return result;
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    throw error;
  }
}
