export class AppError extends Error {
  constructor(message, { code = 'INTERNAL_ERROR', status = 500, details, cause, oicStatus } = {}) {
    super(message, { cause });
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
    this.oicStatus = oicStatus;
  }
}

export function publicError(error) {
  if (error instanceof AppError) {
    return { error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) } };
  }
  return { error: { code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' } };
}
