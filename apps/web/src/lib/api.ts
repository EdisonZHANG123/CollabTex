const BASE_URL = "/api";

export class ApiError extends Error {
  public readonly cause?: unknown;

  constructor(
    public readonly status: number,
    message: string,
    public readonly fields?: Record<string, string>,
    options?: { cause?: unknown },
  ) {
    super(message);
    this.name = "ApiError";
    if (options?.cause !== undefined) {
      this.cause = options.cause;
    }
  }
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {};

  const token = localStorage.getItem("token");
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    // AbortError passthrough: enables callers to use AbortController for request cancellation
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    // Status 0 is a sentinel for network errors (no HTTP response received)
    throw new ApiError(0, err instanceof Error ? err.message : "Network error", undefined, { cause: err });
  }

  // 401 handling is deliberately NOT here — AuthContext handles session expiry
  // so it can coordinate state (clear user, token, redirect) in one place.
  if (!res.ok) {
    let message = res.statusText || `Request failed (${res.status})`;
    let fields: Record<string, string> | undefined;

    try {
      const data = await res.json();
      if (data.error) {
        if (typeof data.error === "string") {
          message = data.error;
        } else {
          message =
            data.error.message ??
            (res.statusText || `Request failed (${res.status})`);
          fields = data.error.fields;
        }
      }
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e;
      // body wasn't JSON, use statusText
    }

    throw new ApiError(res.status, message, fields);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  try {
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof SyntaxError) {
      throw new ApiError(res.status, "Invalid response format");
    }
    throw e;
  }
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  delete: <T = void>(path: string) => request<T>("DELETE", path),
};
