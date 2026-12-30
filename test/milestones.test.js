import { test } from 'node:test';
import { check, refuses } from './household.js';

test('assigned milestone questions', () => {
  check('Daniel', 'how many years till i can retire at 65', 'May 14, 2047', '20 years');
  check('Rosa', 'is caleb old enough to vote yet', 'Not yet.', 'August 9, 2027', '18');
  check('Iris', 'how many years till i can drive', 'March 27, 2031', '16 or 17');
  check('Zuri', 'how many years till i can vote', 'December 31, 2034', '8 years');
  check('Theo', 'when do i start school, how old will i be', 'turned 6 on March 1, 2026');
  check('Iris', 'how long have i been a teenager', '9 months and 3 days', 'March 27, 2026');
  check('Rosa', 'Naomi says she turns 40 soon. When exactly is that?', 'February 20, 2027');
  check('Zuri', 'how old til 10?', 'December 31, 2026', '1 day');
});

test('related questions and refusal', () => {
  check('Daniel', 'is naomi old enough to drink alcohol', 'Yes.', 'February 20, 2005', '21');
  check('Iris', 'how many days till i can drive at 16', 'March 27, 2029', 'days');
  check('Iris', 'when will i stop being a teenager', 'March 27, 2033');
  check('Theo', 'when will i become an adult', 'March 1, 2038');
  check('Iris', 'how long will i be a teenager', 'March 27, 2033');
  refuses('Iris', 'how long have i been a teacher');
  refuses('Iris', 'can i drive a car safely');
  refuses('Iris', 'how old til my graduation');
});

test('stages, groups and milestones of someone else', () => {
  check('Iris', 'is caleb a teenager', 'Yes. Caleb is 17');
  check('Iris', 'is Zuri an adult yet', 'No. Zuri is 9');
  check('Iris', 'who in my family is a teenager', /^Caleb: 17\nIris: 13$/);
  check('Daniel', 'when will Caleb and Iris both be adults', 'August 9, 2027', 'March 27, 2031');
  check('Daniel', 'when will all my kids be over 18', 'Theo will turn 19 on March 1, 2039');
  check('Theo', 'who can vote in our family', 'Daniel, Rosa and Naomi are 18 or older');
  check('Rosa', 'how old will the kids be when I retire', 'Theo will be 29 when Rosa turns 65 on November 2, 2049');
  refuses('Iris', 'is caleb a good driver');
});
