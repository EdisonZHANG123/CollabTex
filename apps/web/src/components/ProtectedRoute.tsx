import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/useAuth";

export default function ProtectedRoute() {
  const { user, isLoading, authError } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <div>Loading…</div>;
  }

  if (authError) {
    return (
      <div>
        <p>Authentication failed: {authError}</p>
        <button onClick={() => window.location.reload()}>Retry</button>
        <button onClick={() => {
          localStorage.removeItem("token");
          window.location.href = "/login";
        }}>Go to Login</button>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
