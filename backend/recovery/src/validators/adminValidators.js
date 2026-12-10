import { z } from 'zod';

export const adminUsersQuerySchema = z.object({
  search: z.string().trim().max(120).default(''),
  status: z.enum(['All', 'Active', 'Suspended', 'Deleted']).default('All'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export const adminCirclesQuerySchema = z.object({
  status: z.enum(['All', 'Reported', 'Active', 'Restricted', 'Archived']).default('All'),
  search: z.string().trim().max(120).default('')
});

export const adminActivityQuerySchema = z.object({
  targetType: z.enum(['All', 'user', 'circle', 'report']).default('All'),
  search: z.string().trim().max(120).default('')
});

export const adminReportsQuerySchema = z.object({
  status: z.enum(['All', 'Pending', 'Resolved', 'Dismissed']).default('All')
});

export const updateUserStatusSchema = z.object({
  status: z.enum(['Active', 'Suspended'], {
    required_error: 'Specify target account status (Active or Suspended).'
  }),
  reason: z
    .string({ required_error: 'Enter an audit reason for changing account status.' })
    .trim()
    .min(3, 'Enter an audit reason (at least 3 characters).')
    .max(500, 'Reason must be 500 characters or fewer.')
});

export const updateCircleStatusSchema = z.object({
  status: z.enum(['Active', 'Restricted'], {
    required_error: 'Specify circle status (Active or Restricted).'
  }),
  reason: z
    .string({ required_error: 'Enter an audit reason for changing circle status.' })
    .trim()
    .min(3, 'Enter an audit reason (at least 3 characters).')
    .max(500, 'Reason must be 500 characters or fewer.')
});

export const moderationDecisionSchema = z.object({
  decision: z.enum(['resolve', 'dismiss'], {
    required_error: 'Select resolve or dismiss.'
  }),
  reason: z
    .string({ required_error: 'Enter a moderation decision note.' })
    .trim()
    .min(3, 'Enter a moderation decision note (at least 3 characters).')
    .max(500, 'Reason must be 500 characters or fewer.'),
  restrictCircle: z.boolean().default(false)
});
