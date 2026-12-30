import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openQuestionStore, parseReport } from '../server/questionStore.js';
import { answerQuestion } from '../src/utils/ageQuestions.js';

const report = (question, extra) => parseReport({ question, reason: 'not-understood', skeleton: 's', ...extra });

test('repeats share a row and Try Guided is counted separately', () => {
  const store = openQuestionStore(':memory:');
  store.record(report('When is Mom’s half birthday?'), '2030-01-01');
  store.record(report("  when is mom's  half birthday "), '2030-01-02');
  store.record(report('When is Mom’s half birthday?', { triedGuided: true }));
  store.record(report('Something else'), '2030-01-03');
  const [first, ...rest] = store.list();
  assert.equal(rest.length, 1);
  assert.equal(first.question, 'When is Mom’s half birthday?');
  assert.deepEqual([first.times_asked, first.times_tried_guided], [2, 1]);
  assert.deepEqual([first.first_asked_at, first.last_asked_at], ['2030-01-01', '2030-01-02']);
  store.close();
});

test('solved questions reopen when asked again and ignored ones do not', () => {
  const store = openQuestionStore(':memory:');
  store.record(report('one'));
  store.record(report('two'));
  assert.ok(store.setStatus(1, 'solved', 'added a rule'));
  assert.ok(store.setStatus(2, 'ignored', 'not about ages'));
  assert.equal(store.setStatus(99, 'solved'), false);
  assert.equal(store.list().length, 0);
  store.record(report('one'));
  store.record(report('two'));
  assert.deepEqual(store.list().map((row) => [row.question, row.note]), [['one', 'added a rule']]);
  assert.equal(store.list('all').length, 2);
  store.close();
});

test('rejects malformed reports', () => {
  for (const body of [undefined, null, {}, [], { question: 'x' }, { question: 5, reason: 'date' }]) {
    assert.equal(parseReport(body), null);
  }
  assert.equal(report('   '), null);
  assert.equal(report('?!'), null);
  assert.equal(report('x'.repeat(351)), null);
  assert.equal(report('x', { reason: 'Not a code' }), null);
  assert.equal(report('x', { skeleton: 'x'.repeat(1001) }), null);
  assert.equal(report('x', { triedGuided: 'yes' }), null);
});

test('every unanswered question produces a valid report', () => {
  const family = [
    { id: '1', name: 'Alex', dob: '1994-03-07', relationship: 'self', gender: 'Male', events: [] },
    { id: '2', name: 'Marie', dob: '1968-09-21', relationship: 'parent', gender: 'Female', events: [] },
  ];
  const cases = {
    'When will I turn -5?': 'number-format',
    'How old is @0?': 'reserved-characters',
    'How old was I on 05/06/2018?': 'date',
    'How old is my grandma?': 'needs-detail',
    'When is Marie’s half birthday?': 'not-understood',
    'How old was I in 1980?': 'calculation',
  };
  for (const [question, reason] of Object.entries(cases)) {
    const result = answerQuestion(question, family, '2030-06-15');
    assert.equal(result.reason, reason, question);
    assert.ok(parseReport({ question, reason: result.reason, skeleton: result.skeleton }), question);
  }
});
