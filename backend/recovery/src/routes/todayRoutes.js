import { Router } from 'express';
import { validateBody } from '../middleware/validate.js';
import { checkinSchema, recoverySchema } from '../validators/todayValidators.js';

export function createTodayRoutes({ todayController, authMiddleware }) {
  const router = Router();
  router.use(authMiddleware.authenticate);

  router.get('/today', todayController.getToday);
  router.post('/today/recovery', validateBody(recoverySchema), todayController.recover);
  router.post('/commitments/:id/checkin', validateBody(checkinSchema), todayController.checkIn);

  return router;
}
