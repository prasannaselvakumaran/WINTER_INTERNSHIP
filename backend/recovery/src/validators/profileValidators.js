import { z } from 'zod';
import { PASSWORD_REQUIREMENT_REGEX } from '../utils/password.js';
import { isValidTimeZone } from '../utils/dateUtils.js';

export const ALLOWED_DATE_FORMATS = ['MMM D, YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD'];
export const ALLOWED_REMINDER_PREFS = [
  '15 minutes before activity',
  '30 minutes before activity',
  'Morning summary at 7:00 AM'
];
export const PRIVACY_VISIBILITIES = ['circles_and_partner', 'private'];
export const PRIVACY_PROGRESS_LEVELS = ['status_only', 'status_and_routine'];

export const profileInfoSchema = z.object({
  fullName: z
    .string({ required_error: 'Enter your full name.' })
    .trim()
    .min(1, 'Enter your full name.')
    .max(120, 'Full name must be 120 characters or fewer.'),
  email: z
    .string({ required_error: 'Enter your email address.' })
    .trim()
    .min(1, 'Enter your email address.')
    .email('Enter a valid email address (e.g. name@domain.com).')
    .max(255, 'Email address must be 255 characters or fewer.')
    .transform((v) => v.toLowerCase())
});

export const preferencesSchema = z.object({
  timezone: z
    .string({ required_error: 'Select a valid time zone.' })
    .trim()
    .min(1, 'Select a valid time zone.')
    .max(100, 'Time zone name is too long.')
    .refine(isValidTimeZone, 'Select a valid IANA time zone (e.g., UTC or America/New_York).'),
  dateFormat: z.enum(ALLOWED_DATE_FORMATS, {
    required_error: 'Select a date format.'
  }),
  reminderPreference: z.enum(ALLOWED_REMINDER_PREFS, {
    required_error: 'Select a preferred reminder timing.'
  })
});

export const notificationsSchema = z.object({
  notifyUpcoming: z.boolean(),
  notifyMissed: z.boolean(),
  notifyWeekly: z.boolean(),
  notifyPartner: z.boolean(),
  notifyCircles: z.boolean()
});

export const privacySchema = z.object({
  privacyVisibility: z.enum(PRIVACY_VISIBILITIES, {
    required_error: 'Choose a profile visibility setting.'
  }),
  privacyProgressLevel: z.enum(PRIVACY_PROGRESS_LEVELS, {
    required_error: 'Choose shared progress permissions.'
  })
});

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ required_error: 'Enter your current password.' })
      .min(1, 'Enter your current password.'),
    newPassword: z
      .string({ required_error: 'Create a new password.' })
      .min(1, 'Create a new password.')
      .max(128, 'Password must be 128 characters or fewer.')
      .regex(
        PASSWORD_REQUIREMENT_REGEX,
        'Use at least 8 characters with at least one letter and one number.'
      ),
    confirmNewPassword: z
      .string({ required_error: 'Confirm your new password.' })
      .min(1, 'Confirm your new password.')
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    path: ['confirmNewPassword'],
    message: 'New passwords do not match.'
  });

export const deleteAccountSchema = z.object({
  currentPassword: z
    .string({ required_error: 'Enter your current password to confirm deletion.' })
    .min(1, 'Enter your current password to confirm deletion.'),
  confirmationText: z
    .string({ required_error: 'Type DELETE to confirm account deletion.' })
    .trim()
    .refine((val) => val === 'DELETE', 'Type DELETE exactly to confirm permanent account deletion.')
});
