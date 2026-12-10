import { Router } from 'express';
import { validateBody } from '../middleware/validate.js';
import { onboardingCompleteSchema } from '../validators/goalsValidators.js';

export function createOnboardingRoutes({ onboardingController, authMiddleware }) {
  const router = Router();
  router.use(authMiddleware.authenticate);

  router.post('/complete', validateBody(onboardingCompleteSchema), onboardingController.complete);

  return router;
}
