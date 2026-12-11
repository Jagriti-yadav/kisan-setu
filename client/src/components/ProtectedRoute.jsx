import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { dashboardPath } from '../utils/auth';

function LoadingPage() {
  return (
    <main className="flex min-h-screen items-center justify-center text-sm font-medium text-forest">
      Checking your session…
    </main>
  );
}

export function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingPage />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={dashboardPath(user.role)} replace />;
  }
  return children;
}

export function AuthRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingPage />;
  return <Navigate to={user ? dashboardPath(user.role) : '/login'} replace />;
}

export function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingPage />;
  if (user) return <Navigate to={dashboardPath(user.role)} replace />;
  return children;
}
