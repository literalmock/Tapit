import { EMPTY_EXPERIENCE, EMPTY_PROJECT } from './entries';
import { FIELDS, type Profile, type Resume } from './profile';

export type Backup = { profile: Profile; resume?: Resume };

export function createBackup({ profile, resume }: Backup): string {
  return JSON.stringify({ app: 'tapit', version: 1, profile, resume }, null, 2);
}

// The second is what this was called before release.
const APPS: unknown[] = ['tapit', 'autofill-extension'];

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Copies only the keys in `blank`, and only where the type is right. */
function pick<T extends object>(blank: T, value: Loose): T {
  const entries = Object.entries(blank).map(([key, fallback]) => [
    key,
    typeof value[key] === typeof fallback ? value[key] : fallback,
  ]);
  return Object.fromEntries(entries) as T;
}

const list = <T extends object>(blank: T, value: unknown): T[] =>
  Array.isArray(value) ? value.filter(isObject).map((item) => pick(blank, item)) : [];

/** Reads an exported file, dropping anything that isn't a detail we know. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = undefined;
  }
  if (!isObject(data) || !APPS.includes(data.app) || !isObject(data.profile)) {
    throw new Error('That is not a Tapit export file');
  }
  if (data.version !== 1) throw new Error('That file is from a newer version of Tapit');

  const { values, answers, experiences, projects, aboutMe } = data.profile;
  const blankValues = Object.fromEntries(FIELDS.map((f) => [f.key, '']));
  const resume = isObject(data.resume) ? pick({ name: '', type: '', base64: '' }, data.resume) : undefined;
  return {
    profile: {
      values: pick(blankValues, isObject(values) ? values : {}),
      answers: list({ question: '', answer: '' }, answers),
      experiences: list(EMPTY_EXPERIENCE, experiences),
      projects: list(EMPTY_PROJECT, projects),
      aboutMe: typeof aboutMe === 'string' ? aboutMe : '',
    },
    resume: resume?.name && /^[A-Za-z0-9+/]+={0,2}$/.test(resume.base64) ? resume : undefined,
  };
}
