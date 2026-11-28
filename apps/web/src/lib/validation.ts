import { z } from 'zod';

// Email validation
export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Email is required')
  .email('Invalid email format')
  .max(255, 'Email must be less than 255 characters');

// Password validation with strength requirements
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must contain at least 1 uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least 1 lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least 1 number');

// Display name validation
export const displayNameSchema = z
  .string()
  .trim()
  .min(2, 'Display name must be at least 2 characters')
  .max(50, 'Display name must be less than 50 characters')
  .regex(
    /^[a-zA-Z\s\-']+$/,
    'Display name can only contain letters, spaces, hyphens, and apostrophes'
  );

// Phone number validation — accepts Indonesian formats (+62, 62, 0 prefix)
// followed by 9–13 digits, covering mobile and landline numbers.
export const phoneNumberSchema = z
  .string()
  .trim()
  .min(10, 'Phone number must be at least 10 digits')
  .max(15, 'Phone number must be less than 15 digits')
  .regex(
    /^(\+62|62|0)?[0-9]{9,13}$/,
    'Invalid phone number format. Use Indonesian format (+62/62/0) or international'
  );

// Auth schemas
const loginPasswordSchema = z
  .string()
  .min(1, 'Password is required');

export const loginSchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema,
});

export const signUpSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
  phoneNumber: phoneNumberSchema,
});

// Password change schema
export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
  confirmPassword: z.string().min(1, 'Please confirm your password'),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

// Email change schema
export const emailChangeSchema = z.object({
  newEmail: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

/**
 * Calculate password strength based on a point system.
 *
 * Scoring criteria (max 7 points):
 *  - Length ≥ 8 chars:  +1
 *  - Length ≥ 12 chars: +1
 *  - Length ≥ 16 chars: +1
 *  - Has uppercase:     +1
 *  - Has lowercase:     +1
 *  - Has digit:         +1
 *  - Has special char:  +1
 *
 * Thresholds:
 *  - 0–3 points: weak
 *  - 4–5 points: medium
 *  - 6–7 points: strong
 */
type PasswordStrength = 'weak' | 'medium' | 'strong';

export const calculatePasswordStrength = (password: string): PasswordStrength => {
  if (!password) return 'weak';
  
  let score = 0;
  
  // Length checks — longer passwords are exponentially harder to brute-force
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (password.length >= 16) score++;
  
  // Character diversity — each class increases the keyspace
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  
  if (score <= 3) return 'weak';
  if (score <= 5) return 'medium';
  return 'strong';
};

export const getPasswordStrengthColor = (strength: PasswordStrength): string => {
  switch (strength) {
    case 'weak':
      return 'bg-red-500';
    case 'medium':
      return 'bg-yellow-500';
    case 'strong':
      return 'bg-green-500';
  }
};

export const getPasswordStrengthLabel = (strength: PasswordStrength): string => {
  switch (strength) {
    case 'weak':
      return 'Weak';
    case 'medium':
      return 'Medium';
    case 'strong':
      return 'Strong';
  }
};

// Validate single field
export const validateField = (
  schema: z.ZodSchema<unknown>,
  value: unknown
): string | null => {
  const result = schema.safeParse(value);
  if (result.success) return null;
  return result.error.issues[0]?.message || 'Invalid value';
};
