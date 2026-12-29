import { useState } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { calculateAge, todayISO } from '../../utils/ageMath';
import { QUERY_TEMPLATES } from '../../utils/queryTemplates';
import { formatRelationshipForDisplay } from '../../utils/genderHelper';
import styles from './QuestionPanel.module.css';

export function Guided({ family, onAdd, onAnswer }) {
  const [index, setIndex] = useState(0);
  const template = QUERY_TEMPLATES[index];
  const { type, people, event, age, date } = template;
  const requiredPeople = people?.length ?? (type === 'total' ? 2 : 1);
  const needsPerson = family.length < requiredPeople;
  const needsEvent = event && !family.some(p => p.events.length);
  const blocked = needsPerson || needsEvent;
  // Default the birthday comparison to an older person watching a younger one grow up.
  const byAge = [...family].sort((a, b) => a.dob.localeCompare(b.dob));
  const defaults = ['atBirthday', 'twice'].includes(type) ? [byAge[0], byAge.at(-1)]
    : type === 'combined' ? [byAge.at(-1), byAge.at(-2), byAge[0]] : family;

  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    onAnswer(calculateAge({
      type,
      ids: people ? form.getAll('person') : family.map(p => p.id),
      age: Number(form.get('age')),
      date: form.get('date'),
      eventId: form.get('eventId'),
    }, family));
  }

  return (
    <form className="stack" onSubmit={submit} onChange={() => onAnswer(null)}>
      <label>Choose a question
        <select value={index} aria-describedby="question-detail" onChange={e => setIndex(Number(e.target.value))}>
          {QUERY_TEMPLATES.map((q, i) => <option key={i} value={i}>{q.name}</option>)}
        </select>
      </label>
      <p className={styles.question} id="question-detail">{template.label}</p>
      {blocked ? (
        <div className={styles.hint}>
          <p>{needsPerson ? `This question needs ${requiredPeople} family members.` : 'Save a family event to use this question.'}</p>
          <button type="button" className="text-button" onClick={() => onAdd(needsPerson ? 'member' : 'event')}>
            <Plus size={17} />{needsPerson ? 'Add person' : 'Add an event'}
          </button>
        </div>
      ) : (
        <>
          <div className={styles.fields} key={index}>
            {people?.map((label, i) => (
              <label key={label}>{label}
                <select name="person" required defaultValue={defaults[i].id}>
                  {family.map(p => <option key={p.id} value={p.id}>{p.name} ({formatRelationshipForDisplay(p)})</option>)}
                </select>
              </label>
            ))}
            {age && (
              <label>{type === 'atBirthday' ? 'Turning age' : 'Age in years'}
                <input name="age" type="number" inputMode="numeric" min="0" max="150" defaultValue="18" required />
              </label>
            )}
            {date && (
              <label>Date
                <input type="date" name="date" required min="1000-01-01" max="9999-12-31" defaultValue={todayISO()} />
              </label>
            )}
            {event && (
              <label>Family event
                <select name="eventId" required>
                  {family.flatMap(p => p.events.map(ev => (
                    <option value={ev.id} key={ev.id}>{p.name} · {ev.title || ev.name} ({ev.date})</option>
                  )))}
                </select>
              </label>
            )}
          </div>
          <button className="primary" type="submit">Calculate <ArrowRight size={19} /></button>
        </>
      )}
    </form>
  );
}
