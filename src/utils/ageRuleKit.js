// Shared tools for the English question rules in ageQuestions.js and rules/*.js.
//
// A rule is rule(build, patterns, options). Every pattern must match the whole question.
// Pattern slots: <name:p> one person, <name:g> people joined by and/or, <name:n> number,
// <name:e> saved event, <name=a|b> a captured word. A "'s" in a pattern is optional.
//
// build(slots, context) returns calculateAge() intents, say('finished answer'), or null to let a
// later rule try. It calls clarify('...') when the question is understood but cannot be answered.
// context: { family, today, date, previous }. `previous` holds the ids named in earlier clauses.
//
// Options: dated - the rule also accepts a date phrase, already removed from the text and passed as
// context.date. raw - the rule is also tried on the text before date phrases are removed, for
// wording such as "this year" that is not one calendar date.
import { toISO } from './ageQuestionText.js';

export class Clarify extends Error {}

export const clarify = (message) => {
  throw new Clarify(message);
};

export const say = (description) => ({ description });

// --- People ---------------------------------------------------------------

/** Ids of one or more person slots. Asks for clarification when a mention could not be resolved. */
export function idsOf(...lists) {
  const refs = lists.flat().filter(Boolean);
  // "My brothers and sisters" still means the brothers when no sister is saved.
  const hasGroup = refs.some((ref) => ref.group && !ref.problem);
  const problem = refs.find((ref) => ref.problem && !(hasGroup && ref.group && ref.empty));
  if (problem) clarify(problem.problem);
  return [...new Set(refs.flatMap((ref) => ref.ids))];
}

export function one(ref) {
  const ids = idsOf(ref);
  if (ids.length !== 1) clarify(`That question needs one person, but "${ref.label}" means ${ids.length}. Please use a name.`);
  return ids[0];
}

/** The family member with this id, with a birth date that is safe to calculate with. */
export function person(context, id) {
  const member = context.family.find((item) => item.id === id);
  if (!toISO(...String(member.dob).split('-').map(Number))) clarify(`Please add a valid birth date for ${member.name}.`);
  if (member.dob > context.today) clarify(`${member.name}'s birth date is in the future. Please check it.`);
  return member;
}

/** Members for the given slots, or the whole family when none were named. */
export const everyoneOr = (context, ...lists) => {
  const refs = lists.flat().filter(Boolean);
  return refs.length ? idsOf(refs) : context.family.map((member) => member.id);
};

export const peopleOf = (context, ...lists) => everyoneOr(context, ...lists).map((id) => person(context, id));

export const each = (ids, build) => ids.map((id) => build(id));

// --- Saved events ---------------------------------------------------------

const titleOf = (event) => String(event.title || event.name || '');

// A wedding is saved under one person, so it also has to be found through the other.
const COUPLES = [
  [['self'], ['spouse', 'partner']], [['parent'], ['parent']], [['grandparent'], ['grandparent']],
  [['aunt'], ['uncle']], [['sibling'], ['in-law']],
];

export function partnerOf({ family }, id) {
  const { relationship } = family.find((member) => member.id === id);
  for (const [left, right] of COUPLES) {
    const pool = family.filter((member) => [...left, ...right].includes(member.relationship));
    if ([...left, ...right].includes(relationship) && pool.length === 2) {
      const other = pool.find((member) => member.id !== id);
      const paired = left === right || left[0] === right[0]
        || left.includes(relationship) !== left.includes(other.relationship);
      if (paired) return other.id;
    }
  }
  return null;
}

const isWedding = (title) => /\bwedding\b|\bmarri|\bmarry/i.test(title) && !/anniversary/i.test(title);

/** The saved wedding of the people in `ref`: { id, title, date, owner }. "We" means the asker's own. */
export function weddingOf(context, ref) {
  const self = context.family.find((member) => member.relationship === 'self');
  const ids = ref.we && ref.everyone && self ? [self.id] : idsOf(ref);
  const couple = new Set([...ids, ...ids.map((id) => partnerOf(context, id))]);
  const found = context.family.filter((member) => couple.has(member.id)).flatMap((owner) => (
    (owner.events ?? []).filter((event) => isWedding(titleOf(event)))
      .map((event) => ({ id: event.id, title: titleOf(event), date: event.date, owner }))
  ));
  const dates = new Set(found.map((event) => event.date));
  if (!found.length) clarify('I couldn\'t find a saved wedding for that couple. Add an event called "Wedding" to one of them first.');
  if (dates.size > 1) clarify(`More than one wedding could fit: ${found.map((event) => `${event.owner.name}'s ${event.title} (${event.date})`).join(', ')}. Please name the event.`);
  return found[0];
}

/** The one saved event meant by an <event:e> slot, and optionally whose it is. */
export function eventFor(event, owner, context) {
  const describe = (items) => items.map((item) => `${item.owner.name}'s ${item.title} (${item.date})`).join(', ');
  let matches = event.matches;
  if (owner && !owner.everyone) {
    const ids = idsOf(owner);
    matches = matches.filter((item) => ids.includes(item.owner.id));
    if (!matches.length && context && event.matches.every((item) => isWedding(item.title))) {
      const partners = ids.map((id) => partnerOf(context, id));
      matches = event.matches.filter((item) => partners.includes(item.owner.id));
    }
    if (!matches.length) clarify(`I couldn't find that event for ${owner.label}. Saved: ${describe(event.matches)}.`);
  }
  if (matches.length > 1) {
    clarify(`More than one saved event is called "${event.title}": ${describe(matches)}. Say whose, such as "Mom's ${event.title}", or give each a different title.`);
  }
  return matches[0];
}

// --- Patterns -------------------------------------------------------------

export const WHEN = '(?:when|what (?:year|date|day)|on what (?:date|day)|in what year)';
export const AUX = '(?:will|would|did|does|do)';
export const COPULA = '(?:is|am|are)';
export const UNTIL = 'how (?:long|many (?:years|months|weeks|days|sleeps)) (?:is it |are there )?(?:until|till|til|before)';

export const ASK = [
  '(?:how old|what age) (?:was|were|is|are|am|will|would) <who:g>(?: be| have been| going to be)?',
  "what (?:is|was|will|would) <who:g>'s age(?: be)?",
];
export const before = (clause) => ASK.map((ask) => `${ask} ${clause}`);
export const around = (clause) => [...before(clause), ...ASK.map((ask) => `${clause} ${ask}`)];

const SLOTS = { p: '@\\d+', g: "@\\d+(?:(?:'s)? (?:and|or) @\\d+)*", n: '\\d+', e: '~\\d+' };

function compile(source) {
  const slots = [];
  const body = source
    .replaceAll("'s", "(?:'s)?")
    .replace(/<(\w+)(?::(\w)|=([^>]+))>/g, (_, name, kind, words) => {
      slots.push({ name, kind });
      return `(${kind ? SLOTS[kind] : words})`;
    });
  return { regex: new RegExp(`^${body}$`), slots, source };
}

export const rule = (build, patterns, { dated = false, raw = false } = {}) => (
  { build, dated, raw, patterns: patterns.map(compile) }
);
