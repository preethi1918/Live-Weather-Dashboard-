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
 * Configure CORS headers for `/api` routes using ALLOWED_ORIGINS (comma-separated) or '*'.
 * When ALLOWED_ORIGINS is omitted, same-origin requests work automatically without wildcard headers.
 * @param {string | (() => string | undefined)} [allowedOriginsInput]
 */
export function createCorsMiddleware(allowedOriginsInput = () => process.env.ALLOWED_ORIGINS) {
  return (req, res, next) => {
    const raw =
      typeof allowedOriginsInput === 'function'
        ? allowedOriginsInput()
        : allowedOriginsInput;
    const origins = String(raw || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    const requestOrigin = req.headers.origin;
    if (origins.includes('*')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (requestOrigin && origins.includes(requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
    }

    if (origins.length > 0) {
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  };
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
