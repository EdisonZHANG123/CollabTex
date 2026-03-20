import { createContext } from "react";
import type { AuthUser } from "@collab-tex/shared";

export interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, name: string, password: string) => Promise<void>;
  logout: () => void;
  retryAuth: () => void;
  isLoading: boolean;
  authError: string | null;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
