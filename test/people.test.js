// How people, groups, relatives of relatives and two-part questions are read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ask, check, refuses } from './household.js';

const cases = [
  // Relatives of relatives
  ['Zuri', "how old is my cousin caleb's mom", 'Rosa is 42'],
  ['Iris', 'how old is my moms sisters kid', 'Zuri is 9'],
  ['Theo', 'how old is my brothers aunt', 'Naomi is 39'],
  ['Naomi', "how old is my sister's husband", 'Daniel is 44'],
  ['Naomi', "How old are my sister's kids?", 'Caleb: 17', 'Iris: 13', 'Theo: 6'],
  ['Daniel', 'How old are Naomi and her daughter?', 'Naomi: 39', 'Zuri: 9'],
  // Groups
  ['Naomi', 'whats the average age of the kids in our family', 'Caleb, Iris, Zuri and Theo is 11.3'],
  ['Daniel', 'average age of my kids', 'Caleb, Iris and Theo is 12'],
  ['Iris', 'how old are the grown-ups', 'Daniel: 44', 'Rosa: 42', 'Naomi: 39'],
  ['Zuri', 'me and the cousins, whats our total age', 'Zuri, Caleb, Iris and Theo is 45'],
  ['Naomi', 'both sisters and their kids, average age?', 'Naomi, Rosa, Caleb, Iris, Theo and Zuri is 21'],
  ['Naomi', 'who is the oldest cousin in the family', 'Caleb is the oldest'],
  ['Daniel', "what's the average age of everyone in the house, all seven of us", '24.3'],
  ['Naomi', 'whats the average age of me rosa and daniel', '41.7'],
  ['Rosa', 'total age of everyone except Theo and Zuri', 'Daniel, Rosa, Naomi, Caleb and Iris is 155'],
  // Typing
  ['Iris', 'how old is caleb, my brother', 'Caleb is 17'],
  ['Rosa', 'when is theos bday', 'March 1, 2027'],
  ['Iris', "lol who's the youngest one in the family", 'Theo is the youngest'],
  // More than one clause
  ['Daniel', 'how old am i and how many days till my next birthday', 'Daniel is 44', '135 days away'],
  ['Theo', 'im 6 right? how old am i', 'Theo is 6'],
  ['Theo', 'when is my birthday cuz its on feb 29', 'March 1, 2027'],
  ['Iris', 'when do i turn 20 and whats the date', 'March 27, 2033'],
  ['Iris', 'i wanna be 16 for a drivers license, what day do i hit 16', 'March 27, 2029'],
  ['Rosa', 'How old is Caleb? And when will he turn 18?', 'Caleb is 17', 'August 9, 2027'],
];
for (const [asker, question, ...expected] of cases) test(question, () => check(asker, question, ...expected));

test('everyone’s age at a birth includes the newborn without an error', () => {
  const { description } = ask("what was everyone's age when i was born", 'Iris');
  assert.doesNotMatch(description, /choose each person/);
  assert.match(description, /Iris was born on Wednesday, March 27, 2013\./);
  assert.match(description, /Daniel was 30 .*\nRosa was 28 .*\nNaomi was 26 .*\nCaleb was 3 /);
  assert.match(description, /Zuri was not born yet/);
});

test('an age before birth is an answer', () => {
  check('Iris', 'how old was i at my parents wedding', 'Iris was not born yet', 'June 16, 2007');
});

test('one unanswered clause stops the whole question', () => {
  refuses('Daniel', 'How old am I and how tall is Rosa?');
  refuses('Daniel', 'How old is Iris, and what should I cook tonight?');
  refuses('Daniel', 'How old is Caleb in tree rings, roughly speaking of course');
});

test('unknown and ambiguous relatives are never guessed', () => {
  refuses('Caleb', 'how old would grandma be, she isnt in the app');
  refuses('Theo', 'how old is our dog, the dog isnt in here');
  refuses('Caleb', "how old is my brother's teacher");
  refuses('Zuri', "how old is Rosa's kid");
  refuses('Rosa', 'how old are my two sisters');
  const { error } = ask('how old would grandma be, she isnt in the app', 'Caleb');
  assert.match(error, /couldn’t find “grandma”/);
});

test('off-topic questions are refused', () => {
  refuses('Theo', 'can i have a dog when im 7');
  refuses('Zuri', 'what pet is good for a 10 year old');
  refuses('Caleb', 'will minecraft come out on ps6 before i graduate');
  refuses('Iris', 'what should i name my hamster');
  refuses('Daniel', 'best hiking trail near the lake for the whole family');
  refuses('Rosa', 'is 42 too old to start running again?');
  refuses('Naomi', 'is it normal to be bad at karaoke at 39');
  refuses('Naomi', "what's a good gift for a kid who loves dinosaurs");
});
