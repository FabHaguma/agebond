import assert from 'node:assert/strict';
import test from 'node:test';
import { answerQuestion } from '../src/utils/ageQuestions.js';
import { ask, check, familyOf, refuses, TODAY } from './household.js';

test('shared birth months and birthday dates', () => {
  // 16, 31, 44
  check('Rosa', 'Who was born in the same month as someone else in the family?', 'Naomi: February', 'Theo: February');
  check('Caleb', 'Who in the family shares my birthday month?', "Nobody else", "Caleb's birth month (August)");
  check('Zuri', 'Is it true Theo and me have the same birthday month?', /^No\./, 'Theo: February', 'Zuri: December');
  check('Naomi', 'Who shares my birth month?', /^Theo: February/);
  check('Naomi', 'Were Theo and I born in the same month?', /^Yes\./);
});

test('who was born in a month or a year', () => {
  check('Rosa', 'who has a birthday in march', /^Iris was born on March 27, 2013\.$/);
  check('Rosa', 'Whose birthday is in February?', 'Naomi was born on February 20, 1987', 'Theo was born on February 29, 2020');
  check('Rosa', 'Who was born in 2009?', /^Caleb was born on August 9, 2009\.$/);
  check('Rosa', 'Who was born in June?', 'Nobody in the family');
});

test('the birthday itself, its weekday, and weekend questions', () => {
  // 42, 62, 89, 104, 116, 118, 126, 131
  check('Zuri', 'My birthday is tomorrow right? How old will I be?', /^Yes\./, 'December 31, 2026', 'Zuri will turn 10');
  check('Theo', 'Is my birthday on a weekend this year?', /^Yes\./, 'Sunday, March 1, 2026');
  check('Iris', 'Is my 2027 birthday on a weekend?', /^Yes\./, 'Saturday, March 27, 2027');
  check('Daniel', "What day of the week was Rosa's birthday this year?", 'Monday, November 2, 2026');
  check('Rosa', 'What weekday was Iris born on?', 'Wednesday, March 27, 2013');
  check('Rosa', "Will Theo's 8th birthday be on a leap day?", /^Yes\./, 'Tuesday, February 29, 2028');
  check('Naomi', 'What weekday will my 40th birthday be?', 'Saturday, February 20, 2027');
  check('Naomi', 'Which of my nephews was born on a weekend?', 'Caleb was born on Sunday', 'Theo was born on Saturday');
  check('Theo', 'Will my seventh birthday be on February 29th?', /^No\./, 'Monday, March 1, 2027');
  check('Theo', 'What weekday is my birthday next year?', 'Monday, March 1, 2027');
  check('Caleb', 'Was my sister born on a weekend?', /^No\./, 'Iris was born on Wednesday');
});

test('leap-day birthdays and anniversaries lived through', () => {
  // 56, 57, 58, 63, 69, 72, 73, 115
  check('Theo', 'Did I really have a birthday on leap day or do I have to wait 4 years?', /^Yes\./, 'February 29, 2024', 'February 29, 2028');
  check('Theo', 'How many birthdays did I have that were on Feb 29th?', '1 birthday on February 29');
  check('Theo', 'When was the last time my birthday was a real leap day?', 'February 29, 2024');
  check('Theo', 'How many leap days have happened since I was born?', '1 leap day');
  check('Zuri', 'How many New Years have I been alive for?', "10 New Year's Days");
  check('Zuri', 'How many birthdays have I had on the 31st of December?', '9 birthdays on December 31');
  check('Zuri', 'Is the day after my birthday New Years Day, so do I get two celebrations?', /^Yes\./, 'December 31, 2026', 'January 1, 2027');
  check('Rosa', 'How many birthdays has Theo celebrated so far, leap or not?', 'Theo has had 6 birthdays');
  check('Theo', 'When is my next leap day birthday?', 'February 29, 2028');
  check('Theo', 'How many birthdays have I had on March 1st?', '5 birthdays on March 1');
  check('Zuri', 'How many birthdays will I have had by 2030?', '14 birthdays');
  assert.match(ask('How many birthdays have I had?', 'Theo', '2020-02-29').description, /0 birthdays/);
  assert.match(ask('When is my next leap day birthday?', 'Theo', '2096-03-01').description, /February 29, 2104/);
});

test('age in smaller units, milestones, gaps, and birthday countdowns', () => {
  // 59, 60, 64, 65, 84, 113, 121
  check('Theo', 'Is Caleb older than me by how many days?', /^Yes\./, '3856 days older than Theo');
  check('Theo', "What's 10000 days old and when do I get there?", '10,000 days old', 'July 17, 2047');
  check('Zuri', 'I turn 10 tomorrow!! How many days have I been alive?', '3651 days old');
  check('Zuri', 'How many days till my next birthday after tomorrow?', 'December 31, 2027', '365 days from December 31, 2026');
  check('Caleb', 'How many seconds have I been alive, rounded is fine?', '548,812,800 seconds', /approximate/i, 'start of the birth day');
  check('Rosa', "What's my age in hours, and how many hours until my next birthday?", '369,552 hours old', 'November 2, 2027', '7,368 hours');
  check('Rosa', 'What is the age gap between me and Caleb, in months?', '297 months and 7 days older');
  check('Theo', 'Is Zuri younger than me by how many weeks?', /^No\./, '165 weeks older');
  check('Zuri', 'When was I two months old?', 'February 28, 2017');
  check('Zuri', 'When was I two weeks old?', 'January 14, 2017');
  check('Theo', 'How old am I in hours on January 1, 2020?', 'Theo was not born yet');
  assert.match(ask('How old am I in minutes?', 'Zuri', '2017-01-01').description, /1,440 minutes/);
  assert.match(ask('How many hours until my birthday?', 'Zuri', '2026-12-31').description, /0 hours/);
});

test('calendar order, gaps across New Year, and matching weekdays', () => {
  // 83, 158, 164, 165, 175
  check('Caleb', "How many days between my bday and Iris's bday?", '135 days apart', 'March 27, 2026', 'August 9, 2026');
  const orderedNames = /^Zuri:.*\nNaomi:.*\nTheo:.*\nIris:.*\nDaniel:.*\nCaleb:.*\nRosa:/;
  check('Iris', 'Birthdays in calendar order for all of us please', orderedNames);
  check('Theo', 'Bdays?', orderedNames);
  check('Caleb', 'Next time my bday is the same weekday as Zuris, when is that?', /never fall on the same weekday/);
  check('Zuri', 'Any of our birthdays within a week of each other?', /^No\./, '7 days');
  check('Zuri', "How many days are there between my birthday and Naomi's birthday?", '51 days apart', 'December 31, 2026', 'February 20, 2027');
  check('Caleb', "When will my birthday be on the same weekday as Theo's?", 'In 2027.', 'Monday, August 9, 2027', 'Monday, March 1, 2027');
  check('Naomi', "Will my birthday be on the same weekday as Theo's next year?", /^No\./, 'Saturday, February 20, 2027', 'Monday, March 1, 2027');
});

test('same-day birthdays and close dates across December and January', () => {
  const family = familyOf('Zuri').map((member) => {
    if (member.name === 'Caleb') return { ...member, dob: '2009-01-03' };
    if (member.name === 'Iris') return { ...member, dob: '2013-01-03' };
    return member;
  });
  const custom = (question) => answerQuestion(question, family, TODAY).description;
  assert.match(custom('Any of our birthdays within 3 days of each other?'), /^Yes\.[\s\S]*0 days apart[\s\S]*3 days apart/);
  assert.match(custom("Are Caleb's birthday and Iris's birthday within a week of each other?"), /^Yes\..*0 days apart/);
  assert.match(custom("Who shares Caleb's birthday?"), /^Iris: January 3/);
  assert.match(custom('Do Caleb and Iris have the same birthday?'), /^Yes\./);
});

test('half birthdays and golden birthdays', () => {
  // 90, 91, 114
  check('Iris', 'Is anyone in my family turning 13 on the 13th?', /^No\./);
  check('Iris', 'When is my half birthday?', 'September 27, 2027');
  check('Rosa', 'When was my half birthday this year?', 'May 2, 2026');
  check('Zuri', 'When is my next half birthday?', 'June 30, 2027');
  check('Theo', 'When is my half birthday next year?', 'September 1, 2027');
  check('Daniel', 'When was my golden birthday?', 'Daniel turned 14 on May 14, 1996');
  check('Daniel', 'Who has the next golden birthday?', 'Iris will turn 27 on March 27, 2040');
  check('Daniel', 'Who had a golden birthday in 1996?', 'Daniel turned 14 on May 14, 1996');
});

test('refuses questions with different dates, units, or missing people', () => {
  refuses('Zuri', "What weekday is my half birthday on my cousin's birthday?");
  refuses('Caleb', 'How many days are there between my birthday and the end of the school year?');
  refuses('Rosa', 'Is anyone turning 13 on the 14th?');
  refuses('Theo', 'How many hours until my next birthday after?');
  refuses('Theo', 'Which of my nephews was born on a weekend?');
  refuses('Rosa', "Is Ethan's 2027 birthday on a weekend?");
  refuses('Rosa', 'Is my 1000th birthday on a weekend?');
});
