// Text clean-up and date phrases for the family question parser (ageQuestions.js).

const pad = (number) => String(number).padStart(2, '0');

/** Returns 'YYYY-MM-DD', or null when there is no such calendar day. */
export function toISO(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const real = year >= 1000 && year <= 9999
    && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? `${year}-${pad(month)}-${pad(day)}` : null;
}

// --- Number words ---------------------------------------------------------

const SMALL = ('zero one two three four five six seven eight nine ten eleven twelve thirteen '
  + 'fourteen fifteen sixteen seventeen eighteen nineteen').split(' ');
const SMALL_ORDINALS = ('zeroth first second third fourth fifth sixth seventh eighth ninth tenth eleventh '
  + 'twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth').split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const TEN_ORDINALS = TENS.map((word) => word.replace(/y$/, 'ieth'));

const ordinal = (number) => {
  const suffix = number % 100 > 10 && number % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][number % 10] ?? 'th';
  return `${number}${suffix}`;
};

const UNIT_WORDS = [...SMALL.slice(1, 10), ...SMALL_ORDINALS.slice(1, 10)].join('|');
const TENS_PHRASE = new RegExp(`\\b(${TENS.join('|')})(?:[ -](${UNIT_WORDS}))?\\b`, 'g');
const SMALL_PHRASE = new RegExp(`\\b(${[...SMALL, ...SMALL_ORDINALS].join('|')})\\b`, 'g');

function digits(text) {
  return text
    .replace(/\b(?:one|a) hundred(th)?\b/g, (_, th) => (th ? '100th' : '100'))
    .replace(TENS_PHRASE, (_, ten, unit) => {
      const base = (TENS.indexOf(ten) + 2) * 10;
      if (!unit) return String(base);
      const nth = SMALL_ORDINALS.indexOf(unit);
      return nth > 0 ? ordinal(base + nth) : String(base + SMALL.indexOf(unit));
    })
    .replace(new RegExp(`\\b(${TEN_ORDINALS.join('|')})\\b`, 'g'), (word) => `${(TEN_ORDINALS.indexOf(word) + 2) * 10}th`)
    .replace(SMALL_PHRASE, (word) => {
      const value = SMALL.indexOf(word);
      return value >= 0 ? String(value) : ordinal(SMALL_ORDINALS.indexOf(word));
    });
}

// --- Normalising ----------------------------------------------------------

/** Lower case, straight apostrophes, expanded contractions, no sentence punctuation. */
export function normalize(text) {
  const plain = String(text ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc\u00b4`]/g, "'")
    .replace(/[?!;:()"\u201c\u201d]/g, ' ')
    .replace(/\./g, '')
    .replace(/\b(what|who|when|how|that|it|he|she)'s\b/g, '$1 is')
    .replace(/\b(what|who|when)s\b/g, '$1 is')
    .replace(/\bi'?m\b/g, 'i am')
    .replace(/'ll\b/g, ' will')
    .replace(/'re\b/g, ' are')
    .replace(/\bgonna\b/g, 'going to')
    .replace(/\b(every(?:one|body)|any(?:one|body))s\b/g, "$1's")
    .replace(/\bwanna\b/g, 'want to')
    .replace(/\bb-?day(s?)\b/g, 'birthday$1')
    .replace(/\byrs?\b/g, 'years')
    .replace(/\bgrown[ -]?up(s?)\b/g, 'grownup$1')
    .replace(/\b(?:cuz|cos|coz)\b/g, 'because');

  return digits(plain)
    .replace(/(?<!\d)-|-(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\bstep (?=(?:mom|mum|mother|dad|father|parent|son|daughter|child|kid|brother|sister|sibling))/g, 'step')
    .replace(/\bgrand (?=(?:ma|pa|mom|mother|dad|father|parent|child|kid|son|daughter))/g, 'grand')
    .replace(/\b(mom|mum|mother|dad|father|parent|brother|sister|son|daughter)(s?) in laws?\b/g, '$1inlaw$2')
    .replace(/\bin laws\b/g, 'inlaws')
    .trim();
}

const LEAD_INS = [
  /^(?:(?:hey|hi|hello|ok|okay|so|and|also|please|lol|haha|hmm|well|but)[, ]+)+/,
  /^(?:(?:can|could|would|will) you (?:please )?(?:tell|show|give) (?:me|us)|(?:tell|show|give) me|do you know|i (?:want|would like|'d like) to know|i wonder|calculate|work out|find out|figure out) /,
];

export function stripPoliteness(text) {
  return LEAD_INS.reduce((result, pattern) => result.replace(pattern, ''), text)
    .replace(/(?:[, ]+(?:please|thanks|thank you|lol|haha|again))+$/, '');
}

// --- Dates ----------------------------------------------------------------

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july',
  'august', 'september', 'october', 'november', 'december'];
const MONTH = `(${MONTH_NAMES.join('|')}|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)`;
const capitalise = (word) => word[0].toUpperCase() + word.slice(1);
const monthNumber = (word) => MONTH_NAMES.findIndex((name) => name.startsWith(word.slice(0, 3))) + 1;

const ON = '(?:(?:on|as of|by) )?';
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?';
const HOLIDAYS = {
  halloween: [10, 31], 'valentine': [2, 14], 'christmas eve': [12, 24], christmas: [12, 25], 'new year eve': [12, 31], 'new year': [1, 1],
};

export function shift(iso, amount, unit) {
  const [year, month, day] = iso.split('-').map(Number);
  if (unit === 'day' || unit === 'week') {
    const moved = new Date(Date.UTC(year, month - 1, day + amount * (unit === 'week' ? 7 : 1)));
    return toISO(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
  }
  const months = amount * ({ month: 1, year: 12, decade: 120 })[unit];
  const lastDay = new Date(Date.UTC(year, month + months, 0));
  return toISO(lastDay.getUTCFullYear(), lastDay.getUTCMonth() + 1, Math.min(day, lastDay.getUTCDate()));
}

// Easter Sunday in the Gregorian calendar (Meeus/Jones/Butcher algorithm, with its usual letters).
function easter(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return toISO(year, Math.floor(n / 31), (n % 31) + 1);
}

export function holiday(today, isPastTense, modifier, name, year) {
  const key = name.replace(/xmas/, 'christmas').replace(/christmas day/, 'christmas').replace(/ sunday$/, '')
    .replace(/new year'?s?/, 'new year').replace(/valentine'?s?/, 'valentine').replace(/ day$/, '');
  const thisYear = Number(today.slice(0, 4));
  const inYear = (value) => (key === 'easter' ? easter(value) : toISO(value, ...HOLIDAYS[key]));
  if (year) return inYear(Number(year));
  if (modifier === 'next') return inYear(inYear(thisYear) > today ? thisYear : thisYear + 1);
  if (modifier === 'last') return inYear(inYear(thisYear) < today ? thisYear : thisYear - 1);
  if (modifier === 'this') return inYear(thisYear);
  if (isPastTense) return inYear(inYear(thisYear) <= today ? thisYear : thisYear - 1);
  return inYear(inYear(thisYear) >= today ? thisYear : thisYear + 1);
}

const amountOf = (word) => (word === 'a' || word === 'an' ? 1 : Number(word));

function relative(today, word, unit, direction) {
  const amount = amountOf(word);
  return amount > 1000 ? null : shift(today, amount * direction, unit);
}

const lastDayOf = (year, month) => new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);

// Seasons follow the calendar months of the northern hemisphere. Like a bare year, a season or a
// month means its last day, and the answer always shows the exact date that was used.
const SEASON_ENDS = { winter: 2, spring: 5, summer: 8, fall: 11, autumn: 11 };

function season(today, way, name) {
  const year = Number(today.slice(0, 4));
  const inYear = (value) => lastDayOf(value, SEASON_ENDS[name]);
  if (way === 'last') return inYear(inYear(year) < today ? year : year - 1);
  return inYear(inYear(year) > today ? year : year + 1);
}

// Each rule is [pattern, (match, today, isPastTense) => 'YYYY-MM-DD' | null | { error }].
const DATE_RULES = [
  [`${ON}(\\d{4})-(\\d{1,2})-(\\d{1,2})`, ([, y, m, d]) => toISO(+y, +m, +d)],
  [`${ON}(\\d{1,2})/(\\d{1,2})/(\\d{4})`, ([, a, b, y]) => {
    if (+a <= 12 && +b <= 12 && +a !== +b) {
      return { error: `Is ${a}/${b}/${y} day/month or month/day? Please write it like "May 1, ${y}".` };
    }
    return +a > 12 ? toISO(+y, +b, +a) : toISO(+y, +a, +b);
  }],
  [`${ON}(?:the )?${DAY}(?: of)? ${MONTH},? (\\d{4})`, ([, d, m, y]) => toISO(+y, monthNumber(m), +d)],
  [`${ON}${MONTH} (?:the )?${DAY},? (\\d{4})`, ([, m, d, y]) => toISO(+y, monthNumber(m), +d)],
  ['(?:at |by )?(?:the )?end of (?:the year )?(\\d{4})', ([, year]) => toISO(+year, 12, 31)],
  ['(?:at |by )?(?:the )?(?:start|beginning) of (?:the year )?(\\d{4})', ([, year]) => toISO(+year, 1, 1)],
  ["(\\d+) (christmas|xmas|new year|easter|halloween)(?:e?s|s'|'s)? ago", ([, count, name], today, isPast) => {
    const latest = holiday(today, isPast, 'last', name);
    return +count > 0 && +count <= 1000 ? `${Number(latest.slice(0, 4)) - count + 1}${latest.slice(4)}` : null;
  }],
  ['(?:(?:in|during|over) )?(?:the )?(last|next) (winter|spring|summer|fall|autumn)', ([, way, name], today) => season(today, way, name)],
  [
    "(?:(?:on|at|by|for|over) )?(?:(next|last|this) )?(christmas eve|christmas(?: day)?|xmas|easter(?: sunday)?|halloween|valentine'?s?(?: day)?|new year'?s? eve|new year'?s?(?: day)?)(?: (?:(?:in|of) )?(\\d{4}))?",
    ([, modifier, name, year], today, isPast) => holiday(today, isPast, modifier, name, year),
  ],
  [
    "in (\\d+|a|an) (day|week|month|year|decade)s?'?(?: time)?(?: from (?:now|today))?",
    ([, amount, unit], today) => relative(today, amount, unit, 1),
  ],
  [
    "(\\d+|a|an) (day|week|month|year|decade)s?'? (from now|from today|later|time|ago)",
    ([, amount, unit, way], today) => relative(today, amount, unit, way === 'ago' ? -1 : 1),
  ],
  ['this (week|month|year)', ([, unit]) => ({
    error: `Which day this ${unit}? Please give a date, such as "on May 1, 2030", or leave it out to use today.`,
  })],
  ['(next|last) (week|month|year)', ([, way, unit], today) => shift(today, way === 'next' ? 1 : -1, unit)],
  ['(tomorrow|yesterday)', ([, word], today) => shift(today, word === 'tomorrow' ? 1 : -1, 'day')],
  // A bare year means the age reached during that year; the answer shows the exact date used.
  ['(?:in|by|during)(?: the year)? (\\d{4})', ([, year]) => toISO(+year, 12, 31)],
  [`(?:on|in|by) ${MONTH} (?:the )?${DAY}`, ([, m, d]) => ({
    error: `Which year? Please ask again with a full date, such as "on ${capitalise(MONTH_NAMES[monthNumber(m) - 1])} ${d}, 2030".`,
  })],
  [`(?:(?:in|by|during|since) |(?<=\\bdue ))(?:the end of )?${MONTH},? (\\d{4})`, ([, month, year]) => (
    +year >= 1000 ? lastDayOf(+year, monthNumber(month)) : null
  )],
  [`(?:on|in|by) ${MONTH}(?: \\d{4})?`, () => ({
    error: 'Please give a full date with day, month and year, such as "May 1, 2030".',
  })],
].map(([source, build]) => [new RegExp(`(?<![\\w@])${source}(?![\\w'])`, 'g'), build]);

const FILLER = /\b(?:right now|just now|now|currently|today|at the moment|at present|at this moment|presently|exactly|actually)\b/g;

/** Pulls at most one date phrase out of normalised text. Returns { text, date? } or { error }. */
export function extractDate(text, today) {
  const isPastTense = /\b(?:was|were|did)\b/.test(text);
  const found = [];
  let rest = text;

  for (const [pattern, build] of DATE_RULES) {
    rest = rest.replace(pattern, (...match) => {
      found.push(build(match, today, isPastTense));
      return ' ';
    });
  }

  if (found.length > 1) return { error: 'Please ask about one date at a time.' };
  const [date] = found;
  if (date?.error) return date;
  if (date === null) return { error: "That doesn't look like a real date. Please check it." };

  return {
    text: rest.replace(FILLER, ' ').replace(/\s+/g, ' ').replace(/^[ ,]+|[ ,]+$/g, ''),
    date,
  };
}
