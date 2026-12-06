/**
 * SkyCast Five-Day & Hourly Forecast API Module
 *
 * Fetches the OpenWeather 5-day / 3-hour forecast API (via Express proxy or
 * direct OpenWeather dev mode), groups 3-hour observations by calendar day in
 * the destination city's timezone, computes daily min/max/avg temperatures and
 * peak rain probability, and extracts the upcoming 24-hour 3-hour slots.
 */

import {
  APP_CONFIG,
  OPENWEATHER_BASE_URL,
  buildForecastByCoordsUrl,
  buildForecastUrl,
  buildProxyUrl,
  getWeatherIconUrl,
  isBackendProxyAvailable,
} from './config.js';
import { WeatherApiError, fetchJsonWithTimeout, resolveRequiredApiKey } from './weather.js';

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Convert a Unix UTC timestamp (seconds) + city timezone offset (seconds)
 * into a city-local UTC Date object for calendar-day grouping.
 * @param {number} unixSeconds
 * @param {number} timezoneOffsetSeconds
 * @returns {Date}
 */
function toCityLocalDate(unixSeconds, timezoneOffsetSeconds = 0) {
  return new Date((unixSeconds + timezoneOffsetSeconds) * 1000);
}

/**
 * Format YYYY-MM-DD key from a shifted UTC Date.
 * @param {Date} date
 * @returns {string}
 */
function formatDateKey(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Format short 12-hour city-local time label from shifted UTC Date (e.g. "3 PM").
 * @param {Date} date
 * @returns {string}
 */
function formatHourLabel(date) {
  const hours = date.getUTCHours();
  const period = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12;
  return `${hour12} ${period}`;
}

/**
 * Pick the most representative 3-hour entry for a day's icon & description.
 * Prefers entries closest to 12:00 local time so daily cards reflect daytime conditions.
 * @param {Array<object>} entries
 * @returns {object}
 */
function pickRepresentativeEntry(entries) {
  let bestEntry = entries[0];
  let bestDistance = Infinity;

  for (const item of entries) {
    const hour = item.localDate.getUTCHours();
    const distance = Math.abs(hour - 12);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestEntry = item;
    }
  }

  return bestEntry;
}

/**
 * Group OpenWeather 3-hour forecast records by calendar day and compute daily stats.
 *
 * @param {Array<any>} list - OpenWeather `forecast.list` array
 * @param {number} [timezoneOffsetSeconds=0] - City UTC offset in seconds
 * @param {number} [maxDays=APP_CONFIG.FORECAST_DAYS]
 * @returns {Array<object>} Array of up to 5 daily forecast summaries
 */
export function groupForecastByDate(
  list,
  timezoneOffsetSeconds = 0,
  maxDays = APP_CONFIG.FORECAST_DAYS
) {
  if (!Array.isArray(list) || list.length === 0) {
    return [];
  }

  const dayBuckets = new Map();

  for (const record of list) {
    if (!record || typeof record.dt !== 'number' || !record.main) {
      continue;
    }

    const localDate = toCityLocalDate(record.dt, timezoneOffsetSeconds);
    const dateKey = formatDateKey(localDate);

    if (!dayBuckets.has(dateKey)) {
      dayBuckets.set(dateKey, []);
    }

    dayBuckets.get(dateKey).push({
      ...record,
      localDate,
    });
  }

  let dateKeys = Array.from(dayBuckets.keys()).sort();

  // OpenWeather returns 40 3-hour slots which often span today's remaining hours
  // plus 5 upcoming calendar days (6 keys total). Skip today's partial bucket when
  // 5 full subsequent days exist so we display 5 crisp daily cards.
  if (dateKeys.length > maxDays) {
    dateKeys = dateKeys.slice(dateKeys.length - maxDays);
  } else {
    dateKeys = dateKeys.slice(0, maxDays);
  }

  return dateKeys.map((dateKey) => {
    const entries = dayBuckets.get(dateKey);
    const representative = pickRepresentativeEntry(entries);
    const repDate = representative.localDate;

    const temps = entries.map((e) => Number(e.main.temp));
    const minCandidates = entries.map((e) => Number(e.main.temp_min ?? e.main.temp));
    const maxCandidates = entries.map((e) => Number(e.main.temp_max ?? e.main.temp));
    const popValues = entries
      .map((e) => (typeof e.pop === 'number' && Number.isFinite(e.pop) ? e.pop : null))
      .filter((val) => val !== null);

    const minTempC = Math.min(...minCandidates);
    const maxTempC = Math.max(...maxCandidates);
    const avgTempC = temps.reduce((sum, t) => sum + t, 0) / temps.length;
    const rainChancePct =
      popValues.length > 0 ? Math.round(Math.max(...popValues) * 100) : null;

    const weatherInfo = representative.weather?.[0] ?? {};
    // Prefer day variant icon on daily summary cards
    const rawIcon = weatherInfo.icon || '01d';
    const dayIcon = rawIcon.endsWith('n') ? `${rawIcon.slice(0, -1)}d` : rawIcon;

    return {
      dateKey,
      dayName: WEEKDAYS_SHORT[repDate.getUTCDay()],
      formattedDate: `${MONTHS_SHORT[repDate.getUTCMonth()]} ${repDate.getUTCDate()}`,
      minTempC,
      maxTempC,
      avgTempC,
      rainChancePct,
      conditionMain: weatherInfo.main || 'Clear',
      description: weatherInfo.description || weatherInfo.main || 'Clear sky',
      iconCode: dayIcon,
      iconUrl: getWeatherIconUrl(dayIcon),
      sampleCount: entries.length,
    };
  });
}

/**
 * Extract upcoming 3-hour intervals (next 24 hours) for the hourly forecast strip.
 * @param {Array<any>} list
 * @param {number} [timezoneOffsetSeconds=0]
 * @param {number} [maxSlots=APP_CONFIG.HOURLY_SLOTS]
 * @returns {Array<object>}
 */
export function extractHourlyForecast(
  list,
  timezoneOffsetSeconds = 0,
  maxSlots = APP_CONFIG.HOURLY_SLOTS
) {
  if (!Array.isArray(list) || list.length === 0) {
    return [];
  }

  return list
    .filter((record) => record && typeof record.dt === 'number' && record.main)
    .slice(0, maxSlots)
    .map((record) => {
      const localDate = toCityLocalDate(record.dt, timezoneOffsetSeconds);
      const weatherInfo = record.weather?.[0] ?? {};
      const iconCode = weatherInfo.icon || '01d';

      return {
        dt: record.dt,
        timeLabel: formatHourLabel(localDate),
        dayLabel: WEEKDAYS_SHORT[localDate.getUTCDay()],
        tempC: Number(record.main.temp),
        rainChancePct:
          typeof record.pop === 'number' && Number.isFinite(record.pop)
            ? Math.round(record.pop * 100)
            : null,
        conditionMain: weatherInfo.main || 'Clear',
        description: weatherInfo.description || weatherInfo.main || 'Clear sky',
        iconCode,
        iconUrl: getWeatherIconUrl(iconCode),
      };
    });
}

/**
 * Validate and normalize OpenWeather 5-day forecast payload.
 * @param {any} data
 * @returns {object}
 */
export function normalizeForecastResponse(data) {
  if (!data || !Array.isArray(data.list) || data.list.length === 0) {
    throw new WeatherApiError('Incomplete five-day forecast payload.', {
      code: 'INVALID_PAYLOAD',
      title: 'Incomplete Forecast Data',
      userMessage: 'The weather service did not return five-day forecast records for this city.',
    });
  }

  const timezoneOffset = typeof data.city?.timezone === 'number' ? data.city.timezone : 0;
  const days = groupForecastByDate(data.list, timezoneOffset, APP_CONFIG.FORECAST_DAYS);
  const hourly = extractHourlyForecast(data.list, timezoneOffset, APP_CONFIG.HOURLY_SLOTS);

  return {
    city: data.city?.name || '',
    country: data.city?.country || '',
    timezoneOffset,
    days,
    hourly,
  };
}

/**
 * Resolve forecast request URL using Express backend proxy when available.
 */
async function resolveForecastUrl(
  query,
  { apiKey, fetchImpl = globalThis.fetch, baseUrl, useProxy } = {}
) {
  let proxyEnabled = false;
  if (typeof useProxy === 'boolean') {
    proxyEnabled = useProxy;
  } else if (!apiKey && !baseUrl) {
    proxyEnabled = await isBackendProxyAvailable({ fetchImpl });
  }

  if (proxyEnabled) {
    return buildProxyUrl('forecast', query);
  }

  const key = resolveRequiredApiKey(apiKey);
  const effectiveBaseUrl = baseUrl || OPENWEATHER_BASE_URL;
  return query.city
    ? buildForecastUrl(query.city, key, effectiveBaseUrl)
    : buildForecastByCoordsUrl(query.lat, query.lon, key, effectiveBaseUrl);
}

/**
 * Fetch and aggregate the 5-day forecast by city name.
 * @param {string} city
 * @param {object} [options]
 * @returns {Promise<object>}
 */
export async function fetchFiveDayForecast(
  city,
  { apiKey, fetchImpl = globalThis.fetch, baseUrl, useProxy } = {}
) {
  const url = await resolveForecastUrl({ city }, { apiKey, fetchImpl, baseUrl, useProxy });
  const payload = await fetchJsonWithTimeout(url, { fetchImpl });
  return normalizeForecastResponse(payload);
}

/**
 * Fetch and aggregate the 5-day forecast by latitude and longitude.
 * @param {number} lat
 * @param {number} lon
 * @param {object} [options]
 * @returns {Promise<object>}
 */
export async function fetchFiveDayForecastByCoords(
  lat,
  lon,
  { apiKey, fetchImpl = globalThis.fetch, baseUrl, useProxy } = {}
) {
  const url = await resolveForecastUrl({ lat, lon }, { apiKey, fetchImpl, baseUrl, useProxy });
  const payload = await fetchJsonWithTimeout(url, { fetchImpl });
  return normalizeForecastResponse(payload);
}
