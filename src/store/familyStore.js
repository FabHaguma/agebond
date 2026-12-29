import { createStore } from 'zustand';
import { persist } from 'zustand/middleware';
import { v4 as uuid } from 'uuid';

export const RELATIONSHIP_TYPES = [
  'parent', 'child', 'sibling', 'spouse', 'partner',
  'grandparent', 'grandchild',
  'uncle', 'aunt', 'cousin', 'nephew', 'niece',
  'stepparent', 'stepchild', 'stepsibling',
  'in-law', 'friend', 'other',
];

// Older profiles could have a gendered label instead of the two separate fields.
const oldRelationships = {
  mother: ['parent', 'Female'], father: ['parent', 'Male'],
  daughter: ['child', 'Female'], son: ['child', 'Male'],
  sister: ['sibling', 'Female'], brother: ['sibling', 'Male'],
  grandmother: ['grandparent', 'Female'], grandfather: ['grandparent', 'Male'],
  granddaughter: ['grandchild', 'Female'], grandson: ['grandchild', 'Male'],
  wife: ['spouse', 'Female'], husband: ['spouse', 'Male'],
};

function restoreMember(member) {
  const legacy = oldRelationships[member.relationship];
  return {
    ...member,
    events: member.events ?? [],
    relationship: legacy?.[0] || member.relationship || (member.id === 'you' ? 'self' : 'other'),
    gender: legacy?.[1] || member.gender || 'Male',
  };
}

const familyState = (initialFamily) => (set) => {
  function changeMember(id, update) {
    set(({ family }) => ({
      family: family.map(member => member.id === id ? update(member) : member),
    }));
  }

  return {
    family: initialFamily,
    saveMember({ id, name, dob, relationship, gender }) {
      const fields = { name: name.trim(), dob, relationship, gender };
      set(({ family }) => {
        if (relationship === 'self' && family.some(m => m.relationship === 'self' && m.id !== id)) {
          throw new Error('You already have a profile.');
        }
        return {
          family: id
            ? family.map(m => m.id === id ? { ...m, ...fields } : m)
            : [...family, { id: uuid(), ...fields, events: [] }],
        };
      });
    },
    removeMember(id) {
      set(({ family }) => ({ family: family.filter(member => member.id !== id) }));
    },
    addEvent(memberId, title, date) {
      const event = { id: uuid(), title: title.trim(), date };
      changeMember(memberId, member => ({ ...member, events: [...member.events, event] }));
    },
    removeEvent(memberId, id) {
      changeMember(memberId, member => ({ ...member, events: member.events.filter(e => e.id !== id) }));
    },
  };
};

export const familyStore = createStore(persist(familyState([]), {
  name: 'agebond-family-storage',
  partialize: ({ family }) => ({ family }),
  merge(saved, initial) {
    const family = (saved?.family ?? []).map(restoreMember);
    return { ...initial, family };
  },
}));

// A disposable store keeps demo edits entirely separate from the visitor's saved family.
export const createSampleStore = () => createStore(familyState([
  { id: 'maya', name: 'Maya', dob: '1994-04-15', relationship: 'self', gender: 'Female',
    events: [{ id: 'graduation', title: 'Graduation', date: '2016-06-11' }] },
  { id: 'grace', name: 'Grace', dob: '1966-08-24', relationship: 'parent', gender: 'Female',
    events: [{ id: 'wedding', title: 'Wedding', date: '1990-09-22' }] },
  { id: 'james', name: 'James', dob: '1963-02-02', relationship: 'parent', gender: 'Male', events: [] },
  { id: 'leo', name: 'Leo', dob: '1998-10-07', relationship: 'sibling', gender: 'Male', events: [] },
  { id: 'ella', name: 'Ella', dob: '2020-05-27', relationship: 'child', gender: 'Female', events: [] },
]));
