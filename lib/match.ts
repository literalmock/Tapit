import type { CustomAnswer, FieldKey } from './profile';

export type FieldSignals = {
  label: string;
  name: string;
  placeholder: string;
  autocomplete: string;
  type: string;
};

/** Lowercase words only. Keeps + and # so "C++" and "C#" stay distinct. */
export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .replace(/\b(required|optional)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Someone else's details, or a preference rather than a fact about the user.
const NOT_ABOUT_ME =
  /\b(emergency|references?|referr\w*|referees?|fathers?|mothers?|parents?|spouses?|guardians?|nominees?|managers?|supervisors?|recruiters?|preferred (work |job )?(location|city|country)|previous|former|birth ?place|place of birth|(city|country|state) of birth)\b/;

// Order matters: specific rules come before the general ones they overlap with.
const RULES: [FieldKey, RegExp][] = [
  ['linkedin', /\blinked ?in\b/],
  ['github', /\bgit ?hub\b/],
  ['email', /\be ?mail\b/],
  ['phoneCode', /\b(country|dial(ing)?|isd|phone|calling) code\b|\bphone( number)? country\b/],
  ['phone', /\b(phone|mobile|telephone|cell|contact (number|no)|whats ?app)\b/],
  ['birthDate', /\b(date of birth|birth ?date|birthday|dob)\b/],
  ['gender', /\b(gender|sex)\b/],
  ['maritalStatus', /\bmarital status\b/],
  ['bloodGroup', /\bblood (group|type)\b/],
  ['disability', /^(any |physical )?disabilit(y|ies)( status)?$/],
  ['languages', /^languages?( known| spoken)?$|^known languages?$/],
  ['nationality', /\b(nationality|citizenship)\b/],
  ['expectedSalary', /\b(expected|desired|expectations?)\b.*\b(salary|ctc|compensation|pay)\b|\b(salary|ctc|compensation|pay) expectations?\b|\bectc\b/],
  ['currentSalary', /\b(current|present)\b.*\b(salary|ctc|compensation|pay)\b/],
  ['noticePeriod', /\bnotice period\b/],
  ['totalExperience', /^(total )?(years of )?(total )?(work |professional )?experience( in years)?$|^total years of (work |professional )?experience$/],
  ['currentCompany', /\b(current|present) (company|employer|organi[sz]ation)\b|^(company|employer|organi[sz]ation)( name)?$/],
  ['currentTitle', /\b(current|present) (job )?(title|role|position|designation)\b|^(job title|designation)$/],
  ['summary', /^(your |a )?(brief |professional |career |profile |personal |short )*(summary|objective|bio)$|^about (me|you|yourself)$/],
  ['skills', /^(your |key |technical |top |primary |core |relevant |professional )*(skills?|expertise)( and expertise| set)?$/],
  ['certifications', /^(your |professional |relevant )*(certifications?|certificates?)( (and|or) (courses?|licen[cs]es?|trainings?))?$/],
  ['coCurricular', /^co ?curricular( activit(y|ies))?$/],
  ['extraCurricular', /^extra ?curricular( activit(y|ies))?$/],
  ['awards', /^(academic )?(awards?|scholarships?|honou?rs)( (and |or )?(awards?|scholarships?|honou?rs|recognitions?))*$/],
  ['achievements', /^(your |key |academic |other )*(achievements?|accomplishments?)$/],
  ['firstName', /\b(first|given|fore) ?names?\b/],
  ['middleName', /\bmiddle ?(name|initial)\b/],
  ['lastName', /\b(last|family) ?name\b|\bsurname\b/],
  ['fullName', /\b(full|legal|complete) name\b|^(your |candidate |applicant )?name$/],
  ['address2', /\b(address|street)( line)? ?2\b|^(apartment|apt|suite|unit)\b/],
  ['address1', /\b(address|street)( line)? ?1\b|\bstreet( address)?\b/],
  ['postalCode', /\b(zip|pin|postal|post) ?code\b|^(zip|postcode|pincode)$/],
  ['location', /\b(current|present|your) location\b|^location$|\bcity (and|state) \b/],
  ['city', /\b(city|town)\b/],
  ['state', /\b(state|province)\b(?! (your|the|any|if|why|how|whether|what|briefly|reasons?)\b)/],
  ['country', /\bcountry\b/],
  ['fullAddress', /\b(address|residence)\b/],
  ['website', /\b(website|portfolio|personal (site|url))\b/],
];

const AUTOCOMPLETE: Record<string, FieldKey> = {
  name: 'fullName',
  'given-name': 'firstName',
  'additional-name': 'middleName',
  'family-name': 'lastName',
  email: 'email',
  tel: 'phone',
  'tel-national': 'phone',
  'tel-country-code': 'phoneCode',
  bday: 'birthDate',
  sex: 'gender',
  'street-address': 'fullAddress',
  'address-line1': 'address1',
  'address-line2': 'address2',
  'address-level2': 'city',
  'address-level1': 'state',
  'postal-code': 'postalCode',
  country: 'country',
  'country-name': 'country',
  organization: 'currentCompany',
  'organization-title': 'currentTitle',
  url: 'website',
};

function matchText(text: string): FieldKey | null {
  // A long label is a real question ("Would you move to another city?"), not a field name.
  if (!text || text.split(' ').length > 7) return null;
  return RULES.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

export function matchField(field: FieldSignals): FieldKey | null {
  const label = normalize(field.label);
  const name = normalize(field.name).replace(/\b(candidate|applicant|user|input|field|form)\b/g, '').trim();
  const placeholder = normalize(field.placeholder);
  if ([label, name, placeholder].some((t) => NOT_ABOUT_ME.test(t))) return null;

  const fromLabel = matchText(label);
  if (fromLabel) return fromLabel;

  // Without a recognised label, weaker hints count only if the label isn't a full question.
  if (label.split(' ').length > 4) return null;
  const token = field.autocomplete.toLowerCase().trim().split(/\s+/).pop() ?? '';
  return (
    AUTOCOMPLETE[token] ??
    matchText(name) ??
    matchText(placeholder) ??
    (field.type === 'email' ? 'email' : field.type === 'tel' ? 'phone' : null)
  );
}

/** True for details that belong to someone else, which nothing should guess at. */
export function isAboutSomeoneElse(label: string): boolean {
  return NOT_ABOUT_ME.test(normalize(label));
}

/** Upload boxes asking for a resume, but not "parse my resume" helpers or combined uploads. */
export function wantsResume(...hints: string[]): boolean {
  const text = normalize(hints.join(' '));
  return (
    /\b(resume|cv|curriculum vitae)\b/.test(text) &&
    !/\b(cover|letter|photo|transcripts?|certificates?|auto ?fill|parse|import)\b/.test(text)
  );
}

/** Checks a file against an input's `accept` list. */
export function isAccepted(accept: string, name: string, type: string): boolean {
  const rules = accept.toLowerCase().split(',').map((r) => r.trim()).filter(Boolean);
  return (
    rules.length === 0 ||
    rules.some((r) =>
      r.startsWith('.')
        ? name.toLowerCase().endsWith(r)
        : r === '*/*' || r === type || (r.endsWith('/*') && type.startsWith(r.slice(0, -1))),
    )
  );
}

/** Exact question match only: near-identical questions can have opposite answers. */
export function matchAnswer(label: string, answers: CustomAnswer[]): string | null {
  const question = normalize(label);
  if (!question) return null;
  return answers.find((a) => normalize(a.question) === question)?.answer.trim() || null;
}

const SYNONYMS: string[][] = [
  ['male', 'man', 'm'],
  ['female', 'woman', 'f'],
  ['non binary', 'nonbinary', 'non binary third gender'],
  [
    'prefer not to say',
    'prefer not to answer',
    'prefer not to disclose',
    'decline to self identify',
    'decline to answer',
    'i dont wish to answer',
    'i do not wish to answer',
  ],
  ['united states', 'united states of america', 'usa', 'us'],
  ['united kingdom', 'uk', 'great britain'],
  ['yes', 'true'],
  ['no', 'false', 'none', 'not applicable'],
  ['single', 'unmarried', 'never married'],
  // "O-" loses its minus sign when normalized, which leaves plain "o".
  ...['a', 'b', 'ab', 'o'].flatMap((group) => [
    [`${group}+`, `${group} +`, `${group} positive`, `${group} +ve`, `${group}+ve`],
    [group, `${group} negative`, `${group} ve`],
  ]),
];

/** Index of the one option that means `value`, or -1 if none or ambiguous. */
export function matchOption(value: string, options: string[]): number {
  const wanted = normalize(value);
  if (!wanted) return -1;
  const texts = options.map(normalize);
  const accepted = SYNONYMS.find((group) => group.includes(wanted)) ?? [wanted];

  for (const word of [wanted, ...accepted]) {
    const exact = texts.indexOf(word);
    if (exact !== -1) return exact;
  }
  // Too short to search for safely: "O-" must never find "O Positive".
  if (wanted.length < 3 && !/^\+\d+$/.test(wanted)) return -1;
  // "India" should find "India (+91)"; give up if several options contain it.
  const partial = texts.flatMap((t, i) => (` ${t} `.includes(` ${wanted} `) ? [i] : []));
  return partial.length === 1 ? partial[0]! : -1;
}

export const MONTHS =
  'January February March April May June July August September October November December'.split(' ');

const DATE_PATTERN = /\b(d{1,2}|m{1,4}|month|y{4})([/.\-, ]+)(d{1,2}|m{1,4}|month)([/.\-, ]+)(d{1,2}|y{4})\b/i;

/** Formats an ISO date like the hint, such as "DD/MM/YYYY" or "DD MMMM, YYYY". Null if it has no format. */
export function formatDate(iso: string, hint: string): string | null {
  const [year, month, day] = iso.split('-');
  const parts = hint.match(DATE_PATTERN)?.slice(1);
  if (!year || !month || !day || !parts) return null;
  if (new Set([parts[0], parts[2], parts[4]].map((p) => p![0]!.toLowerCase())).size < 3) return null;

  const name = MONTHS[Number(month) - 1] ?? '';
  return parts
    .map((part) => {
      const token = part.toLowerCase();
      if (token[0] === 'y') return year;
      if (token[0] === 'd') return token.length === 1 ? String(Number(day)) : day;
      if (token === 'm') return String(Number(month));
      if (token === 'mm') return month;
      if (token === 'mmm') return name.slice(0, 3);
      return token[0] === 'm' ? name : part;
    })
    .join('');
}

/** Ways to write a date when a form doesn't say how. None can be read with day and month swapped. */
export function spelledDates(iso: string): string[] {
  return ['DD MMMM, YYYY', 'DD MMMM YYYY', 'DD MMM YYYY'].flatMap((format) => formatDate(iso, format) ?? []);
}
