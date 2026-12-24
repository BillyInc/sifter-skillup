export class ApiError extends Error {
  status: number;
  /** Parsed Retry-After header (whole seconds), when the server sent one. */
  retryAfterSeconds?: number;
  constructor(message: string, status: number, retryAfterSeconds?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    if (retryAfterSeconds !== undefined) this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class NetworkError extends Error {
  constructor(message = 'Network request failed') {
    super(message);
    this.name = 'NetworkError';
  }
}

/**
 * A plain-text response body as a message, or "" when there is none a person can
 * read: a proxy or a stopped server may answer with a whole HTML page.
 */
export function readableBody(body: string, limit = 240): string {
  const text = body.trim();
  return /^<|<(?:!doctype|html|head|body)\b/i.test(text) ? "" : text.slice(0, limit);
}
