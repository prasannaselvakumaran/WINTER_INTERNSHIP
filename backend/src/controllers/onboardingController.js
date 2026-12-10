export function createOnboardingController({ onboardingService }) {
  async function complete(req, res, next) {
    try {
      const { goal, routine } = req.validatedBody;
      const result = await onboardingService.completeOnboarding({
        userId: req.user.id,
        goal,
        routine
      });
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  }

  return { complete };
}
