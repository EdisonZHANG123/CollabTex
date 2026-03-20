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

  useEffect(() => {
    const storedToken = localStorage.getItem("token");
    if (!storedToken) {
      return;
    }

    let cancelled = false;

    api
      .get<{ user: AuthUser }>("/auth/me")
      .then((data) => {
        if (!cancelled) {
          if (!data.user) {
            localStorage.removeItem("token");
            setToken(null);
            setAuthError("Server returned an invalid session response");
            return;
          }
          setUser(data.user);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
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
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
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

  const logout = () => {
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
    router.navigate("/login").catch((err) => {
      console.warn("Router navigation failed, falling back to hard redirect:", err);
      window.location.href = "/login";
    });
  };

  return (
    <AuthContext
      value={{ user, token, login, register, logout, isLoading, authError }}
    >
      {children}
    </AuthContext>
  );
}
