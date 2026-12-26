import { expect, it } from 'vitest';
import { buildMatchRequest, parseMatches, signature } from '../lib/ai';
import { createMask } from '../lib/privacy';
import { EMPTY_PROFILE, FIELD_KEYS } from '../lib/profile';

const mask = createMask(EMPTY_PROFILE);

it('only accepts sources it offered', () => {
  const reply = JSON.stringify({
    matches: [
      { id: 0, source: 'city' },
      { id: 1, source: 'saved_0' },
      { id: 2, source: 'password' },
      { id: 3, source: 'saved_9' },
      { id: 99, source: 'email' },
    ],
  });
  expect(parseMatches(reply, 5, ['Known C++?'])).toEqual([{ key: 'city' }, { question: 'Known C++?' }, null, null, null]);
});

it('tells the model about every source it can choose', () => {
  const { messages } = buildMatchRequest([], [], mask);
  const { sources } = JSON.parse(messages[1]!.content);
  expect(Object.keys(sources).sort()).toEqual([...FIELD_KEYS].sort());
  expect(Object.values(sources)).not.toContain(undefined);
});

it('offers one source per saved question', () => {
  const { schema } = buildMatchRequest([], ['a', 'b'], mask).response_format.json_schema;
  expect(schema).toHaveProperty(
    'properties.matches.items.properties.source.enum',
    expect.arrayContaining(['saved_1', 'none']),
  );
});

it('treats cosmetic differences as the same question', () => {
  const q = { type: 'text', options: [] };
  expect(signature({ ...q, label: 'Where are you based? *' })).toBe(signature({ ...q, label: 'where are you based' }));
  expect(signature({ ...q, label: 'Years of C++' })).not.toBe(signature({ ...q, label: 'Years of C#' }));
});
