import type { Profile } from './profile';

export const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

// Endings people use for their own sites. Names like "Node.js" don't end in one of these.
const ENDINGS =
  'com|dev|me|app|org|in|io|net|co|ai|info|xyz|tech|design|site|online|website|page|pages|link|bio|blog|portfolio|studio|' +
  'digital|codes|software|engineer|engineering|cloud|space|works|world|life|art|pro|store|agency|live|ninja|network|' +
  'systems|gg|cc|tv|sh|uk|eu|ca|au|de|fr|nl|sg|ae|pk|bd|np|lk|edu|gov|ac';
const TECHNOLOGY = String.raw`(?:asp|ado|vb|ml)\.net\b|(?:socket|draw)\.io\b`;
// The first part needs two letters, so "B.Tech" and "M.Com" are left alone.
export const URL = new RegExp(
  String.raw`\b(?:https?:\/\/|www\.)[^\s|,;<>()]+|\b(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s|,;<>()]*|` +
    String.raw`\b(?!${TECHNOLOGY})[a-z0-9-]{2,}(?:\.[a-z0-9-]+)*\.(?:${ENDINGS})\b`,
  'gi',
);

export const PHONE = /(?:\+|\b)\d[\d ().-]{8,17}\d\b/g;
const YEARS = /^\(?(?:19|20)\d\d\D+(?:19|20)\d\d/;

export const isPhone = (text: string) => {
  const digits = text.replace(/\D/g, '');
  if (YEARS.test(text)) return false;
  return text.startsWith('+') ? digits.length >= 10 && digits.length <= 15 : /^0?\d{10}$/.test(digits);
};

// Names that are also everyday words, so only the capitalised form is treated as a name.
const EVERYDAY = /^(will|may|mark|grace|hope|joy|art|rose|dean|grant|chase|drew|faith|frank|rich|page|young|long|best|case|day)$/i;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const alone = (pattern: string, flags = 'giu') => new RegExp(`(?<![\\p{L}\\p{M}\\d])(?:${pattern})(?![\\p{L}\\p{M}\\d])`, flags);

function nameRegExp(name: string): RegExp {
  if (name.length > 2 && !EVERYDAY.test(name)) return alone(escapeRegExp(name).replace(/\s+/g, '\\s+'));
  const forms = [name[0]!.toUpperCase() + name.slice(1).toLowerCase(), name.toUpperCase()];
  return alone(forms.map(escapeRegExp).join('|'), 'gu');
}

/** Matches a saved link however it is written: with or without "https://", "www." or a final slash. */
function linkRegExp(url: string): RegExp | null {
  const core = url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '');
  if (!core.includes('.')) return null;
  return new RegExp(
    `(?<![\\p{L}\\d@.-])(?:https?:\\/\\/)?(?:www\\.)?${escapeRegExp(core)}(?:\\/(?![\\p{L}\\d]))?(?![\\p{L}\\d@-]|[./?#][\\p{L}\\d])`,
    'giu',
  );
}

function phoneRegExp(code: string, phone: string): RegExp | null {
  const spaced = (text: string) => [...text.replace(/\D/g, '')].join('[\\s().-]*');
  if (phone.replace(/\D/g, '').length < 6) return null;
  const prefix = spaced(code);
  return new RegExp(`(?<!\\d)${prefix && `(?:\\(?\\+?${prefix}[\\s().-]*)?`}\\(?(?:0[\\s.-]*)?${spaced(phone)}(?!\\d)`, 'g');
}

export type Mask = {
  /** Placeholders for the user's own details, such as "[website]". */
  placeholders: string[];
  hide: (text: string) => string;
  reveal: (text: string) => string;
};

/**
 * The one place that decides what personal details an AI request may contain. `hide` swaps names,
 * emails, phone numbers and links for placeholders; `reveal` puts the same ones back in the reply.
 * `keepNames` is for reading a resume, where the name is what we're after. `links` are extra
 * addresses known to be in the text.
 */
export function createMask({ values }: Profile, { keepNames = false, links = [] as string[] } = {}): Mask {
  const get = (key: keyof Profile['values']) => values[key]?.trim() ?? '';
  const [first, middle, last] = [get('firstName'), get('middleName'), get('lastName')];
  const own = new Map<string, string>();
  const steps: { pattern: RegExp; token: (match: string) => string }[] = [];

  // Anyone else's details are numbered, so each goes back exactly where it came from.
  const others: string[] = [];
  const numbered = (kind: string) => (match: string) => {
    const known = others.indexOf(match);
    return `[${kind} ${known === -1 ? others.push(match) : known + 1}]`;
  };
  const hideOwn = (token: string, value: string, pattern: RegExp | null) => {
    if (value.length < 2) return;
    own.set(token, value);
    if (pattern) steps.push({ pattern, token: () => token });
  };

  // Contact details come first, because removing a name from inside one would leave the rest behind.
  hideOwn('[email]', get('email'), alone(escapeRegExp(get('email'))));
  for (const key of ['linkedin', 'github', 'website'] as const) hideOwn(`[${key}]`, get(key), linkRegExp(get(key)));
  hideOwn('[phone]', get('phone') && `${get('phoneCode')} ${get('phone')}`.trim(), phoneRegExp(get('phoneCode'), get('phone')));
  steps.push({ pattern: EMAIL, token: numbered('other email') });
  for (const link of links) {
    const pattern = /^https?:/i.test(link) && linkRegExp(link);
    if (pattern) steps.push({ pattern, token: numbered('link') });
  }
  steps.push({ pattern: URL, token: numbered('link') });
  steps.push({ pattern: PHONE, token: (match) => (isPhone(match) ? numbered('other phone')(match) : match) });

  if (!keepNames) {
    const words = [...new Set([first, middle, last].flatMap((name) => name.split(/\s+/)).filter((w) => w.length > 1))];
    // Catches personal sites with unusual endings, such as "asharao.zone".
    for (const word of words.filter((w) => w.length > 2 && !EVERYDAY.test(w))) {
      steps.push({ pattern: new RegExp(`[\\w-]*${escapeRegExp(word)}[\\w-]*(?:\\.[\\w-]{2,})+`, 'giu'), token: numbered('link') });
    }
    if (first && last) hideOwn('[full name]', `${first} ${last}`, nameRegExp(`${first} ${last}`));
    hideOwn('[first name]', first, first ? nameRegExp(first) : null);
    hideOwn('[middle name]', middle, middle ? nameRegExp(middle) : null);
    hideOwn('[last name]', last, last ? nameRegExp(last) : null);
    // One part of a longer name, such as "Asha" when "Asha Devi" is saved.
    for (const word of words) steps.push({ pattern: nameRegExp(word), token: numbered('name') });
  }

  return {
    placeholders: [...own.keys()],
    hide: (text) =>
      steps.reduce(
        // Skips placeholders already put in, so a surname like "Page" can't break one.
        (result, { pattern, token }) =>
          result
            .split(/(\[[a-z]+(?: [a-z]+)?(?: \d+)?\])/)
            .map((part, i) => (i % 2 ? part : part.replace(pattern, token)))
            .join(''),
        text,
      ),
    reveal: (text) =>
      text.replace(/\[([a-z]+(?: [a-z]+)?)(?: (\d+))?\]/g, (token, _, n) => (n ? others[Number(n) - 1] : own.get(token)) ?? token),
  };
}

/** Applies `hide` to every piece of text in a request. */
export function hideAll<T>(value: T, mask: Mask): T {
  if (typeof value === 'string') return mask.hide(value) as T;
  if (Array.isArray(value)) return value.map((item) => hideAll(item, mask)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, hideAll(item, mask)])) as T;
  }
  return value;
}
