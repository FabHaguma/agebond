import { useState } from 'react';
import { useStore } from 'zustand';
import { BookOpen, CircleHelp, LogOut, Plus, ShieldCheck, UsersRound } from 'lucide-react';
import { FamilyPanel } from './sections/FamilyPanel/FamilyPanel';
import { QuestionPanel } from './sections/QuestionPanel/QuestionPanel';
import { WelcomeScreen } from './components/WelcomeScreen/WelcomeScreen';
import { Dialog } from './components/Dialog';
import { createSampleStore, familyStore } from './store/familyStore';
import icon from './assets/icon.svg';
import './App.css';

function App() {
  const [sample, setSample] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const model = useStore(sample ?? familyStore);
  const { family } = model;
  const hasFamily = family.length > 0;

  function switchMode() {
    setEditing(null);
    setSample(sample ? null : createSampleStore());
    window.scrollTo(0, 0);
  }

  return (
    <div className="shell">
      <header className="header">
        <div className="brand"><img src={icon} alt="" width="44" height="41" />AgeBond</div>
        <nav aria-label="Help and example">
          <button className="text-button help" aria-label="How it works" onClick={() => setHelpOpen(true)}>
            <CircleHelp size={19} /><span>How it works</span>
          </button>
          {sample ? (
            <button className="outline" onClick={switchMode}><LogOut size={18} /> Exit sample</button>
          ) : hasFamily ? (
            <span className="saved"><ShieldCheck size={18} /> Saved in this browser</span>
          ) : (
            <button className="outline" onClick={switchMode}>
              <UsersRound size={19} /> <span>Try a sample<span className="long-label"> family</span></span>
            </button>
          )}
        </nav>
      </header>

      {!hasFamily ? (
        <WelcomeScreen onSave={model.saveMember} />
      ) : (
        <main className="workspace" key={sample ? 'sample' : 'personal'}>
          <div className="workspace-heading">
            <div className="row">
              <h1>{sample ? 'Sample family' : 'My family'}</h1>
              {!sample && <button className="outline mobile-add" onClick={() => setEditing({ kind: 'member' })}>
                <Plus size={17} /> {family.some(p => p.relationship === 'self') ? 'Add person' : 'Add yourself'}
              </button>}
            </div>
            {sample && <p>Try any question or edit a profile. Sample changes are temporary.</p>}
          </div>
          <div className="panels">
            <FamilyPanel model={model} editing={editing} setEditing={setEditing} />
            <QuestionPanel family={family} onAdd={kind => setEditing({ kind })} />
          </div>
        </main>
      )}

      {helpOpen && (
        <Dialog title="How AgeBond works" onClose={() => setHelpOpen(false)}>
          <div className="guide">
            <section><UsersRound /><div>
              <h3>Build your family</h3>
              <p>Start with yourself. Add relatives and their birthdays, then save events like a wedding or graduation.</p>
            </div></section>
            <section><BookOpen /><div>
              <h3>Ask in English or use Guided</h3>
              <p>Try “How old was Mom when I was born?” Use names if two people share a relationship. Guided lets you choose people, dates and events directly.</p>
              <p>AgeBond counts completed years. In non-leap years, February 29 birthdays count on March 1.</p>
            </div></section>
            <section><ShieldCheck /><div>
              <h3>Keep your details local</h3>
              <p>Questions are calculated here. Family profiles stay in this browser, so clearing site data will erase them. Sample changes disappear when you exit.</p>
              <p>If AgeBond can’t answer an English question, the text you typed is sent to us, including any names in it, so we can improve the app.</p>
            </div></section>
          </div>
          <button className="primary" onClick={() => setHelpOpen(false)}>Got it</button>
          {hasFamily && !sample && (
            <button className="text-button" onClick={() => { setHelpOpen(false); switchMode(); }}>
              <UsersRound size={18} /> Try a sample family
            </button>
          )}
        </Dialog>
      )}
    </div>
  );
}

export default App;
