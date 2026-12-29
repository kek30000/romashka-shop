const TOKEN_KEY = 'romashka_jwt_token';

export class ApiError extends Error {
  status: number;
  errorCode: string;

  constructor(status: number, message: string, errorCode = 'HTTP_ERROR') {
    super(message);
    this.status = status;
    this.errorCode = errorCode;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
    params?: Record<string, string | number | boolean | undefined | null>;
  } = {},
): Promise<T> {
  const { method = 'GET', body, headers = {}, params } = options;

  let url = path.startsWith('/api') ? path : `/api/v1${path}`;
  if (params) {
    const usp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        usp.set(k, String(v));
      }
    }
    const qs = usp.toString();
    if (qs) url += `?${qs}`;
  }

  const reqHeaders: Record<string, string> = { ...headers };
  const token = getStoredToken();
  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    let message = 'Ошибка сервера, попробуйте позже';
    let code = 'HTTP_ERROR';
    try {
      const data = await res.json();
      if (data?.detail) message = String(data.detail);
      if (data?.error_code) code = String(data.error_code);
    } catch {
      // ignore json parse error
    }
    throw new ApiError(res.status, message, code);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export async function downloadProtectedFile(path: string, filename: string): Promise<void> {
  const url = path.startsWith('/api') ? path : `/api/v1${path}`;
  const token = getStoredToken();
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new ApiError(res.status, 'Не удалось скачать отчёт');
  }
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}
