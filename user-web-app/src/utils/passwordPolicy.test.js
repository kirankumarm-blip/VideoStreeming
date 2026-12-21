import {
  MIN_PASSWORD_LENGTH,
  PASSWORD_REQUIREMENTS,
  validatePassword,
  calculatePasswordStrength
} from './passwordPolicy';

describe('passwordPolicy utility (user-web-app)', () => {
  test('defines minimum length 6 and 5 mandatory requirements', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(6);
    expect(PASSWORD_REQUIREMENTS).toHaveLength(5);
  });

  test('rejects empty and weak passwords with specific firstError guidance', () => {
    expect(validatePassword('').isValid).toBe(false);
    expect(validatePassword('').firstError).toBe('Please fill out password');

    expect(validatePassword('Aa1!').firstError).toContain('at least 6 characters');
    expect(validatePassword('lowercase1!').firstError).toContain('uppercase');
    expect(validatePassword('UPPERCASE1!').firstError).toContain('lowercase');
    expect(validatePassword('NoNumbers!').firstError).toContain('number');
    expect(validatePassword('NoSpecial1').firstError).toContain('special character');
  });

  test('accepts strong password meeting all criteria', () => {
    const result = validatePassword('Strong@123');
    expect(result.isValid).toBe(true);
    expect(result.firstError).toBe('');
    expect(result.errors).toEqual([]);
  });

  test('calculatePasswordStrength never reports Good/Strong when mandatory rules are unmet', () => {
    expect(calculatePasswordStrength('').label).toBe('Empty');
    expect(calculatePasswordStrength('abcdef').isValid).toBe(false);
    expect(calculatePasswordStrength('abcdef').label).toBe('Weak');
    expect(calculatePasswordStrength('Abcdef12').isValid).toBe(false);
    expect(calculatePasswordStrength('Abcdef12').label).toBe('Incomplete');
    expect(calculatePasswordStrength('Aa1!bc').label).toBe('Good');
    expect(calculatePasswordStrength('Aa1!bcde').label).toBe('Strong');
    expect(calculatePasswordStrength('Aa1!bcdefg').label).toBe('Very Strong');
  });
});
