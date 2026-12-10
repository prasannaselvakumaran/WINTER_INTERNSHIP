import { z } from 'zod';

export const checkinSchema = z
  .object({
    action: z.enum(['complete', 'minimum', 'partial', 'reschedule', 'skip']),
    partialDetail: z.string().trim().max(255).optional().nullable(),
    actualMinutes: z.coerce.number().int().min(1).max(480).optional().nullable(),
    rescheduleDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid reschedule date.')
      .optional()
      .nullable(),
    rescheduleTime: z.string().trim().min(1).max(40).optional().nullable(),
    skipReason: z.string().trim().max(255).optional().nullable()
  })
  .superRefine((data, ctx) => {
    if (data.action === 'partial' && (!data.partialDetail || data.partialDetail.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['partialDetail'],
        message: 'Enter the partial effort or progress you completed.'
      });
    }
    if (data.action === 'reschedule') {
      if (!data.rescheduleDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['rescheduleDate'],
          message: 'Select a target date to reschedule this commitment.'
        });
      }
      if (!data.rescheduleTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['rescheduleTime'],
          message: 'Select a target time slot.'
        });
      }
    }
  });

export const recoverySchema = z.object({
  decisions: z
    .array(
      z.object({
        routineId: z.coerce.number().int().positive(),
        decision: z.enum(['resume', 'adjust', 'pause']),
        expectedMinutes: z.coerce.number().int().min(5).max(480).optional(),
        preferredTime: z.string().trim().min(1).max(40).optional()
      })
    )
    .default([])
});
