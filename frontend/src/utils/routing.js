const ADMIN_ROLES = new Set(['SUPER_ADMIN', 'MODERATOR', 'SUPPORT']);

export function isAdminRole(role) {
  return ADMIN_ROLES.has(role);
}

export function getPostAuthRoute(user) {
  if (!user) return '/sign-in';
  if (isAdminRole(user.role)) return '/admin';
  if (!user.onboardingCompleted) return '/onboarding';
  return '/today';
}

export function resolvePostLoginDestination(user, fromLocation) {
  const defaultRoute = getPostAuthRoute(user);
  const candidate = fromLocation?.pathname;
  if (!candidate || candidate === '/sign-in' || candidate === '/create-account') {
    return defaultRoute;
  }
  if (candidate.startsWith('/admin') && !isAdminRole(user.role)) {
    return defaultRoute;
  }
  return `${candidate}${fromLocation.search || ''}`;
}
