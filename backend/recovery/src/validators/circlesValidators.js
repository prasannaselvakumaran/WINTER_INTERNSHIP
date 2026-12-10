import { z } from 'zod';

export const REPORT_REASONS = [
  'Spam or promotional links',
  'Harassment or disrespectful behaviour',
  'Unsafe or misleading challenge rules',
  'Privacy boundary violation',
  'Other concern'
];

export const createCircleSchema = z.object({
  name: z
    .string({ required_error: 'Enter a circle name.' })
    .trim()
    .min(1, 'Enter a circle name.')
    .max(120, 'Circle name must be 120 characters or fewer.'),
  objective: z
    .string({ required_error: 'Enter a shared objective.' })
    .trim()
    .min(1, 'Enter a shared objective.')
    .max(255, 'Shared objective must be 255 characters or fewer.'),
  purpose: z
    .string()
    .trim()
    .max(1000, 'Purpose must be 1000 characters or fewer.')
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  challengeTitle: z
    .string()
    .trim()
    .max(180, 'Challenge title must be 180 characters or fewer.')
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  challengeRules: z
    .string()
    .trim()
    .max(255, 'Challenge rules must be 255 characters or fewer.')
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null))
});

export const inviteMemberSchema = z.object({
  email: z
    .string({ required_error: 'Enter an email address to invite.' })
    .trim()
    .min(1, 'Enter an email address to invite.')
    .email('Enter a valid email address.')
    .max(255)
    .transform((v) => v.toLowerCase())
});

export const joinByCodeSchema = z.object({
  inviteCode: z
    .string({ required_error: 'Enter an invitation code.' })
    .trim()
    .min(4, 'Enter a valid invitation code.')
    .max(32, 'Invitation code must be 32 characters or fewer.')
    .transform((v) => v.toUpperCase())
});

export const respondInvitationSchema = z.object({
  decision: z.enum(['accept', 'decline'], {
    required_error: 'Specify accept or decline.'
  })
});

export const privacyPreferencesSchema = z.object({
  shareRoutineStatus: z.boolean(),
  shareGoalTitle: z.boolean().default(false),
  linkedRoutineIds: z.array(z.coerce.number().int().positive()).max(50).default([])
});

export const shareUpdateSchema = z.object({
  content: z
    .string({ required_error: 'Enter an update to share with the circle.' })
    .trim()
    .min(1, 'Enter an update to share with the circle.')
    .max(500, 'Update must be 500 characters or fewer.')
});

export const interactionSchema = z.object({
  type: z.enum(['encouragement', 'update_request']),
  targetUserId: z.coerce.number().int().positive('Select a valid member.')
});

export const setPartnerSchema = z.object({
  partnerUserId: z.coerce.number().int().positive('Select a valid member.')
});

export const reportCircleSchema = z.object({
  reason: z.enum(REPORT_REASONS, {
    required_error: 'Select a reason for reporting.'
  }),
  reportedUserId: z.coerce.number().int().positive().optional().nullable(),
  details: z
    .string()
    .trim()
    .max(2000, 'Details must be 2000 characters or fewer.')
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null))
});
