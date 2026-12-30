import { test } from 'node:test';
import { check, refuses } from './household.js';

const cases = [
  ['Daniel', 'is naomi older than me or younger', 'younger'],
  ['Daniel', 'how many of us are under 18', '4 of 7'],
  ['Rosa', 'Is Theo the youngest kid?', 'Yes'],
  ['Rosa', 'who is the second youngest of all of us', 'Zuri'],
  ['Rosa', "what's the ratio of kids to grown ups in our house", '4 to 3'],
  ['Naomi', 'am i the youngest grown-up in the house', 'Yes'],
  ['Naomi', 'how many people in the house are under 10', '2 of 7', 'Zuri (9) and Theo (6)'],
  ['Caleb', 'is theo the youngest?', 'Yes'],
  ['Caleb', "who's the middle kid out of me iris and theo", 'Iris'],
  ['Iris', 'how many teenagers are in our house', '2: Caleb and Iris'],
  ['Iris', 'is caleb the oldest of all the kids', 'Yes'],
  ['Zuri', 'how many kids are there in our family', '4: '],
  ['Theo', 'who is older than me', 'Daniel'],
  ['Theo', 'how old is zuri, is she like 9', 'Yes'],
  ['Theo', 'is daddy the oldest one in the house', 'Yes'],
  ['Theo', 'how many people in the house are older than 20', '3 of 7'],
  ['Iris', 'are my parents closer in age than me and caleb are', 'Yes'],
  ['Daniel', 'whats the age difference between me and rosa and who was born first', 'Daniel was born first'],
  ['Rosa', 'Who in the family was closest to my age when Caleb was born?', 'Naomi'],
  ['Rosa', 'What are the oldest and youngest in our family, and the gap between them?', 'Theo'],
  ['Naomi', 'who in the house is closest in age to me', 'Rosa'],
  ['Rosa', 'is anyone in the family exactly 24, since im 42', 'No'],
  ['Rosa', 'list everybody in the house from oldest to youngest', 'Theo: 6'],
  ['Daniel', 'make a table of everyones age and next birthday', 'December 31, 2026'],
  ['Caleb', 'biggest age gap in the family?', 'Daniel and Theo'],
  ['Naomi', 'which two of us are closest in age', 'Rosa and Naomi'],
  ['Theo', 'who was already born in 2015 lol', 'Iris'],
  ['Daniel', 'everyone except theo, oldest first', 'Daniel: 44'],
  ['Iris', 'me vs zuri', 'Iris is'],
];
const more = [
  ['Rosa', 'how many of us are between 10 and 20', '2 of 7', 'Caleb (17) and Iris (13)'],
  ['Rosa', 'How many of us are over 100?', 'None of the 7'],
  ['Iris', 'how many cousins do i have', '1: Zuri'],
  ['Theo', 'how many of us will be over 18 in 2030', 'On December 31, 2030', '4 of 7'],
  ['Caleb', 'who in the family is under 10', 'Zuri (9) and Theo (6) are under 10'],
  ['Caleb', 'who is the third oldest in the family', 'Naomi is the third oldest'],
  ['Naomi', 'is Zuri the oldest cousin?', 'No.', 'Caleb is the oldest'],
  ['Daniel', 'Who is younger than Iris?', 'Zuri (9) and Theo (6) are younger than Iris (13)'],
  ['Rosa', 'is anyone in the family 13', 'Yes. Iris (13) is 13'],
  ['Daniel', 'smallest age gap between my kids', 'Caleb and Iris are closest in age', '3 years, 7 months and 18 days'],
  ['Theo', 'will I ever be older than Zuri', 'Never. Theo is 3 years and 2 months younger than Zuri'],
  ['Caleb', 'when will Iris be older than me', 'Never. Iris is'],
  ['Naomi', 'Zuri and Theo, who is older', 'Zuri is 3 years and 2 months older than Theo'],
  ['Rosa', 'Which of my kids is closest in age to Zuri?', 'Theo is closest in age to Zuri'],
  ['Zuri', 'who was born last', 'Theo was born last, on February 29, 2020'],
  ['Caleb', 'who is closest in age to Zuri', 'Theo is closest in age to Zuri', '3 years and 2 months younger'],
];
for (const [asker, question, ...expected] of [...cases, ...more]) test(question, () => check(asker, question, ...expected));
test('unrelated questions are refused', () => {
  refuses('Daniel', 'who is older than the moon');
  refuses('Daniel', 'list everyone from oldest to youngest by height');
  refuses('Daniel', 'how many people are under the table');
});
