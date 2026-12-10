import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { AuthShell } from '../layouts/AuthShell.jsx';
import { AlertBanner } from '../design-system/index.js';
import { getPostAuthRoute, resolvePostLoginDestination } from '../utils/routing.js';

export function ProtectedRoute({ allowedRoles, children }) {
  const { user, status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div
        role="status"
        className="min-h-screen flex items-center justify-center bg-light-surface text-light-on-surface-variant font-body text-body-md"
      >
        Checking your session…
      </div>
    );
  }

  if (status !== 'authenticated' || !user) {
    return <Navigate to="/sign-in" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const fallbackRoute = getPostAuthRoute(user);
    return (
      <AuthShell>
        <div className="flex flex-col gap-gutter-lg">
          <AlertBanner variant="error">
            You do not have permission to access this area.
          </AlertBanner>
          <Link
            to={fallbackRoute}
            className="inline-flex items-center justify-center px-gutter-xl py-gutter-md rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container"
          >
            Return to your workspace
          </Link>
        </div>
      </AuthShell>
    );
  }

  return children;
}

export function GuestOnlyRoute({ children }) {
  const { user, status, justRegistered } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div
        role="status"
        className="min-h-screen flex items-center justify-center bg-light-surface text-light-on-surface-variant font-body text-body-md"
      >
        Loading GoalSync…
      </div>
    );
  }

  if (status === 'authenticated' && user) {
    if (justRegistered && location.pathname === '/create-account') {
      return children;
    }
    const target = resolvePostLoginDestination(user, location.state?.from);
    return <Navigate to={target} replace />;
  }

  return children;
}
