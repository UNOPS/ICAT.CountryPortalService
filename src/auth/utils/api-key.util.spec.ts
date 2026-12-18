import { isValidApiKey } from './api-key.util';

describe('isValidApiKey', () => {
  const env = process.env;
  const req = (value?: string | string[]) => ({
    headers: value === undefined ? {} : { 'api-key': value },
  });

  beforeEach(() => {
    process.env = { ...env, API_KEY_1: 'first-key', API_KEY_2: 'second-key' };
  });

  afterAll(() => {
    process.env = env;
  });

  it('accepts either configured key', () => {
    expect(isValidApiKey(req('first-key'))).toBe(true);
    expect(isValidApiKey(req('second-key'))).toBe(true);
  });

  it.each([
    ['a wrong key', 'nope'],
    ['a prefix of a key', 'first'],
    ['a longer value', 'first-key-and-more'],
    ['an empty header', ''],
    ['a repeated header', ['first-key', 'first-key']],
    ['no header', undefined],
  ])('rejects %s', (_label, value) => {
    expect(isValidApiKey(req(value as string | string[] | undefined))).toBe(
      false,
    );
  });

  it('ignores unset keys, so a missing header never matches', () => {
    process.env = { ...env, API_KEY_1: 'first-key' };
    delete process.env.API_KEY_2;
    expect(isValidApiKey(req())).toBe(false);
    expect(isValidApiKey(req(''))).toBe(false);
    expect(isValidApiKey(req('first-key'))).toBe(true);
  });

  it('rejects everything when no key is configured', () => {
    process.env = { ...env };
    delete process.env.API_KEY_1;
    delete process.env.API_KEY_2;
    expect(isValidApiKey(req('anything'))).toBe(false);
  });
});
