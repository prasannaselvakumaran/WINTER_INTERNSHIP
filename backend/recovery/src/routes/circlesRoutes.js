import { Router } from 'express';

export function createCirclesRoutes({ circlesController, authMiddleware }) {
  const router = Router();
  router.use(authMiddleware.authenticate);

  router.get('/', circlesController.getWorkspace);
  router.post('/', circlesController.createCircle);
  router.post('/join', circlesController.joinByCode);
  router.delete('/partner', circlesController.removePartner);
  router.post('/invitations/:invitationId/respond', circlesController.respondInvitation);

  router.post('/:id/invitations', circlesController.inviteMember);
  router.delete('/:id/invitations/:invitationId', circlesController.cancelInvitation);
  router.put('/:id/privacy', circlesController.updatePrivacy);
  router.post('/:id/updates', circlesController.shareUpdate);
  router.post('/:id/interactions', circlesController.sendInteraction);
  router.post('/:id/partner', circlesController.setPartner);
  router.delete('/:id/members/:memberId', circlesController.removeMember);
  router.post('/:id/leave', circlesController.leaveCircle);
  router.post('/:id/reports', circlesController.reportCircle);

  return router;
}
