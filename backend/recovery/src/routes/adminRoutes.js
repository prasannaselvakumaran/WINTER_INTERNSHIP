import { Router } from 'express';

export function createAdminRoutes({ adminController, authMiddleware }) {
  const router = Router();
  router.use(authMiddleware.authenticate);

  const allowAnyAdmin = authMiddleware.requireRole('SUPER_ADMIN', 'MODERATOR', 'SUPPORT');
  const allowModeratorOrAbove = authMiddleware.requireRole('SUPER_ADMIN', 'MODERATOR');
  const allowSuperAdminOnly = authMiddleware.requireRole('SUPER_ADMIN');

  router.get('/access-check', allowAnyAdmin, (req, res) => {
    res.status(200).json({ authorized: true, role: req.user.role });
  });

  router.get('/overview', allowAnyAdmin, adminController.getOverview);
  router.get('/users', allowAnyAdmin, adminController.listUsers);
  router.get('/users/:userId', allowAnyAdmin, adminController.getUserDetails);
  router.patch('/users/:userId/status', allowSuperAdminOnly, adminController.updateUserStatus);

  router.get('/circles', allowAnyAdmin, adminController.listCircles);
  router.patch('/circles/:circleId/status', allowModeratorOrAbove, adminController.updateCircleStatus);

  router.get('/reports', allowAnyAdmin, adminController.listReports);
  router.post('/reports/:reportId/decision', allowModeratorOrAbove, adminController.decideReport);

  router.get('/activity', allowAnyAdmin, adminController.listAuditLogs);

  return router;
}
