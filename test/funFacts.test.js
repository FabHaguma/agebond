import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerQuestion } from '../src/utils/ageQuestions.js';
import { check, refuses, familyOf } from './household.js';

test('playful birth and age facts', () => {
  check('Iris', 'what season is my birthday in', 'spring in the northern hemisphere', 'autumn in the southern');
  check('Theo', 'is 6 a lot in cat years', '40', 'rule of thumb');
  check('Caleb', 'is 17 a prime age and does it reverse into anything', 'prime');
  check('Daniel', 'how old would i be in dog years, rosa says im an old dog', '234');
  check('Daniel', 'is my age a palindrome or a prime, not that i care', '44 is a palindrome', '44 is not a prime number');
  check('Daniel', 'what chinese zodiac animal is my wife and whats her star sign', 'Rat', 'Scorpio');
  check('Iris', 'whats my star sign and is it the same as theos', 'Aries', 'Pisces');
  check('Naomi', 'which chinese zodiac animal is zuri? i think dragon', 'Monkey');
  check('Caleb', 'am i gen z or gen alpha, im born in 2009', 'Gen Z');
  check('Theo', 'am i gen alpha or what', 'Gen Alpha');
  check('Rosa', 'what generation is naomi, millennial or gen x', 'Millennial');
  check('Caleb', 'does anybody here have an age that is a perfect square', 'Zuri', '9');
  check('Zuri', 'any two of us with ages that are flipped digits, like 13 and 31', 'February 20, 2028', 'Naomi', 'Iris');
  check('Theo', 'what chinese zodiac animal am i', 'Rat');
  check('Caleb', 'what chinese zodiac animal am i', 'Ox');
  const january = familyOf('Daniel');
  january[0].dob = '2020-01-20';
  assert.match(answerQuestion('what chinese zodiac animal am i', january, '2026-12-30').description, /Pig/);
  check('Iris', 'what is my birthstone', 'aquamarine');
  refuses('Daniel', 'is my dog a prime number');
  refuses('Daniel', 'what zodiac sign will my dog marry');
  refuses('Daniel', 'is my age a lucky square planet');
});
