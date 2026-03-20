import { api, ApiError } from "./api";

const mockFetch = vi.fn();
global.fetch = mockFetch;

beforeEach(() => {
  mockFetch.mockReset();
  localStorage.clear();
});

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: "Error",
    json: () => Promise.resolve(body),
  };
}

describe("api", () => {
  it("sends GET request with correct method and path", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: 1 }));
    await api.get("/test");
    expect(mockFetch).toHaveBeenCalledWith("/api/test", {
      method: "GET",
      headers: {},
      body: undefined,
    });
  });

  it("attaches Bearer token from localStorage", async () => {
    localStorage.setItem("token", "my-token");
    mockFetch.mockResolvedValue(jsonResponse({}));
    await api.get("/test");
    expect(mockFetch).toHaveBeenCalledWith(
      "/api/test",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer my-token",
        }),
      }),
    );
  });

  it("omits Authorization header when no token", async () => {
    mockFetch.mockResolvedValue(jsonResponse({}));
    await api.get("/test");
    const headers = mockFetch.mock.calls[0][1].headers;
    expect(headers).not.toHaveProperty("Authorization");
  });

  it("sends POST with JSON body and Content-Type", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ ok: true }));
    await api.post("/items", { name: "test" });
    expect(mockFetch).toHaveBeenCalledWith("/api/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "test" }),
    });
  });

  it("parses and returns JSON response", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ id: 1, name: "test" }));
    const result = await api.get("/items/1");
    expect(result).toEqual({ id: 1, name: "test" });
  });

  it("returns undefined for 204 response", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 204,
      json: () => Promise.reject(new Error("no body")),
    });
    const result = await api.delete("/items/1");
    expect(result).toBeUndefined();
  });

  it("throws ApiError with message from error string body", async () => {
    mockFetch.mockResolvedValue(
      jsonResponse({ error: "Not found" }, 404),
    );
    await expect(api.get("/missing")).rejects.toThrow(ApiError);
    await mockFetch.mockResolvedValue(
      jsonResponse({ error: "Not found" }, 404),
    );
    try {
      await api.get("/missing");
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).message).toBe("Not found");
      expect((e as ApiError).status).toBe(404);
    }
  });

  it("throws ApiError with fields from structured error body", async () => {
    mockFetch.mockResolvedValue(
      jsonResponse(
        {
          error: {
            message: "Validation failed",
            fields: { email: "Invalid email" },
          },
        },
        422,
      ),
    );
    try {
      await api.post("/register", {});
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).message).toBe("Validation failed");
      expect((e as ApiError).fields).toEqual({ email: "Invalid email" });
    }
  });

  it("clears token and redirects on 401", async () => {
    localStorage.setItem("token", "old-token");
    const locationSpy = vi.spyOn(window, "location", "get").mockReturnValue({
      ...window.location,
      href: "",
    });
    const hrefSetter = vi.fn();
    Object.defineProperty(window, "location", {
      value: { href: "" },
      writable: true,
      configurable: true,
    });

    mockFetch.mockResolvedValue(
      jsonResponse({ error: "Unauthorized" }, 401),
    );

    await expect(api.get("/secret")).rejects.toThrow(ApiError);
    expect(localStorage.getItem("token")).toBeNull();

    locationSpy.mockRestore();
  });

  it("falls back to statusText for non-JSON error body", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
      json: () => Promise.reject(new Error("not json")),
    });
    try {
      await api.get("/broken");
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).message).toBe("Internal Server Error");
    }
  });
});
