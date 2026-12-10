import { Router } from 'express';

export function createProfileRoutes({ profileController, authMiddleware }) {
  const router = Router();
  router.use(authMiddleware.authenticate);

  router.get('/', profileController.getSettings);
  router.put('/info', profileController.updateInfo);
  router.put('/preferences', profileController.updatePreferences);
  router.put('/notifications', profileController.updateNotifications);
  router.put('/privacy', profileController.updatePrivacy);
  router.post('/password', profileController.changePassword);
  router.post('/sessions/revoke-others', profileController.revokeOtherSessions);
  router.get('/export', profileController.exportData);
  router.post('/delete-account', profileController.deleteAccount);

  return router;
}
