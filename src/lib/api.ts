import { auth } from './firebase';

let memorySessionToken: string | null = null;

export function setMemorySessionToken(token: string | null): void {
  memorySessionToken = token;
}

export function getMemorySessionToken(): string | null {
  return memorySessionToken;
}

export async function getAuthToken(): Promise<string | null> {
  if (memorySessionToken) {
    return memorySessionToken;
  }
  await auth.authStateReady();
  if (auth.currentUser) {
    return auth.currentUser.getIdToken();
  }
  return null;
}

export class ApiError extends Error {
  status: number;
  errors?: Record<string, string>;
  code?: string;

  constructor(message: string, status: number, errors?: Record<string, string>, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.code = code;
  }
}

export async function apiRequest<T>(
  url: string,
  init: RequestInit & { requireAuth?: boolean } = {},
): Promise<T> {
  const { requireAuth = true, ...fetchInit } = init;
  const headers = new Headers(fetchInit.headers);

  if (requireAuth) {
    const token = await getAuthToken();
    if (!token) {
      throw new ApiError('Please sign in to continue.', 401);
    }
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (typeof fetchInit.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, { ...fetchInit, headers });
  const contentType = response.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await response.json() : await response.text();

  if (!response.ok) {
    const errObj = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
    throw new ApiError(
      typeof errObj.error === 'string' ? errObj.error : `Request failed (${response.status})`,
      response.status,
      errObj.errors as Record<string, string> | undefined,
      typeof errObj.code === 'string' ? errObj.code : undefined,
    );
  }

  return data as T;
}

export async function downloadAuthenticatedCsv(url: string, filename: string): Promise<void> {
  const token = await getAuthToken();
  if (!token) throw new ApiError('Please sign in to export data.', 401);

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new ApiError('Failed to download CSV export.', response.status);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
