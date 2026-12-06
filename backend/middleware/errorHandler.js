/**
 * SkyCast Backend Error & Security Middleware
 *
 * Ensures consistent JSON error payloads and prevents leaking
 * API credentials or internal stack traces in responses.
 */

export class ProxyHttpError extends Error {
  /**
   * @param {number} status
   * @param {string} message
   */
  constructor(status, message) {
    super(message);
    this.name = 'ProxyHttpError';
    this.status = status;
  }
}

/**
 * Attach basic security headers for static and API responses.
 */
export function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
}

/**
 * Handle unknown `/api/*` endpoints with JSON 404.
 */
export function apiNotFoundHandler(_req, res) {
  res.status(404).json({
    cod: 404,
    message: 'Requested API endpoint does not exist.',
  });
}

/**
 * Centralized Express error handler.
 */
export function errorHandler(err, _req, res, _next) {
  if (res.headersSent) {
    return;
  }

  if (err instanceof ProxyHttpError) {
    res.status(err.status).json({
      cod: err.status,
      message: err.message,
    });
    return;
  }

  if (err?.name === 'AbortError') {
    res.status(504).json({
      cod: 504,
      message: 'Upstream OpenWeather request timed out.',
    });
    return;
  }

  const status = typeof err?.status === 'number' && err.status >= 400 ? err.status : 502;
  res.status(status).json({
    cod: status,
    message: 'Unable to reach OpenWeather upstream service.',
  });
}
