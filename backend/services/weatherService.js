/**
 * SkyCast OpenWeather Backend Service
 *
 * Encapsulates upstream OpenWeather HTTP requests with timeouts,
 * strict environment key validation, and zero credential exposure.
 */

import { ProxyHttpError } from '../middleware/errorHandler.js';

export const OPENWEATHER_BASE_URL = 'https://api.openweathermap.org/data/2.5';
export const DEFAULT_UPSTREAM_TIMEOUT_MS = 10000;

const PLACEHOLDER_KEYS = new Set([
  '',
  'your_api_key_here',
  'your_openweather_api_key_here',
]);

/**
 * Determine whether a configured server OpenWeather key is usable.
 * @param {string} [rawKey]
 * @returns {boolean}
 */
export function isApiKeyConfigured(rawKey = process.env.OPENWEATHER_API_KEY) {
  const normalized = String(rawKey ?? '').trim();
  return normalized.length > 0 && !PLACEHOLDER_KEYS.has(normalized);
}

/**
 * Retrieve the server-side OpenWeather API key or throw a safe 500 error.
 * @param {string} [rawKey]
 * @returns {string}
 */
export function getRequiredServerApiKey(rawKey = process.env.OPENWEATHER_API_KEY) {
  const key = String(rawKey ?? '').trim();
  if (!isApiKeyConfigured(key)) {
    throw new ProxyHttpError(
      500,
      'Server OPENWEATHER_API_KEY environment variable is not configured.'
    );
  }
  return key;
}

/**
 * Build upstream OpenWeather request URL (key stays server-side).
 * @param {'weather'|'forecast'|'air_pollution'} endpoint
 * @param {{ type: 'city'|'coords', q?: string, lat?: number, lon?: number }} querySpec
 * @param {string} apiKey
 * @param {string} [baseUrl]
 * @returns {string}
 */
export function buildUpstreamUrl(
  endpoint,
  querySpec,
  apiKey,
  baseUrl = OPENWEATHER_BASE_URL
) {
  const params = new URLSearchParams();

  if (querySpec.type === 'city' && endpoint !== 'air_pollution') {
    params.set('q', querySpec.q);
  } else {
    params.set('lat', String(querySpec.lat));
    params.set('lon', String(querySpec.lon));
  }

  if (endpoint !== 'air_pollution') {
    params.set('units', 'metric');
  }

  params.set('appid', apiKey);
  return `${baseUrl}/${endpoint}?${params.toString()}`;
}

/**
 * Execute an upstream OpenWeather API request with timeout protection.
 * @param {'weather'|'forecast'|'air_pollution'} endpoint
 * @param {{ type: 'city'|'coords', q?: string, lat?: number, lon?: number }} querySpec
 * @param {object} [options]
 * @param {string} [options.apiKey]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {number} [options.timeoutMs]
 * @param {string} [options.baseUrl]
 * @returns {Promise<{ status: number, body: any }>}
 */
export async function fetchOpenWeatherUpstream(
  endpoint,
  querySpec,
  {
    apiKey = process.env.OPENWEATHER_API_KEY,
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_UPSTREAM_TIMEOUT_MS,
    baseUrl = OPENWEATHER_BASE_URL,
  } = {}
) {
  const resolvedKey = getRequiredServerApiKey(apiKey);
  const url = buildUpstreamUrl(endpoint, querySpec, resolvedKey, baseUrl);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    const text = await response.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new ProxyHttpError(502, 'Upstream weather service returned invalid JSON.');
    }

    return {
      status: response.status,
      body: parsed,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
