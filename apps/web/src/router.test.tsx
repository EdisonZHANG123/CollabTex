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
  it("redirects to /login when no user and not loading", () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
      authError: null,
    });
    renderWithRouter("/");
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("shows loading text when isLoading is true", () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: true,
      authError: null,
    });
    renderWithRouter("/");
    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });

  it("renders child route when authenticated", () => {
    const user: AuthUser = { id: "1", email: "a@b.com", name: "Alice" };
    mockUseAuth.mockReturnValue({ user, isLoading: false, authError: null });
    renderWithRouter("/");
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
  });

  it("renders /login without auth", () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
      authError: null,
    });
    renderWithRouter("/login");
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("renders /register without auth", () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
      authError: null,
    });
    renderWithRouter("/register");
    expect(screen.getByText("Register Page")).toBeInTheDocument();
  });

  it("renders nested /projects/:projectId when authenticated", () => {
    const user: AuthUser = { id: "1", email: "a@b.com", name: "Alice" };
    mockUseAuth.mockReturnValue({ user, isLoading: false, authError: null });
    renderWithRouter("/projects/abc");
    expect(screen.getByText("Project")).toBeInTheDocument();
  });

  it("redirects /projects/:projectId to login when unauthenticated", () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
      authError: null,
    });
    renderWithRouter("/projects/abc");
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("shows error with retry when authError is set", () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
      authError: "Network error",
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
      user: null,
      isLoading: false,
      authError: "Network error",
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
      user: null,
      isLoading: false,
      authError: "Network error",
      retryAuth: vi.fn(),
      logout,
    });
    renderWithRouter("/");
    fireEvent.click(screen.getByRole("button", { name: "Go to Login" }));
    expect(logout).toHaveBeenCalledOnce();
  });

  it("shows error screen when authError and user are both truthy", () => {
    const user: AuthUser = { id: "1", email: "a@b.com", name: "Alice" };
    mockUseAuth.mockReturnValue({
      user,
      isLoading: false,
      authError: "Stale error",
      retryAuth: vi.fn(),
      logout: vi.fn(),
    });
    renderWithRouter("/");
    expect(screen.getByText(/Authentication failed: Stale error/)).toBeInTheDocument();
  });

  it("redirect to /login carries state.from with current location", () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
      authError: null,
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

  it("renders 'Page not found' for unknown routes", () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
      authError: null,
    });
    renderWithRouter("/nonexistent-page");
    expect(screen.getByText("Page not found")).toBeInTheDocument();
  });
});
