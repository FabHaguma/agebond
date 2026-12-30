import { useState } from 'react';
import { ArrowRight, ArrowUpRight, CakeSlice, CalendarDays, ChevronRight, History, MessageCircle, SlidersHorizontal, UsersRound } from 'lucide-react';
import { answerQuestion } from '../../utils/ageQuestions';
import { reportTrickyQuestion } from '../../utils/trickyQuestions';
import { ageOn, nextBirthday } from '../../utils/ageMath';
import { format, parseISO } from 'date-fns';
import { Guided } from './Guided';
import styles from './QuestionPanel.module.css';

function NextBirthday({ family }) {
  const date = family.map(p => nextBirthday(p.dob)).filter(Boolean).sort()[0];
  if (!date) return null;
  const people = family.filter(p => nextBirthday(p.dob) === date);
  return (
    <aside className={styles.birthday}>
      <span className={styles.cake}><CakeSlice size={27} /></span>
      <div>
        <h3>Next birthday</h3>
        <p>{people.map(p => `${p.name} turns ${ageOn(p.dob, date)}`).join(' · ')} on {format(parseISO(date), 'MMMM d, yyyy')}</p>
      </div>
    </aside>
  );
}

function suggestions(family) {
  const self = family.find(p => p.relationship === 'self');
  const mothers = family.filter(p => p.relationship === 'parent' && p.gender === 'Female');
  const age = self && ageOn(self.dob);
  const milestone = age >= 0 ? Math.min(150, Math.ceil((age + 1) / 10) * 10) : 40;
  return [
    [<History size={18} />, self && mothers.length === 1 ? 'How old was Mom when I was born?'
      : self ? `When will I turn ${milestone}?` : 'Who is the youngest?'],
    [<CalendarDays size={18} />, 'How old will everyone be in 10 years?'],
    family.length > 1 ? [<UsersRound size={18} />, 'Who is the oldest in my family?'] : [<CakeSlice size={18} />, 'Who has the next birthday?'],
  ];
}

export function QuestionPanel({ family, onAdd }) {
  const [guided, setGuided] = useState(false);
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState(null);
  // An answer belongs to a specific set of birthdays and events.
  const result = answer?.family === family ? answer.result : null;
  function show(result) {
    setAnswer(result && { result, family });
  }

  function ask(question) {
    setText(question);
    const result = answerQuestion(question, family);
    if (result.error) reportTrickyQuestion(question, result);
    show(result);
  }

  function tryGuided() {
    reportTrickyQuestion(text, result, true);
    setGuided(true);
    show(null);
  }

  return (
    <div className={styles.column}>
      <section className={`card ${styles.panel}`} aria-labelledby="question-heading">
        <h2 id="question-heading">Ask a question</h2>
        <div className={styles.modes} role="group" aria-label="Question mode">
          <button aria-pressed={!guided} onClick={() => { setGuided(false); show(null); }}>
            <MessageCircle size={18} /> In English
          </button>
          <button aria-pressed={guided} onClick={() => { setGuided(true); show(null); }}>
            <SlidersHorizontal size={18} /> Guided
          </button>
        </div>
        {guided ? (
          <Guided family={family} onAdd={onAdd} onAnswer={show} />
        ) : (
          <form className={styles.search} onSubmit={e => { e.preventDefault(); ask(text); }}>
            <textarea rows={1} aria-label="Your question" maxLength={350} enterKeyHint="go"
              placeholder={family.some(p => p.relationship === 'self') ? 'e.g. How old am I?' : 'Ask about ages…'}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form.requestSubmit();
                }
              }}
              value={text} onChange={e => { setText(e.target.value); show(null); }} />
            <button className="primary" type="submit">Ask <ArrowRight size={19} /></button>
          </form>
        )}
        <div aria-live="polite" aria-atomic="true">
          {result && (
            <div className={result.error ? styles.hint : styles.answer}>
              <h3>{result.error ? 'Let’s clarify' : 'Answer'}</h3>
              <p>{result.error || result.description}</p>
              {result.error && !guided && (
                <button className="text-button" onClick={tryGuided}>
                  Try Guided <ChevronRight size={17} />
                </button>
              )}
            </div>
          )}
        </div>
        {!guided && (
          <div className={styles.examples}>
            <h3>Try a question</h3>
            {suggestions(family).map(([icon, example]) => (
              <button key={example} type="button" onClick={() => ask(example)}>
                <span>{icon}</span>{example}<ArrowUpRight size={18} />
              </button>
            ))}
          </div>
        )}
      </section>
      <NextBirthday family={family} />
    </div>
  );
}
