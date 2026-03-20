import { useState, useEffect, useRef, type ReactNode } from "react";
import type {
  AuthUser,
  AuthResponse,
  LoginRequest,
  RegisterRequest,
} from "@collab-tex/shared";
import { api, ApiError } from "../lib/api";
import { AuthContext } from "./AuthContextDef";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(
    () => localStorage.getItem("token"),
  );
  const [isLoading, setIsLoading] = useState(!!localStorage.getItem("token"));
  const [authError, setAuthError] = useState<string | null>(null);
  // Cancellation sentinel for verifyAuth race conditions.
  // verifyAuth is fire-and-forget (not awaited), so login/register/logout/retryAuth
  // must cancel any in-flight verification before proceeding — otherwise a stale
  // verifyAuth response could overwrite state set by the newer operation.
  const cancelledRef = useRef({ cancelled: false });

  const verifyAuth = (cancelled: { cancelled: boolean }) => {
    api
      .get<{ user: AuthUser }>("/auth/me")
      .then((data) => {
        if (!cancelled.cancelled) {
          if (!data.user) {
            localStorage.removeItem("token");
            setToken(null);
            setUser(null);
            setAuthError("Server returned an invalid session response");
            return;
          }
          setUser(data.user);
          setAuthError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled.cancelled) {
          if (error instanceof ApiError && error.status === 401) {
            // Intentional: silently clear session on 401.
            // No user-facing error — expired sessions are a normal flow.
            // ProtectedRoute will redirect to /login when user becomes null.
            localStorage.removeItem("token");
            setToken(null);
            setUser(null);
          } else {
            console.error("Failed to verify authentication:", error);
            const msg =
              error instanceof ApiError
                ? error.message
                : error instanceof Error
                  ? error.message
                  : "An unknown error occurred";
            setUser(null);
            setAuthError(msg);
          }
        }
      })
      .finally(() => {
        if (!cancelled.cancelled) setIsLoading(false);
      });
  };

  useEffect(() => {
    const storedToken = localStorage.getItem("token");
    const cancelled = { cancelled: false };
    cancelledRef.current = cancelled;

    if (!storedToken) {
      // Token may have been removed between render and effect (e.g. another tab).
      // Deferred to satisfy react-hooks/set-state-in-effect.
      queueMicrotask(() => {
        if (!cancelled.cancelled) setIsLoading(false);
      });
    } else {
      verifyAuth(cancelled);
    }

    return () => {
      cancelledRef.current.cancelled = true;
    };
  }, []);

  const login = async (email: string, password: string) => {
    cancelledRef.current.cancelled = true;
    try {
      const data = await api.post<AuthResponse>("/auth/login", {
        email,
        password,
      } satisfies LoginRequest);
      if (!data.token || !data.user) {
        throw new ApiError(0, "Invalid server response");
      }
      localStorage.setItem("token", data.token);
      setToken(data.token);
      setUser(data.user);
      setAuthError(null);
    } finally {
      // Covers the race where cancelled verifyAuth never reset isLoading
      setIsLoading(false);
    }
  };

  const register = async (email: string, name: string, password: string) => {
    cancelledRef.current.cancelled = true;
    try {
      const data = await api.post<AuthResponse>("/auth/register", {
        email,
        name,
        password,
      } satisfies RegisterRequest);
      if (!data.token || !data.user) {
        throw new ApiError(0, "Invalid server response");
      }
      localStorage.setItem("token", data.token);
      setToken(data.token);
      setUser(data.user);
      setAuthError(null);
    } finally {
      // Covers the race where cancelled verifyAuth never reset isLoading
      setIsLoading(false);
    }
  };

  const retryAuth = () => {
    // Nothing to retry without a stored token
    if (!localStorage.getItem("token")) {
      setAuthError(null);
      setIsLoading(false);
      return;
    }
    cancelledRef.current.cancelled = true;
    const cancelled = { cancelled: false };
    cancelledRef.current = cancelled;
    setAuthError(null);
    setIsLoading(true);
    verifyAuth(cancelled);
  };

  const logout = () => {
    cancelledRef.current.cancelled = true;
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
    setAuthError(null);
    setIsLoading(false);
  };

  return (
    <AuthContext
      value={{ user, token, login, register, logout, retryAuth, isLoading, authError }}
    >
      {children}
    </AuthContext>
  );
}
