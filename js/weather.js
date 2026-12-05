/**
 * SkyCast Current Weather API Module
 *
 * Handles Fetch API requests, response.ok validation, HTTP error mapping,
 * timeout/network failure detection, and current weather normalization.
 */

import {
  APP_CONFIG,
  OPENWEATHER_BASE_URL,
  buildCurrentWeatherByCoordsUrl,
  buildCurrentWeatherUrl,
  getApiKey,
  getWeatherIconUrl,
} from './config.js';

/**
 * Structured error for OpenWeather API and network failures.
 */
export class WeatherApiError extends Error {
  /**
   * @param {string} message
   * @param {object} [details]
   * @param {string} [details.code]
   * @param {number} [details.status]
   * @param {string} [details.title]
   * @param {string} [details.userMessage]
   */
  constructor(message, { code = 'API_ERROR', status = 0, title = 'Weather Error', userMessage } = {}) {
    super(message);
    this.name = 'WeatherApiError';
    this.code = code;
    this.status = status;
    this.title = title;
    this.userMessage = userMessage || message;
  }
}

/**
 * Map HTTP status codes from OpenWeather into meaningful user-facing errors.
 * @param {number} status
 * @param {string} [apiMessage='']
 * @returns {WeatherApiError}
 */
export function createHttpWeatherError(status, apiMessage = '') {
  if (status === 401) {
    return new WeatherApiError(`Unauthorized (401): ${apiMessage || 'Invalid API key'}`, {
      code: 'INVALID_API_KEY',
      status,
      title: 'Invalid API Key (401)',
      userMessage:
        'Your OpenWeather API key was rejected (401). Please verify your key in API Key settings or js/config.local.js.',
    });
  }

  if (status === 404) {
    return new WeatherApiError(`City not found (404): ${apiMessage || 'Unknown location'}`, {
      code: 'CITY_NOT_FOUND',
      status,
      title: 'City Not Found (404)',
      userMessage:
        'No weather station matched that city name. Check the spelling or include a country code (e.g., "London, GB").',
    });
  }

  if (status === 429) {
    return new WeatherApiError(`Rate limit exceeded (429): ${apiMessage || 'Too many requests'}`, {
      code: 'RATE_LIMIT',
      status,
      title: 'API Rate Limit Reached (429)',
      userMessage:
        'OpenWeather API request limit exceeded (429). Please wait a minute before refreshing or searching again.',
    });
  }

  if (status >= 500 && status < 600) {
    return new WeatherApiError(`OpenWeather server error (${status}): ${apiMessage}`, {
      code: 'SERVER_ERROR',
      status,
      title: `Weather Service Unavailable (${status})`,
      userMessage:
        'The OpenWeather server encountered a temporary error. Please try again in a few moments.',
    });
  }

  return new WeatherApiError(`HTTP error (${status}): ${apiMessage || 'Unexpected response'}`, {
    code: 'HTTP_ERROR',
    status,
    title: `Request Failed (${status})`,
    userMessage: apiMessage
      ? `Unable to retrieve weather data: ${apiMessage}.`
      : 'Unable to retrieve weather data due to an unexpected server response.',
  });
}

/**
 * Execute a Fetch API JSON request with timeout, offline checks, and response.ok verification.
 * @param {string} url
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchImpl=globalThis.fetch]
 * @param {number} [options.timeoutMs=APP_CONFIG.REQUEST_TIMEOUT_MS]
 * @returns {Promise<any>}
 */
export async function fetchJsonWithTimeout(
  url,
  { fetchImpl = globalThis.fetch, timeoutMs = APP_CONFIG.REQUEST_TIMEOUT_MS } = {}
) {
  if (typeof globalThis.navigator !== 'undefined' && globalThis.navigator.onLine === false) {
    throw new WeatherApiError('Browser reports offline status.', {
      code: 'NETWORK_ERROR',
      title: 'No Internet Connection',
      userMessage:
        'You appear to be offline. Check your internet connection and try searching again.',
    });
  }

  if (typeof fetchImpl !== 'function') {
    throw new WeatherApiError('Fetch API is unavailable in this environment.', {
      code: 'FETCH_UNAVAILABLE',
      title: 'Network Client Error',
      userMessage: 'Your browser does not support the Fetch API required for live updates.',
    });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new WeatherApiError('Weather request timed out.', {
        code: 'TIMEOUT_ERROR',
        title: 'Request Timed Out',
        userMessage:
          'The weather server took too long to respond. Please check your connection and try again.',
      });
    }

    throw new WeatherApiError(error?.message || 'Network request failed', {
      code: 'NETWORK_ERROR',
      title: 'Network Connection Failed',
      userMessage:
        'Could not connect to the OpenWeather API. Check your internet connection or firewall and try again.',
    });
  } finally {
    clearTimeout(timeoutId);
  }

  // Always check response.ok before parsing successful payload
  if (!response.ok) {
    let apiMessage = '';
    try {
      const errBody = await response.json();
      if (errBody && typeof errBody.message === 'string') {
        apiMessage = errBody.message;
      }
    } catch {
      // Response body is not JSON; proceed with status-only error mapping
    }
    throw createHttpWeatherError(response.status, apiMessage);
  }

  try {
    return await response.json();
  } catch {
    throw new WeatherApiError('Failed to parse JSON response.', {
      code: 'PARSE_ERROR',
      status: response.status,
      title: 'Invalid Weather Response',
      userMessage: 'Received malformed data from the weather service. Please try again.',
    });
  }
}

/**
 * Ensure an OpenWeather API key is present before issuing a request.
 * @param {string} [providedKey]
 * @returns {string}
 */
export function resolveRequiredApiKey(providedKey) {
  const key = (providedKey ?? getApiKey()).trim();
  if (!key) {
    throw new WeatherApiError('Missing OpenWeather API key.', {
      code: 'MISSING_API_KEY',
      status: 401,
      title: 'API Key Required',
      userMessage:
        'No OpenWeather API key is configured. Add your key in API Key settings or js/config.local.js.',
    });
  }
  return key;
}

/**
 * Normalize raw OpenWeather Current Weather JSON into a clean UI model.
 * @param {any} data
 * @returns {object}
 */
export function normalizeCurrentWeather(data) {
  if (!data || !data.main || !Array.isArray(data.weather) || data.weather.length === 0) {
    throw new WeatherApiError('Incomplete current weather payload.', {
      code: 'INVALID_PAYLOAD',
      title: 'Incomplete Weather Data',
      userMessage: 'The weather service returned incomplete data for this location.',
    });
  }

  const primaryWeather = data.weather[0];

  return {
    city: data.name || 'Unknown City',
    country: data.sys?.country || '',
    coord: {
      lat: data.coord?.lat ?? null,
      lon: data.coord?.lon ?? null,
    },
    tempC: Number(data.main.temp),
    feelsLikeC: Number(data.main.feels_like),
    tempMinC: Number(data.main.temp_min),
    tempMaxC: Number(data.main.temp_max),
    humidity: Number(data.main.humidity),
    pressure: Number(data.main.pressure),
    visibilityMeters: typeof data.visibility === 'number' ? data.visibility : null,
    windSpeedMs: Number(data.wind?.speed ?? 0),
    windDeg: typeof data.wind?.deg === 'number' ? data.wind.deg : null,
    cloudsPct: typeof data.clouds?.all === 'number' ? data.clouds.all : null,
    conditionMain: primaryWeather.main || 'Clear',
    conditionDescription: primaryWeather.description || primaryWeather.main || 'Clear sky',
    iconCode: primaryWeather.icon || '01d',
    iconUrl: getWeatherIconUrl(primaryWeather.icon || '01d'),
    sunrise: typeof data.sys?.sunrise === 'number' ? data.sys.sunrise : null,
    sunset: typeof data.sys?.sunset === 'number' ? data.sys.sunset : null,
    timezoneOffset: typeof data.timezone === 'number' ? data.timezone : 0,
    dt: typeof data.dt === 'number' ? data.dt : Math.floor(Date.now() / 1000),
    fetchedAt: Date.now(),
  };
}

/**
 * Fetch current weather by city name.
 * @param {string} city
 * @param {object} [options]
 * @param {string} [options.apiKey]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {string} [options.baseUrl]
 * @returns {Promise<object>}
 */
export async function fetchCurrentWeather(
  city,
  { apiKey, fetchImpl = globalThis.fetch, baseUrl = OPENWEATHER_BASE_URL } = {}
) {
  const key = resolveRequiredApiKey(apiKey);
  const url = buildCurrentWeatherUrl(city, key, baseUrl);
  const payload = await fetchJsonWithTimeout(url, { fetchImpl });
  return normalizeCurrentWeather(payload);
}

/**
 * Fetch current weather by latitude and longitude.
 * @param {number} lat
 * @param {number} lon
 * @param {object} [options]
 * @param {string} [options.apiKey]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {string} [options.baseUrl]
 * @returns {Promise<object>}
 */
export async function fetchCurrentWeatherByCoords(
  lat,
  lon,
  { apiKey, fetchImpl = globalThis.fetch, baseUrl = OPENWEATHER_BASE_URL } = {}
) {
  const key = resolveRequiredApiKey(apiKey);
  const url = buildCurrentWeatherByCoordsUrl(lat, lon, key, baseUrl);
  const payload = await fetchJsonWithTimeout(url, { fetchImpl });
  return normalizeCurrentWeather(payload);
}
