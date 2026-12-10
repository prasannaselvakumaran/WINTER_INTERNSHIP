import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { GuestOnlyRoute, ProtectedRoute } from './components/RouteGuards.jsx';
import { SignInPage } from './pages/SignInPage.jsx';
import { CreateAccountPage } from './pages/CreateAccountPage.jsx';
import { OnboardingPage } from './pages/OnboardingPage.jsx';
import { TodayPage } from './pages/TodayPage.jsx';
import { GoalsRoutinesPage } from './pages/GoalsRoutinesPage.jsx';
import { ProgressPage } from './pages/ProgressPage.jsx';
import { AccountabilityCirclesPage } from './pages/AccountabilityCirclesPage.jsx';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/sign-in" replace />} />
      <Route
        path="/sign-in"
        element={
          <GuestOnlyRoute>
            <SignInPage />
          </GuestOnlyRoute>
        }
      />
      <Route
        path="/create-account"
        element={
          <GuestOnlyRoute>
            <CreateAccountPage />
          </GuestOnlyRoute>
        }
      />
      <Route
        path="/onboarding"
        element={
          <ProtectedRoute>
            <OnboardingPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/today"
        element={
          <ProtectedRoute>
            <TodayPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/goals-routines"
        element={
          <ProtectedRoute>
            <GoalsRoutinesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/progress"
        element={
          <ProtectedRoute>
            <ProgressPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/accountability-circles"
        element={
          <ProtectedRoute>
            <AccountabilityCirclesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <ProfileSettingsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'MODERATOR', 'SUPPORT']}>
            <AdminDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/sign-in" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
