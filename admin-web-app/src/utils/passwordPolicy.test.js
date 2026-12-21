import { validatePassword, calculatePasswordStrength, MIN_PASSWORD_LENGTH } from './passwordPolicy';

describe('Admin Shared Password Policy (validatePassword & calculatePasswordStrength)', () => {
  test('rejects empty or short passwords (< 6 chars)', () => {
    expect(validatePassword('').isValid).toBe(false);
    expect(validatePassword('Ab1!').isValid).toBe(false);
    expect(validatePassword('Ab1!').firstError).toBe(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`
    );
  });

  test('rejects passwords missing uppercase, lowercase, number, or special character', () => {
    const noUpper = validatePassword('abcdef1!');
    expect(noUpper.isValid).toBe(false);
    expect(noUpper.firstError).toContain('uppercase');

    const noLower = validatePassword('ABCDEF1!');
    expect(noLower.isValid).toBe(false);
    expect(noLower.firstError).toContain('lowercase');

    const noNumber = validatePassword('Abcdef!@');
    expect(noNumber.isValid).toBe(false);
    expect(noNumber.firstError).toContain('number');

    const noSpecial = validatePassword('Abcdef12');
    expect(noSpecial.isValid).toBe(false);
    expect(noSpecial.firstError).toContain('special character');
  });

  test('accepts compliant passwords meeting all complexity requirements', () => {
    const valid = validatePassword('Abc12!');
    expect(valid.isValid).toBe(true);
    expect(valid.firstError).toBe('');
    expect(valid.errors).toEqual([]);

    const strong = calculatePasswordStrength('AdminPass2026!');
    expect(strong.isValid).toBe(true);
    expect(strong.label).toBe('Very Strong');
  });
});
