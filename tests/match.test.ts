import { describe, expect, it } from 'vitest';
import { formatDate, spelledDates, isAccepted, matchAnswer, matchField, matchOption, wantsResume } from '../lib/match';

const field = (label: string, extra = {}) =>
  matchField({ label, name: '', placeholder: '', autocomplete: '', type: 'text', ...extra });

describe('matchField', () => {
  it.each([
    ['Full name', 'fullName'],
    ['First Name (required)', 'firstName'],
    ['Surname', 'lastName'],
    ['Email address', 'email'],
    ['Phone number', 'phone'],
    ['Phone number country', 'phoneCode'],
    ['Sex', 'gender'],
    ['Current Location', 'location'],
    ['Notice Period', 'noticePeriod'],
    ['Current Salary', 'currentSalary'],
    ['Expected Salary', 'expectedSalary'],
    ['Address Line 2', 'address2'],
    ['PIN code', 'postalCode'],
    ['Company name', 'currentCompany'],
    ['Years of experience', 'totalExperience'],
  ])('%s -> %s', (label, key) => expect(field(label)).toBe(key));

  it.each([
    'Years of experience with C/C++ and Python',
    'Are you familiar with Java or Scala?',
    "Father's name",
    'Emergency contact phone',
    'Preferred location',
    'Would you be willing to move to another city for this role?',
    'United States work permit',
  ])('leaves "%s" alone', (label) => expect(field(label)).toBeNull());

  it('falls back to autocomplete, name, then type', () => {
    expect(field('', { autocomplete: 'section-a given-name' })).toBe('firstName');
    expect(field('Vorname', { name: 'candidate[firstName]' })).toBe('firstName');
    expect(field('', { type: 'email' })).toBe('email');
  });
});

describe('matchAnswer', () => {
  const answers = [{ question: 'Are you authorized to work in India?', answer: 'Yes' }];
  it('ignores punctuation and case', () =>
    expect(matchAnswer('are you authorized to work in India *', answers)).toBe('Yes'));
  it('does not match a longer, different question', () =>
    expect(matchAnswer('Are you authorized to work in India without sponsorship?', answers)).toBeNull());
});

describe('matchOption', () => {
  it('does not confuse male and female', () => expect(matchOption('Male', ['Female', 'Male'])).toBe(1));
  it('uses synonyms', () => expect(matchOption('Female', ['Man', 'Woman'])).toBe(1));
  it('accepts one partial match', () => expect(matchOption('India', ['Nepal (+977)', 'India (+91)'])).toBe(1));
  it('finds short dialling codes', () => {
    expect(matchOption('+1', ['India (+91)', 'United States (+1)'])).toBe(1);
    expect(matchOption('+1', ['Canada (+1)', 'United States (+1)'])).toBe(-1);
  });
  it('rejects ambiguity', () => expect(matchOption('Guinea', ['Papua New Guinea', 'Equatorial Guinea'])).toBe(-1));
});

describe('formatDate', () => {
  it('follows the placeholder', () => {
    expect(formatDate('2000-01-31', 'DD/MM/YYYY')).toBe('31/01/2000');
    expect(formatDate('2000-01-31', 'mm-dd-yyyy')).toBe('01-31-2000');
    expect(formatDate('2000-01-31', 'Date')).toBeNull();
  });
});

describe('wantsResume', () => {
  it.each([['Upload a file', 'candidate.cv'], ['Résumé*', ''], ['Resume/CV', 'resume']])('%s %s', (...h) =>
    expect(wantsResume(...h)).toBe(true));
  it.each([['Upload a file', 'candidate.coverLetterFile'], ['Autofill from resume', ''], ['Photo', 'photo']])(
    'not %s %s',
    (...h) => expect(wantsResume(...h)).toBe(false),
  );
});

describe('isAccepted', () => {
  it('checks extensions and types', () => {
    expect(isAccepted('', 'a.pdf', 'application/pdf')).toBe(true);
    expect(isAccepted('.doc, .PDF', 'a.pdf', 'application/pdf')).toBe(true);
    expect(isAccepted('image/*', 'a.pdf', 'application/pdf')).toBe(false);
  });
});

describe('details Indian college forms ask for', () => {
  it.each([
    ['Marital Status', 'maritalStatus'],
    ['Blood Group *', 'bloodGroup'],
    ['Disability', 'disability'],
    ['Languages Known', 'languages'],
    ['Programming languages', null],
    ['Disability type', null],
  ])('%s -> %s', (label, key) => expect(field(label)).toBe(key));

  it('never confuses positive and negative blood groups', () => {
    const symbols = ['A+', 'A-', 'AB+', 'AB-', 'O+', 'O-'];
    for (const [i, group] of symbols.entries()) expect(matchOption(group, symbols)).toBe(i);
    expect(matchOption('O-', ['O Positive', 'O Negative'])).toBe(1);
    expect(matchOption('O+', ['O -ve', 'O +ve'])).toBe(1);
    expect(matchOption('O-', ['O Positive', 'A Positive'])).toBe(-1);
  });

  it('writes dates with month names', () => {
    expect(formatDate('2006-07-07', 'DD MMMM, YYYY')).toBe('07 July, 2006');
    expect(formatDate('2006-07-07', 'MMM D, YYYY')).toBe('Jul 7, 2006');
    expect(formatDate('2006-07-07', 'Select date')).toBeNull();
    expect(spelledDates('2006-07-07')[0]).toBe('07 July, 2006');
  });
});

it.each([
  ['Brief Summary *', 'summary'],
  ['Key Expertise', 'skills'],
  ['Technical Skills', 'skills'],
  ['Achievements', 'achievements'],
  ['Certifications', 'certifications'],
  ['Awards and Scholarships', 'awards'],
  ['Co-Curricular Activities', 'coCurricular'],
  ['Extra Curricular Activities', 'extraCurricular'],
  ['Rate your Python skills', null],
  ['Describe your biggest achievement', null],
  ['Please state your reason for leaving', null],
  ['State / Province', 'state'],
])('%s -> %s', (label, key) => expect(field(label)).toBe(key));
