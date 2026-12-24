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

const MARKUP = /<(?:!doctype|!--|\/?[a-z][a-z0-9-]*(?=[\s>/]|$))/i;

/** `text` unless it holds HTML, which is never shown to a person as a message. */
export function withoutMarkup(text: string): string {
  return MARKUP.test(text) ? "" : text;
}

/**
 * A plain-text response body as a message, or "" when there is none a person can
 * read: a proxy or a stopped server may answer with a whole HTML page.
 */
export function readableBody(body: string, limit = 240): string {
  return withoutMarkup(body.trim()).slice(0, limit);
}
