import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FALLBACK_WEATHER_ICON_URL,
  buildProxyUrl,
  getBackendBaseUrl,
  getWeatherIconUrl,
  resetProxyCache,
} from '../js/config.js';
import {
  WeatherApiError,
  fetchAirQualityByCoords,
  fetchCurrentWeather,
  fetchJsonWithTimeout,
  normalizeAirQuality,
  normalizeCurrentWeather,
} from '../js/weather.js';
import {
  extractHourlyForecast,
  fetchFiveDayForecast,
  groupForecastByDate,
  normalizeForecastResponse,
} from '../js/forecast.js';
import {
  addRecentSearchEntry,
  celsiusToFahrenheit,
  convertTemperature,
  fahrenheitToCelsius,
  formatCityDateTime,
  formatCityTime,
  formatTemperature,
  formatVisibility,
  formatWindDirection,
  formatWindSpeed,
  isDuplicateCityQuery,
  resolveWeatherTheme,
  validateCityInput,
} from '../js/app.js';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('validateCityInput validates empty, invalid, and valid global city queries', () => {
  assert.equal(validateCityInput('').valid, false);
  assert.equal(validateCityInput('   ').valid, false);
  assert.equal(validateCityInput('A').valid, false);
  assert.equal(validateCityInput('12345').valid, false);
  assert.equal(validateCityInput('London!@#').valid, false);
  assert.equal(validateCityInput('A'.repeat(86)).valid, false);

  for (const city of ['Chennai', 'Trichy', 'Madurai', 'Bengaluru', 'London, GB', 'Tokyo', 'São Paulo']) {
    const res = validateCityInput(`  ${city}  `);
    assert.equal(res.valid, true, `Expected "${city}" to be valid`);
    assert.equal(res.query, city);
  }
});

test('temperature conversion formulas and formatting behave accurately', () => {
  assert.equal(celsiusToFahrenheit(0), 32);
  assert.equal(celsiusToFahrenheit(100), 212);
  assert.equal(Math.round(fahrenheitToCelsius(32)), 0);
  assert.equal(Math.round(fahrenheitToCelsius(212)), 100);
  assert.equal(Math.round(convertTemperature(30, 'metric', 'imperial')), 86);
  assert.equal(Math.round(convertTemperature(86, 'imperial', 'metric')), 30);

  assert.equal(formatTemperature(28.6, 'metric'), '29°C');
  assert.equal(formatTemperature(0, 'imperial'), '32°F');
  assert.equal(formatTemperature(null, 'metric'), '--');
});

test('wind, visibility, and city-local time formatters produce readable output', () => {
  assert.equal(formatWindDirection(0), 'N');
  assert.equal(formatWindDirection(90), 'E');
  assert.equal(formatWindDirection(225), 'SW');
  assert.equal(formatWindDirection(null), '');

  const metricWind = formatWindSpeed(5, 'metric');
  assert.equal(metricWind.primary, '5.0 m/s');
  assert.equal(metricWind.secondary, '18 km/h');

  const imperialWind = formatWindSpeed(5, 'imperial');
  assert.equal(imperialWind.primary, '11.2 mph');

  assert.equal(formatVisibility(10000, 'metric'), '10 km');
  assert.equal(formatVisibility(4500, 'metric'), '4.5 km');
  assert.equal(formatVisibility(null, 'metric'), 'N/A');

  // 2026-01-01T00:00:00Z + +05:30 (19800s) = 5:30 AM
  assert.equal(formatCityTime(1767225600, 19800), '5:30 AM');
  assert.match(formatCityDateTime(1767225600, 19800), /Thursday, Jan 1 · 5:30 AM/);
});

test('resolveWeatherTheme maps weather conditions and day/night icons accurately', () => {
  assert.equal(resolveWeatherTheme('Clear', '01d'), 'clear-day');
  assert.equal(resolveWeatherTheme('Clear', '01n'), 'clear-night');
  assert.equal(resolveWeatherTheme('Clouds', '03d'), 'clouds');
  assert.equal(resolveWeatherTheme('Rain', '10d'), 'rain');
  assert.equal(resolveWeatherTheme('Thunderstorm', '11d'), 'thunderstorm');
  assert.equal(resolveWeatherTheme('Snow', '13d'), 'snow');
  assert.equal(resolveWeatherTheme('Mist', '50d'), 'mist');
});

test('addRecentSearchEntry deduplicates and caps history at 5 items', () => {
  let history = [];
  for (const city of [
    { name: 'Chennai', country: 'IN' },
    { name: 'Trichy', country: 'IN' },
    { name: 'Madurai', country: 'IN' },
    { name: 'Bengaluru', country: 'IN' },
    { name: 'London', country: 'GB' },
    { name: 'Tokyo', country: 'JP' },
  ]) {
    history = addRecentSearchEntry(history, city);
  }

  assert.equal(history.length, 5);
  assert.equal(history[0].name, 'Tokyo');
  assert.equal(history.some((c) => c.name === 'Chennai'), false);

  // Re-adding London moves it to front without duplicating
  history = addRecentSearchEntry(history, { name: 'London', country: 'GB' });
  assert.equal(history.length, 5);
  assert.equal(history[0].name, 'London');
});

test('isDuplicateCityQuery detects identical displayed city searches', () => {
  const weather = { city: 'Chennai', country: 'IN' };
  assert.equal(isDuplicateCityQuery({ type: 'city', value: 'Chennai' }, weather, 'chennai'), true);
  assert.equal(isDuplicateCityQuery({ type: 'city', value: 'Chennai' }, weather, 'Chennai, IN'), true);
  assert.equal(isDuplicateCityQuery({ type: 'city', value: 'Chennai' }, weather, 'Madurai'), false);
  assert.equal(isDuplicateCityQuery({ type: 'coords', lat: 13, lon: 80 }, weather, 'Chennai'), false);
});

test('getWeatherIconUrl returns OpenWeather icon URL or safe SVG fallback', () => {
  assert.equal(getWeatherIconUrl('10d'), 'https://openweathermap.org/img/wn/10d@2x.png');
  assert.equal(getWeatherIconUrl(''), FALLBACK_WEATHER_ICON_URL);
  assert.equal(getWeatherIconUrl(null), FALLBACK_WEATHER_ICON_URL);
});

test('groupForecastByDate groups 3-hour records by city-local calendar date and computes min/max/avg/pop', () => {
  // Base UTC: 2026-06-01T15:00:00Z = 1780326000
  // In Tokyo (+9h = 32400s), 15:00Z is 2026-06-02 00:00 local time!
  const baseUtc = Date.UTC(2026, 5, 1, 15, 0, 0) / 1000;
  const tokyoOffset = 9 * 3600;
  const list = [];

  // Create 6 local days worth of entries (today partial + 5 full upcoming days)
  // Day 0 (2026-06-01 local): 12:00Z -> 21:00 JST
  list.push({
    dt: baseUtc - 3 * 3600,
    main: { temp: 20, temp_min: 19, temp_max: 21 },
    pop: 0.1,
    weather: [{ main: 'Clear', description: 'clear sky', icon: '01n' }],
  });

  // Days 1..5 (2026-06-02 .. 2026-06-06 local)
  for (let day = 0; day < 5; day++) {
    for (let slot = 0; slot < 4; slot++) {
      const dt = baseUtc + day * 86400 + slot * 6 * 3600;
      const temp = 22 + day + slot;
      list.push({
        dt,
        main: { temp, temp_min: temp - 1, temp_max: temp + 2 },
        pop: slot === 2 ? 0.6 : 0.2,
        weather: [
          {
            main: day === 2 ? 'Rain' : 'Clouds',
            description: day === 2 ? 'light rain' : 'scattered clouds',
            icon: day === 2 ? '10n' : '03d',
          },
        ],
      });
    }
  }

  const days = groupForecastByDate(list, tokyoOffset, 5);
  assert.equal(days.length, 5);
  assert.equal(days[0].dateKey, '2026-06-02');
  assert.equal(days[0].minTempC, 21);
  assert.equal(days[0].maxTempC, 27);
  assert.equal(days[0].avgTempC, 23.5);
  assert.equal(days[0].rainChancePct, 60);
  // Day icon normalized from night variant
  assert.equal(days[2].iconCode, '10d');

  const hourly = extractHourlyForecast(list, tokyoOffset, 8);
  assert.equal(hourly.length, 8);
  assert.equal(hourly[0].timeLabel, '9 PM');
  assert.equal(hourly[1].timeLabel, '12 AM');
});

test('fetchCurrentWeather & fetchFiveDayForecast handle success and HTTP error codes', async () => {
  resetProxyCache();

  const mockCurrent = {
    name: 'Chennai',
    sys: { country: 'IN', sunrise: 1767227400, sunset: 1767268800 },
    coord: { lat: 13.08, lon: 80.27 },
    main: { temp: 31.4, feels_like: 35.2, temp_min: 29, temp_max: 33, humidity: 70, pressure: 1011 },
    visibility: 10000,
    wind: { speed: 4.5, deg: 120 },
    weather: [{ main: 'Clear', description: 'clear sky', icon: '01d' }],
    timezone: 19800,
    dt: 1767240000,
  };

  const normalized = await fetchCurrentWeather('Chennai', {
    apiKey: 'test-key',
    fetchImpl: async () => jsonResponse(mockCurrent, 200),
  });
  assert.equal(normalized.city, 'Chennai');
  assert.equal(normalized.country, 'IN');
  assert.equal(normalized.tempC, 31.4);
  assert.equal(normalized.isDaytime, true);

  for (const [status, expectedCode] of [
    [401, 'INVALID_API_KEY'],
    [404, 'CITY_NOT_FOUND'],
    [429, 'RATE_LIMIT'],
    [503, 'SERVER_ERROR'],
  ]) {
    await assert.rejects(
      () =>
        fetchCurrentWeather('Nowhere', {
          apiKey: 'test-key',
          fetchImpl: async () => jsonResponse({ message: 'error' }, status),
        }),
      (err) => err instanceof WeatherApiError && err.code === expectedCode
    );
  }

  await assert.rejects(
    () =>
      fetchJsonWithTimeout('https://example.test/weather', {
        fetchImpl: async () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          throw err;
        },
      }),
    (err) => err instanceof WeatherApiError && err.code === 'TIMEOUT_ERROR'
  );

  await assert.rejects(
    () =>
      fetchFiveDayForecast('Chennai', {
        apiKey: 'test-key',
        fetchImpl: async () => jsonResponse({ list: [] }, 200),
      }),
    (err) => err instanceof WeatherApiError && err.code === 'INVALID_PAYLOAD'
  );
});

test('normalizeCurrentWeather and fetchAirQualityByCoords normalize payloads safely', async () => {
  assert.throws(
    () => normalizeCurrentWeather({ main: {} }),
    (err) => err instanceof WeatherApiError && err.code === 'INVALID_PAYLOAD'
  );

  const aqi = await fetchAirQualityByCoords(13.08, 80.27, {
    apiKey: 'test-key',
    fetchImpl: async () =>
      jsonResponse({
        list: [{ main: { aqi: 2 }, components: { pm2_5: 12.4, pm10: 21.8, o3: 40.1 }, dt: 1767240000 }],
      }),
  });
  assert.deepEqual(aqi, {
    aqi: 2,
    label: 'Fair',
    pm25: 12.4,
    pm10: 21.8,
    o3: 40.1,
    no2: null,
    dt: 1767240000,
  });

  assert.equal(normalizeAirQuality({ list: [] }), null);
  assert.throws(
    () => normalizeForecastResponse({ list: [] }),
    (err) => err instanceof WeatherApiError && err.code === 'INVALID_PAYLOAD'
  );
});

test('getBackendBaseUrl and buildProxyUrl support separate deployed backend origins', () => {
  assert.equal(getBackendBaseUrl(), '');
  assert.equal(buildProxyUrl('weather', { city: 'Chennai' }), '/api/weather?q=Chennai');

  globalThis.__SKYCAST_CONFIG__ = { API_BASE_URL: 'https://skycast-api.onrender.com/' };
  try {
    assert.equal(getBackendBaseUrl(), 'https://skycast-api.onrender.com');
    assert.equal(
      buildProxyUrl('forecast', { city: 'London' }),
      'https://skycast-api.onrender.com/api/forecast?q=London'
    );
  } finally {
    delete globalThis.__SKYCAST_CONFIG__;
  }
});
