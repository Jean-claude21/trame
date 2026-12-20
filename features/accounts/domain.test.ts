import { describe, expect, it } from 'vitest';
import { needsTerms, passwordProblem, roleFor, SignUpInput, TERMS_VERSION } from './domain.ts';

describe('accounts domain', () => {
  it('checks a new password: length, then both entries alike', () => {
    expect(passwordProblem('court', 'court')).toBe('password_too_short');
    expect(passwordProblem('assez-long-oui', 'assez-long-non')).toBe('passwords_differ');
    expect(passwordProblem('assez-long-oui', 'assez-long-oui')).toBeNull();
    expect(passwordProblem('x'.repeat(201), 'x'.repeat(201))).toBe('password_too_long');
  });

  it('keeps addresses in lower case and refuses non-addresses', () => {
    const ok = SignUpInput.parse({
      email: ' Ada@Example.COM ',
      password: '',
      confirm: '',
      terms: true,
    });
    expect(ok.email).toBe('ada@example.com');
    expect(ok.locale).toBe('fr');
    expect(
      SignUpInput.safeParse({ email: 'nope', password: '', confirm: '', terms: true }).success,
    ).toBe(false);
  });

  it('asks for terms until the current version is accepted', () => {
    expect(needsTerms({ termsVersion: TERMS_VERSION })).toBe(false);
    expect(needsTerms({ termsVersion: '2000-01-01' })).toBe(true);
  });

  it('gives the admin role to listed addresses, whatever the case', () => {
    expect(roleFor('Root@Example.com', ['root@example.com'])).toBe('admin');
    expect(roleFor('ada@example.com', ['root@example.com'])).toBe('member');
  });
});
