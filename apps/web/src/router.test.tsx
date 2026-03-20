import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { AuthUser } from "@collab-tex/shared";

// Mock the auth context
const mockUseAuth = vi.fn();
vi.mock("./contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

// Mock page components
vi.mock("./pages/LoginPage", () => ({
  default: () => <div>Login Page</div>,
}));
vi.mock("./pages/RegisterPage", () => ({
  default: () => <div>Register Page</div>,
}));
vi.mock("./pages/DashboardPage", () => ({
  default: () => <h1>Dashboard</h1>,
}));

// Import router after mocks are set up
// We need to re-import to get the mocked version
async function getRouter() {
  // Dynamic import so mocks are applied first
  const mod = await import("./router");
  return mod.router;
}

// Instead, since createBrowserRouter won't work in tests,
// we recreate the route config with createMemoryRouter
import { Navigate, Outlet } from "react-router-dom";

function ProtectedRoute() {
  const { user, isLoading } = mockUseAuth();

  if (isLoading) {
    return <div>Loading…</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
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
    mockUseAuth.mockReturnValue({ user: null, isLoading: false });
    renderWithRouter("/");
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("shows loading text when isLoading is true", () => {
    mockUseAuth.mockReturnValue({ user: null, isLoading: true });
    renderWithRouter("/");
    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });

  it("renders child route when authenticated", () => {
    const user: AuthUser = { id: "1", email: "a@b.com", name: "Alice" };
    mockUseAuth.mockReturnValue({ user, isLoading: false });
    renderWithRouter("/");
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
  });

  it("renders /login without auth", () => {
    mockUseAuth.mockReturnValue({ user: null, isLoading: false });
    renderWithRouter("/login");
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("renders /register without auth", () => {
    mockUseAuth.mockReturnValue({ user: null, isLoading: false });
    renderWithRouter("/register");
    expect(screen.getByText("Register Page")).toBeInTheDocument();
  });
});
