import {
  createCircleSchema,
  interactionSchema,
  inviteMemberSchema,
  joinByCodeSchema,
  privacyPreferencesSchema,
  reportCircleSchema,
  respondInvitationSchema,
  setPartnerSchema,
  shareUpdateSchema
} from '../validators/circlesValidators.js';

function validationError(res, parsedError, fallbackMessage) {
  const fields = {};
  for (const issue of parsedError.issues) {
    const key = issue.path.join('.') || '_form';
    if (!fields[key]) fields[key] = issue.message;
  }
  return res.status(400).json({
    error: {
      code: 'VALIDATION_ERROR',
      message: parsedError.issues[0]?.message || fallbackMessage,
      fields
    }
  });
}

function parsePositiveId(rawId) {
  const n = Number(rawId);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function createCirclesController({ circlesService }) {
  async function getWorkspace(req, res, next) {
    try {
      const workspace = await circlesService.listWorkspace({
        userId: req.user.id,
        userEmail: req.user.email,
        userTimezone: req.user.timezone || 'UTC'
      });
      res.status(200).json(workspace);
    } catch (err) {
      next(err);
    }
  }

  async function createCircle(req, res, next) {
    try {
      const parsed = createCircleSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Check the circle fields.');
      const circle = await circlesService.createCircle({
        userId: req.user.id,
        data: parsed.data
      });
      res.status(201).json({ circle });
    } catch (err) {
      next(err);
    }
  }

  async function inviteMember(req, res, next) {
    try {
      const circleId = parsePositiveId(req.params.id);
      if (!circleId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid circle ID.' } });
      }
      const parsed = inviteMemberSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Enter a valid email address.');
      const result = await circlesService.inviteMember({
        userId: req.user.id,
        userEmail: req.user.email,
        circleId,
        email: parsed.data.email
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function cancelInvitation(req, res, next) {
    try {
      const circleId = parsePositiveId(req.params.id);
      const invitationId = parsePositiveId(req.params.invitationId);
      if (!circleId || !invitationId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid ID.' } });
      }
      const result = await circlesService.cancelInvitation({
        userId: req.user.id,
        circleId,
        invitationId
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function respondInvitation(req, res, next) {
    try {
      const invitationId = parsePositiveId(req.params.invitationId);
      if (!invitationId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid invitation ID.' } });
      }
      const parsed = respondInvitationSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Invalid invitation response.');
      const result = await circlesService.respondToInvitation({
        userId: req.user.id,
        userEmail: req.user.email,
        invitationId,
        decision: parsed.data.decision
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function joinByCode(req, res, next) {
    try {
      const parsed = joinByCodeSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Enter a valid invitation code.');
      const result = await circlesService.joinByCode({
        userId: req.user.id,
        userEmail: req.user.email,
        inviteCode: parsed.data.inviteCode
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function updatePrivacy(req, res, next) {
    try {
      const circleId = parsePositiveId(req.params.id);
      if (!circleId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid circle ID.' } });
      }
      const parsed = privacyPreferencesSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Invalid privacy settings.');
      const result = await circlesService.updatePrivacy({
        userId: req.user.id,
        circleId,
        data: parsed.data
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function shareUpdate(req, res, next) {
    try {
      const circleId = parsePositiveId(req.params.id);
      if (!circleId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid circle ID.' } });
      }
      const parsed = shareUpdateSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Enter an update message.');
      const result = await circlesService.shareUpdate({
        userId: req.user.id,
        circleId,
        content: parsed.data.content
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function sendInteraction(req, res, next) {
    try {
      const circleId = parsePositiveId(req.params.id);
      if (!circleId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid circle ID.' } });
      }
      const parsed = interactionSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Invalid member interaction.');
      const result = await circlesService.sendInteraction({
        userId: req.user.id,
        circleId,
        type: parsed.data.type,
        targetUserId: parsed.data.targetUserId
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function setPartner(req, res, next) {
    try {
      const circleId = parsePositiveId(req.params.id);
      if (!circleId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid circle ID.' } });
      }
      const parsed = setPartnerSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Select a valid member.');
      const result = await circlesService.setPartner({
        userId: req.user.id,
        circleId,
        partnerUserId: parsed.data.partnerUserId
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function removePartner(req, res, next) {
    try {
      const result = await circlesService.removePartner({ userId: req.user.id });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function removeMember(req, res, next) {
    try {
      const circleId = parsePositiveId(req.params.id);
      const targetUserId = parsePositiveId(req.params.memberId);
      if (!circleId || !targetUserId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid ID.' } });
      }
      const result = await circlesService.removeMember({
        userId: req.user.id,
        circleId,
        targetUserId
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function leaveCircle(req, res, next) {
    try {
      const circleId = parsePositiveId(req.params.id);
      if (!circleId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid circle ID.' } });
      }
      const result = await circlesService.leaveCircle({
        userId: req.user.id,
        circleId
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }

  async function reportCircle(req, res, next) {
    try {
      const circleId = parsePositiveId(req.params.id);
      if (!circleId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid circle ID.' } });
      }
      const parsed = reportCircleSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Check report fields.');
      const result = await circlesService.reportCircle({
        userId: req.user.id,
        circleId,
        data: parsed.data
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }

  return {
    getWorkspace,
    createCircle,
    inviteMember,
    cancelInvitation,
    respondInvitation,
    joinByCode,
    updatePrivacy,
    shareUpdate,
    sendInteraction,
    setPartner,
    removePartner,
    removeMember,
    leaveCircle,
    reportCircle
  };
}
