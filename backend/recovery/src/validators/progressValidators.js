import { z } from 'zod';

export const progressQuerySchema = z.object({
  range: z.enum(['7', '14', '30']).default('7').transform(Number),
  goalId: z
    .union([z.literal('all'), z.coerce.number().int().positive()])
    .default('all'),
  routineId: z
    .union([z.literal('all'), z.coerce.number().int().positive()])
    .default('all')
});

function optionalTrimmedString(maxLen, label) {
  return z
    .union([z.string(), z.null(), z.undefined()])
    .transform((v) => (typeof v === 'string' ? v.trim() : ''))
    .refine((v) => v.length <= maxLen, `${label} must be ${maxLen} characters or fewer.`)
    .transform((v) => (v.length > 0 ? v : null));
}

export const reflectionUpsertSchema = z
  .object({
    weekStartDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Week start date must be in YYYY-MM-DD format.')
      .optional(),
    wentWell: optionalTrimmedString(2000, 'What went well'),
    barriers: optionalTrimmedString(2000, 'What prevented follow-through'),
    scheduleRealistic: optionalTrimmedString(255, 'Schedule realism note'),
    nextWeekChange: optionalTrimmedString(255, 'Next week adjustment')
  })
  .superRefine((data, ctx) => {
    const hasContent =
      data.wentWell ||
      data.barriers ||
      data.scheduleRealistic ||
      data.nextWeekChange;
    if (!hasContent) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wentWell'],
        message: 'Enter at least one reflection note before saving.'
      });
    }
  });
