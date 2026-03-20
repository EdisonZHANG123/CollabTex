import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/useAuth";

export default function ProtectedRoute() {
  const { user, isLoading, authError, retryAuth, logout } = useAuth();
  const location = useLocation();

  // Guard order is intentional: loading → error → unauth → render.
  // `authError && !user` (not just `authError`) ensures an authenticated user
  // isn't blocked by a transient background verification error.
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
