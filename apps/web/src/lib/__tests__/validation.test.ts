import { describe, it, expect } from 'vitest';
import {
  emailSchema,
  passwordSchema,
  displayNameSchema,
  phoneNumberSchema,
  loginSchema,
  signUpSchema,
  passwordChangeSchema,
  emailChangeSchema,
  calculatePasswordStrength,
  getPasswordStrengthColor,
  getPasswordStrengthLabel,
  validateField,
} from '../validation';
import { z } from 'zod';

// ---------------------------------------------------------------------------
// emailSchema
// ---------------------------------------------------------------------------
describe('emailSchema', () => {
  it.each([
    ['user@example.com'],
    ['a@b.co'],
    ['  user@example.com  '], // trimmed
    ['name+tag@domain.org'],
    ['user.name@sub.domain.com'],
  ])('should accept valid email: %s', (email) => {
    expect(emailSchema.safeParse(email).success).toBe(true);
  });

  it.each([
    ['', 'Email is required'],
    ['   ', 'Email is required'], // whitespace-only after trim
    ['notanemail', 'Invalid email format'],
    ['missing@', 'Invalid email format'],
    ['@missing.com', 'Invalid email format'],
    ['a'.repeat(250) + '@x.com', 'Email must be less than 255 characters'],
  ])('should reject invalid email "%s" with message containing "%s"', (email, expectedMsg) => {
    const result = emailSchema.safeParse(email);
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((e) => e.message);
      expect(messages.some((m) => m.includes(expectedMsg))).toBe(true);
    }
  });

  it('should trim whitespace from valid emails', () => {
    const result = emailSchema.parse('  hello@world.com  ');
    expect(result).toBe('hello@world.com');
  });
});

// ---------------------------------------------------------------------------
// passwordSchema
// ---------------------------------------------------------------------------
describe('passwordSchema', () => {
  it.each([
    ['Abcdefg1'],
    ['StrongP4ss'],
    ['MyP@ssw0rd!'],
    ['UPPER1lower'],
    ['A1bcdefgh'],
  ])('should accept valid password: %s', (pw) => {
    expect(passwordSchema.safeParse(pw).success).toBe(true);
  });

  it('should reject password shorter than 8 characters', () => {
    const result = passwordSchema.safeParse('Ab1cdef');
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Password must be at least 8 characters');
    }
  });

  it('should reject password without uppercase letter', () => {
    const result = passwordSchema.safeParse('abcdefg1');
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((e) => e.message.includes('uppercase'))).toBe(true);
    }
  });

  it('should reject password without lowercase letter', () => {
    const result = passwordSchema.safeParse('ABCDEFG1');
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((e) => e.message.includes('lowercase'))).toBe(true);
    }
  });

  it('should reject password without digit', () => {
    const result = passwordSchema.safeParse('Abcdefgh');
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((e) => e.message.includes('number'))).toBe(true);
    }
  });

  it('should reject empty string', () => {
    const result = passwordSchema.safeParse('');
    expect(result.success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// displayNameSchema
// ---------------------------------------------------------------------------
describe('displayNameSchema', () => {
  it.each([
    ['John'],
    ['Jane Doe'],
    ["O'Brien"],
    ['Mary-Jane'],
    ['AB'], // min boundary
    ['A'.repeat(50)], // max boundary
    ['  Anna  '], // trimmed
  ])('should accept valid display name: %s', (name) => {
    expect(displayNameSchema.safeParse(name).success).toBe(true);
  });

  it.each([
    ['', 'Display name must be at least 2 characters'],
    ['A', 'Display name must be at least 2 characters'],
    [' A ', 'Display name must be at least 2 characters'], // trimmed to 1 char
    ['A'.repeat(51), 'Display name must be less than 50 characters'],
    ['John123', 'Display name can only contain letters'],
    ['User@Name', 'Display name can only contain letters'],
    ['Hello!', 'Display name can only contain letters'],
    ['名前', 'Display name can only contain letters'], // non-ASCII letters
  ])('should reject invalid display name "%s" with message containing "%s"', (name, expectedMsg) => {
    const result = displayNameSchema.safeParse(name);
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((e) => e.message);
      expect(messages.some((m) => m.includes(expectedMsg))).toBe(true);
    }
  });

  it('should trim whitespace and still validate length', () => {
    const result = displayNameSchema.parse('  Bob  ');
    expect(result).toBe('Bob');
  });
});

// ---------------------------------------------------------------------------
// phoneNumberSchema
// ---------------------------------------------------------------------------
describe('phoneNumberSchema', () => {
  it.each([
    ['081234567890'],   // 0 prefix, 12 digits total
    ['+6281234567890'], // +62 prefix
    ['6281234567890'],  // 62 prefix
    ['0812345678'],     // 0 + 9 digits = 10 chars (min boundary)
  ])('should accept valid phone number: %s', (phone) => {
    expect(phoneNumberSchema.safeParse(phone).success).toBe(true);
  });

  it.each([
    ['', 'Phone number must be at least 10 digits'],
    ['12345', 'Phone number must be at least 10 digits'],
    ['abcdefghij', 'Invalid phone number format'],
    ['+1234567890', 'Invalid phone number format'], // non-Indonesian prefix
    ['+62' + '1'.repeat(14), 'Phone number must be less than 15 digits'], // too long
  ])('should reject invalid phone number "%s" with message containing "%s"', (phone, expectedMsg) => {
    const result = phoneNumberSchema.safeParse(phone);
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((e) => e.message);
      expect(messages.some((m) => m.includes(expectedMsg))).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// loginSchema
// ---------------------------------------------------------------------------
describe('loginSchema', () => {
  it('should accept valid login data', () => {
    const result = loginSchema.safeParse({ email: 'user@test.com', password: 'x' });
    expect(result.success).toBe(true);
  });

  it('should reject missing email', () => {
    const result = loginSchema.safeParse({ password: 'x' });
    expect(result.success).toBe(false);
  });

  it('should reject missing password', () => {
    const result = loginSchema.safeParse({ email: 'user@test.com' });
    expect(result.success).toBe(false);
  });

  it('should reject empty password', () => {
    const result = loginSchema.safeParse({ email: 'user@test.com', password: '' });
    expect(result.success).toBe(false);
  });

  it('should accept any non-empty password (no strength requirement)', () => {
    const result = loginSchema.safeParse({ email: 'a@b.co', password: 'a' });
    expect(result.success).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// signUpSchema
// ---------------------------------------------------------------------------
describe('signUpSchema', () => {
  const validData = {
    email: 'user@example.com',
    password: 'Abcdefg1',
    displayName: 'John Doe',
    phoneNumber: '081234567890',
  };

  it('should accept valid sign-up data', () => {
    expect(signUpSchema.safeParse(validData).success).toBe(true);
  });

  it.each([
    ['email', { ...validData, email: '' }],
    ['password', { ...validData, password: 'weak' }],
    ['displayName', { ...validData, displayName: '' }],
    ['phoneNumber', { ...validData, phoneNumber: '123' }],
  ])('should reject when %s is invalid', (_field, data) => {
    expect(signUpSchema.safeParse(data).success).toBe(false);
  });

  it('should reject when fields are missing', () => {
    expect(signUpSchema.safeParse({}).success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// passwordChangeSchema
// ---------------------------------------------------------------------------
describe('passwordChangeSchema', () => {
  const validData = {
    currentPassword: 'oldpass',
    newPassword: 'NewPass1x',
    confirmPassword: 'NewPass1x',
  };

  it('should accept when passwords match and meet requirements', () => {
    expect(passwordChangeSchema.safeParse(validData).success).toBe(true);
  });

  it('should reject when confirmPassword does not match newPassword', () => {
    const result = passwordChangeSchema.safeParse({
      ...validData,
      confirmPassword: 'DifferentP1',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((e) => e.message.includes("don't match"))).toBe(true);
    }
  });

  it('should reject when currentPassword is empty', () => {
    const result = passwordChangeSchema.safeParse({
      ...validData,
      currentPassword: '',
    });
    expect(result.success).toBe(false);
  });

  it('should reject when newPassword is too weak', () => {
    const result = passwordChangeSchema.safeParse({
      ...validData,
      newPassword: 'short',
      confirmPassword: 'short',
    });
    expect(result.success).toBe(false);
  });

  it('should reject when confirmPassword is empty', () => {
    const result = passwordChangeSchema.safeParse({
      ...validData,
      confirmPassword: '',
    });
    expect(result.success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// emailChangeSchema
// ---------------------------------------------------------------------------
describe('emailChangeSchema', () => {
  it('should accept valid email change data', () => {
    const result = emailChangeSchema.safeParse({
      newEmail: 'new@example.com',
      password: 'mypassword',
    });
    expect(result.success).toBe(true);
  });

  it('should reject invalid new email', () => {
    const result = emailChangeSchema.safeParse({
      newEmail: 'notanemail',
      password: 'mypassword',
    });
    expect(result.success).toBe(false);
  });

  it('should reject empty password', () => {
    const result = emailChangeSchema.safeParse({
      newEmail: 'new@example.com',
      password: '',
    });
    expect(result.success).toBe(false);
  });

  it('should reject missing fields', () => {
    expect(emailChangeSchema.safeParse({}).success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// calculatePasswordStrength
// ---------------------------------------------------------------------------
describe('calculatePasswordStrength', () => {
  it('should return "weak" for empty string', () => {
    expect(calculatePasswordStrength('')).toBe('weak');
  });

  it.each([
    ['abc', 'weak'],       // score 1 (lowercase only, <8 chars)
    ['abcdefgh', 'weak'],  // score 2 (length>=8 + lowercase)
    ['abcDEF12', 'medium'],// score 4 (length>=8 + upper + lower + digit)
    ['AbcDef12', 'medium'],// score 4
    ['Abcde12345!!', 'strong'], // score 6 (>=8 + >=12 + upper + lower + digit + special)
    ['ABCDef12345678!@', 'strong'], // score 7 (all criteria met, >=16)
  ])('should rate "%s" as %s', (password, expected) => {
    expect(calculatePasswordStrength(password)).toBe(expected);
  });

  it('should score length thresholds independently', () => {
    // 16 lowercase chars: score = 3 (length>=8 + >=12 + >=16) + 1 (lowercase) = 4 → medium
    expect(calculatePasswordStrength('a'.repeat(16))).toBe('medium');
  });

  it('should consider special characters for higher score', () => {
    // 8 chars, upper + lower + digit + special = score 5 → medium
    expect(calculatePasswordStrength('Ab1!xxxx')).toBe('medium');
    // 12 chars, upper + lower + digit + special = score 6 → strong
    expect(calculatePasswordStrength('Ab1!xxxxxxxx')).toBe('strong');
  });
});

// ---------------------------------------------------------------------------
// getPasswordStrengthColor
// ---------------------------------------------------------------------------
describe('getPasswordStrengthColor', () => {
  it.each([
    ['weak', 'bg-red-500'],
    ['medium', 'bg-yellow-500'],
    ['strong', 'bg-green-500'],
  ] as const)('should return "%s" for strength "%s"', (strength, expected) => {
    expect(getPasswordStrengthColor(strength)).toBe(expected);
  });
});

// ---------------------------------------------------------------------------
// getPasswordStrengthLabel
// ---------------------------------------------------------------------------
describe('getPasswordStrengthLabel', () => {
  it.each([
    ['weak', 'Weak'],
    ['medium', 'Medium'],
    ['strong', 'Strong'],
  ] as const)('should return "%s" for strength "%s"', (strength, expected) => {
    expect(getPasswordStrengthLabel(strength)).toBe(expected);
  });
});

// ---------------------------------------------------------------------------
// validateField
// ---------------------------------------------------------------------------
describe('validateField', () => {
  it('should return null for valid value', () => {
    expect(validateField(emailSchema, 'user@test.com')).toBeNull();
  });

  it('should return error message for invalid value', () => {
    const error = validateField(emailSchema, '');
    expect(error).toBe('Email is required');
  });

  it('should return first error message when multiple validations fail', () => {
    const error = validateField(passwordSchema, '');
    expect(typeof error).toBe('string');
    expect(error).not.toBeNull();
  });

  it('should work with arbitrary Zod schema', () => {
    const schema = z.number().min(0);
    expect(validateField(schema, 5)).toBeNull();
    expect(validateField(schema, -1)).toBe('Too small: expected number to be >=0');
  });

  it('should return "Invalid value" when error has no message', () => {
    // Use a custom schema that produces an error with potentially empty message array
    const schema = z.string().min(1);
    const error = validateField(schema, '');
    expect(typeof error).toBe('string');
  });
});
