import { useState } from 'react';
import { ArrowRight, Check, Mars, UserRound, Venus } from 'lucide-react';
import { RELATIONSHIP_TYPES } from '../../store/familyStore';
import { todayISO } from '../../utils/ageMath';

export function MemberForm({ member, self = false, onSave, welcome = false }) {
  const [error, setError] = useState('');
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (!data.name.trim()) return setError('Enter a name or nickname.');
    try {
      onSave({ ...data, id: member?.id, relationship: self ? 'self' : data.relationship });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label>
        {self ? 'Your name' : 'Name'}
        <span className="field-icon">
          <UserRound size={19} />
          <input name="name" required maxLength={80} autoComplete={self ? 'given-name' : 'off'}
            defaultValue={member?.name} placeholder={self ? 'Enter your first name' : 'Enter a name'} />
        </span>
      </label>
      <label>
        Date of birth
        <input type="date" name="dob" min="1000-01-01" max={todayISO()} required
          defaultValue={member?.dob} autoComplete={self ? 'bday' : 'off'} />
      </label>
      {!self && (
        <label>
          Relationship to you
          <select name="relationship" required defaultValue={member?.relationship ?? ''}>
            <option value="" disabled>Choose a relationship</option>
            {RELATIONSHIP_TYPES.map(r => <option key={r} value={r}>{r[0].toUpperCase() + r.slice(1)}</option>)}
          </select>
        </label>
      )}
      <fieldset>
        <legend>Gender</legend>
        <div className="options">
          {['Male', 'Female'].map(gender => (
            <label key={gender}>
              <input name="gender" type="radio" value={gender} required defaultChecked={member?.gender === gender} />
              {gender === 'Male' ? <Mars size={20} /> : <Venus size={20} />}
              {gender}
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" type="submit">
        {member ? 'Save changes' : self ? 'Create my profile' : 'Add family member'}
        {welcome ? <ArrowRight size={20} /> : <Check size={19} />}
      </button>
    </form>
  );
}
