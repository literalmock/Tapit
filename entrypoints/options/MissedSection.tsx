import { useEffect, useState } from 'react';
import type { Missed } from '@/lib/fill';
import { loadMissed, saveMissed, watch } from '@/lib/storage';

type Props = { onAnswer: (question: string, answer: string) => void };

/** Questions Tapit couldn't fill, ready to be answered once. */
export default function MissedSection({ onAnswer }: Props) {
  const [missed, setMissed] = useState<Missed[]>([]);
  const [status, setStatus] = useState('');

  useEffect(() => {
    void loadMissed().then(setMissed);
    return watch('missed', (value) => setMissed(value ?? []));
  }, []);

  const remove = async (item: Missed) =>
    saveMissed((await loadMissed()).filter((m) => m.label !== item.label || m.site !== item.site));

  return (
    <section>
      <h2>Missed fields{missed.length > 0 && ` (${missed.length})`}</h2>
      <p>
        {missed.length > 0
          ? 'Tapit left these blank. Answer one here and it fills next time. Only the questions are logged, and only in this browser.'
          : 'Nothing yet. Fields Tapit leaves blank will show up here, so you can answer them once.'}
      </p>
      {missed.map((item) => (
        <MissedRow
          key={`${item.site} ${item.label}`}
          item={item}
          onSave={async (answer) => {
            onAnswer(item.label, answer);
            await remove(item);
            setStatus(`Saved. "${item.label}" will fill next time.`);
          }}
          onDismiss={() => remove(item)}
        />
      ))}
      {missed.length > 0 && (
        <button type="button" onClick={() => saveMissed([])}>
          Clear list
        </button>
      )}
      <p role="status">{status}</p>
    </section>
  );
}

function MissedRow({ item, onSave, onDismiss }: { item: Missed; onSave: (answer: string) => void; onDismiss: () => void }) {
  const [answer, setAnswer] = useState('');
  return (
    <form
      className="row missed"
      onSubmit={(e) => {
        e.preventDefault();
        if (answer.trim()) onSave(answer.trim());
      }}
    >
      <label>
        {item.label}
        {item.options.length > 0 ? (
          <select value={answer} onChange={(e) => setAnswer(e.target.value)}>
            <option value="">Choose an answer</option>
            {[...new Set(item.options)].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : (
          <input value={answer} onChange={(e) => setAnswer(e.target.value)} />
        )}
        <small>
          {item.site}
          {item.saved && '. You have this saved, but Tapit could not enter it on this site.'}
        </small>
      </label>
      <button type="submit">Save</button>
      <button type="button" onClick={onDismiss} aria-label={`Dismiss ${item.label}`}>
        Dismiss
      </button>
    </form>
  );
}
