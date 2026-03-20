import { useState, useEffect, type ReactNode } from "react";
import type {
  AuthUser,
  AuthResponse,
  LoginRequest,
  RegisterRequest,
} from "@collab-tex/shared";
import { api, ApiError } from "../lib/api";
import { AuthContext } from "./AuthContextDef";
import { router } from "../router";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(
    () => localStorage.getItem("token"),
  );
  const [isLoading, setIsLoading] = useState(!!localStorage.getItem("token"));
  const [authError, setAuthError] = useState<string | null>(null);

  const verifyAuth = (cancelled: { current: boolean }) => {
    api
      .get<{ user: AuthUser }>("/auth/me")
      .then((data) => {
        if (!cancelled.current) {
          if (!data.user) {
            localStorage.removeItem("token");
            setToken(null);
            setAuthError("Server returned an invalid session response");
            return;
          }
          setUser(data.user);
          setAuthError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled.current) {
          if (error instanceof ApiError && error.status === 401) {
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
            setAuthError(msg);
          }
        }
      })
      .finally(() => {
        if (!cancelled.current) setIsLoading(false);
      });
  };

  useEffect(() => {
    const storedToken = localStorage.getItem("token");
    if (!storedToken) {
      return;
    }

    const cancelled = { current: false };
    verifyAuth(cancelled);

    return () => {
      cancelled.current = true;
    };
  }, []);

  const login = async (email: string, password: string) => {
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
  };

  const register = async (email: string, name: string, password: string) => {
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
  };

  const retryAuth = () => {
    setAuthError(null);
    setIsLoading(true);
    verifyAuth({ current: false });
  };

  const logout = () => {
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
    setAuthError(null);
    router.navigate("/login").catch((err) => {
      console.warn("Router navigation failed, falling back to hard redirect:", err);
      window.location.href = "/login";
    });
  };

  return (
    <AuthContext
      value={{ user, token, login, register, logout, retryAuth, isLoading, authError }}
    >
      {children}
    </AuthContext>
  );
}
