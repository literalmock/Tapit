import { expect, it } from 'vitest';
import { createBackup, parseBackup } from '../lib/backup';
import { EMPTY_EXPERIENCE } from '../lib/entries';
import { EMPTY_PROFILE } from '../lib/profile';

it('round-trips details and resume', () => {
  const profile = {
    ...EMPTY_PROFILE,
    values: { city: 'Pune' },
    answers: [{ question: 'Q', answer: 'A' }],
    experiences: [{ ...EMPTY_EXPERIENCE, company: 'Acme', current: true }],
  };
  const resume = { name: 'cv.pdf', type: 'application/pdf', base64: 'AAEC' };
  const result = parseBackup(createBackup({ profile, resume }));
  expect(result.profile).toMatchObject(profile);
  expect(result.resume).toEqual(resume);
});

it('rejects other files', () => {
  for (const text of ['', 'nope', '{}', 'null', '[]']) expect(() => parseBackup(text)).toThrow('not a Tapit');
});

it('drops malformed parts', () => {
  const text = JSON.stringify({
    app: 'autofill-extension',
    version: 1,
    profile: { values: { city: 5, evil: 'x' }, answers: 'no', experiences: [null, { company: 'Acme', current: 'yes' }] },
    resume: { name: 'cv.pdf', type: '', base64: '%%%' },
  });
  const { profile, resume } = parseBackup(text);
  expect(profile.values.city).toBe('');
  expect(profile.values).not.toHaveProperty('evil');
  expect(profile.answers).toEqual([]);
  expect(profile.experiences).toEqual([{ ...EMPTY_EXPERIENCE, company: 'Acme' }]);
  expect(resume).toBeUndefined();
});
