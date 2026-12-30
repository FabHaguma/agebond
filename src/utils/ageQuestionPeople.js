// Finds people, relatives, groups and saved events in a normalised question, replacing
// them with placeholders (@0 = person reference, ~0 = event) for ageQuestions.js to match.
import { ageOn } from './ageMath.js';
import { normalize } from './ageQuestionText.js';

const RELATIONS = new Map();
const SINGULAR = new Map();
const PLURALS = { child: 'children', grandchild: 'grandchildren', stepchild: 'stepchildren', wife: 'wives' };

// `ages` makes an age group such as "the teenagers" instead of a relationship.
function relation(words, types, gender, ages) {
  for (const word of words.split(' ')) {
    const plural = PLURALS[word] ?? `${word}s`;
    RELATIONS.set(word, { types, gender, ages, plural: false });
    RELATIONS.set(plural, { types, gender, ages, plural: true });
    SINGULAR.set(plural, word);
  }
}

relation('mom mum mother mommy mummy momma mama maman', ['parent'], 'Female');
relation('dad daddy father papa', ['parent'], 'Male');
relation('parent', ['parent']);
relation('brother bro', ['sibling'], 'Male');
relation('sister sis', ['sibling'], 'Female');
relation('sibling', ['sibling']);
relation('son', ['child'], 'Male');
relation('daughter', ['child'], 'Female');
relation('child kid', ['child']);
relation('wife', ['spouse', 'partner'], 'Female');
relation('husband', ['spouse', 'partner'], 'Male');
relation('spouse partner', ['spouse', 'partner']);
relation('grandma grandmother grandmom granny nana gran', ['grandparent'], 'Female');
relation('grandpa grandfather granddad grandad', ['grandparent'], 'Male');
relation('grandparent', ['grandparent']);
relation('grandson', ['grandchild'], 'Male');
relation('granddaughter', ['grandchild'], 'Female');
relation('grandchild grandkid', ['grandchild']);
relation('uncle', ['uncle']);
relation('aunt auntie aunty', ['aunt']);
relation('cousin', ['cousin']);
relation('nephew', ['nephew']);
relation('niece', ['niece']);
relation('friend', ['friend']);
relation('stepmom stepmum stepmother', ['stepparent'], 'Female');
relation('stepdad stepfather', ['stepparent'], 'Male');
relation('stepparent', ['stepparent']);
relation('stepson', ['stepchild'], 'Male');
relation('stepdaughter', ['stepchild'], 'Female');
relation('stepchild stepkid', ['stepchild']);
relation('stepbrother', ['stepsibling'], 'Male');
relation('stepsister', ['stepsibling'], 'Female');
relation('stepsibling', ['stepsibling']);
relation('inlaw', ['in-law']);
relation('mominlaw muminlaw motherinlaw sisterinlaw daughterinlaw', ['in-law'], 'Female');
relation('dadinlaw fatherinlaw brotherinlaw soninlaw', ['in-law'], 'Male');
relation('parentinlaw', ['in-law']);

const MINORS = [0, 17];
relation('adult grownup', [], undefined, [18, Infinity]);
relation('teenager teen', [], undefined, [13, 19]);
relation('boy', [], 'Male', MINORS);
relation('girl', [], 'Female', MINORS);

// What `relation` of someone who is my `key` is to me. "self" and "spouse" are people, the rest
// saved relationships. In a list marked `sure: false` not everyone has to fit, so "my sister's
// kids" needs a single sister before all nieces and nephews can be hers.
const kin = (types, sure = false) => ({ types: types.split(' '), sure });
const CHAINS = {
  parent: {
    child: kin('self sibling', true), sibling: kin('aunt uncle'), parent: kin('grandparent'),
    spouse: kin('parent', true), niece: kin('cousin'), nephew: kin('cousin'), grandchild: kin('child niece nephew'),
  },
  sibling: {
    parent: kin('parent', true), sibling: kin('self sibling', true), child: kin('niece nephew'),
    grandparent: kin('grandparent', true), aunt: kin('aunt', true), uncle: kin('uncle', true),
    cousin: kin('cousin', true), spouse: kin('in-law'), niece: kin('child niece'), nephew: kin('child nephew'),
  },
  child: {
    parent: kin('self spouse partner', true), sibling: kin('child', true), child: kin('grandchild'),
    grandparent: kin('parent in-law'), aunt: kin('sibling in-law'), uncle: kin('sibling in-law'), cousin: kin('niece nephew', true),
  },
  spouse: {
    child: kin('child', true), sibling: kin('in-law'), parent: kin('in-law'), spouse: kin('self', true),
    partner: kin('self', true), niece: kin('niece', true), nephew: kin('nephew', true),
  },
  aunt: { child: kin('cousin'), spouse: kin('uncle aunt'), sibling: kin('parent aunt uncle'), parent: kin('grandparent') },
  cousin: {
    parent: kin('aunt uncle'), sibling: kin('cousin'), aunt: kin('parent aunt'), uncle: kin('parent uncle'),
    grandparent: kin('grandparent'), cousin: kin('self sibling cousin'),
  },
  niece: { parent: kin('sibling in-law'), sibling: kin('niece nephew'), cousin: kin('child niece nephew') },
  grandparent: { child: kin('parent aunt uncle'), grandchild: kin('self sibling cousin'), spouse: kin('grandparent') },
  grandchild: { parent: kin('child'), sibling: kin('grandchild') },
  'in-law': { child: kin('niece nephew'), spouse: kin('sibling in-law') },
};
CHAINS.partner = CHAINS.spouse;
CHAINS.uncle = CHAINS.aunt;
CHAINS.nephew = CHAINS.niece;

const HOMES = 'household|house|home';
const GROUPS = ['everyone else', 'everybody else', 'everyone', 'everybody', 'anyone', 'anybody', 'family members',
  'family', 'household', 'all of us', 'us all', 'we all', 'each person'].map((phrase) => phrase.split(' '));

// Names that are also ordinary question words (Will, May...) are tried both ways.
const GRAMMAR_WORDS = new Set(('a age am an and are at be born can combined did do does gap had has have how in is '
  + 'last may next of old on or the turn was were what when who will year years').split(' '));

const MODIFIERS = new Set(['older', 'younger', 'oldest', 'youngest', 'eldest', 'little', 'big', 'baby', 'whole', 'entire']);
const COUNT = /^\d+$/;
const SUPERLATIVES = { oldest: 'oldest', eldest: 'oldest', youngest: 'youngest' };
const WE_WORDS = new Set(['we', 'us', 'our', 'ours']);
const EXCEPT = new Set(['except', 'besides', 'without', 'excluding']);
const SELF_WORDS = new Set(['i', 'me', 'myself']);
const PRONOUNS = {
  he: 'Male', him: 'Male', his: 'Male', she: 'Female', her: 'Female', hers: 'Female',
  they: null, them: null, their: null,
};

const display = (word) => word.replace('inlaw', '-in-law');
const listNames = (people) => people.map((person) => person.name).join(', ');
const nameKey = (text) => normalize(text).replace(/,/g, '').replace(/\s+/g, ' ');

function addTo(map, key, value) {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
}

// Full names first; single words of longer names only when no full name claims them.
function indexNames(family) {
  const full = new Map();
  const partial = new Map();
  for (const person of family) addTo(full, nameKey(person.name), person);
  for (const person of family) {
    const words = nameKey(person.name).split(' ');
    if (words.length < 2) continue;
    for (const word of new Set(words)) {
      if (word.length > 1 && !full.has(word) && !RELATIONS.has(word) && !GRAMMAR_WORDS.has(word)) {
        addTo(partial, word, person);
      }
    }
  }
  return new Map([...partial, ...full]);
}

function indexEvents(family) {
  const events = new Map();
  for (const person of family) {
    for (const event of person.events ?? []) {
      const title = event.title || event.name || '';
      const key = nameKey(title);
      if (!key || GRAMMAR_WORDS.has(key) || key === 'birth' || key === 'birthday') continue;
      addTo(events, key, { id: event.id, title, date: event.date, owner: person });
    }
  }
  return events;
}

function splitWord(raw) {
  if (raw.endsWith("'s")) return { raw, word: raw.slice(0, -2), owns: true };
  if (raw.endsWith("s'")) return { raw, word: raw.slice(0, -1), owns: true };
  return { raw, word: raw, owns: false };
}

/** Longest key of `map` (or phrase list) starting at `start`; the last word may be possessive. */
function longestMatch(words, start, map, longest) {
  for (let length = Math.min(longest, words.length - start); length > 0; length -= 1) {
    const slice = words.slice(start, start + length);
    const head = slice.slice(0, -1).map((item) => item.raw);
    const last = slice.at(-1);
    for (const tail of [last.raw, last.word]) {
      const key = [...head, tail].join(' ');
      if (map.has(key)) return { key, length, owns: last.owns && tail === last.word };
    }
  }
  return null;
}

// "theos age" and "daniels birthday": a saved name typed without the apostrophe.
function nameWithoutApostrophe({ raw }, names) {
  const key = raw.endsWith('s') ? raw.slice(0, -1) : '';
  return key.length > 2 && names.has(key) ? { key, length: 1, owns: true } : null;
}

const longestKey = (map) => Math.max(0, ...[...map.keys()].map((key) => key.split(' ').length));
const GROUP_MAP = new Map(GROUPS.map((phrase) => [phrase.join(' '), true]));

function createLookup(family, today) {
  const names = indexNames(family);
  const events = indexEvents(family);
  return {
    family,
    today,
    self: family.find((person) => person.relationship === 'self'),
    names,
    events,
    nameLength: longestKey(names),
    eventLength: longestKey(events),
  };
}

function selfRef({ self }) {
  return self
    ? { ids: [self.id], label: 'you', isSelf: true }
    : { ids: [], label: 'you', problem: 'Please add yourself first (relationship "Yourself"), then ask again.' };
}

function nameRef({ names }, key) {
  const people = names.get(key);
  const label = people.length === 1 ? people[0].name : key;
  return people.length === 1
    ? { ids: [people[0].id], label }
    : { ids: [], label, problem: `"${key}" could be ${listNames(people)}. Please use a full, unique name.` };
}

function groupRef({ family, self }, phrase) {
  if (!phrase.endsWith('else')) return { ids: family.map((person) => person.id), label: 'everyone', everyone: true, group: true };
  if (!self) return selfRef({ self });
  return { ids: family.filter((person) => person !== self).map((person) => person.id), label: phrase, group: true };
}

const inAges = (lookup, person, [from, to]) => {
  const age = ageOn(person.dob, lookup.today);
  return age >= from && age <= to;
};

const matchesRelation = (lookup, person, { types, gender, ages }) =>
  (ages ? inAges(lookup, person, ages) : types.includes(person.relationship)) && (!gender || person.gender === gender);

const minorsIn = (lookup) => lookup.family.filter((person) => inAges(lookup, person, MINORS));
const isKidWord = (word) => ['kids', 'children', 'kid', 'child'].includes(word);

/** Narrows `people` with words such as "older" or "youngest" and returns the finished reference. */
function pickRef(lookup, people, { word, modifiers, label, plural, anchor, missing }) {
  const fail = (problem) => ({ ids: [], label, problem });
  let pool = people;
  for (const modifier of modifiers) {
    if (SUPERLATIVES[modifier] || COUNT.test(modifier)) continue;
    if (!anchor) return selfRef(lookup);
    const older = modifier === 'older' || modifier === 'big';
    pool = pool.filter((person) => (older ? person.dob < anchor.dob : person.dob > anchor.dob));
  }
  if (!pool.length) return { ...fail(missing), empty: true, group: plural };

  const count = modifiers.find((modifier) => COUNT.test(modifier));
  if (count && Number(count) !== pool.length) {
    return fail(`You said ${count} ${word}, but ${pool.length} ${pool.length === 1 ? 'is' : 'are'} saved: ${listNames(pool)}.`);
  }

  const superlative = modifiers.map((modifier) => SUPERLATIVES[modifier]).find(Boolean);
  if (superlative && !plural) {
    const dobs = pool.map((person) => person.dob).sort();
    const dob = superlative === 'oldest' ? dobs[0] : dobs.at(-1);
    const picked = pool.filter((person) => person.dob === dob);
    if (picked.length > 1) return fail(`${listNames(picked)} share a birth date. Please use a name.`);
    return { ids: [picked[0].id], label, superlative, pool: pool.map((person) => person.id) };
  }

  if (!plural && pool.length > 1) {
    return fail(`You have more than one "${display(word)}": ${listNames(pool)}. Please ask using a name.`);
  }
  return { ids: pool.map((person) => person.id), label, group: plural };
}

function relationRef(lookup, word, modifiers, isMine) {
  const entry = RELATIONS.get(word);
  const { types, gender, plural, ages } = entry;
  const label = [...modifiers, display(word)].join(' ');
  let people = lookup.family.filter((person) => matchesRelation(lookup, person, entry));

  // "The kids" and "the cousins" can also be said by someone who is not their parent or cousin.
  const anyKids = !isMine && isKidWord(word);
  if (!people.length && anyKids) people = minorsIn(lookup);
  if (!people.length && !isMine && types[0] === 'cousin') {
    const related = (type) => lookup.family.filter((person) => type.includes(person.relationship));
    const [own, others] = [related(['child']), related(['niece', 'nephew'])];
    if (own.length && others.length) people = [...own, ...others];
  }

  let missing = `There are no ${display(plural ? word : `${word}s`)} in your family today.`;
  if (!ages) {
    const type = types[0][0].toUpperCase() + types[0].slice(1);
    const settings = gender ? `“${type}” and “${gender}”` : `“${type}”`;
    missing = `I couldn’t find “${label}” in your family. Try a name, or check the profile settings for ${settings}.`;
  }
  const ref = pickRef(lookup, people, { word, modifiers, label, plural, anchor: lookup.self, missing });
  return anyKids ? { ...ref, anyKids } : ref;
}

/** "Caleb's mom", "my sister's kids": relatives of the people in `owner`. */
function chainRef(lookup, owner, word, modifiers) {
  if (owner.problem) return owner;
  const entry = RELATIONS.get(word);
  const label = `${owner.label === 'you' ? 'your' : `${owner.label}'s`} ${[...modifiers, display(word)].join(' ')}`;
  const unknown = { ids: [], label, problem: `I can't tell who ${label} is from the saved relationships. Please use a name.` };
  const owners = lookup.family.filter((person) => owner.ids.includes(person.id));
  const found = new Set();

  for (const person of owners) {
    if (person.relationship === 'self') {
      lookup.family.filter((item) => matchesRelation(lookup, item, entry)).forEach((item) => found.add(item));
      continue;
    }
    const link = CHAINS[person.relationship]?.[entry.types[0]];
    if (!link) return unknown;
    const related = lookup.family.filter((item) => (
      item !== person && link.types.includes(item.relationship) && (!entry.gender || item.gender === entry.gender)
    ));
    // Several siblings, aunts and so on could be the one these relatives belong to.
    const peers = lookup.family.filter((item) => item.relationship === person.relationship && !owners.includes(item));
    if (!link.sure && entry.types[0] === 'child' && peers.length) return unknown;
    related.forEach((item) => found.add(item));
  }
  const ref = pickRef(lookup, [...found], {
    word, modifiers, label, plural: entry.plural, anchor: owners.length === 1 ? owners[0] : null, missing: unknown.problem,
  });
  return ref.problem && !entry.plural && found.size > 1 && !ref.superlative ? { ...ref, problem: unknown.problem } : ref;
}

// The people joined by "and" at the end of what was read so far: "Rosa and I", "my aunt and uncle".
function lastJoined(refs) {
  const run = [];
  for (let index = refs.length - 1; index >= 0; index -= 1) {
    run.unshift(refs[index]);
    if (!refs[index].joined) break;
  }
  return run;
}

function mergedRef(run, label) {
  const problem = run.find((ref) => ref.problem);
  return problem ?? { ids: [...new Set(run.flatMap((ref) => ref.ids))], label, group: true, anaphor: true };
}

/** "We" is the people just named together with "I", or otherwise the whole family. */
function weRef(lookup, refs, word) {
  for (let end = refs.length; end > 0; end -= 1) {
    const run = lastJoined(refs.slice(0, end));
    if (run.length > 1 && run.some((ref) => ref.isSelf)) return { ...mergedRef(run, word), we: true };
  }
  return { ...groupRef(lookup, 'everyone'), label: word, we: true };
}

function pronounRef(lookup, refs, word) {
  const gender = PRONOUNS[word];
  if (gender === null) {
    const run = lastJoined(refs.filter((ref) => !ref.isSelf || ref.joined));
    if (run.length > 1 && !run.at(-1).group) return mergedRef(run, word);
  }
  const antecedent = refs.findLast((ref) => {
    if (ref.isSelf) return false;
    if (!gender) return true;
    return ref.ids.length === 1 && lookup.family.find((person) => person.id === ref.ids[0])?.gender === gender;
  });
  return antecedent
    ? { ...antecedent, superlative: undefined, joined: undefined, anaphor: true }
    : { ids: [], label: word, problem: `Who do you mean by "${word}"? Please use their name.` };
}

// "A kid" and "an adult" are nobody in particular, so those words need "my", "the youngest" and so on.
function allowedModifiers(determiner, modifiers, entry, word) {
  return modifiers.every((modifier) => {
    if (modifier === 'whole' || modifier === 'entire') return false;
    if (!entry) return false;
    if (COUNT.test(modifier)) return entry.plural;
    if (SUPERLATIVES[modifier]) return determiner !== null;
    return determiner === 'my' || determiner === 'our';
  }) && (entry?.plural || determiner || !(entry?.ages || isKidWord(word)))
    && (entry?.plural || !entry?.ages || modifiers.some((modifier) => SUPERLATIVES[modifier]));
}

// Reads the relatives after a possessive: "'s mom", "'s youngest sister".
function readChain(lookup, words, mention) {
  let { ref, end, owns, loose } = mention;
  for (;;) {
    const modifiers = [];
    let index = end;
    while (words[index] && MODIFIERS.has(words[index].word) && !words[index].owns) {
      modifiers.push(words[index].word);
      index += 1;
    }
    const next = words[index];
    if (!next || !RELATIONS.has(next.word) || RELATIONS.get(next.word).ages || !(owns || loose)) break;
    // "my moms sister" was read as "my moms"; the next word shows it meant "my mom's".
    const owner = !owns && loose && !loose.problem ? loose : ref;
    ref = chainRef(lookup, owner, next.word, modifiers);
    end = index + 1;
    owns = next.owns;
    loose = null;
    if (!owns && SINGULAR.has(next.word)) loose = chainRef(lookup, owner, SINGULAR.get(next.word), modifiers);
  }
  // "my sisters birthday" can only be about one person when there is one sister.
  if (!owns && loose && !loose.problem && OWNED.has(words[end]?.word)) return { ref: loose, end, owns: true };
  return { ref, end, owns, word: end === mention.end ? mention.word : undefined };
}

const OWNED = new Set(['age', 'birthday', 'birth', 'life', 'wedding', 'graduation', 'anniversary', 'zodiac', 'generation', 'star', 'chinese', 'half']);

// Reads one mention starting at `start`. Returns { ref, end, owns } or null.
function readMention(lookup, words, start, refs, literal) {
  const mention = readPerson(lookup, words, start, refs, literal);
  return mention && readChain(lookup, words, mention);
}

const ownsNext = (next) => Boolean(next) && (RELATIONS.has(next.word) || OWNED.has(next.word) || MODIFIERS.has(next.word));

function readPerson(lookup, words, start, refs, literal) {
  const { names, nameLength } = lookup;
  const nameAt = (index) => (literal.has(index) || !words[index] ? null
    : longestMatch(words, index, names, nameLength) ?? nameWithoutApostrophe(words[index], names));
  const asName = (match, from) => ({ ref: nameRef(lookup, match.key), end: from + match.length, owns: match.owns });

  const direct = nameAt(start);
  if (direct) return asName(direct, start);

  const first = words[start].word;
  const determiner = ['my', 'our', 'the', 'this'].includes(first) ? first : null;
  let index = determiner ? start + 1 : start;
  const modifiers = [];
  while (words[index] && !words[index].owns
    && (MODIFIERS.has(words[index].word) || (determiner && COUNT.test(words[index].word)))) {
    modifiers.push(words[index].word);
    index += 1;
  }

  if (words[index]) {
    const name = nameAt(index);
    if (name && (determiner === 'my' || determiner === 'our') && !modifiers.length) return asName(name, index);

    const group = longestMatch(words, index, GROUP_MAP, 3);
    const isMember = ['family', 'household'].includes(group?.key) && words[index + 1]?.word === 'member';
    if (group && !isMember && modifiers.every((modifier) => modifier === 'whole' || modifier === 'entire')) {
      return { ref: groupRef(lookup, group.key), end: index + group.length, owns: group.owns };
    }

    // "When will they both be adults?" describes people instead of naming a group.
    const describes = !determiner && RELATIONS.get(words[index].word)?.ages && words[start - 1]?.word === 'be';
    const entry = describes ? undefined : RELATIONS.get(words[index].word);
    if (entry && allowedModifiers(determiner, modifiers, entry, words[index].word)) {
      const { owns, word } = words[index];
      // "my sister Amy" is one person when Amy really is saved as a sister.
      const appositive = !owns && !entry.plural && words[index + 1] ? nameAt(index + 1) : null;
      if (appositive) {
        const people = names.get(appositive.key);
        if (people.length === 1 && matchesRelation(lookup, people[0], entry)) return asName(appositive, index + 1);
        if (people.length === 1 && !appositive.owns) {
          const problem = `${people[0].name} isn't saved as your "${display(word)}". Check their relationship, or ask using just the name.`;
          return { ref: { ids: [], label: word, problem }, end: index + 1 + appositive.length, owns: false };
        }
      }
      const isMine = determiner === 'my' || determiner === 'our';
      const loose = !owns && isMine && SINGULAR.has(word) ? relationRef(lookup, SINGULAR.get(word), modifiers, true) : null;
      return { ref: relationRef(lookup, word, modifiers, isMine), end: index + 1, owns, loose, word };
    }
  }

  if (WE_WORDS.has(first)) return { ref: weRef(lookup, refs, first), end: start + 1, owns: first === 'our' };
  if (first === 'my') return { ref: selfRef(lookup), end: start + 1, owns: true };
  if (SELF_WORDS.has(first)) return { ref: selfRef(lookup), end: start + 1, owns: words[start].owns };
  if (Object.hasOwn(PRONOUNS, first)) {
    return { ref: pronounRef(lookup, refs, first), end: start + 1, owns: first === 'his' || first === 'their' || (first === 'her' && ownsNext(words[start + 1])) };
  }
  return null;
}

const sameIds = (a, b) => !a.problem && !b.problem && a.ids.length === b.ids.length && a.ids.every((id) => b.ids.includes(id));

// An event whose title is a verb form of what was typed: "graduate" for a saved "Graduation".
function eventByVerb(lookup, words, start, refs) {
  const owner = refs.at(-1);
  for (const [pattern, title] of EVENT_VERBS) {
    const text = words.slice(start, start + 2).map((item) => item.raw).join(' ');
    const length = text.match(pattern)?.[0].split(' ').length;
    if (!length) continue;
    for (const [key, matches] of lookup.events) {
      const theirs = !owner || owner.everyone ? matches : matches.filter((item) => owner.ids.includes(item.owner.id));
      if (title.test(key) && theirs.length) return { key, length, matches: theirs };
    }
  }
  return null;
}

const EVENT_VERBS = [
  [/^graduat(?:e|es|ed|ing|ion)\b/, /\bgraduat/],
  [/^mov(?:e|es|ed|ing) in\b/, /\bmov(?:e|ed|ing) in\b/],
  [/^(?:start(?:s|ed|ing)?|began|begins?) school\b/, /\b(?:first|1st) day (?:of|at) school\b|\bstart(?:ed|ing)? school\b/],
  [/^retir(?:e|es|ed|ing|ement)\b/, /\bretir/],
];

function read(lookup, words, literal, earlier) {
  const output = [];
  const refs = [...earlier];
  const events = [];
  const unread = [];
  let except = null;

  for (let index = 0; index < words.length;) {
    const { word, raw } = words[index];
    const joiner = output.at(-1);

    const event = longestMatch(words, index, lookup.events, lookup.eventLength) ?? eventByVerb(lookup, words, index, refs);
    if (event) {
      output.push(`~${events.length}`);
      events.push({ title: event.key, matches: event.matches ?? lookup.events.get(event.key) });
      index += event.length;
      continue;
    }

    // "all of my kids" / "both my parents" mean the same as without "all" / "both".
    if ((word === 'all' || word === 'both') && !longestMatch(words, index, GROUP_MAP, 3)) {
      const next = words[index + 1]?.word === 'of' ? index + 2 : index + 1;
      const follower = words[next]?.word;
      if (['my', 'our', 'the', 'us'].includes(follower) || RELATIONS.has(follower)) {
        index = next;
        // "Both sisters", said by one of the two, includes the person asking.
        const entry = RELATIONS.get(follower);
        const pair = word === 'both' && entry?.plural && lookup.self && matchesGender(lookup.self, entry)
          ? lookup.family.filter((person) => matchesRelation(lookup, person, entry)) : [];
        if (pair.length === 1) {
          output.push(`@${refs.length}`);
          refs.push({ ids: [lookup.self.id, pair[0].id], label: `both ${follower}`, group: true });
          index += 1;
        }
        continue;
      }
    }

    const previous = refs.length > earlier.length ? refs.at(-1) : undefined;
    if (previous?.group && !previous.problem && /^@/.test(joiner ?? '') && (EXCEPT.has(word)
      || (word === 'but' && !words[index].owns) || (word === 'apart' && words[index + 1]?.word === 'from'))) {
      const mention = readMention(lookup, words, index + (word === 'apart' ? 2 : 1), refs, literal);
      if (mention) {
        except = previous;
        refs[refs.length - 1] = without(previous, mention.ref);
        index = mention.end;
        continue;
      }
    }

    const mention = readMention(lookup, words, index, refs, literal);
    if (!mention) {
      if (word !== ',' && word !== 'and') except = null;
      output.push(raw);
      unread.push(word);
      index += 1;
      continue;
    }

    index = mention.end;
    // "everyone except Theo and Iris" keeps leaving people out.
    if (except && (joiner === 'and' || joiner === ',')) {
      refs[refs.length - 1] = without(previous, mention.ref);
      output.pop();
      continue;
    }
    except = null;

    const afterRef = /^@/.test(output.at(-2) ?? '');
    const joinedToRef = /^@/.test(joiner ?? '') || (joiner === ',' && afterRef);
    // "everyone in my family", "all of us, the whole family" and "the oldest cousin in the family" are one mention.
    if (previous && mention.ref.everyone && !mention.owns && (joiner === 'in' || joiner === 'of') && afterRef
      && (previous.group || previous.superlative)) {
      if (previous.anyKids && previous.group) refs[refs.length - 1] = minorsRef(lookup, previous);
      output.pop();
      continue;
    }
    // "how many kids are there in our family"
    if (previous?.anyKids && previous.group && mention.ref.everyone) refs[refs.length - 1] = minorsRef(lookup, previous);
    if (previous?.group && mention.ref.group && joinedToRef && sameIds(previous, mention.ref)) {
      if (joiner === ',') output.pop();
      if (mention.owns) output[output.length - 1] = `${output.at(-1).replace("'s", '')}'s`;
      continue;
    }
    // "Caleb, my brother" names one person even when there are other brothers.
    if (joiner === ',' && afterRef && previous?.ids.length === 1 && mention.word && RELATIONS.has(mention.word)
      && matchesRelation(lookup, lookup.family.find((person) => person.id === previous.ids[0]), RELATIONS.get(mention.word))) {
      output.pop();
      continue;
    }

    const joined = afterRef && ['and', ',', 'or'].includes(joiner);
    output.push(`@${refs.length}${mention.owns ? "'s" : ''}`);
    refs.push({ ...mention.ref, joined });
  }

  const skeleton = output.join(' ')
    .replace(/(@\d+(?:'s)?) ,(?: and)? (?=@)/g, '$1 and ')
    .replace(/(@\d+) (?=@\d+ and @)/g, '$1 and ')
    .replace(/ ?, ?/g, ' ')
    .trim();
  return { skeleton: withoutTopic(skeleton, refs), refs, events, unread };
}

const matchesGender = (person, { gender }) => !gender || person.gender === gender;

const minorsRef = (lookup, ref) => ({ ...ref, ids: minorsIn(lookup).map((person) => person.id), problem: undefined });

function without(group, ref) {
  if (ref.problem) return ref;
  return { ...group, ids: group.ids.filter((id) => !ref.ids.includes(id)), everyone: false };
}

// "Rosa and Daniel, how old are they together?" asks the same without the opening names.
function withoutTopic(skeleton, refs) {
  const [topic] = skeleton.match(/^@\d+(?: and @\d+)* (?=(?:how|what|when|who|which) )/) ?? [''];
  const rest = skeleton.slice(topic.length);
  return topic && (rest.match(/@\d+/g) ?? []).some((token) => refs[Number(token.slice(1))].anaphor) ? rest : skeleton;
}

/** All plausible readings of the question; usually exactly one. `earlier` holds refs of previous clauses. */
export function readQuestion(text, family, today, earlier = []) {
  const lookup = createLookup(family, today);
  const words = text
    .replace(/,/g, ' , ')
    .replace(new RegExp(`(?<!\\bliv(?:ed|e|ing) )\\b(in|of|at) (?:the|our|my|this)(?: whole| entire)? (?:${HOMES})\\b`, 'g'), '$1 the family')
    .replace(/\ball \d+ of us\b/g, 'all of us')
    .split(/\s+/).filter(Boolean).map(splitWord);
  const unclear = words
    .map((item, index) => (GRAMMAR_WORDS.has(item.word) && lookup.names.has(item.word) ? index : -1))
    .filter((index) => index >= 0)
    .slice(0, 6);

  return Array.from({ length: 2 ** unclear.length }, (_, mask) => (
    read(lookup, words, new Set(unclear.filter((__, bit) => mask & (1 << bit))), earlier)
  ));
}
