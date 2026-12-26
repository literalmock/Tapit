import { formatDate, MONTHS, normalize } from './match';

export type Experience = {
  title: string;
  company: string;
  location: string;
  start: string;
  end: string;
  current: boolean;
  description: string;
};
export type Project = {
  name: string;
  role: string;
  url: string;
  technologies: string;
  start: string;
  end: string;
  description: string;
};
export type Section = 'experience' | 'project';
type Entry = Partial<Record<string, string | boolean>>;

export const EMPTY_EXPERIENCE: Experience = {
  title: '', company: '', location: '', start: '', end: '', current: false, description: '',
};
export const EMPTY_PROJECT: Project = {
  name: '', role: '', url: '', technologies: '', start: '', end: '', description: '',
};

/** Most recent first, the order forms ask for. */
export function byMostRecent(experiences: Experience[]): Experience[] {
  const rank = (e: Experience) => (e.current ? '9999' : e.end || e.start);
  return experiences.filter((e) => e.title.trim() || e.company.trim()).sort((a, b) => rank(b).localeCompare(rank(a)));
}
export const namedProjects = (projects: Project[]) => projects.filter((p) => p.name.trim());

const HEADING_WORDS = new Set(
  ('add your my the and of work professional employment internship internships job relevant previous past prior ' +
    'experience experiences history details information section personal academic key notable side project projects').split(' '),
);

/** What a heading introduces. Undefined if it isn't purely a section name ("Project Manager"). */
export function sectionOf(heading: string): Section | undefined {
  const words = normalize(heading).split(' ').filter((w) => !/^\d+$/.test(w));
  if (!words.every((w) => HEADING_WORDS.has(w))) return undefined;
  const text = words.join(' ');
  const experience = /\b(experiences?|employment|internships?|work history)\b/.test(text);
  const project = /\bprojects?\b/.test(text);
  return experience === project ? undefined : experience ? 'experience' : 'project';
}

/** Recognises names like `workExperience-1--jobTitle` or `projects[0].name`. */
export function sectionFromName(name: string): Section | undefined {
  const match = normalize(name).match(/\b(experiences?|employments?|internships?|projects?) \d+ \w/);
  return match ? (match[1]!.startsWith('project') ? 'project' : 'experience') : undefined;
}

const DATE_PARTS: [string, RegExp][] = [
  ['start', /\b(start\w*|from|began|joined|joining)\b/],
  ['end', /\b(end|ended|ending|to|until|till|finish\w*|leaving)\b/],
];
const PARTS: Record<Section, [string, RegExp][]> = {
  experience: [
    ['description', /\b(descriptions?|describe|responsibilit\w+|duties|summary|achievements|accomplishments)\b/],
    ['company', /\b(company|employer|organi[sz]ation)\b/],
    ['title', /\b(title|role|position|designation)\b/],
    ['location', /\b(location|city)\b/],
  ],
  project: [
    ['description', /\b(descriptions?|describe|summary|details)\b/],
    ['url', /\b(url|link|website|repo|repository|github|demo)\b/],
    ['technologies', /\b(tech|technology|technologies|tools|skills|stack)\b/],
    ['role', /\b(role|position)\b/],
    ['name', /\b(name|title)\b/],
  ],
};
const NOT_AN_ENTRY =
  /\b(current (company|employer|organi[sz]ation|(job )?title|role|position|designation|location)|earliest|available|availability|expected|notice|salary|ctc|supervisor|manager|reference|phone|email|reason|type)\b/;

/** Which detail of an entry a field wants, such as `company`, `start` or `end:year`. */
export function partOf(section: Section, label: string, name: string, type: string): string | null {
  const texts = [normalize(label), normalize(name)];
  if (NOT_AN_ENTRY.test(texts[0]!)) return null;
  if (type === 'checkbox') {
    const isCurrent = /\b(currently|present|ongoing|still)\b|\bcurrent (job|role|position)\b/.test(texts[0]!);
    return section === 'experience' && isCurrent ? 'current' : null;
  }
  for (const text of texts) {
    // Longer text is a question in its own right, except for descriptions.
    const words = text.split(' ').length;
    const isText = text === texts[0];
    const date = !isText || words <= 5 ? DATE_PARTS.find(([, pattern]) => pattern.test(text))?.[0] : undefined;
    if (date) {
      const [month, year] = ['month', 'year'].map((unit) => texts.some((t) => new RegExp(`\\b${unit}\\b`).test(t)));
      return month === year ? date : `${date}:${month ? 'month' : 'year'}`;
    }
    const part = PARTS[section].find(([, pattern]) => pattern.test(text))?.[0];
    if (part && (!isText || words <= 7 || part === 'description')) return part;
  }
  return null;
}

export type Slot = { section: Section; part: string; current: string };

/**
 * Pairs each form field with one of the user's entries. Repeated blocks are told apart by a detail
 * coming round again. A block that already names a company or project keeps to that one, and is left
 * alone if we don't know it, so two jobs never get mixed. Returns -1 for "no entry".
 */
export function assignEntries(slots: Slot[], entries: Record<Section, Entry[]>): number[] {
  const blocks: number[][] = [];
  let seen = new Set<string>();
  slots.forEach((slot, i) => {
    if (i === 0 || seen.has(slot.part) || slots[i - 1]!.section !== slot.section) {
      blocks.push([]);
      seen = new Set();
    }
    seen.add(slot.part);
    blocks.at(-1)!.push(i);
  });

  const result = slots.map(() => -1);
  const used = { experience: new Set<number>(), project: new Set<number>() };
  const assign = (block: number[], entry: number) => {
    if (entry === -1) return;
    used[slots[block[0]!]!.section].add(entry);
    for (const i of block) result[i] = entry;
  };
  const named = (block: number[]) =>
    block.map((i) => slots[i]!).filter((s) => ['company', 'title', 'name'].includes(s.part) && s.current.trim());

  for (const block of blocks.filter((b) => named(b).length > 0)) {
    const { section } = slots[block[0]!]!;
    const same = (e: Entry) => named(block).every((s) => normalize(String(e[s.part] ?? '')) === normalize(s.current));
    assign(block, entries[section].findIndex((e, i) => !used[section].has(i) && same(e)));
  }
  for (const block of blocks.filter((b) => named(b).length === 0)) {
    const { section } = slots[block[0]!]!;
    assign(block, entries[section].findIndex((_, i) => !used[section].has(i)));
  }
  return result;
}

/** Texts to try for one detail, best first. `hint` is the label and placeholder, for date formats. */
export function entryValues(entry: Entry, part: string, type: string, hint: string): string[] {
  const [key, unit] = part.split(':') as [string, string | undefined];
  const value = String(entry[key] ?? '').trim();
  if (!value || (key !== 'start' && key !== 'end')) return value ? [value] : [];

  const [year, month] = value.split('-') as [string, string];
  const name = MONTHS[Number(month) - 1] ?? '';
  if (type === 'date') return [value];
  if (type === 'month') return [`${year}-${month}`];
  if (unit === 'year') return [year];
  if (unit === 'month') {
    return type.startsWith('select') ? [name, name.slice(0, 3), month, String(Number(month))] : [month];
  }
  const full = formatDate(value, hint);
  if (full) return [full];
  const short = hint.toLowerCase().match(/\bmm?([\/.\- ])yyyy\b/);
  if (short) return [`${month}${short[1]}${year}`];
  return /^\W*yyyy\W*$/i.test(hint) ? [year] : [];
}

function period(start: string, end: string, current = false): string {
  const show = (iso: string) => (iso ? `${MONTHS[Number(iso.slice(5, 7)) - 1]?.slice(0, 3)} ${iso.slice(0, 4)}` : '');
  const text = [show(start), current ? 'Present' : show(end)].filter(Boolean).join(' - ');
  return text && ` (${text})`;
}

export function summarizeExperiences(experiences: Experience[]): string {
  return byMostRecent(experiences)
    .map((e) => {
      const heading = [e.title, e.company].map((t) => t.trim()).filter(Boolean).join(', ');
      return [heading + period(e.start, e.end, e.current), e.description.trim()].filter(Boolean).join('\n');
    })
    .join('\n\n');
}

export function summarizeProjects(projects: Project[]): string {
  return namedProjects(projects)
    .map((p) =>
      [
        p.name.trim() + period(p.start, p.end),
        p.description.trim(),
        p.technologies.trim() && `Technologies: ${p.technologies.trim()}`,
        p.url.trim(),
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n\n');
}
