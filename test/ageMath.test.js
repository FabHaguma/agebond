import test from 'node:test';
import assert from 'node:assert/strict';
import { ageOn, calculateAge, nextBirthday, todayISO } from '../src/utils/ageMath.js';

const TODAY = '2026-12-29';

const person = (id, name, dob, events = []) => ({ id, name, dob, events });

const family = [
  person('mum', 'Mary', '1980-06-15', [{ id: 'wed', title: 'Wedding', date: '2008-08-09' }]),
  person('son', 'Sam', '2012-03-07', [{ id: 'grad', title: 'Graduation', date: '2030-07-01' }]),
  person('leap', 'Lea', '2016-02-29'),
  person('gran', 'Grace', '1950-01-10'),
];

const ask = (type, ids, extra = {}, members = family, today = TODAY) =>
  calculateAge({ type, ids, ...extra }, members, today);

const says = (result, expected) => assert.equal(result.description, expected, result.error);

test('ageOn counts completed years, with leap birthdays on March 1', () => {
  assert.equal(ageOn('2012-03-07', '2026-03-06'), 13);
  assert.equal(ageOn('2012-03-07', '2026-03-07'), 14);
  assert.equal(ageOn('2016-02-29', '2027-02-28'), 10);
  assert.equal(ageOn('2016-02-29', '2027-03-01'), 11);
  assert.equal(ageOn('2016-02-29', '2028-02-29'), 12);
  assert.equal(ageOn('2012-03-07', '2012-03-06'), -1);
  assert.ok(Number.isNaN(ageOn('2012-02-30', TODAY)));
});

test('nextBirthday includes today and never returns the birth date', () => {
  assert.equal(nextBirthday('2012-03-07', '2026-03-07'), '2026-03-07');
  assert.equal(nextBirthday('2012-03-07', '2026-03-08'), '2027-03-07');
  assert.equal(nextBirthday('2016-02-29', TODAY), '2027-03-01');
  assert.equal(nextBirthday('2026-12-29', TODAY), '2027-12-29');
  assert.equal(nextBirthday('nope', TODAY), null);
  assert.match(todayISO(), /^\d{4}-\d{2}-\d{2}$/);
});

test('ages today and on another date use the right tense', () => {
  says(ask('ages', ['son']), 'Sam is 14 years old.');
  says(ask('ages', ['son'], { date: '2013-03-07' }), 'On March 7, 2013, Sam was 1 year old.');
  says(ask('ages', ['mum', 'son'], { date: '2031-03-07' }), 'Ages on March 7, 2031:\nMary: 50\nSam: 19');
  says(ask('ages', ['mum', 'son']), 'Ages today:\nMary: 46\nSam: 14');
});

test('gap, oldest, youngest and average', () => {
  says(ask('gap', ['mum', 'son', 'gran']), 'Mary is 31 years, 8 months and 21 days older than Sam.\nMary is 30 years, 5 months and 5 days younger than Grace.');
  says(ask('oldest', ['mum', 'gran', 'son']), 'Grace is the oldest, age 76 (born January 10, 1950).');
  says(ask('youngest', ['mum', 'leap', 'son']), 'Lea is the youngest, age 10 (born February 29, 2016).');
  says(ask('average', ['mum', 'son', 'leap']), 'The average age of Mary, Sam and Lea is 23.3.');
});

test('birthdays in the past, present and future', () => {
  says(ask('birthday', ['son'], { age: 10 }), 'Sam turned 10 on March 7, 2022.');
  says(ask('birthday', ['son'], { age: 18 }), 'Sam will turn 18 on March 7, 2030.');
  says(ask('birthday', ['son'], { age: 0 }), 'Sam was born on Wednesday, March 7, 2012.');
  assert.match(ask('birthday', ['leap'], { age: 11 }).description, /^Lea will turn 11 on March 1, 2027\. \(Born/);
  says(ask('nextBirthday', ['mum', 'son', 'gran']), 'Next birthday: Grace will turn 77 on January 10, 2027.');
  says(ask('nextBirthday', ['son'], {}, family, '2027-03-07'), 'Next birthday: Sam turns 15 today.');
});

test('atBirthday, atEvent and sameAge', () => {
  says(ask('atBirthday', ['mum', 'son'], { age: 0 }), 'Mary was 31 when Sam was born on March 7, 2012.');
  says(ask('atBirthday', ['mum', 'son'], { age: 18 }), 'Mary will be 49 when Sam turns 18 on March 7, 2030.');
  says(ask('atEvent', ['mum'], { eventId: 'wed' }), 'Mary was 28 at "Wedding" on August 9, 2008.');
  says(ask('atEvent', ['son'], { eventId: 'grad' }), 'Sam will be 18 at "Graduation" on July 1, 2030.');
  says(ask('sameAge', ['son', 'mum']), 'Sam will turn 46, the age Mary is now, on March 7, 2058.');
  says(ask('sameAge', ['mum', 'son']), 'Mary turned 14, the age Sam is now, on June 15, 1994.');
  says(
    ask('sameAge', ['son', 'mum'], { eventId: 'wed' }),
    'Sam will turn 28, the age Mary was at "Wedding", on March 7, 2040.',
  );
});

// Independent day-by-day search for the first matching date from `start`.
function firstMatch(dobs, matches, start) {
  const day = new Date(`${start}T00:00:00Z`);
  for (let i = 0; i < 366 * 130; i += 1) {
    const date = day.toISOString().slice(0, 10);
    const ages = dobs.map((dob) => ageOn(dob, date));
    if (ages.every((age) => age >= 0) && matches(ages)) return date;
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return null;
}

test('combined and twice agree with a day-by-day search', () => {
  const groups = [
    ['2012-03-07', '2016-02-29', '1980-06-15'],
    ['2001-12-31', '2003-01-01', '1975-07-20'],
    ['2020-02-29', '2024-02-29', '2000-03-01'],
  ];

  for (const dobs of groups) {
    const members = dobs.map((dob, i) => person(`p${i}`, `P${i}`, dob));

    const combined = ask('combined', ['p0', 'p1', 'p2'], {}, members);
    const sum = firstMatch(dobs, ([a, b, c]) => a + b === c, TODAY);
    if (sum) assert.equal(combined.date, sum, combined.description);
    else assert.ok(combined.date === undefined || combined.date < TODAY, combined.description);

    const twice = ask('twice', ['p2', 'p0'], {}, members);
    const double = firstMatch([dobs[2], dobs[0]], ([a, b]) => b > 0 && a === 2 * b, TODAY);
    if (double) assert.equal(twice.date, double, twice.description);
    else assert.ok(twice.date < TODAY, twice.description);
  }
});

test('combined and twice wording', () => {
  says(
    ask('combined', ['son', 'leap', 'mum']),
    "Sam and Lea's combined ages will equal Mary's age on March 7, 2047, when Sam will be 35, Lea 31 and Mary 66.",
  );
  assert.match(ask('combined', ['mum', 'gran', 'son']).description, /never equal Sam's age/);
  says(ask('twice', ['mum', 'son']), "Mary will be twice Sam's age on March 7, 2043, when Mary will be 62 and Sam 31.");
  assert.match(ask('twice', ['son', 'mum']).description, /^Sam is younger than Mary, so Sam is never twice/);
  assert.match(ask('twice', ['mum', 'son'], {}, family, '2080-01-01').description, /^Mary was last twice Sam's age on /);
  says(
    ask('twice', ['mum', 'son'], {}, family, '2043-03-08'),
    "Right now, Mary (62) is twice Sam's age (31). This stays true through June 14, 2043.",
  );
});

test('an age of 0 is worded as under 1', () => {
  const members = [...family, person('baby', 'Nia', '2026-05-01')];
  says(ask('ages', ['baby'], {}, members), 'Nia is under 1 year old.');
  says(ask('sameAge', ['mum', 'baby'], {}, members), 'Nia is under 1 now. Mary was first that age at birth, on June 15, 1980.');
});

test('bad input returns an error instead of an answer', () => {
  const errorFor = (...args) => {
    const result = ask(...args);
    assert.equal(result.description, undefined);
    return result.error;
  };

  assert.match(errorFor('wat', ['son']), /can't answer/);
  assert.match(errorFor('toString', ['son']), /can't answer/);
  assert.match(errorFor('ages', []), /at least 1 person/);
  assert.match(errorFor('combined', ['son', 'mum']), /3 people/);
  assert.match(errorFor('gap', ['son', 'son']), /only once/);
  assert.match(errorFor('ages', ['ghost']), /couldn't find/);
  assert.match(errorFor('birthday', ['son'], { age: 2.5 }), /whole age/);
  assert.match(errorFor('birthday', ['son']), /whole age/);
  assert.match(errorFor('ages', ['son'], { date: '2027-02-29' }), /valid date/);
  assert.match(errorFor('ages', ['son'], { date: '2000-01-01' }), /Sam was not born yet/);
  assert.match(errorFor('atBirthday', ['son', 'mum'], { age: 1 }), /Sam was not born yet when Mary turned 1/);
  assert.match(errorFor('atEvent', ['son'], { eventId: 'wed' }), /not born yet at "Wedding"/);
  assert.match(errorFor('atEvent', ['son'], { eventId: 'nope' }), /saved event/);
  assert.match(errorFor('ages', ['x'], {}, [person('x', 'Xia', '')]), /valid birth date/);
  assert.match(errorFor('ages', ['x'], {}, [person('x', 'Xia', '2027-01-01')]), /in the future/);
  assert.ok(calculateAge(null, family, TODAY).error);
  assert.ok(calculateAge({ type: 'ages', ids: ['son'] }, family, 'soon').error);
});
