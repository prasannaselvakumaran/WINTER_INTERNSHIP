import { z } from 'zod';

export const GOAL_CATEGORIES = [
  'Learning',
  'Career',
  'Fitness',
  'Personal Development',
  'Other'
];

export const GOAL_PRIORITIES = ['High', 'Medium', 'Low'];
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const goalCreateSchema = z.object({
  title: z
    .string({ required_error: 'Enter a title for your goal.' })
    .trim()
    .min(1, 'Enter a title for your goal.')
    .max(180, 'Goal title must be 180 characters or fewer.'),
  description: z
    .string()
    .trim()
    .max(2000, 'Description must be 2000 characters or fewer.')
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  category: z.enum(GOAL_CATEGORIES).default('Personal Development'),
  priority: z.enum(GOAL_PRIORITIES).default('Medium'),
  targetDate: z
    .union([
      z.literal(''),
      z.null(),
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Target date must be in YYYY-MM-DD format.')
    ])
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
});

export const goalUpdateSchema = goalCreateSchema.partial().extend({
  status: z.enum(['Active', 'Paused', 'Archived']).optional(),
  outcomeSummary: z.string().trim().max(255).optional().nullable(),
  outcomeCurrent: z.coerce.number().min(0).max(999999).optional(),
  outcomeTarget: z.coerce.number().min(1).max(999999).optional().nullable(),
  outcomeUnit: z.string().trim().max(40).optional().nullable()
});

function refineRoutineSchedule(data, ctx) {
  const uniqueDays = WEEKDAYS.filter((d) => (data.scheduledDays || []).includes(d));

  if (data.scheduleType === 'fixed') {
    if (uniqueDays.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduledDays'],
        message: 'Select at least one day.'
      });
      return;
    }
    if (data.weeklyTarget !== undefined && data.weeklyTarget !== uniqueDays.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['weeklyTarget'],
        message: 'Weekly frequency must match the number of selected weekdays.'
      });
    }
  } else if (data.scheduleType === 'flexible') {
    if (uniqueDays.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduledDays'],
        message: 'Flexible weekly target routines cannot specify fixed weekdays.'
      });
    }
    if (!data.weeklyTarget || data.weeklyTarget < 1 || data.weeklyTarget > 7) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['weeklyTarget'],
        message: 'Choose a weekly target between 1 and 7 sessions.'
      });
    }
  }
}

export const routineBaseObjectSchema = z.object({
  name: z
    .string({ required_error: 'Enter a routine name.' })
    .trim()
    .min(1, 'Enter a routine name.')
    .max(180, 'Routine name must be 180 characters or fewer.'),
  scheduleType: z.enum(['fixed', 'flexible']),
  scheduledDays: z.array(z.enum(WEEKDAYS)).default([]),
  weeklyTarget: z.coerce.number().int().min(1).max(7).optional(),
  preferredTime: z
    .string()
    .trim()
    .min(1, 'Select a preferred time.')
    .max(40, 'Preferred time must be 40 characters or fewer.')
    .default('7:30 AM'),
  expectedMinutes: z.coerce
    .number({ invalid_type_error: 'Expected effort must be a number of minutes.' })
    .int()
    .min(5, 'Expected effort must be at least 5 minutes.')
    .max(480, 'Expected effort must be 480 minutes or fewer.')
    .default(20),
  minimumEffort: z
    .string({ required_error: 'Enter a minimum acceptable effort.' })
    .trim()
    .min(1, 'Enter a minimum acceptable effort.')
    .max(160, 'Minimum acceptable effort must be 160 characters or fewer.'),
  reminderSetting: z
    .string()
    .trim()
    .max(60)
    .default('15 min before')
});

export const routinePayloadSchema = routineBaseObjectSchema
  .superRefine(refineRoutineSchedule)
  .transform((data) => {
    const uniqueDays = WEEKDAYS.filter((d) => data.scheduledDays.includes(d));
    return {
      ...data,
      scheduledDays: data.scheduleType === 'fixed' ? uniqueDays : [],
      weeklyTarget:
        data.scheduleType === 'fixed' ? uniqueDays.length : Number(data.weeklyTarget || 3)
    };
  });

export const routineCreateSchema = routineBaseObjectSchema
  .extend({
    goalId: z.coerce.number().int().positive('A valid goalId is required.')
  })
  .superRefine(refineRoutineSchedule)
  .transform((data) => {
    const uniqueDays = WEEKDAYS.filter((d) => data.scheduledDays.includes(d));
    return {
      ...data,
      scheduledDays: data.scheduleType === 'fixed' ? uniqueDays : [],
      weeklyTarget:
        data.scheduleType === 'fixed' ? uniqueDays.length : Number(data.weeklyTarget || 3)
    };
  });

export const routineUpdateSchema = z
  .object({
    goalId: z.coerce.number().int().positive('A valid goalId is required.').optional(),
    name: routineBaseObjectSchema.shape.name.optional(),
    scheduleType: z.enum(['fixed', 'flexible']).optional(),
    scheduledDays: z.array(z.enum(WEEKDAYS)).optional(),
    weeklyTarget: z.coerce.number().int().min(1).max(7).optional(),
    preferredTime: routineBaseObjectSchema.shape.preferredTime.optional(),
    expectedMinutes: routineBaseObjectSchema.shape.expectedMinutes.optional(),
    minimumEffort: routineBaseObjectSchema.shape.minimumEffort.optional(),
    reminderSetting: routineBaseObjectSchema.shape.reminderSetting.optional(),
    status: z.enum(['Active', 'Paused', 'Archived']).optional()
  })
  .superRefine((data, ctx) => {
    const hasScheduleFields =
      data.scheduleType !== undefined ||
      data.scheduledDays !== undefined ||
      data.weeklyTarget !== undefined;
    if (!hasScheduleFields) return;

    if (!data.scheduleType) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduleType'],
        message: 'Include scheduleType when updating scheduled days or weekly target.'
      });
      return;
    }

    refineRoutineSchedule(
      {
        scheduleType: data.scheduleType,
        scheduledDays: data.scheduledDays ?? [],
        weeklyTarget: data.weeklyTarget
      },
      ctx
    );
  });

export const onboardingCompleteSchema = z.object({
  goal: goalCreateSchema,
  routine: routinePayloadSchema
});
