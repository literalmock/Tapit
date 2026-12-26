import { useEffect, useState } from 'react';
import { draftFacts } from '@/lib/draft';
import { createMask } from '@/lib/privacy';
import type { Profile } from '@/lib/profile';
import { loadSettings, saveSettings, watch } from '@/lib/storage';

type Props = { profile: Profile; onAboutMe: (text: string) => void };

export default function DraftSection({ profile, onAboutMe }: Props) {
  const [automatic, setAutomatic] = useState(false);

  useEffect(() => {
    void loadSettings().then((s) => setAutomatic(s.autoDraft));
    return watch('settings', (s) => setAutomatic(s?.autoDraft ?? false));
  }, []);

  const aboutMe = profile.aboutMe.trim();
  const shared = [aboutMe && `About me:\n${aboutMe}`, draftFacts(profile)].filter(Boolean).join('\n\n');
  return (
    <section>
      <h2>AI drafts</h2>
      <p>
        After you tap Tapit, big empty boxes get a "Draft with AI" button. Drafts use only what you've saved here, so
        more detail makes better answers. You can then ask for changes, like "add my website". Always read drafts before you submit.
      </p>
      <label>
        About me
        <textarea
          rows={4}
          value={profile.aboutMe}
          placeholder="I'm a backend developer looking for internships. Mention my API work. Keep it simple and confident."
          onChange={(e) => onAboutMe(e.target.value)}
        />
        <small>Your goals, your tone, and what to highlight. Every draft follows this.</small>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={automatic}
          onChange={(e) => {
            setAutomatic(e.target.checked);
            // The text below is the same notice the button shows, so ticking this is agreeing to it.
            void saveSettings(e.target.checked ? { autoDraft: true, draftConsent: true } : { autoDraft: false });
          }}
        />
        Draft automatically when I tap
      </label>
      <p>
        👋 Heads up! With this on, every tap can send Groq the questions, the job details on that page, and everything in
        the preview below. Your name, contact details, date of birth and salary are left out.
      </p>
      <details>
        <summary>Preview what drafts send about you</summary>
        <pre>{createMask(profile).hide(shared) || 'Nothing saved yet.'}</pre>
      </details>
    </section>
  );
}
