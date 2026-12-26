import { useEffect, useState } from 'react';
import { checkKey, testAi } from '@/lib/ai';
import { clearMatches, loadAiStatus, loadGroqKey, saveAiStatus, saveGroqKey, watch, type AiStatus } from '@/lib/storage';

export default function AiSection({ initial }: { initial: string }) {
  const [key, setKey] = useState(initial);
  const [status, setStatus] = useState(initial ? 'AI matching is on.' : 'AI matching is off.');

  const [last, setLast] = useState<AiStatus>();

  useEffect(() => {
    void loadAiStatus().then(setLast);
    return watch('aiStatus', setLast);
  }, []);

  async function test() {
    const saved = await loadGroqKey();
    if (!saved) return setStatus('Save a key first.');
    setStatus('Asking Groq a test question…');
    try {
      await testAi(saved);
      await saveAiStatus(true, 'Working. The test question was matched correctly.');
      setStatus('AI matching works.');
    } catch (error) {
      await saveAiStatus(false, `${(error as Error).message}.`);
      setStatus('The test failed.');
    }
  }

  async function save() {
    const trimmed = key.trim();
    try {
      if (trimmed) {
        setStatus('Checking key…');
        await checkKey(trimmed);
      }
      await saveGroqKey(trimmed);
      setStatus(trimmed ? 'Key works. AI matching is on.' : 'AI matching is off.');
    } catch (error) {
      setStatus(`Key not saved: ${(error as Error).message}.`);
    }
  }

  return (
    <section>
      <h2>AI matching</h2>
      <p>
        Optional. When a field isn't recognised, its label and choices are sent to Groq along with your saved
        questions. Filling a form never sends your details, experience, projects, answers or resume. Resume import and AI drafts ask you first. Get a free key at{' '}
        <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer">
          console.groq.com
        </a>
        .
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label>
          Groq API key
          <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
        </label>
        <button type="submit">Save key</button>
      </form>
      <p role="status">{status}</p>
      {last && (
        <p>
          <b>{last.ok ? 'Last result' : 'Last problem'}</b> ({new Date(last.time).toLocaleString()}): {last.text}
        </p>
      )}
      <div className="row">
        <button type="button" onClick={test}>
          Test AI
        </button>
        <button type="button" onClick={() => clearMatches().then(() => setStatus('Remembered matches cleared.'))}>
          Forget AI matches
        </button>
      </div>
    </section>
  );
}
