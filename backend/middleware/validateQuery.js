/**
 * SkyCast Backend Query Validation Middleware
 *
 * Validates city names and geographic coordinates before forwarding
 * requests to OpenWeather upstream APIs.
 */

const CITY_PATTERN = /^[\p{L}][\p{L}\s.'’-]{0,60}(?:,\s*[\p{L}]{2,}(?:[\p{L}\s.'’-]*))?$/u;

/**
 * Validate numeric latitude and longitude bounds.
 * @param {unknown} rawLat
 * @param {unknown} rawLon
 * @returns {{ valid: boolean, lat?: number, lon?: number, message?: string }}
 */
export function parseCoordinates(rawLat, rawLon) {
  if (rawLat === undefined || rawLon === undefined || rawLat === '' || rawLon === '') {
    return { valid: false, message: 'Both lat and lon query parameters are required.' };
  }

  const lat = Number(rawLat);
  const lon = Number(rawLon);

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { valid: false, message: 'Latitude and longitude must be valid finite numbers.' };
  }

  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return {
      valid: false,
      message: 'Coordinates out of range: lat must be [-90, 90] and lon must be [-180, 180].',
    };
  }

  return { valid: true, lat, lon };
}

/**
 * Validate a city search query parameter.
 * @param {unknown} rawCity
 * @returns {{ valid: boolean, city?: string, message?: string }}
 */
export function parseCityQuery(rawCity) {
  const normalized = String(rawCity ?? '')
    .trim()
    .replace(/\s+/g, ' ');

  if (!normalized) {
    return { valid: false, message: 'City query parameter (?q=...) cannot be empty.' };
  }

  if (normalized.length < 2 || normalized.length > 85) {
    return {
      valid: false,
      message: 'City name must be between 2 and 85 characters.',
    };
  }

  if (!CITY_PATTERN.test(normalized)) {
    return {
      valid: false,
      message: 'City name contains invalid characters. Use letters and optional country code (e.g., "London, GB").',
    };
  }

  return { valid: true, city: normalized };
}

/**
 * Express middleware validating either ?q=CITY or ?lat=...&lon=...
 */
export function validateWeatherQuery(req, res, next) {
  const hasCity = req.query.q !== undefined;
  const hasCoords = req.query.lat !== undefined || req.query.lon !== undefined;

  if (hasCity && !hasCoords) {
    const parsed = parseCityQuery(req.query.q);
    if (!parsed.valid) {
      res.status(400).json({ cod: 400, message: parsed.message });
      return;
    }
    req.weatherQuery = { type: 'city', q: parsed.city };
    next();
    return;
  }

  if (hasCoords) {
    const parsed = parseCoordinates(req.query.lat, req.query.lon);
    if (!parsed.valid) {
      res.status(400).json({ cod: 400, message: parsed.message });
      return;
    }
    req.weatherQuery = { type: 'coords', lat: parsed.lat, lon: parsed.lon };
    next();
    return;
  }

  res.status(400).json({
    cod: 400,
    message: 'Provide either ?q=CITY or ?lat=...&lon=... query parameters.',
  });
}

/**
 * Express middleware requiring valid ?lat=...&lon=... parameters.
 */
export function validateCoordsQuery(req, res, next) {
  const parsed = parseCoordinates(req.query.lat, req.query.lon);
  if (!parsed.valid) {
    res.status(400).json({ cod: 400, message: parsed.message });
    return;
  }
  req.weatherQuery = { type: 'coords', lat: parsed.lat, lon: parsed.lon };
  next();
}
