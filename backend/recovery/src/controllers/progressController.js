import {
  progressQuerySchema,
  reflectionUpsertSchema
} from '../validators/progressValidators.js';

export function createProgressController({ progressService }) {
  async function getProgress(req, res, next) {
    try {
      const parsed = progressQuerySchema.safeParse({
        range: req.query.range,
        goalId: req.query.goalId,
        routineId: req.query.routineId
      });
      if (!parsed.success) {
        const fields = {};
        for (const issue of parsed.error.issues) {
          const key = issue.path.join('.') || '_form';
          if (!fields[key]) fields[key] = issue.message;
        }
        return res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid progress filter parameters.',
            fields
          }
        });
      }

      const data = await progressService.getProgress({
        userId: req.user.id,
        rangeDays: parsed.data.range,
        goalId: parsed.data.goalId,
        routineId: parsed.data.routineId
      });

      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function saveReflection(req, res, next) {
    try {
      const parsed = reflectionUpsertSchema.safeParse(req.body);
      if (!parsed.success) {
        const fields = {};
        for (const issue of parsed.error.issues) {
          const key = issue.path.join('.') || '_form';
          if (!fields[key]) fields[key] = issue.message;
        }
        return res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message || 'Check the reflection fields.',
            fields
          }
        });
      }

      const result = await progressService.saveReflection({
        userId: req.user.id,
        data: parsed.data
      });

      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  return {
    getProgress,
    saveReflection
  };
}
