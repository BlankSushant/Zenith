const TOKEN_KEY = 'zenith_auth_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function fetchWithColdStartRetry(
  path: string,
  init: RequestInit,
  retriesLeft = 2
): Promise<Response> {
  try {
    const res = await fetch(path, init);
    if (
      (res.status === 502 || res.status === 503 || res.status === 504) &&
      retriesLeft > 0
    ) {
      await new Promise((r) => setTimeout(r, 500));
      return fetchWithColdStartRetry(path, init, retriesLeft - 1);
    }
    return res;
  } catch (err) {
    if (retriesLeft > 0) {
      await new Promise((r) => setTimeout(r, 500));
      return fetchWithColdStartRetry(path, init, retriesLeft - 1);
    }
    throw err;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetchWithColdStartRetry(path, {
    ...options,
    headers,
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = {
        error:
          res.status >= 500
            ? 'Backend service is starting up. Please try again in a moment.'
            : text,
      };
    }
  }

  if (!res.ok) {
    if (res.status === 401 && token && !path.startsWith('/api/auth/')) {
      setStoredToken(null);
      window.dispatchEvent(new CustomEvent('zenith:unauthorized'));
    }
    throw new ApiError(
      String(json.error || `Request failed (${res.status})`),
      res.status,
      json
    );
  }

  return json as T;
}
