import { useState, useEffect, useRef, type ReactNode } from "react";
import type {
  AuthUser,
  AuthResponse,
  LoginRequest,
  RegisterRequest,
} from "@collab-tex/shared";
import { api, ApiError } from "../lib/api";
import { AuthContext, type AuthState } from "./AuthContextDef";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() =>
    localStorage.getItem("token") ? { status: "loading" } : { status: "unauthenticated" },
  );
  // Cancellation sentinel for verifyAuth race conditions.
  // verifyAuth is fire-and-forget (not awaited), so login/register/logout/retryAuth
  // must cancel any in-flight verification before proceeding — otherwise a stale
  // verifyAuth response could overwrite state set by the newer operation.
  const cancelledRef = useRef({ cancelled: false });

  const verifyAuth = (cancelled: { cancelled: boolean }, previousUser?: AuthUser) => {
    api
      .get<{ user: AuthUser }>("/auth/me")
      .then((data) => {
        if (cancelled.cancelled) return;
        if (!data.user) {
          localStorage.removeItem("token");
          setState({ status: "error", error: "Server returned an invalid session response" });
          return;
        }
        setState({ status: "authenticated", user: data.user });
      })
      .catch((error: unknown) => {
        if (cancelled.cancelled) return;
        if (error instanceof ApiError && error.status === 401) {
          // Intentional: silently clear session on 401.
          // No user-facing error — expired sessions are a normal flow.
          // ProtectedRoute will redirect to /login when status becomes unauthenticated.
          localStorage.removeItem("token");
          setState({ status: "unauthenticated" });
        } else {
          console.error("Failed to verify authentication:", error);
          const msg =
            error instanceof ApiError
              ? error.message
              : error instanceof Error
                ? error.message
                : "An unknown error occurred";
          if (previousUser) {
            setState({ status: "backgroundError", user: previousUser, error: msg });
          } else {
            setState({ status: "error", error: msg });
          }
        }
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
        if (!cancelled.cancelled) setState({ status: "unauthenticated" });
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
      setState({ status: "authenticated", user: data.user });
    } catch (error) {
      // On failure, ensure we leave a non-loading state
      setState((prev) =>
        prev.status === "loading" ? { status: "unauthenticated" } : prev,
      );
      throw error;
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
      setState({ status: "authenticated", user: data.user });
    } catch (error) {
      // On failure, ensure we leave a non-loading state
      setState((prev) =>
        prev.status === "loading" ? { status: "unauthenticated" } : prev,
      );
      throw error;
    }
  };

  const retryAuth = () => {
    // Nothing to retry without a stored token
    if (!localStorage.getItem("token")) {
      setState({ status: "unauthenticated" });
      return;
    }
    cancelledRef.current.cancelled = true;
    const cancelled = { cancelled: false };
    cancelledRef.current = cancelled;
    // Capture current user so we can use refreshing (keeps UI visible)
    // instead of loading (replaces UI with spinner).
    const previousUser =
      state.status === "authenticated" ? state.user :
      state.status === "backgroundError" ? state.user :
      state.status === "refreshing" ? state.user :
      undefined;
    if (previousUser) {
      setState({ status: "refreshing", user: previousUser });
    } else {
      setState({ status: "loading" });
    }
    verifyAuth(cancelled, previousUser);
  };

  const logout = () => {
    cancelledRef.current.cancelled = true;
    localStorage.removeItem("token");
    setState({ status: "unauthenticated" });
  };

  return (
    <AuthContext
      value={{ state, login, register, logout, retryAuth }}
    >
      {children}
    </AuthContext>
  );
}
