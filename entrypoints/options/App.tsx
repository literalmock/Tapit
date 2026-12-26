import { useEffect, useRef, useState } from 'react';
import { normalize } from '@/lib/match';
import { EMPTY_PROFILE, FIELDS, type CustomAnswer, type Profile } from '@/lib/profile';
import { mergeImport, type Imported } from '@/lib/resume';
import { saveProfile, watch } from '@/lib/storage';
import { EMPTY_EXPERIENCE, EMPTY_PROJECT } from '@/lib/entries';
import AiSection from './AiSection';
import BackupSection from './BackupSection';
import DraftSection from './DraftSection';
import EntryList from './EntryList';
import MissedSection from './MissedSection';
import ResumeSection from './ResumeSection';

const GROUPS = [...new Set(FIELDS.map((f) => f.group))];

type Props = { initial: Profile; resumeName?: string; groqKey: string };

export default function App({ initial, resumeName, groqKey }: Props) {
  const [profile, setProfile] = useState(initial);
  const [status, setStatus] = useState('Changes save automatically.');

  // An import can finish after the user has edited something, so it needs the newest version.
  const latest = useRef(initial);

  // Answers saved from a form arrive while this page is in the background. When it has focus, changes
  // are the user's own typing.
  useEffect(
    () =>
      watch('profile', (value) => {
        if (document.hasFocus()) return;
        latest.current = { ...EMPTY_PROFILE, ...value };
        setProfile(latest.current);
      }),
    [],
  );

  function update(next: Profile) {
    latest.current = next;
    setProfile(next);
    saveProfile(next).then(
      () => setStatus('Saved.'),
      (error) => setStatus(`Could not save: ${error}`),
    );
  }

  function importResume(found: Imported): number {
    const merged = mergeImport(latest.current, found);
    if (merged.added > 0) update(merged.profile);
    return merged.added;
  }

  const setAnswer = (index: number, change: Partial<CustomAnswer>) =>
    update({ ...profile, answers: profile.answers.map((a, i) => (i === index ? { ...a, ...change } : a)) });

  return (
    <main>
      <header>
        <img src="/icon/96.png" alt="" width="56" height="56" />
        <h1>Your details</h1>
        <p>Stored in this browser. Click the toolbar icon or press Alt+Shift+F on any form to fill it.</p>
        <p role="status">{status}</p>
      </header>

      <ResumeSection initial={resumeName} onImport={importResume} />

      <MissedSection
        onAnswer={(question, answer) => {
          const others = latest.current.answers.filter((a) => normalize(a.question) !== normalize(question));
          update({ ...latest.current, answers: [...others, { question, answer }] });
        }}
      />

      {GROUPS.map((group) => (
        <section key={group}>
          <h2>{group}</h2>
          <div className="grid">
            {FIELDS.filter((f) => f.group === group).map((field) => {
              const props = {
                value: profile.values[field.key] ?? '',
                onChange: (e: { target: { value: string } }) =>
                  update({ ...profile, values: { ...profile.values, [field.key]: e.target.value } }),
              };
              return (
                <label key={field.key} className={'type' in field && field.type === 'textarea' ? 'wide' : undefined}>
                  {field.label}
                  {'options' in field ? (
                    <select {...props}>
                      <option value="">Leave blank</option>
                      {field.options.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  ) : 'type' in field && field.type === 'textarea' ? (
                    <textarea {...props} rows={3} placeholder={'placeholder' in field ? field.placeholder : undefined} />
                  ) : (
                    <input
                      {...props}
                      type={'type' in field ? field.type : 'text'}
                      placeholder={'placeholder' in field ? field.placeholder : undefined}
                    />
                  )}
                </label>
              );
            })}
          </div>
        </section>
      ))}

      <EntryList
        title="Internships and jobs"
        help="Fills work experience sections, most recent first."
        noun="experience"
        blank={EMPTY_EXPERIENCE}
        fields={[
          { key: 'title', label: 'Job title' },
          { key: 'company', label: 'Company' },
          { key: 'location', label: 'Location' },
          { key: 'start', label: 'Start date', type: 'date' },
          { key: 'end', label: 'End date', type: 'date' },
          { key: 'current', label: 'I currently work here', type: 'checkbox' },
          { key: 'description', label: 'Description', type: 'textarea' },
        ]}
        entries={profile.experiences}
        onChange={(experiences) => update({ ...profile, experiences })}
      />

      <EntryList
        title="Projects"
        help="Fills project sections in the order listed here."
        noun="project"
        blank={EMPTY_PROJECT}
        fields={[
          { key: 'name', label: 'Project name' },
          { key: 'role', label: 'Your role' },
          { key: 'url', label: 'Link', type: 'url' },
          { key: 'technologies', label: 'Technologies' },
          { key: 'start', label: 'Start date', type: 'date' },
          { key: 'end', label: 'End date', type: 'date' },
          { key: 'description', label: 'Description', type: 'textarea' },
        ]}
        entries={profile.projects}
        onChange={(projects) => update({ ...profile, projects })}
      />

      <section>
        <h2>Saved answers</h2>
        <p>
          Paste a question as the form words it, and it is filled whenever it appears again. With AI matching on,
          reworded versions are recognised too.
        </p>
        {profile.answers.map((item, i) => (
          <div className="answer" key={i}>
            <label>
              Question
              <input value={item.question} onChange={(e) => setAnswer(i, { question: e.target.value })} />
            </label>
            <label>
              Answer
              <textarea rows={1} value={item.answer} onChange={(e) => setAnswer(i, { answer: e.target.value })} />
            </label>
            <button
              type="button"
              aria-label={`Remove answer ${i + 1}`}
              onClick={() => update({ ...profile, answers: profile.answers.filter((_, j) => j !== i) })}
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => update({ ...profile, answers: [...profile.answers, { question: '', answer: '' }] })}
        >
          Add answer
        </button>
      </section>

      <AiSection initial={groqKey} />
      <DraftSection profile={profile} onAboutMe={(aboutMe) => update({ ...profile, aboutMe })} />
      <BackupSection />
    </main>
  );
}
