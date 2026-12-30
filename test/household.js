// An invented household of seven for question tests: ask(question, asker) answers as that person.
// Naomi is Rosa's sister and Zuri's mother. TODAY is fixed, so answers never depend on the clock.
import assert from 'node:assert/strict';
import { answerQuestion } from '../src/utils/ageQuestions.js';

export const TODAY = '2026-12-30';

const PEOPLE = {
  Daniel: ['1982-05-14', 'Male'],
  Rosa: ['1984-11-02', 'Female', ['Wedding', '2007-06-16']],
  Naomi: ['1987-02-20', 'Female', ['Moved in', '2021-09-04']],
  Caleb: ['2009-08-09', 'Male', ['Graduation', '2027-06-12']],
  Iris: ['2013-03-27', 'Female'],
  Zuri: ['2016-12-31', 'Female', ['First day of school', '2022-08-29']],
  Theo: ['2020-02-29', 'Male'],
};

const asChild = { Daniel: 'parent', Rosa: 'parent', Naomi: 'aunt', Caleb: 'sibling', Iris: 'sibling', Theo: 'sibling', Zuri: 'cousin' };
const RELATIONSHIPS = {
  Daniel: { Rosa: 'spouse', Naomi: 'in-law', Caleb: 'child', Iris: 'child', Theo: 'child', Zuri: 'niece' },
  Rosa: { Daniel: 'spouse', Naomi: 'sibling', Caleb: 'child', Iris: 'child', Theo: 'child', Zuri: 'niece' },
  Naomi: { Daniel: 'in-law', Rosa: 'sibling', Caleb: 'nephew', Iris: 'niece', Theo: 'nephew', Zuri: 'child' },
  Zuri: { Daniel: 'uncle', Rosa: 'aunt', Naomi: 'parent', Caleb: 'cousin', Iris: 'cousin', Theo: 'cousin' },
  Caleb: asChild,
  Iris: asChild,
  Theo: asChild,
};

export const familyOf = (asker) => Object.entries(PEOPLE).map(([name, [dob, gender, event]]) => ({
  id: name.toLowerCase(),
  name,
  dob,
  gender,
  relationship: name === asker ? 'self' : RELATIONSHIPS[asker][name],
  events: event ? [{ id: `${name}-event`, title: event[0], date: event[1] }] : [],
}));

export const ask = (question, asker = 'Daniel', today = TODAY) => answerQuestion(question, familyOf(asker), today);

/** Strings must appear as written; regular expressions must match. */
export function check(asker, question, ...expected) {
  const { description, error, skeleton } = ask(question, asker);
  assert.ok(!error, `${asker}: "${question}" was refused: ${error} [${skeleton}]`);
  assert.doesNotMatch(description, /NaN|undefined|null|Invalid Date|\[object/);
  for (const part of expected) {
    const found = typeof part === 'string' ? description.includes(part) : part.test(description);
    assert.ok(found, `${asker}: "${question}" should include ${part}, got: ${description}`);
  }
}

export function refuses(asker, question) {
  const { description, error } = ask(question, asker);
  assert.ok(error && !description, `${asker}: "${question}" should be refused, got: ${description}`);
}
