export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...options.headers },
    });
  } catch {
    throw new ApiError('No pudimos conectar. Revisá tu conexión e intentá de nuevo.', 0);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new ApiError(data?.error || 'Ocurrió un problema. Intentá nuevamente.', response.status);
  return data as T;
}
export const post = (body: unknown): RequestInit => ({
  method: 'POST',
  body: JSON.stringify(body),
});
export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Ocurrió un problema. Intentá nuevamente.';
