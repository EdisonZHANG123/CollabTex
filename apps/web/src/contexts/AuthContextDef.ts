import { createContext } from "react";
import type { AuthUser } from "@collab-tex/shared";

export type AuthState =
  | { status: "loading" }
  | { status: "authenticated"; user: AuthUser }
  | { status: "unauthenticated" }
  | { status: "error"; error: string }
  | { status: "backgroundError"; user: AuthUser; error: string }
  | { status: "refreshing"; user: AuthUser };

export interface AuthContextValue {
  state: AuthState;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, name: string, password: string) => Promise<void>;
  logout: () => void;
  retryAuth: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
