import { summarizeExperiences, summarizeProjects, type Experience, type Project } from './entries';

export const FIELDS = [
  { key: 'firstName', label: 'First name', group: 'Personal' },
  { key: 'middleName', label: 'Middle name', group: 'Personal' },
  { key: 'lastName', label: 'Last name', group: 'Personal' },
  { key: 'email', label: 'Email', group: 'Personal', type: 'email' },
  { key: 'phoneCode', label: 'Phone country code', group: 'Personal', placeholder: '+91' },
  { key: 'phone', label: 'Phone (without country code)', group: 'Personal', type: 'tel' },
  { key: 'birthDate', label: 'Date of birth', group: 'Personal', type: 'date' },
  {
    key: 'gender',
    label: 'Gender',
    group: 'Personal',
    options: ['Male', 'Female', 'Non-binary', 'Prefer not to say'],
  },
  { key: 'nationality', label: 'Nationality', group: 'Personal' },
  {
    key: 'maritalStatus',
    label: 'Marital status',
    group: 'Personal',
    options: ['Single', 'Married', 'Divorced', 'Widowed'],
  },
  {
    key: 'bloodGroup',
    label: 'Blood group',
    group: 'Personal',
    options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
  },
  { key: 'disability', label: 'Disability', group: 'Personal', options: ['No', 'Yes'] },
  { key: 'languages', label: 'Languages known', group: 'Personal', placeholder: 'English, Hindi' },
  { key: 'summary', label: 'Professional summary', group: 'About you', type: 'textarea' },
  { key: 'skills', label: 'Skills (separated by commas)', group: 'About you', type: 'textarea', placeholder: 'React, Node.js, SQL' },
  { key: 'certifications', label: 'Certifications (one per line)', group: 'About you', type: 'textarea' },
  { key: 'achievements', label: 'Achievements (one per line)', group: 'About you', type: 'textarea' },
  { key: 'awards', label: 'Awards and scholarships (one per line)', group: 'About you', type: 'textarea' },
  { key: 'coCurricular', label: 'Co-curricular activities (one per line)', group: 'About you', type: 'textarea' },
  { key: 'extraCurricular', label: 'Extra-curricular activities (one per line)', group: 'About you', type: 'textarea' },
  { key: 'address1', label: 'Address line 1', group: 'Address' },
  { key: 'address2', label: 'Address line 2', group: 'Address' },
  { key: 'city', label: 'City', group: 'Address' },
  { key: 'state', label: 'State', group: 'Address' },
  { key: 'postalCode', label: 'PIN / postal code', group: 'Address' },
  { key: 'country', label: 'Country', group: 'Address' },
  { key: 'linkedin', label: 'LinkedIn URL', group: 'Links', type: 'url' },
  { key: 'github', label: 'GitHub URL', group: 'Links', type: 'url' },
  { key: 'website', label: 'Website / portfolio', group: 'Links', type: 'url' },
  { key: 'currentCompany', label: 'Current company', group: 'Work' },
  { key: 'currentTitle', label: 'Current job title', group: 'Work' },
  { key: 'totalExperience', label: 'Total years of experience', group: 'Work' },
  { key: 'noticePeriod', label: 'Notice period', group: 'Work', placeholder: '30 days' },
  { key: 'currentSalary', label: 'Current salary', group: 'Work' },
  { key: 'expectedSalary', label: 'Expected salary', group: 'Work' },
] as const satisfies readonly {
  key: string;
  label: string;
  group: string;
  type?: string;
  placeholder?: string;
  options?: readonly string[];
}[];

export type ProfileKey = (typeof FIELDS)[number]['key'];
/** What a form field can ask for: a stored value, or one composed from several. */
const COMPOSED = ['fullName', 'fullAddress', 'location', 'experienceSummary', 'projectsSummary'] as const;
export type FieldKey = ProfileKey | (typeof COMPOSED)[number];
export const FIELD_KEYS: FieldKey[] = [...FIELDS.map((f) => f.key), ...COMPOSED];

/** What each source holds, in words, for the AI to choose from. Never includes values. */
export const SOURCE_LABELS = {
  ...Object.fromEntries(FIELDS.map((f) => [f.key, f.label])),
  fullName: 'Full name',
  fullAddress: 'Whole postal address',
  location: 'Where the user lives now: city, state, country',
  experienceSummary: 'Written list of all jobs and internships',
  projectsSummary: 'Written list of all projects',
} as Record<FieldKey, string>;

/** Details that hold several items, one per line. */
export const LIST_KEYS = ['certifications', 'achievements', 'awards', 'coCurricular', 'extraCurricular'] as const;
export type ListKey = (typeof LIST_KEYS)[number];
export const isListKey = (key: FieldKey | null): key is ListKey => LIST_KEYS.includes(key as ListKey);

/** Details with several items: lists, plus skills and languages, which are separated by commas. */
export type SeveralKey = ListKey | 'skills' | 'languages';
const hasCommas = (key: FieldKey | null) => key === 'skills' || key === 'languages';
export const holdsSeveral = (key: FieldKey | null): key is SeveralKey => hasCommas(key) || isListKey(key);

export function splitItems(key: SeveralKey, text: string): string[] {
  return [...new Set(text.split(hasCommas(key) ? /[,\n]/ : '\n').map((item) => item.trim()).filter(Boolean))];
}
export const itemsOf = (profile: Profile, key: SeveralKey) => splitItems(key, profile.values[key] ?? '');

export type CustomAnswer = { question: string; answer: string };
export type Profile = {
  values: Partial<Record<ProfileKey, string>>;
  answers: CustomAnswer[];
  experiences: Experience[];
  projects: Project[];
  /** The user's own instructions for AI drafts: goals, tone, what to highlight. */
  aboutMe: string;
};

export type Resume = { name: string; type: string; base64: string };

export const EMPTY_PROFILE: Profile = { values: {}, answers: [], experiences: [], projects: [], aboutMe: '' };

export function isEmpty(profile: Profile): boolean {
  return (
    !Object.values(profile.values).some((v) => v?.trim()) &&
    !profile.answers.some((a) => a.question.trim() && a.answer.trim()) &&
    !summarizeExperiences(profile.experiences) &&
    !summarizeProjects(profile.projects)
  );
}

export function valueFor(profile: Profile, key: FieldKey): string {
  const get = (k: ProfileKey) => profile.values[k]?.trim() ?? '';
  const join = (sep: string, ...keys: ProfileKey[]) => keys.map(get).filter(Boolean).join(sep);
  switch (key) {
    case 'fullName':
      return join(' ', 'firstName', 'middleName', 'lastName');
    case 'fullAddress':
      return join(', ', 'address1', 'address2', 'city', 'state', 'postalCode', 'country');
    case 'location':
      return join(', ', 'city', 'state', 'country');
    case 'experienceSummary':
      return summarizeExperiences(profile.experiences);
    case 'projectsSummary':
      return summarizeProjects(profile.projects);
    default:
      return get(key);
  }
}
