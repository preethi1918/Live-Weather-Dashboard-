/**
 * SkyCast API Configuration & Constants
 *
 * Keeps endpoint URLs, backend proxy detection, storage keys, and API key
 * resolution separate from application and rendering logic.
 */

export const OPENWEATHER_BASE_URL = 'https://api.openweathermap.org/data/2.5';
export const OPENWEATHER_ICON_BASE_URL = 'https://openweathermap.org/img/wn';
export const FALLBACK_WEATHER_ICON_URL = 'assets/images/weather-fallback.svg';

export const API_ENDPOINTS = Object.freeze({
  CURRENT_WEATHER: `${OPENWEATHER_BASE_URL}/weather`,
  FORECAST: `${OPENWEATHER_BASE_URL}/forecast`,
  AIR_QUALITY: `${OPENWEATHER_BASE_URL}/air_pollution`,
});

export const PROXY_ENDPOINTS = Object.freeze({
  HEALTH: '/api/health',
  CURRENT_WEATHER: '/api/weather',
  FORECAST: '/api/forecast',
  AIR_QUALITY: '/api/air-quality',
});

export const STORAGE_KEYS = Object.freeze({
  RECENT_SEARCHES: 'skycast_recent_searches',
  TEMPERATURE_UNIT: 'skycast_temperature_unit',
  API_KEY: 'skycast_openweather_api_key',
});

export const APP_CONFIG = Object.freeze({
  MAX_RECENT_SEARCHES: 5,
  FORECAST_DAYS: 5,
  HOURLY_SLOTS: 8,
  REQUEST_TIMEOUT_MS: 12000,
  PROXY_CHECK_TIMEOUT_MS: 2000,
  DEFAULT_UNIT: 'metric',
});

let cachedProxyStatus = null;

/**
 * Build the OpenWeather icon URL for a given icon code.
 * @param {string} iconCode
 * @returns {string}
 */
export function getWeatherIconUrl(iconCode) {
  if (!iconCode || typeof iconCode !== 'string' || !iconCode.trim()) {
    return FALLBACK_WEATHER_ICON_URL;
  }
  return `${OPENWEATHER_ICON_BASE_URL}/${encodeURIComponent(iconCode.trim())}@2x.png`;
}

/**
 * Build the OpenWeather current weather endpoint URL for a city name.
 * @param {string} city
 * @param {string} apiKey
 * @param {string} [baseUrl=OPENWEATHER_BASE_URL]
 * @returns {string}
 */
export function buildCurrentWeatherUrl(city, apiKey, baseUrl = OPENWEATHER_BASE_URL) {
  const params = new URLSearchParams({
    q: city,
    appid: apiKey,
    units: 'metric',
  });
  return `${baseUrl}/weather?${params.toString()}`;
}

/**
 * Build the OpenWeather current weather endpoint URL for geographic coordinates.
 * @param {number} lat
 * @param {number} lon
 * @param {string} apiKey
 * @param {string} [baseUrl=OPENWEATHER_BASE_URL]
 * @returns {string}
 */
export function buildCurrentWeatherByCoordsUrl(lat, lon, apiKey, baseUrl = OPENWEATHER_BASE_URL) {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    appid: apiKey,
    units: 'metric',
  });
  return `${baseUrl}/weather?${params.toString()}`;
}

/**
 * Build the OpenWeather 5-day / 3-hour forecast endpoint URL for a city name.
 * @param {string} city
 * @param {string} apiKey
 * @param {string} [baseUrl=OPENWEATHER_BASE_URL]
 * @returns {string}
 */
export function buildForecastUrl(city, apiKey, baseUrl = OPENWEATHER_BASE_URL) {
  const params = new URLSearchParams({
    q: city,
    appid: apiKey,
    units: 'metric',
  });
  return `${baseUrl}/forecast?${params.toString()}`;
}

/**
 * Build the OpenWeather 5-day / 3-hour forecast endpoint URL for coordinates.
 * @param {number} lat
 * @param {number} lon
 * @param {string} apiKey
 * @param {string} [baseUrl=OPENWEATHER_BASE_URL]
 * @returns {string}
 */
export function buildForecastByCoordsUrl(lat, lon, apiKey, baseUrl = OPENWEATHER_BASE_URL) {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    appid: apiKey,
    units: 'metric',
  });
  return `${baseUrl}/forecast?${params.toString()}`;
}

/**
 * Build the OpenWeather Air Pollution API URL for coordinates.
 * @param {number} lat
 * @param {number} lon
 * @param {string} apiKey
 * @param {string} [baseUrl=OPENWEATHER_BASE_URL]
 * @returns {string}
 */
export function buildAirQualityUrl(lat, lon, apiKey, baseUrl = OPENWEATHER_BASE_URL) {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    appid: apiKey,
  });
  return `${baseUrl}/air_pollution?${params.toString()}`;
}

/**
 * Resolve optional deployed backend base URL for split frontend/backend hosting.
 * Returns '' for same-origin Express hosting (default).
 * @returns {string}
 */
export function getBackendBaseUrl() {
  const globalConfigured = globalThis.__SKYCAST_CONFIG__?.API_BASE_URL;
  if (typeof globalConfigured === 'string' && globalConfigured.trim()) {
    return globalConfigured.trim().replace(/\/+$/, '');
  }

  if (typeof document !== 'undefined') {
    const meta = document.querySelector('meta[name="skycast-api-base"]');
    const metaValue = meta?.getAttribute('content');
    if (typeof metaValue === 'string' && metaValue.trim()) {
      return metaValue.trim().replace(/\/+$/, '');
    }
  }

  return '';
}

/**
 * Build Express backend proxy URLs (no API key exposed to client).
 * @param {'weather'|'forecast'|'air-quality'} resource
 * @param {{ city?: string, lat?: number, lon?: number }} query
 * @returns {string}
 */
export function buildProxyUrl(resource, query) {
  const endpointMap = {
    weather: PROXY_ENDPOINTS.CURRENT_WEATHER,
    forecast: PROXY_ENDPOINTS.FORECAST,
    'air-quality': PROXY_ENDPOINTS.AIR_QUALITY,
  };
  const basePath = `${getBackendBaseUrl()}${endpointMap[resource] || PROXY_ENDPOINTS.CURRENT_WEATHER}`;
  const params = new URLSearchParams();

  if (query.city) {
    params.set('q', query.city);
  } else {
    params.set('lat', String(query.lat));
    params.set('lon', String(query.lon));
  }

  return `${basePath}?${params.toString()}`;
}

/**
 * Check whether the Express backend proxy is available and configured with an API key.
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchImpl=globalThis.fetch]
 * @param {boolean} [options.force=false]
 * @returns {Promise<boolean>}
 */
export async function isBackendProxyAvailable({
  fetchImpl = globalThis.fetch,
  force = false,
} = {}) {
  if (!force && cachedProxyStatus !== null) {
    return cachedProxyStatus;
  }

  if (
    typeof globalThis.location !== 'undefined' &&
    globalThis.location.protocol === 'file:'
  ) {
    cachedProxyStatus = false;
    return false;
  }

  if (typeof fetchImpl !== 'function') {
    cachedProxyStatus = false;
    return false;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), APP_CONFIG.PROXY_CHECK_TIMEOUT_MS);

  try {
    const response = await fetchImpl(`${getBackendBaseUrl()}${PROXY_ENDPOINTS.HEALTH}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      cachedProxyStatus = false;
      return false;
    }
    const payload = await response.json();
    cachedProxyStatus = Boolean(payload?.ok && payload?.proxyConfigured);
    return cachedProxyStatus;
  } catch {
    cachedProxyStatus = false;
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Reset cached backend proxy detection (useful for tests).
 */
export function resetProxyCache() {
  cachedProxyStatus = null;
}

/**
 * Resolve the active OpenWeather API key for direct client-side dev mode.
 * Priority:
 *  1. Local gitignored config file (`window.__SKYCAST_LOCAL_CONFIG__.OPENWEATHER_API_KEY`)
 *  2. Browser localStorage key entered via the UI settings dialog
 * @returns {string}
 */
export function getApiKey() {
  const localKey = globalThis.__SKYCAST_LOCAL_CONFIG__?.OPENWEATHER_API_KEY;
  if (typeof localKey === 'string' && localKey.trim()) {
    return localKey.trim();
  }

  try {
    const storedKey = globalThis.localStorage?.getItem(STORAGE_KEYS.API_KEY);
    if (typeof storedKey === 'string' && storedKey.trim()) {
      return storedKey.trim();
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }

  return '';
}

/**
 * Persist an API key in localStorage for local/learning usage.
 * @param {string} apiKey
 */
export function saveApiKey(apiKey) {
  const trimmed = String(apiKey ?? '').trim();
  globalThis.localStorage?.setItem(STORAGE_KEYS.API_KEY, trimmed);
}

/**
 * Remove the user-entered API key from localStorage.
 */
export function clearSavedApiKey() {
  globalThis.localStorage?.removeItem(STORAGE_KEYS.API_KEY);
}
