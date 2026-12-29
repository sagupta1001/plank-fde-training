import { describe, expect, it } from 'vitest';
import { RequestFiltersSchema } from './request-model';

describe('RequestFiltersSchema', () => {
  it('keeps known values', () => {
    const query = { team: 'finance', status: 'In Progress' };
    expect(RequestFiltersSchema.parse(query)).toEqual(query);
  });

  it('ignores unknown, repeated and unrelated values', () => {
    expect(
      RequestFiltersSchema.parse({ team: 'nope', status: 'Done', page: '2' })
    ).toEqual({ status: 'Done' });
    expect(
      RequestFiltersSchema.parse({ team: ['finance', 'support'], status: '' })
    ).toEqual({});
    expect(RequestFiltersSchema.parse({})).toEqual({});
  });
});
