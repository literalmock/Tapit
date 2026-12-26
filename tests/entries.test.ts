import { describe, expect, it } from 'vitest';
import {
  assignEntries, byMostRecent, EMPTY_EXPERIENCE, entryValues, partOf, sectionFromName, sectionOf, summarizeExperiences,
} from '../lib/entries';

describe('sections', () => {
  it.each([
    ['Work Experience', 'experience'],
    ['Internship details (optional)', 'experience'],
    ['Work Experience 2', 'experience'],
    ['Academic Projects', 'project'],
    ['Project Manager', undefined],
    ['Education', undefined],
    ['Experience and projects', undefined],
  ])('%s -> %s', (heading, section) => expect(sectionOf(heading)).toBe(section));

  it('reads indexed names', () => {
    expect(sectionFromName('workExperience-4--jobTitle')).toBe('experience');
    expect(sectionFromName('projects[0].name')).toBe('project');
    expect(sectionFromName('experience')).toBeUndefined();
  });
});

describe('partOf', () => {
  it.each([
    ['Job title', '', 'text', 'title'],
    ['Company name', '', 'text', 'company'],
    ['From', '', 'text', 'start'],
    ['End year', '', 'select-one', 'end:year'],
    ['Month', 'workExperience-1--startDate-month', 'text', 'start:month'],
    ['Role description', '', 'textarea', 'description'],
    ['I currently work here', '', 'checkbox', 'current'],
    ['I agree to the terms', '', 'checkbox', null],
    ['Current company', '', 'text', null],
    ['Earliest start date', '', 'date', null],
    ['Supervisor phone', '', 'text', null],
  ])('%s %s (%s) -> %s', (label, name, type, part) => expect(partOf('experience', label, name, type)).toBe(part));
});

describe('assignEntries', () => {
  const slot = (part: string, current = '') => ({ section: 'experience' as const, part, current });
  const entries = { experience: [{ company: 'Acme' }, { company: 'Beta' }], project: [] };

  it('gives each repeated block the next entry, and extra blocks none', () =>
    expect(assignEntries(['company', 'title', 'company', 'title', 'company'].map((p) => slot(p)), entries)).toEqual([0, 0, 1, 1, -1]));
  it('respects companies already on the form', () =>
    expect(assignEntries([slot('company', 'Beta'), slot('title'), slot('company'), slot('title')], entries)).toEqual([1, 1, 0, 0]));
  it('leaves an unknown company alone', () =>
    expect(assignEntries([slot('company', 'Other'), slot('description')], entries)).toEqual([-1, -1]));
});

describe('values', () => {
  const job = { ...EMPTY_EXPERIENCE, title: 'Intern', company: 'Acme', start: '2025-01-15', end: '2025-06-30', description: 'Built things' };
  it('formats dates for the control', () => {
    expect(entryValues(job, 'start', 'date', '')).toEqual(['2025-01-15']);
    expect(entryValues(job, 'start', 'month', '')).toEqual(['2025-01']);
    expect(entryValues(job, 'start', 'text', 'MM/YYYY')).toEqual(['01/2025']);
    expect(entryValues(job, 'end', 'text', 'DD/MM/YYYY')).toEqual(['30/06/2025']);
    expect(entryValues(job, 'end:month', 'select-one', '')).toContain('Jun');
    expect(entryValues(job, 'start', 'text', 'Start')).toEqual([]);
  });
  it('sorts current jobs first and summarises', () => {
    const now = { ...EMPTY_EXPERIENCE, title: 'Dev', company: 'Beta', start: '2025-07-01', current: true };
    expect(byMostRecent([job, now])[0]).toBe(now);
    expect(summarizeExperiences([job, now])).toBe('Dev, Beta (Jul 2025 - Present)\n\nIntern, Acme (Jan 2025 - Jun 2025)\nBuilt things');
  });
});
