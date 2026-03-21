import { render, screen, fireEvent } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { AuthUser } from "@collab-tex/shared";

// Mock the auth hook
const mockUseAuth = vi.fn();
vi.mock("./contexts/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

// Use the actual ProtectedRoute component (with useAuth mocked above)
import ProtectedRoute from "./components/ProtectedRoute";
import { useLocation } from "react-router-dom";

function LoginLocationDisplay() {
  const location = useLocation();
  const from = (location.state as { from?: { pathname: string } })?.from;
  return <div data-testid="from-pathname">{from?.pathname ?? ""}</div>;
}

function renderWithRouter(initialEntry: string) {
  const router = createMemoryRouter(
    [
      { path: "/login", element: <div>Login Page</div> },
      { path: "/register", element: <div>Register Page</div> },
      {
        element: <ProtectedRoute />,
        children: [
          { path: "/", element: <h1>Dashboard</h1> },
          { path: "/projects/:projectId", element: <div>Project</div> },
        ],
      },
      { path: "*", element: <div>Page not found</div> },
    ],
    { initialEntries: [initialEntry] },
  );

  return render(<RouterProvider router={router} />);
}

beforeEach(() => {
  mockUseAuth.mockReset();
});

describe("ProtectedRoute", () => {
  it("redirects to /login when unauthenticated", () => {
    mockUseAuth.mockReturnValue({
      state: { status: "unauthenticated" },
    });
    renderWithRouter("/");
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("shows loading text when loading", () => {
    mockUseAuth.mockReturnValue({
      state: { status: "loading" },
    });
    renderWithRouter("/");
    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });

  it("renders child route when authenticated", () => {
    const user: AuthUser = { id: "1", email: "a@b.com", name: "Alice" };
    mockUseAuth.mockReturnValue({
      state: { status: "authenticated", user },
    });
    renderWithRouter("/");
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
  });

  it("renders /login without auth", () => {
    mockUseAuth.mockReturnValue({
      state: { status: "unauthenticated" },
    });
    renderWithRouter("/login");
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("renders /register without auth", () => {
    mockUseAuth.mockReturnValue({
      state: { status: "unauthenticated" },
    });
    renderWithRouter("/register");
    expect(screen.getByText("Register Page")).toBeInTheDocument();
  });

  it("renders nested /projects/:projectId when authenticated", () => {
    const user: AuthUser = { id: "1", email: "a@b.com", name: "Alice" };
    mockUseAuth.mockReturnValue({
      state: { status: "authenticated", user },
    });
    renderWithRouter("/projects/abc");
    expect(screen.getByText("Project")).toBeInTheDocument();
  });

  it("redirects /projects/:projectId to login when unauthenticated", () => {
    mockUseAuth.mockReturnValue({
      state: { status: "unauthenticated" },
    });
    renderWithRouter("/projects/abc");
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("shows error with retry when in error state", () => {
    mockUseAuth.mockReturnValue({
      state: { status: "error", error: "Network error" },
      retryAuth: vi.fn(),
      logout: vi.fn(),
    });
    renderWithRouter("/");
    expect(screen.getByText(/Authentication failed: Network error/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go to Login" })).toBeInTheDocument();
  });

  it("retry button calls retryAuth", () => {
    const retryAuth = vi.fn();
    mockUseAuth.mockReturnValue({
      state: { status: "error", error: "Network error" },
      retryAuth,
      logout: vi.fn(),
    });
    renderWithRouter("/");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retryAuth).toHaveBeenCalledOnce();
  });

  it("go to login button calls logout", () => {
    const logout = vi.fn();
    mockUseAuth.mockReturnValue({
      state: { status: "error", error: "Network error" },
      retryAuth: vi.fn(),
      logout,
    });
    renderWithRouter("/");
    fireEvent.click(screen.getByRole("button", { name: "Go to Login" }));
    expect(logout).toHaveBeenCalledOnce();
  });

  it("renders child route with error banner when in backgroundError state", () => {
    const retryAuth = vi.fn();
    const user: AuthUser = { id: "1", email: "a@b.com", name: "Alice" };
    mockUseAuth.mockReturnValue({
      state: { status: "backgroundError", user, error: "Stale error" },
      retryAuth,
      logout: vi.fn(),
    });
    renderWithRouter("/");
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong: Stale error");
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("backgroundError retry button calls retryAuth", () => {
    const retryAuth = vi.fn();
    const user: AuthUser = { id: "1", email: "a@b.com", name: "Alice" };
    mockUseAuth.mockReturnValue({
      state: { status: "backgroundError", user, error: "Stale error" },
      retryAuth,
      logout: vi.fn(),
    });
    renderWithRouter("/");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retryAuth).toHaveBeenCalledOnce();
  });

  it("redirect to /login carries state.from with current location", () => {
    mockUseAuth.mockReturnValue({
      state: { status: "unauthenticated" },
    });
    const router = createMemoryRouter(
      [
        {
          path: "/login",
          element: <LoginLocationDisplay />,
        },
        {
          element: <ProtectedRoute />,
          children: [
            {
              path: "/projects/:projectId",
              element: <div>Project</div>,
            },
          ],
        },
      ],
      { initialEntries: ["/projects/abc"] },
    );

    render(<RouterProvider router={router} />);
    expect(screen.getByTestId("from-pathname").textContent).toBe(
      "/projects/abc",
    );
  });

  it("renders child route when refreshing (no loading flash)", () => {
    const user: AuthUser = { id: "1", email: "a@b.com", name: "Alice" };
    mockUseAuth.mockReturnValue({
      state: { status: "refreshing", user },
    });
    renderWithRouter("/");
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
  });

  it("renders 'Page not found' for unknown routes", () => {
    mockUseAuth.mockReturnValue({
      state: { status: "unauthenticated" },
    });
    renderWithRouter("/nonexistent-page");
    expect(screen.getByText("Page not found")).toBeInTheDocument();
  });
});
