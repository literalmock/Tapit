import { expect, it } from 'vitest';
import { anonymize, createMask, draftFacts, scrubName, tidyDraft } from '../lib/draft';
import { EMPTY_EXPERIENCE, EMPTY_PROJECT } from '../lib/entries';
import { EMPTY_PROFILE, itemsOf } from '../lib/profile';

const profile = {
  ...EMPTY_PROFILE,
  values: {
    firstName: 'Asha', lastName: 'Rao', email: 'asha@example.com', phone: '9876543210', birthDate: '2004-02-03',
    address1: '12 Hill Road', city: 'Pune', currentSalary: '500000', expectedSalary: '900000', bloodGroup: 'O+',
    skills: 'React, Node.js,\nReact', achievements: 'Won a hackathon\nCall 9876543210',
  },
  experiences: [{ ...EMPTY_EXPERIENCE, title: 'Intern', company: 'Acme', description: 'Asha built the billing API' }],
  projects: [{ ...EMPTY_PROJECT, name: 'Tapper', url: 'https://github.com/asharao/tapper', description: 'See asharao.dev' }],
};

it('shares work facts and nothing personal', () => {
  const facts = draftFacts(profile);
  for (const shared of ['Acme', 'billing API', 'Tapper', 'React, Node.js', 'Won a hackathon']) expect(facts).toContain(shared);
  for (const secret of ['Asha', 'Rao', 'asha', '98765', '2004', 'Hill Road', 'Pune', '500000', '900000', 'O+', 'github'])
    expect(facts).not.toContain(secret);
  expect(draftFacts({ ...EMPTY_PROFILE, values: { email: 'a@b.co', city: 'Pune' } })).toBe('');
});

it('only removes whole names', () => {
  expect(scrubName('Rao, asha and Ashant', profile)).toBe('[name], [name] and Ashant');
});

it('removes whole email addresses, even ones containing the name', () => {
  expect(anonymize('Asha here, asha@example.com or asharao.dev', profile)).toBe('[name] here, [email] or [link]');
});

it('fits the box, ending on a sentence', () => {
  expect(tidyDraft('One two. Three four. Five', 22)).toBe('One two. Three four.');
  expect(tidyDraft('onlywords without stops', 12)).toBe('onlywords');
  expect(tidyDraft(' "Quoted" ', 0)).toBe('Quoted');
});

it('splits lists and drops repeats', () => {
  expect(itemsOf(profile, 'skills')).toEqual(['React', 'Node.js']);
});

it('hides personal details in notes and puts them back', () => {
  const values = { ...profile.values, website: 'https://asharao.dev', phoneCode: '+91' };
  const mask = createMask({ ...profile, values });
  const note = 'I am Asha Rao, site https://asharao.dev, mail asha@example.com, demo https://demo.app/x and Ashant';
  const hidden = mask.hide(note);
  expect(hidden).toBe('I am [full name], site [website], mail [email], demo [link 1] and Ashant');
  expect(mask.reveal(hidden)).toBe(note);
  const second = mask.hide('also https://other.app/y');
  expect(mask.reveal(`${second} [link 1]`)).toBe('also https://other.app/y https://demo.app/x');
  expect(mask.reveal('See [website], [add result]')).toBe('See https://asharao.dev, [add result]');
  expect(createMask(EMPTY_PROFILE).placeholders).toEqual([]);
});
