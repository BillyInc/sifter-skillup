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

const HAS_TAG = /<(?:!doctype|!--|\/?[a-z][a-z0-9-]*(?=[\s>/]|$))/i;
/** Starts with a tag, or holds a whole page. */
const IS_HTML = /^\s*<(?:!doctype|!--|\/?[a-z][a-z0-9-]*(?=[\s>/]|$))|<(?:!doctype|html|head|body)\b/i;

/**
 * The reason a JSON answer gives, or "" when it is a piece of HTML. A stray tag
 * inside a sentence stays: callers look for the server's words in this text.
 */
export function readableReason(reason: string): string {
  return IS_HTML.test(reason) ? "" : reason;
}

/**
 * A plain-text response body as a message, or "" when there is none a person can
 * read: a proxy or a stopped server may answer with a whole HTML page.
 */
export function readableBody(body: string, limit = 240): string {
  const text = body.trim();
  return HAS_TAG.test(text) ? "" : text.slice(0, limit);
}
