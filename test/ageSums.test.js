import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerQuestion } from '../src/utils/ageQuestions.js';
import { check, familyOf, refuses } from './household.js';

const cases = [
  // Sums
  ['Caleb', "What is the sum of my age and my sister's when our mom will be 80", 'November 2, 2064', /will be 106/],
  ['Caleb', 'What is the total age of me and my sister when our mom will be 80', /will be 106/],
  ['Caleb', 'What will be our total age in 2050', 'December 31, 2050', /will be 339/],
  ['Caleb', 'What will be our (my whole family) total age in 2050', /will be 339/],
  ['Zuri', 'how old are we all added up together', /is 170/],
  ['Zuri', 'my aunt rosa and my uncle daniel how old are they together', 'Rosa and Daniel is 86'],
  ['Iris', 'add up the ages of my brothers and sisters', 'Caleb and Theo is 23'],
  ['Daniel', "what is me and rosa's ages added together", 'is 86'],
  ['Daniel', 'do our three kids ages add up to my age', 'No.', '36', '44', 'March 27, 2030'],
  ['Rosa', 'when will all of our ages added together hit 200', '200 on February 20, 2031'],
  ['Iris', 'when will me and theos ages add up to 20', '20 on March 1, 2027'],
  ['Rosa', 'When did our ages add up to 100?', 'added up to 100'],
  // Multiples and fractions
  ['Caleb', 'is my aunt naomi more than twice my age', 'Yes.', '39', '34'],
  ['Theo', 'is caleb 3 times as old as me', 'No.', '17', '18'],
  ['Zuri', "when was i half of caleb's age", 'August 9, 2025', 'Caleb was 16 and Zuri 8'],
  ['Iris', 'when was i a third of moms age', 'March 27, 2027', 'Rosa will be 42 and Iris 14'],
  ['Daniel', 'how many years till im exactly 3 times theos age', 'May 14, 2039', 'Daniel will be 57 and Theo 19'],
  ['Naomi', 'will me and zuri ever be the same age', 'No.', '29 years, 10 months and 11 days'],
  // Three people
  ['Daniel', 'how old will theo be when caleb is as old as i am now', 'Theo will be 33', 'August 9, 2053'],
  ['Rosa', 'when iris is as old as caleb is now, how old is theo', 'Theo will be 10', 'March 27, 2030'],
  ['Naomi', 'how old will zuri be when caleb is as old as my sister is now', 'Zuri will be 34', 'August 9, 2051'],
  // What if
  ['Zuri', 'if i was born one day earlier what age would i be today', '10 years old', 'December 30, 2016'],
  ['Caleb', 'if i was born when iris was born how old would i be', '13 years old', 'March 27, 2013'],
  ['Daniel', 'if i had been born when caleb was, how old would i be today', '17 years old'],
  ['Naomi', "if i was born on theo's leap day, how old would i be now", '6 years old', 'February 29, 2020'],
  ['Daniel', 'if i was born in 1990 how old would i be', 'turn 36 in 2026'],
  ['Daniel', 'if caleb has a kid at 20, how old would i be when i became a grandpa', '47 or 48'],
  ['Iris', "the baby on the way, due march 2027, how old at caleb's graduation", 'March 31, 2027', '2 months and 12 days'],
  // Dates named in other ways
  ['Naomi', 'hey how old am i turning next year', 'will turn 40 on February 20, 2027'],
  ['Naomi', 'how old was zuri the easter before theo was born', 'April 21, 2019', '2 years old'],
  ['Caleb', 'how old was i three christmases ago', 'December 25, 2024', '15 years old'],
  ['Iris', 'how old was i last summer when we went to the lake', 'August 31, 2026', '13 years old'],
  ['Caleb', 'how old was i when the pandemic started in march 2020', 'March 31, 2020', '10 years old'],
  ['Daniel', 'how old was i when the berlin wall fell in 1989', 'December 31, 1989', '7 years old'],
  ['Naomi', 'how old was i when the first iphone came out in june 2007', 'June 30, 2007', '20 years old'],
  ['Rosa', 'how old will I be at the end of 2030', 'December 31, 2030', '46 years old'],
  ['Rosa', 'How old will Iris be on Easter 2030?', 'April 21, 2030', '17 years old'],
];
for (const [asker, question, ...expected] of cases) test(question, () => check(asker, question, ...expected));

test('people born less than a year apart share an age for part of the year', () => {
  const family = familyOf('Daniel').map((member) => (member.name === 'Rosa' ? { ...member, dob: '1982-11-02' } : member));
  const { description } = answerQuestion('Will Rosa and I ever be the same age?', family, '2026-12-30');
  assert.match(description, /^Yes, for part of every year/);
  assert.match(description, /both are 44 from November 2, 2026 to May 13, 2027/);
});

test('a sum that skips a number says so', () => {
  const family = familyOf('Iris').map((member) => (member.name === 'Theo' ? { ...member, dob: '2013-03-27' } : member));
  const { description } = answerQuestion('when will me and theo add up to 29', family, '2026-12-30');
  assert.equal(description, undefined);
  const jump = answerQuestion("when will me and theo's ages add up to 29", family, '2026-12-30').description;
  assert.match(jump, /add up to 30 on March 27, 2028\. They skip 29/);
});

test('similar questions without a safe answer are refused', () => {
  refuses('Rosa', 'how old was i when the dog arrived');
  refuses('Rosa', 'when will our heights add up to 200');
  refuses('Rosa', 'if caleb was born when iris was how old would theo be');
  refuses('Rosa', 'when will i be 1 times as old as Iris');
  refuses('Rosa', 'how old will I be when I am taller than Caleb');
});
