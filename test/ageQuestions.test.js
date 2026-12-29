// Regression coverage for the offline English question parser and local calendar engine.
// Run with: node --test test/ageQuestions.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import process from 'node:process';
import { answerQuestion } from '../src/utils/ageQuestions.js';

// Far from the real clock, so an answer that relies on the system date fails.
const TODAY = '2030-06-15';

// Same shape as familyStore members. Frozen: answering must never mutate the store.
const member = (name, dob, relationship, gender, events = []) => Object.freeze({
  id: `id-${name}-${dob}`,
  name,
  dob,
  relationship,
  gender,
  events: Object.freeze(events.map(([title, date]) =>
    Object.freeze({ id: `event-${name}-${title}`, title, date }))),
});

const alex = member('Alex', '1994-03-07', 'self', 'Male', [['Graduation', '2016-05-20']]);
const marie = member('Marie', '1968-09-21', 'parent', 'Female', [['Wedding', '1992-08-15']]);
const joseph = member('Joseph', '1964-01-30', 'parent', 'Male');
const chloe = member('Chloé', '1998-11-02', 'sibling', 'Female');
const eric = member('Eric', '2001-07-04', 'sibling', 'Male');
const FAMILY = Object.freeze([alex, marie, joseph, chloe, eric]);

const num = (value) => new RegExp(`\\b${value}\\b`);
const years = (value) => new RegExp(`\\b${value}[- ]years?\\b`, 'i');

function answer(question, family = FAMILY, today = TODAY) {
  const result = answerQuestion(question, family, today);
  assert.ok(!result.error, `"${question}" returned an error: ${result.error}`);
  assert.equal(typeof result.description, 'string', `"${question}" returned no description`);
  assert.doesNotMatch(result.description, /NaN|undefined|Invalid Date/);
  return result.description;
}

// Strings must appear as written; regular expressions must match.
function check(question, expected, family, today) {
  const text = answer(question, family, today);
  for (const part of expected) {
    const found = typeof part === 'string' ? text.includes(part) : part.test(text);
    assert.ok(found, `"${question}" should include ${part}, got: ${text}`);
  }
  return text;
}

// Each person's age must appear between their name and the next family name.
function checkAges(question, ages, family) {
  const text = answer(question, family);
  const found = Object.entries(ages)
    .map(([name, age]) => ({ name, age, at: text.indexOf(name) }))
    .sort((a, b) => a.at - b.at);
  found.forEach(({ name, age, at }, index) => {
    assert.ok(at >= 0, `"${question}" should name ${name}, got: ${text}`);
    assert.match(text.slice(at, found[index + 1]?.at), num(age), `"${question}" age of ${name} in: ${text}`);
  });
}

function refuses(question, family = FAMILY) {
  const result = answerQuestion(question, family, TODAY);
  assert.ok(
    typeof result.error === 'string' && result.error.trim(),
    `"${question}" should be refused, got: ${result.description}`,
  );
  assert.ok(!result.description, `"${question}" returned both an error and a description`);
}

// [question, expected parts, names that must not appear]
const questions = [
  ['How old am I?', [num(36)]],
  ['how old am i', [num(36)]],
  ['How old is Chloé?', ['Chloé', num(31)]],
  ['How old is my sister?', ['Chloé', num(31)]],
  ['When will I turn 40?', ['March 7, 2034']],
  ['When is my next birthday?', ['March 7, 2031']],
  ['Who has the next birthday?', ['Eric', 'July 4, 2030']],
  ['Who is the youngest?', ['Eric'], ['Joseph', 'Marie']],
  ['Who’s the oldest person in my family?', ['Joseph'], ['Eric', 'Chloé']],
  ['What’s the age gap between me and my mom?', ['Marie', years(25)]],
  ["What's the age difference between me and my siblings?", ['Chloé', 'Eric', years(4), years(7)]],
  ['How many years apart are my parents?', ['Marie', 'Joseph', years(4)]],
  ['How old was Mom when I was born?', ['Marie', num(25)]],
  ['How old was I when my sister was born?', [num(4)]],
  ['How old was Dad when Mom had my sister?', ['Joseph', num(34)]],
  ['How old was my mom at my graduation?', ['Marie', num(47)]],
  ['How old was Dad at the Wedding?', ['Joseph', num(28)]],
  ['When will my brother be the age Mom was at my graduation?', ['July 4, 2048']],
  ['When will I be the age my mom is now?', ['March 7, 2055']],
  ['When will my sister be the age I am now?', ['November 2, 2034']],
  ['When will my brother be the age my dad is now?', ['July 4, 2067']],
  ['When was my mom the age I am now?', ['September 21, 2004']],
  ['How old will my mom be when I turn 40?', [num(65)]],
  ['What will my mom’s age be when I turn 50?', [num(75)]],
  ['How old will my mom be in 5 years?', [num(66)]],
  ['How old was I 5 years ago?', [num(31)]],
  ['What is the combined age of my parents?', [num(127)]],
  ['What will be the average age of my family in 5 years?', [/\b49(\.4)?\b/]],
];

for (const [question, expected, absent = []] of questions) {
  test(question, () => {
    const text = check(question, expected);
    for (const name of absent) assert.ok(!text.includes(name), `should not mention ${name}: ${text}`);
  });
}

test('lists each person’s age now, in the future and at next Christmas', () => {
  checkAges('What are all the current ages in my family?',
    { Alex: 36, Marie: 61, Joseph: 66, Chloé: 31, Eric: 28 });
  checkAges('How old will everyone be in 10 years?',
    { Alex: 46, Marie: 71, Joseph: 76, Chloé: 41, Eric: 38 });
  checkAges('How old will everyone be next Christmas?',
    { Alex: 36, Marie: 62, Joseph: 66, Chloé: 32, Eric: 29 });
  checkAges('How old are my siblings?', { Chloé: 31, Eric: 28 });
});

test('extended family: grandparent and nephew questions', () => {
  const grandma = member('Rose', '1945-02-10', 'grandparent', 'Female');
  const nephew = member('Noah', '2020-04-12', 'nephew', 'Male');
  check('How old was my grandmother when my mom was born?', [num(23)], [...FAMILY, grandma]);
  check('When will I be twice my nephew’s age?', [num(2046)], [...FAMILY, nephew]);
});

test('combined ages of two people catching up with a third', () => {
  const young = [
    member('Alex', '2010-01-01', 'self', 'Male'),
    member('Chloé', '2012-01-01', 'sibling', 'Female'),
    member('Marie', '1970-01-01', 'parent', 'Female'),
    member('Joseph', '1968-01-01', 'parent', 'Male'),
  ];
  check('When will my and my sister’s combined age equal mom’s age?', ['January 1, 2052'], young);
  check('When will my sister and I have the same combined age as my dad?', ['January 1, 2054'], young);
});

test('same birthday, ages under a year apart, and ties', () => {
  const partner = (dob) => [...FAMILY, member('Sam', dob, 'partner', 'Female')];
  const gap = 'What’s the age gap between me and my partner?';
  check(gap, [/same (age|day|date|birthday)|\b0 (years?|days?)\b|no (age )?(gap|difference)/i], partner('1994-03-07'));
  check(gap, [/month|\bdays\b|same age|(less than|under) (a|one|1) year|\b0 years?\b/i], partner('1994-08-01'));

  const twins = [...FAMILY, member('Ezra', '2001-07-04', 'sibling', 'Male')];
  check('Who is the youngest?', ['Eric', 'Ezra'], twins);
  check('Who has the next birthday?', ['Eric', 'Ezra', 'July 4, 2030'], twins);
});

test('birthday boundaries and leap-day birthdays', () => {
  check('How old am I?', [num(35)], FAMILY, '2030-03-06');
  check('How old am I?', [num(36)], FAMILY, '2030-03-07');

  const family = [...FAMILY, member('Leo', '2000-02-29', 'cousin', 'Male')];
  check('When will Leo turn 32?', ['February 29, 2032'], family);
  check('When will Leo turn 31?', [/February 28, 2031|March 1, 2031/], family);
});

test('calendar dates do not drift with the device time zone', (t) => {
  const original = process.env.TZ;
  t.after(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });
  for (const zone of ['America/Los_Angeles', 'Pacific/Kiritimati']) {
    process.env.TZ = zone;
    check('When is my next birthday?', ['March 7, 2031']);
    check('How old am I?', [num(35)], FAMILY, '2030-03-06');
    check('How old am I?', [num(36)], FAMILY, '2030-03-07');
  }
});

test('refuses to guess when a reference is ambiguous', () => {
  const brothers = [...FAMILY, member('Marc', '2003-01-15', 'sibling', 'Male')];
  refuses('How old is my brother?', brothers);
  refuses('What’s the age gap between me and my brother?', brothers);
  refuses('When will my brother turn 40?', brothers);

  const sisters = [...FAMILY, member('Nina', '2005-05-05', 'sibling', 'Female')];
  refuses('How old was Dad when Mom had my sister?', sisters);

  refuses('How old is Sam?', [
    ...FAMILY,
    member('Sam', '1990-01-01', 'cousin', 'Male'),
    member('Sam', '2012-01-01', 'nephew', 'Male'),
  ]);

  const sisterGraduated = member('Chloé', '1998-11-02', 'sibling', 'Female', [['Graduation', '2020-06-01']]);
  refuses('How old was Dad at Graduation?', [alex, marie, joseph, sisterGraduated, eric]);
});

test('reports missing people, events and birth dates', () => {
  refuses('How old is my grandma?');
  refuses('When will my wife turn 40?');
  refuses('How old is Zelda?');
  refuses('How old was I at my retirement?');
  refuses('How old am I?', []);
  refuses('How old am I?', [marie, joseph]);
  refuses('How old is my dad?', [alex, member('Joseph', '', 'parent', 'Male')]);
});

test('refuses unsupported questions instead of answering a different one', () => {
  refuses('');
  refuses('What’s the weather tomorrow?');
  refuses('Tell me a joke about my mom.');
  refuses('How tall will my brother be when he turns 40?');
  refuses('How much money will I have when I turn 40?');
});

test('keeps invalid numbers and ambiguous dates out of calculations', () => {
  refuses('How old will Mom be in 1.5 years?');
  refuses('When will I turn -5?');
  refuses('How old was I on 05/06/2018?');
  refuses('How old will everyone be on February 29, 2031?');
  refuses('How old is @0?');
});

test('ages in smaller units, countdowns and birth weekdays', () => {
  check('How many days until my next birthday?', ['2 days'], FAMILY, '2030-03-05');
  check('How long until I turn 40?', ['4 years and 1 month'], FAMILY, '2030-02-07');
  check('How old am I in days?', ['365 days'], FAMILY, '1995-03-07');
  check('What day of the week was I born?', ['Monday', 'March 7, 1994']);
});

test('accepts number words, multiple names and dated family totals', () => {
  check('Could you tell me when I will turn forty-five?', ['March 7, 2039']);
  check('How old are Marie and Joseph?', ['Marie', num(61), 'Joseph', num(66)]);
  check('What will the total age of my parents be in five years?', [num(137)]);
  check('How old was everyone in 1996?', ['December 31, 1996', 'not born yet']);
});
