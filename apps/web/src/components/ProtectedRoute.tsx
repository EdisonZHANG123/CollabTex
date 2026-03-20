import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/useAuth";

export default function ProtectedRoute() {
  const { user, isLoading, authError, retryAuth, logout } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <div>Loading…</div>;
  }

  if (authError && !user) {
    return (
      <div>
        <p>Authentication failed: {authError}</p>
        <button onClick={() => retryAuth()}>Retry</button>
        <button onClick={() => logout()}>Go to Login</button>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
