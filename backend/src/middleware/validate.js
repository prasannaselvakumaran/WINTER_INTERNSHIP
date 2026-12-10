import { AppError } from '../utils/AppError.js';

export function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const fields = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || '_form';
        if (!fields[key]) {
          fields[key] = issue.message;
        }
      }
      return next(
        new AppError(
          400,
          'Check the highlighted fields and try again.',
          'VALIDATION_ERROR',
          fields
        )
      );
    }
    req.validatedBody = parsed.data;
    return next();
  };
}
