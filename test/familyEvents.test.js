import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerQuestion } from '../src/utils/ageQuestions.js';
import { ask, check, familyOf, refuses, TODAY } from './household.js';

test('wedding dates, anniversaries and length of marriage', () => {
  check('Daniel', 'what year will we hit 20 years of marriage', '20th', 'June 16, 2027'); // 6
  check('Daniel', 'How long have Rosa and I been married, in years and months?', '19 years and 6 months', 'June 16, 2007'); // 7
  check('Rosa', 'how many years since our wedding', '19 years ago', 'June 16, 2007'); // 15
  check('Theo', 'when did mommy and daddy get married', 'Rosa and Daniel', 'June 16, 2007'); // 53
  check('Caleb', 'how long were my parents married before i was born', '2 years, 1 month and 24 days', 'August 9, 2009'); // 78
  check('Daniel', 'how many days have rosa and i been married', '7137 days', 'June 16, 2007'); // 98
  check('Daniel', 'what day of the week is our anniversary this year', 'Tuesday, June 16, 2026'); // 102
  check('Rosa', 'How many years have I been married to Daniel, exactly?', '19 years and 6 months'); // 112
  check('Daniel', 'When is my next anniversary?', 'Wednesday, June 16, 2027');
  check('Daniel', 'How long had we been married on June 16, 2017?', '10 years', 'June 16, 2017');
  check('Daniel', 'How long have we been married as of today?', '19 years, 6 months and 14 days');
  check('Rosa', 'How many days until our anniversary?', '168 days');
});

test('move-in dates and ages at saved events', () => {
  check('Daniel', 'how long have we lived with naomi, since she moved in', '5 years, 3 months and 26 days', 'September 4, 2021'); // 12
  check('Naomi', 'how long have i lived with rosa and daniel', 'Naomi has lived with Rosa and Daniel', '5 years, 3 months and 26 days'); // 23
  check('Naomi', "what was everyone's age the day we moved in", /Daniel was 39[^\n]*\nRosa was 36/, 'Theo was 1'); // 28
  check('Caleb', 'how old was i when we moved in with aunt naomi', 'Caleb was 12', 'September 4, 2021'); // 33
  check('Zuri', 'my cousin caleb is graduating, how old will he be then', 'Caleb will be 17', 'June 12, 2027'); // 67
  check('Caleb', 'how many days old will i be when i graduate', 'Caleb will be 6516 days old'); // 74
  check('Caleb', 'what age was my dad when he married my mom', 'Daniel was 25', 'June 16, 2007'); // 77
  check('Caleb', 'how many days has naomi lived with us', '1943 days', 'September 4, 2021'); // 80
  check('Rosa', "What were me and Naomi's ages when she moved in?", /Rosa was 36[^\n]*\nNaomi was 34/); // 110
  check('Iris', 'How old was I the day Dad married Mom?', 'Iris was not born yet', 'June 16, 2007');
  check('Naomi', 'How many days had I lived with Rosa on September 5, 2021?', '1 day');
  check('Naomi', 'How long have Rosa and I lived together?', 'Naomi', 'Rosa', '5 years, 3 months and 26 days');
});

test('time to, from and between saved events', () => {
  check('Naomi', 'how many years between zuri starting school and today', '4 years apart', 'August 29, 2022'); // 27
  check('Caleb', 'how many days till graduation lol', 'in 164 days', 'June 12, 2027'); // 30
  check('Zuri', 'how long since my first day of school', '4 years, 4 months and 1 day ago'); // 68
  check('Caleb', 'is my graduation on a friday', /^No\./, 'Saturday, June 12, 2027'); // 75
  check('Iris', 'how many birthdays have i had since my parents got married', '13 birthdays', 'June 16, 2007'); // 92
  check('Rosa', "How many days did I wait between my wedding and Caleb's birth?", '785 days', 'August 9, 2009'); // 109
  check('Naomi', 'how many days between my move in and my next birthday', '1995 days', 'February 20, 2027'); // 122
  check('Naomi', "was my daughter zuri's first day of school before or after i moved in, and by how much", '11 months and 25 days before', 'August 29, 2022'); // 123
  check('Rosa', 'how far apart are daniels birthday and our anniversary', '33 days apart', 'May 14, 2027', 'June 16, 2027'); // 163
  check('Caleb', 'How many weeks until my graduation?', '23 weeks');
  check('Caleb', 'Does Caleb’s graduation fall on a Saturday?', /^Yes\./);
  check('Naomi', 'How many days from my move in to Theo’s next bday?', '2004 days', 'March 1, 2027');
  check('Naomi', 'Was my move in before Zuri’s first day of school?', /^Yes\./, '11 months and 25 days');
  check('Naomi', 'Which came first, my move in or Zuri’s first day of school?', '11 months and 25 days before');
  check('Naomi', 'How many days between today and Zuri starting school?', '1584 days');
});

test('fraction of a life and the two durations', () => {
  check('Caleb', 'what fraction of my dads life has he been married', '43.8%', '19 years, 6 months and 14 days', '44 years, 7 months and 16 days'); // 79
  check('Daniel', 'what fraction of my life have i been a dad', '39%', '17 years, 4 months and 21 days', 'August 9, 2009'); // 101
  check('Naomi', 'what fraction of my life have i lived in this house since 2021', '13.3%', '5 years, 3 months and 26 days', '39 years, 10 months and 10 days'); // 128
  check('Naomi', 'what fraction of my life have i lived in this house', '13.3%');
  check('Naomi', 'How long have I lived in this house?', 'Naomi has lived here for 5 years, 3 months and 26 days, since September 4, 2021');
  check('Naomi', 'What percentage of my life have I lived with Daniel?', '13.3%', 'living together');
  check('Naomi', 'What percent of my life have I been a mother?', '25.1%', 'December 31, 2016');
  check('Daniel', 'What fraction of my life have Rosa and I been married?', 'Daniel has spent 43.8%');
});

test('anniversaries and gaps on the day itself', () => {
  assert.match(ask('When is our next anniversary?', 'Daniel', '2027-06-16').description, /is on Wednesday, June 16, 2027/);
  assert.match(ask('How many days between my graduation and today?', 'Caleb', '2027-06-12').description, /same day/);
  const family = familyOf('Daniel');
  family.find(({ name }) => name === 'Rosa').events[0].date = '2008-02-29';
  assert.match(answerQuestion('When is our next anniversary?', family, '2025-02-28').description, /Saturday, March 1, 2025/);
  assert.match(answerQuestion('When did we get married?', family, '2008-02-28').description, /will get married on Friday, February 29, 2008/);
});

test('asks for the missing event and refuses assumptions about similar questions', () => {
  assert.match(ask('How long have I lived with Daniel?', 'Rosa').error, /Add a "Moved in" event/);
  const family = familyOf('Naomi');
  family.find(({ name }) => name === 'Rosa').events.push({ id: 'another-move', title: 'Moved in', date: '2022-04-18' });
  assert.match(answerQuestion('How long have I lived with Rosa?', family, TODAY).error, /More than one move-in date/);
  refuses('Daniel', 'How long have we lived in this house?');
  refuses('Rosa', 'When did I marry Naomi?');
  refuses('Rosa', 'When did I marry myself?');
  refuses('Naomi', 'How long have I lived with myself?');
  refuses('Caleb', 'How long until my graduation ceremony ends?');
  refuses('Naomi', 'What fraction of my life have I been a teacher?');
  refuses('Naomi', 'What fraction of my life have I lived in this house since 2020?');
});
