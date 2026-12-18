import { REDACTED, redact } from '../src/redact';

describe('redact', () => {
  it('removes secret keys and secret-looking values at any depth', () => {
    const out = redact({
      apiKey: 'abc',
      nested: { Authorization: 'Bearer x', note: 'my key is sk-ant-abcdefghijklmnop' },
      list: [{ github_token: 'ghp_aaaaaaaaaaaaaaaaaaaaaaaa' }],
      title: 'harmless',
    });
    expect(out.apiKey).toBe(REDACTED);
    expect(out.nested.Authorization).toBe(REDACTED);
    expect(out.nested.note).toBe(`my key is ${REDACTED}`);
    expect(out.list[0].github_token).toBe(REDACTED);
    expect(out.title).toBe('harmless');
  });
});
