import { useState } from 'react';
import { createBackup, parseBackup } from '@/lib/backup';
import { isEmpty } from '@/lib/profile';
import { loadProfile, loadResume, saveProfile, saveResume } from '@/lib/storage';

export default function BackupSection() {
  const [status, setStatus] = useState('');

  async function exportFile() {
    try {
      const backup = createBackup({ profile: await loadProfile(), resume: await loadResume() });
      const url = URL.createObjectURL(new Blob([backup], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `tapit-details-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setStatus('Details exported.');
    } catch (error) {
      setStatus(`Could not export: ${(error as Error).message}.`);
    }
  }

  async function importFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const { profile, resume } = parseBackup(await file.text());
      if (!isEmpty(await loadProfile()) && !confirm('Replace the details saved in this browser with this file?')) {
        setStatus('Nothing was changed.');
        return;
      }
      if (resume) await saveResume(resume);
      await saveProfile(profile);
      location.reload();
    } catch (error) {
      setStatus(`Could not import: ${(error as Error).message}.`);
    } finally {
      input.value = ''; // So the same file can be chosen again.
    }
  }

  return (
    <section>
      <h2>Move to another browser</h2>
      <p>
        Export saves your details, experience, projects, answers and resume to a file. Anyone who has the file can
        read them, so keep it private. Your Groq key is not included.
      </p>
      <div className="row">
        <button type="button" onClick={exportFile}>
          Export details
        </button>
        <label>
          Import details
          <input type="file" accept=".json" onChange={(e) => importFile(e.target)} />
        </label>
      </div>
      <p role="status">{status}</p>
    </section>
  );
}
