import { useState, useEffect, useRef, useCallback, useMemo, type ReactNode } from "react";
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
  // Ref to current state so useCallback-wrapped functions can read fresh state
  // without depending on `state` in their dependency arrays.
  const stateRef = useRef(state);
  stateRef.current = state;

  // Not wrapped in useCallback: only called from useEffect and retryAuth (via closure),
  // never passed as a dependency. Uses no component state via closure.
  const verifyAuth = (cancelled: { cancelled: boolean }, previousUser?: AuthUser) => {
    api
      .get<{ user: AuthUser }>("/auth/me")
      .then((data) => {
        if (cancelled.cancelled) return;
        if (!data.user) {
          console.warn("GET /auth/me returned 200 but no user data. Possible API contract mismatch.", data);
          localStorage.removeItem("token");
          setState({ status: "unauthenticated" });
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
      // Token may have been removed between initial render and effect (e.g. another tab).
      if (!cancelled.cancelled) setState({ status: "unauthenticated" });
    } else {
      verifyAuth(cancelled);
    }

    return () => {
      cancelledRef.current.cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    // Cancel any in-flight verifyAuth. No sentinel needed for login itself:
    // login is awaited by callers, so concurrent calls are the caller's responsibility.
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
      // If a prior verifyAuth/retryAuth left state as loading/refreshing before
      // cancellation took effect, reset to unauthenticated so the UI is not stuck.
      setState((prev) =>
        prev.status === "loading" || prev.status === "refreshing"
          ? { status: "unauthenticated" }
          : prev,
      );
      throw error;
    }
  }, []);

  const register = useCallback(async (email: string, name: string, password: string) => {
    // Cancel any in-flight verifyAuth. No sentinel needed for register itself:
    // register is awaited by callers, so concurrent calls are the caller's responsibility.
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
      // If a prior verifyAuth/retryAuth left state as loading/refreshing before
      // cancellation took effect, reset to unauthenticated so the UI is not stuck.
      setState((prev) =>
        prev.status === "loading" || prev.status === "refreshing"
          ? { status: "unauthenticated" }
          : prev,
      );
      throw error;
    }
  }, []);

  const retryAuth = useCallback(() => {
    // Nothing to retry without a stored token
    if (!localStorage.getItem("token")) {
      setState({ status: "unauthenticated" });
      return;
    }
    cancelledRef.current.cancelled = true;
    const cancelled = { cancelled: false };
    cancelledRef.current = cancelled;
    // Read from stateRef to avoid stale closure over `state`.
    const currentState = stateRef.current;
    const previousUser =
      currentState.status === "authenticated" ? currentState.user :
      currentState.status === "backgroundError" ? currentState.user :
      currentState.status === "refreshing" ? currentState.user :
      undefined;
    if (previousUser) {
      setState({ status: "refreshing", user: previousUser });
    } else {
      setState({ status: "loading" });
    }
    verifyAuth(cancelled, previousUser);
  }, []);

  const logout = useCallback(() => {
    cancelledRef.current.cancelled = true;
    localStorage.removeItem("token");
    setState({ status: "unauthenticated" });
  }, []);

  const value = useMemo(
    () => ({ state, login, register, logout, retryAuth }),
    [state, login, register, logout, retryAuth],
  );

  return (
    <AuthContext value={value}>
      {children}
    </AuthContext>
  );
}
