import { renderHook, act, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthProvider } from "./AuthContext";
import { useAuth } from "./useAuth";
import { api } from "../lib/api";

vi.mock("../lib/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const mockedApi = vi.mocked(api);

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  // Prevent jsdom navigation errors
  Object.defineProperty(window, "location", {
    value: { href: "" },
    writable: true,
    configurable: true,
  });
});

describe("AuthContext", () => {
  it("starts with user=null and isLoading=false when no token", () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(result.current.user).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it("fetches user on mount when token exists", async () => {
    localStorage.setItem("token", "valid-token");
    const user = { id: "1", email: "a@b.com", name: "Alice" };
    mockedApi.get.mockResolvedValue({ user });

    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(result.current.isLoading).toBe(true);

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.user).toEqual(user);
    expect(mockedApi.get).toHaveBeenCalledWith("/auth/me");
  });

  it("clears token when /me fails", async () => {
    localStorage.setItem("token", "bad-token");
    mockedApi.get.mockRejectedValue(new Error("Unauthorized"));

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.user).toBeNull();
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("login() sets token and user", async () => {
    const authResponse = {
      token: "new-token",
      user: { id: "1", email: "a@b.com", name: "Alice" },
    };
    mockedApi.post.mockResolvedValue(authResponse);
    // After login sets token, the useEffect will call /auth/me
    mockedApi.get.mockResolvedValue({ user: authResponse.user });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.login("a@b.com", "password");
    });

    expect(mockedApi.post).toHaveBeenCalledWith("/auth/login", {
      email: "a@b.com",
      password: "password",
    });
    expect(result.current.user).toEqual(authResponse.user);
    expect(localStorage.getItem("token")).toBe("new-token");
  });

  it("register() sets token and user", async () => {
    const authResponse = {
      token: "reg-token",
      user: { id: "2", email: "b@c.com", name: "Bob" },
    };
    mockedApi.post.mockResolvedValue(authResponse);
    // After register sets token, the useEffect will call /auth/me
    mockedApi.get.mockResolvedValue({ user: authResponse.user });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.register("b@c.com", "Bob", "password");
    });

    expect(mockedApi.post).toHaveBeenCalledWith("/auth/register", {
      email: "b@c.com",
      name: "Bob",
      password: "password",
    });
    expect(result.current.user).toEqual(authResponse.user);
    expect(localStorage.getItem("token")).toBe("reg-token");
  });

  it("logout() clears state and localStorage", async () => {
    localStorage.setItem("token", "valid-token");
    const user = { id: "1", email: "a@b.com", name: "Alice" };
    mockedApi.get.mockResolvedValue({ user });

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.user).toEqual(user));

    act(() => {
      result.current.logout();
    });

    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("useAuth throws outside provider", () => {
    expect(() => {
      renderHook(() => useAuth());
    }).toThrow("useAuth must be used within AuthProvider");
  });
});
