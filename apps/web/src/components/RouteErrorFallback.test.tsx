import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { RouteErrorFallback } from "./RouteErrorFallback";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

function ThrowingRoute() {
  throw new Error("Route exploded");
  return null;
}

function renderWithRouter(element: React.ReactElement) {
  const router = createMemoryRouter(
    [
      {
        errorElement: <RouteErrorFallback />,
        children: [{ path: "/", element }],
      },
    ],
    { initialEntries: ["/"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("RouteErrorFallback", () => {
  it("renders error message when a route throws", () => {
    renderWithRouter(<ThrowingRoute />);
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(screen.getByText("Route exploded")).toBeInTheDocument();
  });

  it("shows reload button", () => {
    renderWithRouter(<ThrowingRoute />);
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
  });

  it("reload button calls window.location.reload", async () => {
    const reloadMock = vi.fn();
    Object.defineProperty(window, "location", {
      value: { ...window.location, reload: reloadMock },
      writable: true,
    });

    renderWithRouter(<ThrowingRoute />);
    await userEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });
});
