import { expect, it } from 'vitest';
import { describe as describeResult } from '../lib/toast';

it('says what happened and how long to show it', () => {
  expect(describeResult({ filled: 5, ai: 0, review: 0, missed: 0 })).toMatchObject({ title: '5 fields filled! 😉', duration: 1500 });
  expect(describeResult({ filled: 0, ai: 1, review: 3, missed: 5 })).toEqual({
    title: '1 field filled! 😉',
    detail: '1 to check (blue) · 3 left for you (yellow)',
    duration: 3000,
  });
  expect(describeResult({ filled: 2, ai: 0, review: 0, missed: 1 }).detail).toBe('1 optional left blank');
  expect(describeResult({ filled: 0, ai: 0, review: 0, missed: 0 }).title).toBe('No empty fields found here');
});
