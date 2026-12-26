import { afterEach, describe, expect, it, vi } from 'vitest';
import { askGroq, draftAnswer, extractResume } from '../lib/ai';
import { EMPTY_PROJECT } from '../lib/entries';
import { createMask } from '../lib/privacy';
import { EMPTY_PROFILE, type Profile } from '../lib/profile';

const withValues = (values: Profile['values']): Profile => ({ ...EMPTY_PROFILE, values });
const values = {
  firstName: 'Asha', middleName: 'Kumari', lastName: 'Rao', email: 'asha@example.com', phoneCode: '+91',
  phone: '9876543210', website: 'https://www.asharao.design/', linkedin: 'https://linkedin.com/in/asharao',
};
const profile = withValues(values);

describe('hide and reveal', () => {
  it.each([
    ['I am Asha Rao, or ASHA KUMARI RAO', 'I am [full name], or [first name] [middle name] [last name]'],
    ['Ashant and raonic stay', 'Ashant and raonic stay'],
    ['asharao.design, https://asharao.design/ and www.asharao.design.', '[website], [website] and [website].'],
    ['98765 43210, +91-98765-43210 and 09876543210', '[phone], [phone] and [phone]'],
    ['mail asha@example.com', 'mail [email]'],
    ['Referee bob@acme.com, 9123456780', 'Referee [other email 1], [other phone 2]'],
    ['asharao.design/blog and blog.asharao.design', '[link 1] and [link 2]'],
    ['see someone.io and asharao.zone', 'see [link 1] and [link 2]'],
    ['Node.js, socket.io, ASP.NET, B.Tech, M.Com, 2021 - 2023', 'Node.js, socket.io, ASP.NET, B.Tech, M.Com, 2021 - 2023'],
  ])('%s', (text, hidden) => expect(createMask(profile).hide(text)).toBe(hidden));

  it('puts back exactly what it hid, including other people\'s details', () => {
    const mask = createMask(profile);
    const text = 'Asha Rao, asha@example.com. Referee bob@acme.com, 9123456780, demo https://demo.app/x';
    expect(mask.reveal(mask.hide(text))).toBe(text);
    expect(mask.reveal('[website] [add result] [link 99]')).toBe('https://www.asharao.design/ [add result] [link 99]');
  });

  it('hides short and everyday names without breaking ordinary words', () => {
    const mask = createMask(withValues({ firstName: 'Will', lastName: 'Li' }));
    expect(mask.hide('Will Li will list it. LI')).toBe('[full name] will list it. [last name]');
  });

  it('hides one part of a longer name', () => {
    expect(createMask(withValues({ firstName: 'Asha Devi', lastName: 'Rao' })).hide('Asha here')).toBe('[name 1] here');
  });

  it('hides names in other scripts', () => {
    expect(createMask(withValues({ firstName: 'आशा' })).hide('मैं आशा हूँ')).toBe('मैं [first name] हूँ');
  });
});

describe('every request to Groq', () => {
  afterEach(() => vi.unstubAllGlobals());
  /** Answers every request with `content` and records what was sent. */
  function fakeGroq(content: unknown) {
    const sent: string[] = [];
    vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
      sent.push(String(init.body));
      return Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] });
    });
    return sent;
  }
  const personal = 'Asha Kumari Rao, asha@example.com, +91 98765 43210, asharao.design, linkedin.com/in/asharao';
  const secrets = [/asha/i, /kumari/i, /\brao\b/i, /98765/, /linkedin\.com/];

  it('hides personal details when matching fields', async () => {
    const sent = fakeGroq({ matches: [{ id: 0, source: 'saved_0' }] });
    const question = `Is this you?\n${personal}`;
    const targets = await askGroq('key', profile, [{ label: question, type: 'text', options: [personal] }], [question]);
    for (const secret of secrets) expect(sent[0]).not.toMatch(secret);
    expect(targets).toEqual([{ question }]);
  });

  it('hides personal details wherever they appear in a draft', async () => {
    const sent = fakeGroq({ answer: 'I am [full name]. See [website].' });
    const text = `Line\n${personal}`;
    const all = { ...profile, aboutMe: text, projects: [{ ...EMPTY_PROJECT, name: 'Tapper', description: text }] };
    const answer = await draftAnswer('key', all, { question: text, hint: text, job: text, note: text, current: text, maxLength: 0 });
    for (const secret of secrets) expect(sent[0]).not.toMatch(secret);
    expect(answer).toBe('I am Asha Rao. See https://www.asharao.design/.');
  });

  it('hides contact details in a resume but keeps the name', async () => {
    const person = { firstName: 'Asha', middleName: '', lastName: 'Rao', city: '', state: '', country: '' };
    const none = { summary: '', skills: [], certifications: [], achievements: [], awards: [], coCurricular: [], extraCurricular: [] };
    const project = { ...EMPTY_PROJECT, name: 'Tapper', url: '[link 2]' };
    const sent = fakeGroq({ person, ...none, experiences: [], projects: [project] });
    const text = 'Asha Rao asha@new.com 9123456780\nmysite.zone\nTapper';
    const found = await extractResume('key', EMPTY_PROFILE, text, ['https://mysite.zone/']);
    for (const secret of ['asha@new.com', '9123456780', 'mysite']) expect(sent[0]).not.toContain(secret);
    expect(found.values).toEqual({ firstName: 'Asha', lastName: 'Rao' });
    expect(found.projects[0]!.url).toBe('mysite.zone');
  });
});
