/**
 * SkyCast API Configuration & Constants
 *
 * Keeps endpoint URLs, storage keys, and API key resolution separate
 * from application and rendering logic.
 */

export const OPENWEATHER_BASE_URL = 'https://api.openweathermap.org/data/2.5';
export const OPENWEATHER_ICON_BASE_URL = 'https://openweathermap.org/img/wn';

export const API_ENDPOINTS = Object.freeze({
  CURRENT_WEATHER: `${OPENWEATHER_BASE_URL}/weather`,
  FORECAST: `${OPENWEATHER_BASE_URL}/forecast`,
});

export const STORAGE_KEYS = Object.freeze({
  RECENT_SEARCHES: 'skycast_recent_searches',
  TEMPERATURE_UNIT: 'skycast_temperature_unit',
  API_KEY: 'skycast_openweather_api_key',
});

export const APP_CONFIG = Object.freeze({
  MAX_RECENT_SEARCHES: 5,
  FORECAST_DAYS: 5,
  REQUEST_TIMEOUT_MS: 12000,
  DEFAULT_UNIT: 'metric',
});

/**
 * Build the OpenWeather icon URL for a given icon code.
 * @param {string} iconCode
 * @returns {string}
 */
export function getWeatherIconUrl(iconCode) {
  if (!iconCode || typeof iconCode !== 'string') {
    return `${OPENWEATHER_ICON_BASE_URL}/01d@2x.png`;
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
 * Resolve the active OpenWeather API key.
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
