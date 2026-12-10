import {
  adminActivityQuerySchema,
  adminCirclesQuerySchema,
  adminReportsQuerySchema,
  adminUsersQuerySchema,
  moderationDecisionSchema,
  updateCircleStatusSchema,
  updateUserStatusSchema
} from '../validators/adminValidators.js';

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

export function createAdminController({ adminService }) {
  async function getOverview(req, res, next) {
    try {
      const data = await adminService.getOverview({ adminUser: req.user });
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function listUsers(req, res, next) {
    try {
      const parsed = adminUsersQuerySchema.safeParse({
        search: req.query.search,
        status: req.query.status,
        page: req.query.page,
        limit: req.query.limit
      });
      if (!parsed.success) return validationError(res, parsed.error, 'Invalid user filter query.');
      const data = await adminService.listUsers(parsed.data);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function getUserDetails(req, res, next) {
    try {
      const userId = parsePositiveId(req.params.userId);
      if (!userId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid user ID.' } });
      }
      const data = await adminService.getUserDetails({ userId });
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function updateUserStatus(req, res, next) {
    try {
      const targetUserId = parsePositiveId(req.params.userId);
      if (!targetUserId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid user ID.' } });
      }
      const parsed = updateUserStatusSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Check status and reason fields.');
      const data = await adminService.updateUserStatus({
        adminUser: req.user,
        targetUserId,
        status: parsed.data.status,
        reason: parsed.data.reason
      });
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function listCircles(req, res, next) {
    try {
      const parsed = adminCirclesQuerySchema.safeParse({
        status: req.query.status,
        search: req.query.search
      });
      if (!parsed.success) return validationError(res, parsed.error, 'Invalid circle filter.');
      const data = await adminService.listCircles(parsed.data);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function updateCircleStatus(req, res, next) {
    try {
      const circleId = parsePositiveId(req.params.circleId);
      if (!circleId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid circle ID.' } });
      }
      const parsed = updateCircleStatusSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Check circle status and reason.');
      const data = await adminService.updateCircleStatus({
        adminUser: req.user,
        circleId,
        status: parsed.data.status,
        reason: parsed.data.reason
      });
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function listReports(req, res, next) {
    try {
      const parsed = adminReportsQuerySchema.safeParse({ status: req.query.status });
      if (!parsed.success) return validationError(res, parsed.error, 'Invalid reports filter.');
      const data = await adminService.listReports(parsed.data);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function decideReport(req, res, next) {
    try {
      const reportId = parsePositiveId(req.params.reportId);
      if (!reportId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid report ID.' } });
      }
      const parsed = moderationDecisionSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Check decision fields.');
      const data = await adminService.decideReport({
        adminUser: req.user,
        reportId,
        decision: parsed.data.decision,
        reason: parsed.data.reason,
        restrictCircle: parsed.data.restrictCircle
      });
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function listAuditLogs(req, res, next) {
    try {
      const parsed = adminActivityQuerySchema.safeParse({
        targetType: req.query.targetType,
        search: req.query.search
      });
      if (!parsed.success) return validationError(res, parsed.error, 'Invalid activity filter.');
      const data = await adminService.listAuditLogs(parsed.data);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  return {
    getOverview,
    listUsers,
    getUserDetails,
    updateUserStatus,
    listCircles,
    updateCircleStatus,
    listReports,
    decideReport,
    listAuditLogs
  };
}
