import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { AuthUser } from "@collab-tex/shared";

// Mock the auth hook
const mockUseAuth = vi.fn();
vi.mock("./contexts/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

// Use the actual ProtectedRoute component (with useAuth mocked above)
import ProtectedRoute from "./components/ProtectedRoute";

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

  it("renders nested /projects/:projectId when authenticated", () => {
    const user: AuthUser = { id: "1", email: "a@b.com", name: "Alice" };
    mockUseAuth.mockReturnValue({ user, isLoading: false });
    renderWithRouter("/projects/abc");
    expect(screen.getByText("Project")).toBeInTheDocument();
  });

  it("redirects /projects/:projectId to login when unauthenticated", () => {
    mockUseAuth.mockReturnValue({ user: null, isLoading: false });
    renderWithRouter("/projects/abc");
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });
});
