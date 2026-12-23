export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function badRequest(message: string, details?: unknown): never {
  throw new AppError(400, 'BAD_REQUEST', message, details);
}
export function unauthorized(message = 'Authentication required'): never {
  throw new AppError(401, 'UNAUTHORIZED', message);
}
export function forbidden(message = 'Not allowed'): never {
  throw new AppError(403, 'FORBIDDEN', message);
}
export function notFound(message = 'Not found'): never {
  throw new AppError(404, 'NOT_FOUND', message);
}
export function conflict(message: string, details?: unknown): never {
  throw new AppError(409, 'CONFLICT', message, details);
}
