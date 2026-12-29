import { useState } from 'react';
import { CalendarPlus, ChevronDown, Pencil, Plus, Trash2, UsersRound } from 'lucide-react';
import { format, isValid, parseISO } from 'date-fns';
import { Dialog } from '../../components/Dialog';
import { MemberForm } from './MemberForm';
import { ageOn } from '../../utils/ageMath';
import { formatRelationshipForDisplay } from '../../utils/genderHelper';
import styles from './FamilyPanel.module.css';

function displayDate(iso) {
  const date = parseISO(iso || '');
  return isValid(date) ? format(date, 'MMM d, yyyy') : 'Check date';
}

function EventForm({ family, member, onSave }) {
  function submit(e) {
    e.preventDefault();
    const { id, title, date } = Object.fromEntries(new FormData(e.currentTarget));
    onSave(id, title, date);
  }
  return (
    <form className="stack" onSubmit={submit}>
      <label>Family member
        <select name="id" defaultValue={member?.id} required>
          {family.map(p => <option key={p.id} value={p.id}>{p.name} ({formatRelationshipForDisplay(p)})</option>)}
        </select>
      </label>
      <label>Event name
        <input name="title" required maxLength={100} pattern=".*\S.*" placeholder="e.g. Graduation" />
      </label>
      <label>Event date
        <input name="date" type="date" required min="1000-01-01" max="9999-12-31" />
      </label>
      <button type="submit" className="primary">Save event</button>
    </form>
  );
}

export function FamilyPanel({ model, editing, setEditing }) {
  const { family } = model;
  const [expanded, setExpanded] = useState(null);
  const { kind, member, event } = editing ?? {};
  const hasSelf = family.some(p => p.relationship === 'self');
  const self = member ? member.relationship === 'self' : !hasSelf;
  const close = () => setEditing(null);

  function remove() {
    if (event) model.removeEvent(member.id, event.id);
    else model.removeMember(member.id);
    close();
  }

  return (
    <section className={`card ${styles.panel}`} aria-labelledby="family-heading">
      <div className="row">
        <h2 id="family-heading"><UsersRound size={22} /> People <span>{family.length}</span></h2>
        <button className="text-button" onClick={() => setEditing({ kind: 'member' })}>
          <Plus size={18} /> {hasSelf ? 'Add person' : 'Add yourself'}
        </button>
      </div>
      {family.map((person, i) => {
        const open = expanded === person.id;
        const age = ageOn(person.dob);
        return (
          <div className={styles.member} key={person.id}>
            <button className={styles.person} aria-expanded={open} onClick={() => setExpanded(open ? null : person.id)}>
              <span className={styles.avatar} data-color={i % 5} aria-hidden="true">
                {person.name.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('')}
              </span>
              <span className={styles.identity}>
                <strong>{person.name}</strong>
                <small>{formatRelationshipForDisplay(person)} · {displayDate(person.dob)}</small>
              </span>
              <span className={styles.age}>{!(age >= 0) ? '—' : age || '< 1'} <small>yr</small></span>
              <ChevronDown size={17} />
            </button>
            {open && (
              <div className={styles.detail}>
                <div className="row">
                  <button className="text-button" onClick={() => setEditing({ kind: 'member', member: person })}>
                    <Pencil size={15} /> Edit profile
                  </button>
                  <button className="icon-button danger" aria-label={`Remove ${person.name}`}
                    onClick={() => setEditing({ kind: 'remove', member: person })}><Trash2 size={17} /></button>
                </div>
                {person.events.map(evt => (
                  <div className={`row ${styles.event}`} key={evt.id}>
                    <span>{evt.title || evt.name}<small>{displayDate(evt.date)}</small></span>
                    <button className="icon-button danger" aria-label={`Remove ${evt.title || evt.name}`}
                      onClick={() => setEditing({ kind: 'remove', member: person, event: evt })}><Trash2 size={16} /></button>
                  </div>
                ))}
                <button className="text-button" onClick={() => setEditing({ kind: 'event', member: person })}>
                  <CalendarPlus size={16} /> Add event
                </button>
              </div>
            )}
          </div>
        );
      })}
      <button className={`outline ${styles.addEvent}`} onClick={() => setEditing({ kind: 'event' })}>
        <CalendarPlus size={18} /> Add an event
      </button>
      {kind === 'member' && (
        <Dialog title={member ? 'Edit profile' : self ? 'Add yourself' : 'Add a family member'} onClose={close}>
          <MemberForm member={member} self={self} onSave={data => { model.saveMember(data); close(); }} />
        </Dialog>
      )}
      {kind === 'event' && (
        <Dialog title="Add an event" onClose={close}>
          <EventForm family={family} member={member} onSave={(id, title, date) => {
            model.addEvent(id, title, date);
            setExpanded(id);
            close();
          }} />
        </Dialog>
      )}
      {kind === 'remove' && (
        <Dialog title={event ? 'Remove event?' : 'Remove profile?'} onClose={close}>
          <p>{event ? `Remove “${event.title || event.name}” from ${member.name}’s events?`
            : `This will remove ${member.name} and all their events.`} This can’t be undone.</p>
          <div className="row">
            <button className="outline" onClick={close}>Cancel</button>
            <button className="primary" style={{ background: 'var(--danger)' }} onClick={remove}>Remove</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
