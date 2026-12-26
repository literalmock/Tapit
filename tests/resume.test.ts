import { describe, expect, it } from 'vitest';
import { EMPTY_EXPERIENCE } from '../lib/entries';
import { EMPTY_PROFILE } from '../lib/profile';
import { findContacts, mergeImport, readReply, redact } from '../lib/resume';

const TEXT = `Asha Rao | asha.rao@example.com | +91 98765-43210 | linkedin.com/in/asharao | github.com/asharao
Intern, Acme (2021 - 2023) Node.js and socket.io
Tapper https://github.com/asharao/tapper`;

describe('findContacts', () => {
  it('finds contact details', () =>
    expect(findContacts(TEXT, [])).toEqual({
      email: 'asha.rao@example.com',
      phoneCode: '+91',
      phone: '9876543210',
      linkedin: 'https://linkedin.com/in/asharao',
      github: 'https://github.com/asharao',
    }));
  it('uses clickable links when the text only says "LinkedIn"', () =>
    expect(findContacts('LinkedIn', ['https://www.linkedin.com/in/x/', 'mailto:a@b.co']).linkedin).toContain('/in/x'));
  it('does not mistake dates for phone numbers', () =>
    expect(findContacts('2019 - 2023 and 01.02.2021', [])).toEqual({}));
  it.each([['+1 (415) 555-0123', '+1', '4155550123'], ['+971 50 123 4567', '+971', '501234567'], ['09876543210', undefined, '9876543210']])(
    '%s',
    (text, phoneCode, phone) => expect(findContacts(text, [])).toMatchObject(phoneCode ? { phoneCode, phone } : { phone }),
  );
});

describe('redact', () => {
  it('removes contact details, keeps technology names and restores links', () => {
    const { text, restore } = redact(TEXT);
    for (const secret of ['asha.rao', '98765', 'linkedin.com', 'github.com']) expect(text).not.toContain(secret);
    expect(text).toContain('Node.js and socket.io');
    expect(text).toContain('2021 - 2023');
    expect(restore('[link 3]')).toBe('https://github.com/asharao/tapper');
  });
});

const job = { ...EMPTY_EXPERIENCE, title: 'Intern', company: 'Acme', start: '2025-01', end: '2025' };
const lists = { summary: '', skills: ['Node.js', 'Rust'], certifications: [], achievements: [], awards: [], coCurricular: [], extraCurricular: [] };
const person = { firstName: 'Asha', middleName: '', lastName: 'Invented', city: '', state: '', country: '' };

it('keeps only what the resume says', () => {
  const reply = JSON.stringify({ person, ...lists, experiences: [job, { ...job, title: 'CEO', company: 'Fake Corp' }], projects: [] });
  const found = readReply(reply, TEXT, (v) => v);
  expect(found.values).toEqual({ firstName: 'Asha', skills: 'Node.js' });
  expect(found.experiences).toEqual([{ ...job, start: '2025-01-01', end: '' }]);
});

it('never overwrites or duplicates', () => {
  const saved = { ...EMPTY_PROFILE, values: { phone: '111', city: 'Pune' }, experiences: [job] };
  const found = {
    values: { phone: '222', phoneCode: '+1', state: 'Goa', email: 'a@b.co' },
    experiences: [{ ...job, company: 'ACME' }, { ...job, company: 'Beta' }],
    projects: [],
  };
  const { profile, added } = mergeImport(saved, found);
  expect(profile.values).toEqual({ phone: '111', city: 'Pune', email: 'a@b.co' });
  expect(profile.experiences.map((e) => e.company)).toEqual(['Acme', 'Beta']);
  expect(added).toBe(2);
});
