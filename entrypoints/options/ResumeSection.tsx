import { useRef, useState } from 'react';
import { extractResume } from '@/lib/ai';
import type { Resume } from '@/lib/profile';
import { findContacts, redact, type Imported } from '@/lib/resume';
import { loadGroqKey, loadResume, removeResume, saveResume } from '@/lib/storage';

const MAX_MB = 5; // Extension storage holds 10 MB, and encoding adds a third.

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

type Props = {
  initial?: string;
  /** Saves what was found and returns how many details were new. */
  onImport: (found: Imported) => number;
};

export default function ResumeSection({ initial, onImport }: Props) {
  const [name, setName] = useState(initial);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const consent = useRef<HTMLDialogElement>(null);

  async function choose(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) return setStatus(`That file is over ${MAX_MB} MB. Choose a smaller one.`);
    try {
      const resume: Resume = { name: file.name, type: file.type, base64: await toBase64(file) };
      await saveResume(resume);
      setName(file.name);
      setStatus('Resume saved.');
    } catch (error) {
      setStatus(`Could not save the resume: ${error}`);
    }
  }

  async function start() {
    if (await loadGroqKey()) consent.current?.showModal();
    else await importDetails('');
  }

  async function importDetails(apiKey: string) {
    setBusy(true);
    setStatus('Reading your resume…');
    try {
      const resume = await loadResume();
      if (!resume) throw new Error('Choose a resume first');
      // Loaded on demand, because the PDF reader is large.
      const { readDocument } = await import('@/lib/document');
      const { text, links } = await readDocument(resume);
      const found: Imported = { values: findContacts(text, links), experiences: [], projects: [] };

      let note = 'Add a Groq key below to also import internships, projects, skills and achievements.';
      if (apiKey) {
        try {
          const { text: safeText, restore } = redact(text);
          const extra = await extractResume(apiKey, safeText, restore);
          found.values = { ...extra.values, ...found.values };
          found.experiences = extra.experiences;
          found.projects = extra.projects;
          note = 'Please check them. Resumes usually give only months, so days are set to the 1st.';
        } catch (error) {
          note = `Only contact details were imported: ${(error as Error).message}.`;
        }
      }
      const added = onImport(found);
      setStatus(`${added === 0 ? 'Nothing new to add' : `Added ${added} new ${added === 1 ? 'detail' : 'details'}`}. ${note}`);
    } catch (error) {
      setStatus(`Could not import: ${(error as Error).message}.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>Resume</h2>
      <p>Attached to resume or CV upload fields. Some sites upload it as soon as it is attached.</p>
      {name && (
        <div className="row">
          <span>{name}</span>
          <button type="button" className="primary" disabled={busy} onClick={start}>
            Fill my details from this resume
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              await removeResume();
              setName(undefined);
              setStatus('Resume removed.');
            }}
          >
            Remove
          </button>
        </div>
      )}
      <label>
        {name ? 'Replace resume' : 'Choose resume'}
        <input type="file" accept=".pdf,.docx,.doc,.rtf,.txt,.odt" onChange={(e) => choose(e.target.files?.[0])} />
      </label>
      <p role="status">{status}</p>

      <dialog
        ref={consent}
        aria-labelledby="consent-title"
        onClose={async (e) => {
          const dialog = e.currentTarget;
          const agreed = dialog.returnValue === 'send';
          dialog.returnValue = '';
          if (agreed) await importDetails(await loadGroqKey());
          else setStatus('Nothing was sent.');
        }}
      >
        <form method="dialog">
          <h2 id="consent-title">👋 Heads up!</h2>
          <p>
            To read your resume, we'll send its text to Groq using your own API key. It goes straight from your browser
            to them; we never see it.
          </p>
          <p>Your email, phone number and links are taken out first. Everything else is sent, including your name, jobs and projects.</p>
          <div className="row">
            <button value="send" className="primary">
              Send and import
            </button>
            <button value="">Cancel</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
