type FieldDef<T> = { key: keyof T & string; label: string; type?: 'date' | 'url' | 'checkbox' | 'textarea' };

type Props<T> = {
  title: string;
  help: string;
  noun: string;
  blank: T;
  fields: FieldDef<T>[];
  entries: T[];
  onChange: (entries: T[]) => void;
};

/** An editable list of jobs or projects. */
export default function EntryList<T extends object>({ title, help, noun, blank, fields, entries, onChange }: Props<T>) {
  return (
    <section>
      <h2>{title}</h2>
      <p>{help}</p>
      {entries.map((entry, i) => {
        const set = (key: string, value: string | boolean) =>
          onChange(entries.map((e, j) => (j === i ? { ...e, [key]: value } : e)));
        return (
          <fieldset key={i}>
            <legend>{`${noun[0]!.toUpperCase()}${noun.slice(1)} ${i + 1}`}</legend>
            <div className="grid">
              {fields.map(({ key, label, type }) =>
                type === 'checkbox' ? (
                  <label key={key} className="check">
                    <input type="checkbox" checked={Boolean(entry[key])} onChange={(e) => set(key, e.target.checked)} />
                    {label}
                  </label>
                ) : type === 'textarea' ? (
                  <label key={key} className="wide">
                    {label}
                    <textarea rows={5} value={String(entry[key])} onChange={(e) => set(key, e.target.value)} />
                  </label>
                ) : (
                  <label key={key}>
                    {label}
                    <input type={type ?? 'text'} value={String(entry[key])} onChange={(e) => set(key, e.target.value)} />
                  </label>
                ),
              )}
            </div>
            <button
              type="button"
              aria-label={`Remove ${noun} ${i + 1}`}
              onClick={() => onChange(entries.filter((_, j) => j !== i))}
            >
              Remove
            </button>
          </fieldset>
        );
      })}
      <button type="button" onClick={() => onChange([...entries, blank])}>
        Add {noun}
      </button>
    </section>
  );
}
