import {
  changePasswordSchema,
  deleteAccountSchema,
  notificationsSchema,
  preferencesSchema,
  privacySchema,
  profileInfoSchema
} from '../validators/profileValidators.js';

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

export function createProfileController({ profileService, config }) {
  function clearSessionCookie(res) {
    res.clearCookie(config.auth.cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProduction,
      path: '/'
    });
  }

  async function getSettings(req, res, next) {
    try {
      const data = await profileService.getSettings({
        userId: req.user.id,
        currentJti: req.sessionJti
      });
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function updateInfo(req, res, next) {
    try {
      const parsed = profileInfoSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Check your profile information.');
      const data = await profileService.updateProfileInfo({
        userId: req.user.id,
        data: parsed.data
      });
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function updatePreferences(req, res, next) {
    try {
      const parsed = preferencesSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Check your preference settings.');
      const data = await profileService.updatePreferences({
        userId: req.user.id,
        data: parsed.data
      });
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function updateNotifications(req, res, next) {
    try {
      const parsed = notificationsSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Check your notification preferences.');
      const data = await profileService.updateNotifications({
        userId: req.user.id,
        data: parsed.data
      });
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function updatePrivacy(req, res, next) {
    try {
      const parsed = privacySchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Check your privacy settings.');
      const data = await profileService.updatePrivacy({
        userId: req.user.id,
        data: parsed.data
      });
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function changePassword(req, res, next) {
    try {
      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Check the password fields.');
      const data = await profileService.changePassword({
        userId: req.user.id,
        currentJti: req.sessionJti,
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword
      });
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function revokeOtherSessions(req, res, next) {
    try {
      const data = await profileService.revokeOtherSessions({
        userId: req.user.id,
        currentJti: req.sessionJti
      });
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function exportData(req, res, next) {
    try {
      const data = await profileService.exportUserData({ userId: req.user.id });
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  async function deleteAccount(req, res, next) {
    try {
      const parsed = deleteAccountSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error, 'Confirm account deletion.');
      const data = await profileService.deleteAccount({
        userId: req.user.id,
        currentPassword: parsed.data.currentPassword
      });
      clearSessionCookie(res);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  }

  return {
    getSettings,
    updateInfo,
    updatePreferences,
    updateNotifications,
    updatePrivacy,
    changePassword,
    revokeOtherSessions,
    exportData,
    deleteAccount
  };
}
