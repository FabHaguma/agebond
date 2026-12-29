// The order of the person fields is also the order expected by calculateAge.
export const QUERY_TEMPLATES = [
  { name: 'Age milestone', type: 'birthday', label: 'When will someone reach a certain age?', people: ['Person'], age: true },
  { name: 'Age gap', type: 'gap', label: 'What is the age gap between two people?', people: ['First person', 'Second person'] },
  { name: 'Age on a birthday', type: 'atBirthday', label: 'How old will someone be on another person’s birthday?', people: ['Whose age?', 'Whose birthday?'], age: true },
  { name: 'Age at birth', type: 'atBirthday', label: 'How old was someone when another person was born?', people: ['Whose age?', 'Who was born?'] },
  { name: 'Ages on a date', type: 'ages', label: 'How old will everyone be on a date?', date: true },
  { name: 'Next birthday', type: 'nextBirthday', label: 'Who has the next birthday?' },
  { name: 'Match a current age', type: 'sameAge', label: 'When will someone reach another person’s current age?', people: ['Person', 'Whose current age?'] },
  { name: 'Age at an event', type: 'atEvent', label: 'How old was someone at a family event?', people: ['Person'], event: true },
  { name: 'Match age at an event', type: 'sameAge', label: 'When will someone reach another person’s age at an event?', people: ['Person', 'Whose age at the event?'], event: true },
  { name: 'Two ages vs. one', type: 'combined', label: 'When will two ages add up to a third person’s age?', people: ['First person', 'Second person', 'Compare with'] },
  { name: 'Twice the age', type: 'twice', label: 'When will someone be twice another person’s age?', people: ['Older person', 'Younger person'] },
  { name: 'Oldest person', type: 'oldest', label: 'Who is the oldest?' },
  { name: 'Youngest person', type: 'youngest', label: 'Who is the youngest?' },
  { name: 'Average age', type: 'average', label: 'What is the average age of the family?' },
  { name: 'Total age', type: 'total', label: 'What is the family’s combined age?' },
];
