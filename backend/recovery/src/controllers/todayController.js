import { AppError } from '../utils/AppError.js';

export function createTodayController({ todayService }) {
  async function getToday(req, res, next) {
    try {
      const dashboard = await todayService.getDashboard({ userId: req.user.id });
      return res.status(200).json(dashboard);
    } catch (err) {
      return next(err);
    }
  }

  async function checkIn(req, res, next) {
    try {
      const occurrenceId = Number(req.params.id);
      if (!Number.isInteger(occurrenceId) || occurrenceId <= 0) {
        return next(new AppError(400, 'Invalid commitment identifier.', 'INVALID_ID'));
      }
      const result = await todayService.checkIn({
        userId: req.user.id,
        occurrenceId,
        payload: req.validatedBody
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  }

  async function recover(req, res, next) {
    try {
      const result = await todayService.applyRecovery({
        userId: req.user.id,
        decisions: req.validatedBody.decisions
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  }

  return {
    getToday,
    checkIn,
    recover
  };
}
