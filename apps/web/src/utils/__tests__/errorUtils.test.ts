import { describe, it, expect } from 'vitest';
import { getSupabaseFunctionError } from '../errorUtils';

describe('getSupabaseFunctionError', () => {
  it('should extract error from context.json()', async () => {
    const error = {
      context: {
        json: () => Promise.resolve({ error: 'Rate limit exceeded' }),
      },
    };

    const result = await getSupabaseFunctionError(error, 'Something went wrong');

    expect(result).toBe('Rate limit exceeded');
  });

  it('should fall back to Error.message when no context', async () => {
    const error = new Error('Connection timeout');

    const result = await getSupabaseFunctionError(error, 'Fallback');

    expect(result).toBe('Connection timeout');
  });

  it('should return fallback when error is not Error and has no context', async () => {
    const error = 'some string error';

    const result = await getSupabaseFunctionError(error, 'Default message');

    expect(result).toBe('Default message');
  });

  it('should return fallback for null error', async () => {
    const result = await getSupabaseFunctionError(null, 'Null fallback');

    expect(result).toBe('Null fallback');
  });

  it('should return fallback for undefined error', async () => {
    const result = await getSupabaseFunctionError(undefined, 'Undefined fallback');

    expect(result).toBe('Undefined fallback');
  });

  it('should return fallback when context.json() throws', async () => {
    const error = {
      context: {
        json: () => Promise.reject(new Error('Parse error')),
      },
    };

    const result = await getSupabaseFunctionError(error, 'JSON parse failed');

    expect(result).toBe('JSON parse failed');
  });

  it('should return fallback when context.json() succeeds but has no error property', async () => {
    const error = {
      context: {
        json: () => Promise.resolve({ somethingElse: 'hello' }),
      },
    };

    const result = await getSupabaseFunctionError(error, 'Missing error prop fallback');

    expect(result).toBe('Missing error prop fallback');
  });

  it('should return fallback when error is Error instance but message is empty', async () => {
    const error = new Error('');

    const result = await getSupabaseFunctionError(error, 'Empty message fallback');

    expect(result).toBe('Empty message fallback');
  });
});
