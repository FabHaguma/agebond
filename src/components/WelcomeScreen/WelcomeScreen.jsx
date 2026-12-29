import { LockKeyhole, UserRoundPlus } from 'lucide-react';
import { MemberForm } from '../../sections/FamilyPanel/MemberForm';
import portrait from '../../assets/family-portrait.webp';
import styles from './WelcomeScreen.module.css';

export function WelcomeScreen({ onSave }) {
  return (
    <main className={styles.welcome}>
      <section className={styles.story}>
        <h1>Your family,<br /><em>through <span>time.
          <svg aria-hidden="true" viewBox="0 0 175 18" fill="none" preserveAspectRatio="none">
            <path d="M2 13Q76 -7 169 7Q179 10 170 12Q74 6 5 17Q-2 17 2 13Z" fill="#ffb338" />
          </svg>
        </span></em></h1>
        <p>Compare ages, discover milestones, and see how old everyone was on the days that matter.</p>
        <img className={styles.portrait} src={portrait} width="1817" height="866" alt="" />
      </section>
      <section className={`card ${styles.profile}`} aria-labelledby="profile-heading">
        <div className="tile"><UserRoundPlus size={25} /></div>
        <h2 id="profile-heading">Let’s start with you</h2>
        <p className={styles.intro}>Create your profile, then add your family.</p>
        <MemberForm self welcome onSave={onSave} />
        <p className={styles.privacy}><LockKeyhole size={15} /> Your details stay in this browser.</p>
      </section>
    </main>
  );
}
