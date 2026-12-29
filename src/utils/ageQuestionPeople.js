// Finds people, relatives, groups and saved events in a normalised question, replacing
// them with placeholders (@0 = person reference, ~0 = event) for ageQuestions.js to match.
import { normalize } from './ageQuestionText.js';

const RELATIONS = new Map();
const PLURALS = { child: 'children', grandchild: 'grandchildren', stepchild: 'stepchildren', wife: 'wives' };

function relation(words, types, gender) {
  for (const word of words.split(' ')) {
    RELATIONS.set(word, { types, gender, plural: false });
    RELATIONS.set(PLURALS[word] ?? `${word}s`, { types, gender, plural: true });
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

const GROUPS = ['everyone else', 'everybody else', 'everyone', 'everybody', 'family members',
  'family', 'all of us', 'us all', 'we all', 'each person'].map((phrase) => phrase.split(' '));

// Names that are also ordinary question words (Will, May...) are tried both ways.
const GRAMMAR_WORDS = new Set(('a age am an and are at be born can combined did do does gap had has have how in is '
  + 'last may next of old on or the turn was were what when who will year years').split(' '));

const MODIFIERS = new Set(['older', 'younger', 'oldest', 'youngest', 'eldest', 'little', 'big', 'baby', 'whole', 'entire']);
const SUPERLATIVES = { oldest: 'oldest', eldest: 'oldest', youngest: 'youngest' };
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

const longestKey = (map) => Math.max(0, ...[...map.keys()].map((key) => key.split(' ').length));
const GROUP_MAP = new Map(GROUPS.map((phrase) => [phrase.join(' '), true]));

function createLookup(family) {
  const names = indexNames(family);
  const events = indexEvents(family);
  return {
    family,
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

const matchesRelation = (person, { types, gender }) =>
  types.includes(person.relationship) && (!gender || person.gender === gender);

function relationRef(lookup, word, modifiers) {
  const entry = RELATIONS.get(word);
  const { types, gender, plural } = entry;
  const label = [...modifiers, display(word)].join(' ');
  const fail = (problem) => ({ ids: [], label, problem });
  let people = lookup.family.filter((person) => matchesRelation(person, entry));

  for (const modifier of modifiers) {
    if (SUPERLATIVES[modifier]) continue;
    if (!lookup.self) return selfRef(lookup);
    const older = modifier === 'older' || modifier === 'big';
    people = people.filter((person) => (older ? person.dob < lookup.self.dob : person.dob > lookup.self.dob));
  }

  if (!people.length) {
    const type = types[0][0].toUpperCase() + types[0].slice(1);
    const settings = gender ? `“${type}” and “${gender}”` : `“${type}”`;
    return fail(`I couldn’t find “${label}” in your family. Try a name, or check the profile settings for ${settings}.`);
  }

  const superlative = modifiers.map((modifier) => SUPERLATIVES[modifier]).find(Boolean);
  if (superlative && !plural) {
    const dobs = people.map((person) => person.dob).sort();
    const dob = superlative === 'oldest' ? dobs[0] : dobs.at(-1);
    const picked = people.filter((person) => person.dob === dob);
    if (picked.length > 1) return fail(`${listNames(picked)} share a birth date. Please use a name.`);
    return { ids: [picked[0].id], label, superlative, pool: people.map((person) => person.id) };
  }

  if (!plural && people.length > 1) {
    return fail(`You have more than one "${display(word)}": ${listNames(people)}. Please ask using a name.`);
  }
  return { ids: people.map((person) => person.id), label, group: plural };
}

function pronounRef(lookup, refs, word) {
  const gender = PRONOUNS[word];
  const antecedent = refs.findLast((ref) => {
    if (ref.isSelf) return false;
    if (!gender) return true;
    return ref.ids.length === 1 && lookup.family.find((person) => person.id === ref.ids[0])?.gender === gender;
  });
  return antecedent
    ? { ...antecedent, superlative: undefined }
    : { ids: [], label: word, problem: `Who do you mean by "${word}"? Please use their name.` };
}

function allowedModifiers(determiner, modifiers, entry) {
  return modifiers.every((modifier) => {
    if (modifier === 'whole' || modifier === 'entire') return false;
    if (!entry) return false;
    if (SUPERLATIVES[modifier]) return determiner !== null;
    return determiner === 'my' || determiner === 'our';
  });
}

// Reads one mention starting at `start`. Returns { ref, end, owns } or null.
function readMention(lookup, words, start, refs, literal) {
  const { names, nameLength } = lookup;
  const nameAt = (index) => (literal.has(index) ? null : longestMatch(words, index, names, nameLength));
  const asName = (match, from) => ({ ref: nameRef(lookup, match.key), end: from + match.length, owns: match.owns });

  const direct = nameAt(start);
  if (direct) return asName(direct, start);

  const first = words[start].word;
  const determiner = ['my', 'our', 'the'].includes(first) ? first : null;
  let index = determiner ? start + 1 : start;
  const modifiers = [];
  while (words[index] && MODIFIERS.has(words[index].word) && !words[index].owns) {
    modifiers.push(words[index].word);
    index += 1;
  }

  if (words[index]) {
    const name = nameAt(index);
    if (name && (determiner === 'my' || determiner === 'our') && !modifiers.length) return asName(name, index);

    const group = longestMatch(words, index, GROUP_MAP, 3);
    const isMember = group?.key === 'family' && words[index + 1]?.word === 'member';
    if (group && !isMember && modifiers.every((modifier) => modifier === 'whole' || modifier === 'entire')) {
      return { ref: groupRef(lookup, group.key), end: index + group.length, owns: group.owns };
    }

    const entry = RELATIONS.get(words[index].word);
    if (entry && allowedModifiers(determiner, modifiers, entry)) {
      const { owns, word } = words[index];
      // "my sister Amy" is one person when Amy really is saved as a sister.
      const appositive = !owns && !entry.plural && words[index + 1] ? nameAt(index + 1) : null;
      if (appositive) {
        const people = names.get(appositive.key);
        if (people.length === 1 && matchesRelation(people[0], entry)) return asName(appositive, index + 1);
        if (people.length === 1 && !appositive.owns) {
          const problem = `${people[0].name} isn't saved as your "${display(word)}". Check their relationship, or ask using just the name.`;
          return { ref: { ids: [], label: word, problem }, end: index + 1 + appositive.length, owns: false };
        }
      }
      return { ref: relationRef(lookup, word, modifiers), end: index + 1, owns };
    }
  }

  if (first === 'my') return { ref: selfRef(lookup), end: start + 1, owns: true };
  if (SELF_WORDS.has(first)) return { ref: selfRef(lookup), end: start + 1, owns: words[start].owns };
  if (Object.hasOwn(PRONOUNS, first)) {
    return { ref: pronounRef(lookup, refs, first), end: start + 1, owns: first === 'his' || first === 'their' };
  }
  return null;
}

function read(lookup, words, literal) {
  const output = [];
  const refs = [];
  const events = [];
  const unread = [];

  for (let index = 0; index < words.length;) {
    const { word, raw } = words[index];

    const event = longestMatch(words, index, lookup.events, lookup.eventLength);
    if (event) {
      output.push(`~${events.length}`);
      events.push({ title: event.key, matches: lookup.events.get(event.key) });
      index += event.length;
      continue;
    }

    // "all of my kids" / "both my parents" mean the same as without "all" / "both".
    if ((word === 'all' || word === 'both') && !longestMatch(words, index, GROUP_MAP, 3)) {
      const next = words[index + 1]?.word === 'of' ? index + 2 : index + 1;
      const follower = words[next]?.word;
      if (follower === 'my' || follower === 'our' || RELATIONS.has(follower)) {
        index = next;
        continue;
      }
    }

    const mention = readMention(lookup, words, index, refs, literal);
    if (!mention) {
      output.push(raw);
      unread.push(word);
      index += 1;
      continue;
    }

    // "everyone in my family" is a single group.
    const previous = refs.at(-1);
    const joiner = output.at(-1);
    if (mention.ref.everyone && previous?.everyone && (joiner === 'in' || joiner === 'of')) {
      output.pop();
    } else {
      output.push(`@${refs.length}${mention.owns ? "'s" : ''}`);
      refs.push(mention.ref);
    }
    index = mention.end;
  }

  const skeleton = output.join(' ')
    .replace(/(@\d+(?:'s)?) , (?=@)/g, '$1 and ')
    .replace(/ ?, ?/g, ' ')
    .trim();
  return { skeleton, refs, events, unread };
}

/** All plausible readings of the question; usually exactly one. */
export function readQuestion(text, family) {
  const lookup = createLookup(family);
  const words = text.replace(/,/g, ' , ').split(/\s+/).filter(Boolean).map(splitWord);
  const unclear = words
    .map((item, index) => (GRAMMAR_WORDS.has(item.word) && lookup.names.has(item.word) ? index : -1))
    .filter((index) => index >= 0)
    .slice(0, 6);

  return Array.from({ length: 2 ** unclear.length }, (_, mask) => (
    read(lookup, words, new Set(unclear.filter((__, bit) => mask & (1 << bit))))
  ));
}
