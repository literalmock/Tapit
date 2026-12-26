import { browser } from 'wxt/browser';
import type { Target } from './ai';
import type { Missed } from './fill';
import { normalize } from './match';
import { EMPTY_PROFILE, type Profile, type Resume } from './profile';

type Stored = {
  profile: Partial<Profile>;
  resume: Resume;
  groqKey: string;
  /** What the AI decided earlier, so the same question never costs a second request. */
  matches: Record<string, Target>;
  /** Questions left blank, for the user to answer once. Holds no values, only what forms ask. */
  missed: Missed[];
  aiStatus: AiStatus;
  settings: Settings;
};

/** `draftConsent`: the user has seen what drafting sends and agreed. */
export type Settings = { draftConsent: boolean; autoDraft: boolean };

export type AiStatus = { time: number; ok: boolean; text: string };

async function read<K extends keyof Stored>(key: K): Promise<Stored[K] | undefined> {
  return ((await browser.storage.local.get(key)) as Partial<Stored>)[key];
}

export async function loadProfile(): Promise<Profile> {
  return { ...EMPTY_PROFILE, ...(await read('profile')) };
}
export const saveProfile = (profile: Profile) => browser.storage.local.set({ profile });

export const loadResume = () => read('resume');
export const saveResume = (resume: Resume) => browser.storage.local.set({ resume });
export const removeResume = () => browser.storage.local.remove('resume');

export const loadGroqKey = async () => (await read('groqKey')) ?? '';
export const saveGroqKey = (groqKey: string) => browser.storage.local.set({ groqKey });

export const loadMatches = async () => (await read('matches')) ?? {};
export const addMatches = async (matches: Record<string, Target>) =>
  browser.storage.local.set({ matches: { ...(await loadMatches()), ...matches } });
export const loadSettings = async (): Promise<Settings> => ({
  draftConsent: false,
  autoDraft: false,
  ...(await read('settings')),
});
export const saveSettings = async (change: Partial<Settings>) =>
  browser.storage.local.set({ settings: { ...(await loadSettings()), ...change } });

export async function saveAnswer(question: string, answer: string): Promise<void> {
  const profile = await loadProfile();
  const others = profile.answers.filter((a) => normalize(a.question) !== normalize(question));
  await saveProfile({ ...profile, answers: [...others, { question, answer }] });
}

export const clearMatches = () => browser.storage.local.remove('matches');

const MAX_MISSED = 100;

export const loadMissed = async () => (await read('missed')) ?? [];
export const saveMissed = (missed: Missed[]) => browser.storage.local.set({ missed });

/** Adds newly missed questions and drops ones that have since been filled. */
export async function recordMissed(missed: Missed[], done: string[]): Promise<void> {
  const settled = new Set([...done, ...missed.map((m) => m.label)].map(normalize));
  const earlier = (await loadMissed()).filter((m) => !settled.has(normalize(m.label)));
  const unique = new Map(missed.map((m) => [normalize(m.label), m]));
  await saveMissed([...unique.values(), ...earlier].slice(0, MAX_MISSED));
}

export const loadAiStatus = () => read('aiStatus');
export const saveAiStatus = (ok: boolean, text: string) =>
  browser.storage.local.set({ aiStatus: { time: Date.now(), ok, text } satisfies AiStatus });

/** Calls back with one saved item whenever it changes. Returns a function that stops it. */
export function watch<K extends keyof Stored>(key: K, onChange: (value: Stored[K] | undefined) => void): () => void {
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area === 'local' && key in changes) onChange(changes[key]!.newValue as Stored[K] | undefined);
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
