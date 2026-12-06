/**
 * SkyCast UI Rendering & Formatting Module
 *
 * Handles pure weather formatting utilities, dynamic DOM rendering for current
 * weather, metric cards, five-day forecast, recent search chips, loading states,
 * status banners, and weather-adaptive background themes.
 */

import { FALLBACK_WEATHER_ICON_URL } from './config.js';

/**
 * Convert Celsius to Fahrenheit: F = (C × 9/5) + 32
 * @param {number} celsius
 * @returns {number}
 */
export function celsiusToFahrenheit(celsius) {
  return (Number(celsius) * 9) / 5 + 32;
}

/**
 * Convert Fahrenheit to Celsius: C = (F - 32) × 5/9
 * @param {number} fahrenheit
 * @returns {number}
 */
export function fahrenheitToCelsius(fahrenheit) {
  return ((Number(fahrenheit) - 32) * 5) / 9;
}

/**
 * Convert a temperature value between 'metric' (°C) and 'imperial' (°F).
 * @param {number} value
 * @param {'metric'|'imperial'} fromUnit
 * @param {'metric'|'imperial'} toUnit
 * @returns {number}
 */
export function convertTemperature(value, fromUnit, toUnit) {
  const num = Number(value);
  if (!Number.isFinite(num) || fromUnit === toUnit) return num;
  if (fromUnit === 'metric' && toUnit === 'imperial') {
    return celsiusToFahrenheit(num);
  }
  if (fromUnit === 'imperial' && toUnit === 'metric') {
    return fahrenheitToCelsius(num);
  }
  return num;
}

/**
 * Format a Celsius temperature into the active display unit.
 * @param {number} tempC
 * @param {'metric'|'imperial'} unit
 * @returns {string}
 */
export function formatTemperature(tempC, unit = 'metric') {
  if (tempC === null || tempC === undefined || tempC === '' || !Number.isFinite(Number(tempC))) {
    return '--';
  }
  const value = unit === 'imperial' ? celsiusToFahrenheit(tempC) : Number(tempC);
  const symbol = unit === 'imperial' ? '°F' : '°C';
  return `${Math.round(value)}${symbol}`;
}

/**
 * Format wind speed from m/s into metric (m/s & km/h) or imperial (mph).
 * @param {number} speedMs
 * @param {'metric'|'imperial'} unit
 * @returns {{ primary: string, secondary: string }}
 */
export function formatWindSpeed(speedMs, unit = 'metric') {
  const ms = Number(speedMs) || 0;
  if (unit === 'imperial') {
    const mph = ms * 2.23694;
    return {
      primary: `${mph.toFixed(1)} mph`,
      secondary: `${ms.toFixed(1)} m/s`,
    };
  }
  const kmh = ms * 3.6;
  return {
    primary: `${ms.toFixed(1)} m/s`,
    secondary: `${Math.round(kmh)} km/h`,
  };
}

/**
 * Convert wind bearing degrees to a 16-point compass label.
 * @param {number|null} deg
 * @returns {string}
 */
export function formatWindDirection(deg) {
  if (typeof deg !== 'number' || Number.isNaN(deg)) return '';
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const index = Math.round((deg % 360) / 22.5) % 16;
  return dirs[index];
}

/**
 * Format visibility in meters into km or miles.
 * @param {number|null} meters
 * @param {'metric'|'imperial'} unit
 * @returns {string}
 */
export function formatVisibility(meters, unit = 'metric') {
  if (typeof meters !== 'number' || Number.isNaN(meters)) return 'N/A';
  if (unit === 'imperial') {
    const miles = meters / 1609.344;
    return `${miles.toFixed(1)} mi`;
  }
  const km = meters / 1000;
  return km >= 10 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`;
}

/**
 * Format a Unix UTC timestamp (seconds) in the city's local timezone offset.
 * @param {number|null} unixSeconds
 * @param {number} timezoneOffsetSeconds
 * @returns {string}
 */
export function formatCityTime(unixSeconds, timezoneOffsetSeconds = 0) {
  if (typeof unixSeconds !== 'number' || Number.isNaN(unixSeconds)) return 'N/A';
  const shifted = new Date((unixSeconds + timezoneOffsetSeconds) * 1000);
  const hours = shifted.getUTCHours();
  const minutes = String(shifted.getUTCMinutes()).padStart(2, '0');
  const period = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12;
  return `${hour12}:${minutes} ${period}`;
}

/**
 * Format city local date & time header string.
 * @param {number} unixSeconds
 * @param {number} timezoneOffsetSeconds
 * @returns {string}
 */
export function formatCityDateTime(unixSeconds, timezoneOffsetSeconds = 0) {
  if (typeof unixSeconds !== 'number' || Number.isNaN(unixSeconds)) return '';
  const shifted = new Date((unixSeconds + timezoneOffsetSeconds) * 1000);
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dayName = weekdays[shifted.getUTCDay()];
  const monthName = months[shifted.getUTCMonth()];
  const dateNum = shifted.getUTCDate();
  return `${dayName}, ${monthName} ${dateNum} · ${formatCityTime(unixSeconds, timezoneOffsetSeconds)}`;
}

/**
 * Determine dynamic background theme key from weather condition & icon.
 * @param {string} conditionMain
 * @param {string} iconCode
 * @returns {string}
 */
export function resolveWeatherTheme(conditionMain, iconCode = '01d') {
  const normalized = String(conditionMain || '').toLowerCase();
  const isNight = String(iconCode).endsWith('n');

  if (normalized === 'clear') {
    return isNight ? 'clear-night' : 'clear-day';
  }
  if (normalized === 'clouds') return 'clouds';
  if (normalized === 'rain' || normalized === 'drizzle') return 'rain';
  if (normalized === 'thunderstorm') return 'thunderstorm';
  if (normalized === 'snow') return 'snow';
  if (['mist', 'fog', 'haze', 'smoke', 'dust', 'sand', 'ash', 'squall', 'tornado'].includes(normalized)) {
    return 'mist';
  }
  return isNight ? 'clear-night' : 'default';
}

// ============================================================================
// Inline SVG Icon Helpers
// ============================================================================

export function createSvgIcon(pathsMarkup) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = pathsMarkup;
  return svg;
}

const METRIC_ICONS = {
  feelsLike: '<path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0Z" />',
  minMax: '<path d="M7 17V7m0 0-3 3m3-3 3 3M17 7v10m0 0-3-3m3 3 3-3" />',
  humidity: '<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />',
  wind: '<path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2" /><path d="M9.6 4.6A2 2 0 1 1 11 8H2" /><path d="M12.6 19.4A2 2 0 1 0 14 16H2" />',
  pressure: '<circle cx="12" cy="12" r="9" /><path d="M12 12l4-3" /><path d="M12 7v1" />',
  visibility: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" />',
  sunrise: '<path d="M12 2v4m-7.07 3.93 2.83 2.83M2 17h20M19.07 9.93l-2.83 2.83" /><path d="M8 17a4 4 0 0 1 8 0" />',
  sunset: '<path d="M12 6V2m-7.07 7.93 2.83 2.83M2 17h20M19.07 9.93l-2.83 2.83" /><path d="M8 17a4 4 0 0 1 8 0" />',
};

/**
 * Create a resilient weather icon <img> that falls back cleanly without broken placeholders.
 * @param {object} options
 * @param {string} options.src
 * @param {string} options.alt
 * @param {number} options.size
 * @param {boolean} [options.lazy=false]
 * @returns {HTMLImageElement}
 */
export function createWeatherIconImg({ src, alt, size, lazy = false }) {
  const img = document.createElement('img');
  img.src = src || FALLBACK_WEATHER_ICON_URL;
  img.alt = alt || 'Weather condition icon';
  img.width = size;
  img.height = size;
  img.decoding = 'async';
  if (lazy) {
    img.loading = 'lazy';
  }
  img.addEventListener('error', () => {
    if (img.dataset.fallbackApplied === '1') return;
    img.dataset.fallbackApplied = '1';
    img.src = FALLBACK_WEATHER_ICON_URL;
  });
  return img;
}

/**
 * Build a concise, factual condition summary from real current weather data.
 * @param {object} weather
 * @returns {string}
 */
export function buildWeatherSummary(weather) {
  const desc = weather.conditionDescription || weather.conditionMain || 'Current conditions';
  const capitalized = desc.charAt(0).toUpperCase() + desc.slice(1);
  const phase = weather.isDaytime ? 'Daytime' : 'Nighttime';
  const humidityNote =
    weather.humidity >= 80
      ? 'high humidity'
      : weather.humidity <= 30
        ? 'low humidity'
        : 'moderate humidity';
  const windNote =
    weather.windSpeedMs >= 10
      ? 'breezy winds'
      : weather.windSpeedMs >= 4
        ? 'steady breeze'
        : 'light winds';
  return `${phase} outlook: ${capitalized} with ${windNote} and ${humidityNote}.`;
}

/**
 * Create the SkyCast UI Renderer controller bound to DOM elements.
 * @param {object} elements
 * @param {object} callbacks
 */
export function createSkyCastUI(elements, callbacks) {
  function createMetricCard({ iconKey, label, value, sub = '' }) {
    const card = document.createElement('div');
    card.className = 'metric-card';

    const iconWrap = document.createElement('div');
    iconWrap.className = 'metric-icon';
    iconWrap.appendChild(createSvgIcon(METRIC_ICONS[iconKey] || METRIC_ICONS.pressure));

    const body = document.createElement('div');
    body.className = 'metric-body';

    const labelEl = document.createElement('span');
    labelEl.className = 'metric-label';
    labelEl.textContent = label;

    const valueEl = document.createElement('span');
    valueEl.className = 'metric-value';
    valueEl.textContent = value;

    body.append(labelEl, valueEl);

    if (sub) {
      const subEl = document.createElement('span');
      subEl.className = 'metric-sub';
      subEl.textContent = sub;
      body.appendChild(subEl);
    }

    card.append(iconWrap, body);
    return card;
  }

  function clearWeatherDisplay() {
    elements.currentSection.replaceChildren();
    if (elements.hourlySection) {
      elements.hourlySection.replaceChildren();
      elements.hourlySection.hidden = true;
    }
    elements.forecastSection.replaceChildren();
    elements.currentSection.hidden = true;
    elements.forecastSection.hidden = true;
    elements.refreshBtn.disabled = true;
    elements.body.setAttribute('data-weather-theme', 'default');
  }

  function setLoadingState(loading, hasLastQuery, message = 'Fetching live weather data...') {
    elements.main.setAttribute('aria-busy', String(loading));
    elements.loadingSkeleton.hidden = !loading;
    if (elements.loadingMessage) {
      elements.loadingMessage.textContent = message;
    }
    elements.searchSubmitBtn.disabled = loading;
    if (elements.searchInput) {
      elements.searchInput.readOnly = loading;
    }
    elements.geolocateBtn.disabled = loading;
    elements.refreshBtn.disabled = loading || !hasLastQuery;
    elements.refreshBtn.classList.toggle('is-spinning', loading);

    if (loading) {
      elements.welcomeState.hidden = true;
    }
  }

  function hideStatusBanner() {
    elements.statusBanner.hidden = true;
    elements.statusBanner.replaceChildren();
  }

  function showStatusBanner({ title, message, tone = 'error', showApiKeyAction = false }) {
    elements.statusBanner.setAttribute('data-tone', tone);
    elements.statusBanner.replaceChildren();

    const content = document.createElement('div');
    content.className = 'status-banner-content';

    const icon = createSvgIcon(
      tone === 'info'
        ? '<circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" />'
        : '<circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />'
    );
    icon.classList.add('status-banner-icon');

    const textWrap = document.createElement('div');
    const titleEl = document.createElement('p');
    titleEl.className = 'status-banner-title';
    titleEl.textContent = title;

    const msgEl = document.createElement('p');
    msgEl.className = 'status-banner-message';
    msgEl.textContent = message;

    textWrap.append(titleEl, msgEl);
    content.append(icon, textWrap);

    const actions = document.createElement('div');
    actions.className = 'status-banner-actions';

    if (showApiKeyAction && typeof callbacks.onOpenApiModal === 'function') {
      const configBtn = document.createElement('button');
      configBtn.type = 'button';
      configBtn.className = 'btn btn-outline';
      configBtn.textContent = 'Configure API Key';
      configBtn.addEventListener('click', callbacks.onOpenApiModal);
      actions.appendChild(configBtn);
    }

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'banner-dismiss-btn';
    dismissBtn.setAttribute('aria-label', 'Dismiss message');
    dismissBtn.appendChild(
      createSvgIcon('<line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />')
    );
    dismissBtn.addEventListener('click', hideStatusBanner);
    actions.appendChild(dismissBtn);

    elements.statusBanner.append(content, actions);
    elements.statusBanner.hidden = false;
  }

  function renderRecentSearches(recentSearches, currentWeather) {
    elements.recentSection.replaceChildren();

    if (!recentSearches || recentSearches.length === 0) {
      elements.recentSection.hidden = true;
      return;
    }

    const header = document.createElement('div');
    header.className = 'recent-header';
    header.appendChild(
      createSvgIcon('<circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" />')
    );
    const label = document.createElement('span');
    label.textContent = 'Recent';
    header.appendChild(label);

    const list = document.createElement('div');
    list.className = 'recent-list';

    const activeCityName = currentWeather?.city?.toLowerCase() || '';

    for (const item of recentSearches) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip-btn';
      const queryText = item.country ? `${item.name}, ${item.country}` : item.name;
      chip.setAttribute('aria-label', `Load weather for ${queryText}`);

      if (activeCityName && activeCityName === item.name.toLowerCase()) {
        chip.classList.add('is-current');
      }

      const citySpan = document.createElement('span');
      citySpan.textContent = item.name;
      chip.appendChild(citySpan);

      if (item.country) {
        const countrySpan = document.createElement('span');
        countrySpan.className = 'chip-country';
        countrySpan.textContent = item.country;
        chip.appendChild(countrySpan);
      }

      chip.addEventListener('click', () => callbacks.onSelectRecentCity(queryText));
      list.appendChild(chip);
    }

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'clear-history-btn';
    clearBtn.textContent = 'Clear';
    clearBtn.setAttribute('aria-label', 'Clear recent search history');
    clearBtn.addEventListener('click', callbacks.onClearRecentSearches);

    elements.recentSection.append(header, list, clearBtn);
    elements.recentSection.hidden = false;
  }

  function renderCurrentWeather({ weather, airQuality = null, unit, lastQuery }) {
    if (!weather) {
      elements.currentSection.hidden = true;
      return;
    }

    elements.currentSection.replaceChildren();

    const card = document.createElement('article');
    card.className = 'current-weather-card card-surface';

    const primary = document.createElement('div');
    primary.className = 'current-primary';

    const locationRow = document.createElement('div');
    locationRow.className = 'location-row';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'location-title-group';

    const badge = document.createElement('span');
    badge.className = 'location-badge';
    badge.appendChild(
      createSvgIcon('<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0Z" /><circle cx="12" cy="10" r="3" />')
    );
    const badgeText = document.createElement('span');
    badgeText.textContent = lastQuery?.type === 'coords' ? 'Current Location' : 'Live Weather';
    badge.appendChild(badgeText);

    const phasePill = document.createElement('span');
    phasePill.className = `day-night-pill ${weather.isDaytime ? 'is-day' : 'is-night'}`;
    phasePill.textContent = weather.isDaytime ? 'Daytime' : 'Nighttime';

    const badgeRow = document.createElement('div');
    badgeRow.className = 'badge-row';
    badgeRow.append(badge, phasePill);

    const heading = document.createElement('h1');
    heading.className = 'city-heading';
    const cityText = document.createElement('span');
    cityText.textContent = weather.city;
    heading.appendChild(cityText);

    if (weather.country) {
      const countryPill = document.createElement('span');
      countryPill.className = 'country-pill';
      countryPill.textContent = weather.country;
      heading.appendChild(countryPill);
    }

    const meta = document.createElement('p');
    meta.className = 'observation-meta';
    const localTimeStr = formatCityDateTime(weather.dt, weather.timezoneOffset);
    const coordsStr =
      weather.coord.lat !== null && weather.coord.lon !== null
        ? `${weather.coord.lat.toFixed(2)}°, ${weather.coord.lon.toFixed(2)}°`
        : '';
    meta.textContent = coordsStr ? `${localTimeStr} · ${coordsStr}` : localTimeStr;

    titleGroup.append(badgeRow, heading, meta);
    locationRow.appendChild(titleGroup);

    const tempRow = document.createElement('div');
    tempRow.className = 'temp-display-row';

    const tempBlock = document.createElement('div');
    tempBlock.className = 'temp-figure-block';

    const tempValue = document.createElement('div');
    tempValue.className = 'current-temp';
    tempValue.textContent = formatTemperature(weather.tempC, unit);

    const condLabel = document.createElement('div');
    condLabel.className = 'condition-label';
    condLabel.textContent = `${weather.conditionMain} · ${weather.conditionDescription}`;

    const rangeSummary = document.createElement('div');
    rangeSummary.className = 'temp-range-summary';
    const feelsSpan = document.createElement('span');
    feelsSpan.textContent = `Feels like ${formatTemperature(weather.feelsLikeC, unit)}`;
    const minMaxSpan = document.createElement('span');
    minMaxSpan.textContent = `Low ${formatTemperature(weather.tempMinC, unit)} / High ${formatTemperature(weather.tempMaxC, unit)}`;
    rangeSummary.append(feelsSpan, minMaxSpan);

    const summaryText = document.createElement('p');
    summaryText.className = 'condition-summary';
    summaryText.textContent = buildWeatherSummary(weather);

    tempBlock.append(tempValue, condLabel, rangeSummary, summaryText);

    const iconStage = document.createElement('div');
    iconStage.className = 'weather-icon-stage';
    const iconImg = createWeatherIconImg({
      src: weather.iconUrl,
      alt: `${weather.conditionDescription} weather icon`,
      size: 88,
    });
    iconStage.appendChild(iconImg);

    tempRow.append(tempBlock, iconStage);

    const updatedBar = document.createElement('div');
    updatedBar.className = 'last-updated-bar';

    const updatedPill = document.createElement('span');
    updatedPill.className = 'last-updated-pill';
    const pulseDot = document.createElement('span');
    pulseDot.className = 'pulse-dot';
    pulseDot.setAttribute('aria-hidden', 'true');
    const updatedText = document.createElement('span');
    const formattedUpdated = new Date(weather.fetchedAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    updatedText.textContent = `Last updated: ${formattedUpdated}`;
    updatedPill.append(pulseDot, updatedText);

    const sourceTag = document.createElement('span');
    sourceTag.textContent = 'Source: OpenWeather Live';
    updatedBar.append(updatedPill, sourceTag);

    primary.append(locationRow, tempRow);

    if (airQuality) {
      const aqiRow = document.createElement('div');
      aqiRow.className = 'aqi-card';

      const aqiLeft = document.createElement('div');
      aqiLeft.className = 'aqi-summary';

      const aqiTitle = document.createElement('span');
      aqiTitle.className = 'aqi-label';
      aqiTitle.textContent = 'Air Quality';

      const aqiBadge = document.createElement('span');
      aqiBadge.className = `aqi-badge is-aqi-${airQuality.aqi}`;
      aqiBadge.textContent = `AQI ${airQuality.aqi} · ${airQuality.label}`;

      aqiLeft.append(aqiTitle, aqiBadge);

      const aqiDetails = document.createElement('div');
      aqiDetails.className = 'aqi-components';
      const parts = [];
      if (airQuality.pm25 !== null) parts.push(`PM2.5: ${airQuality.pm25.toFixed(1)} µg/m³`);
      if (airQuality.pm10 !== null) parts.push(`PM10: ${airQuality.pm10.toFixed(1)} µg/m³`);
      if (airQuality.o3 !== null) parts.push(`O₃: ${airQuality.o3.toFixed(1)} µg/m³`);
      aqiDetails.textContent = parts.join(' · ') || 'OpenWeather Air Pollution API';

      aqiRow.append(aqiLeft, aqiDetails);
      primary.appendChild(aqiRow);
    }

    primary.appendChild(updatedBar);

    const detailsGrid = document.createElement('div');
    detailsGrid.className = 'weather-details-grid';

    const windFormatted = formatWindSpeed(weather.windSpeedMs, unit);
    const windDir = formatWindDirection(weather.windDeg);

    const metrics = [
      {
        iconKey: 'feelsLike',
        label: 'Feels Like',
        value: formatTemperature(weather.feelsLikeC, unit),
        sub: `Actual: ${formatTemperature(weather.tempC, unit)}`,
      },
      {
        iconKey: 'minMax',
        label: 'Min / Max Temp',
        value: `${formatTemperature(weather.tempMinC, unit)} / ${formatTemperature(weather.tempMaxC, unit)}`,
        sub: 'Current range',
      },
      {
        iconKey: 'humidity',
        label: 'Humidity',
        value: `${weather.humidity}%`,
        sub: weather.humidity >= 75 ? 'High moisture' : weather.humidity <= 30 ? 'Dry air' : 'Comfortable',
      },
      {
        iconKey: 'wind',
        label: 'Wind Speed',
        value: windFormatted.primary,
        sub: windDir ? `${windFormatted.secondary} · ${windDir}` : windFormatted.secondary,
      },
      {
        iconKey: 'pressure',
        label: 'Pressure',
        value: `${weather.pressure} hPa`,
        sub: 'Atmospheric',
      },
      {
        iconKey: 'visibility',
        label: 'Visibility',
        value: formatVisibility(weather.visibilityMeters, unit),
        sub:
          typeof weather.visibilityMeters === 'number'
            ? weather.visibilityMeters >= 9000
              ? 'Clear view'
              : 'Reduced range'
            : 'Unavailable',
      },
      {
        iconKey: 'sunrise',
        label: 'Sunrise',
        value: formatCityTime(weather.sunrise, weather.timezoneOffset),
        sub: 'Local city time',
      },
      {
        iconKey: 'sunset',
        label: 'Sunset',
        value: formatCityTime(weather.sunset, weather.timezoneOffset),
        sub: 'Local city time',
      },
    ];

    for (const metric of metrics) {
      detailsGrid.appendChild(createMetricCard(metric));
    }

    card.append(primary, detailsGrid);
    elements.currentSection.appendChild(card);
    elements.currentSection.hidden = false;
  }

  function renderHourlyForecast({ forecast, unit }) {
    if (!elements.hourlySection) return;
    if (!forecast || !Array.isArray(forecast.hourly) || forecast.hourly.length === 0) {
      elements.hourlySection.hidden = true;
      return;
    }

    elements.hourlySection.replaceChildren();

    const header = document.createElement('div');
    header.className = 'section-header';

    const title = document.createElement('h2');
    title.className = 'section-title';
    title.textContent = 'Next 24 Hours';

    const subtitle = document.createElement('p');
    subtitle.className = 'section-subtitle';
    subtitle.textContent = '3-hour interval outlook in city local time';

    header.append(title, subtitle);

    const strip = document.createElement('div');
    strip.className = 'hourly-grid';

    for (const slot of forecast.hourly) {
      const card = document.createElement('article');
      card.className = 'hourly-card';

      const timeEl = document.createElement('div');
      timeEl.className = 'hourly-time';
      timeEl.textContent = slot.timeLabel;

      const dayEl = document.createElement('div');
      dayEl.className = 'hourly-day';
      dayEl.textContent = slot.dayLabel;

      const iconImg = createWeatherIconImg({
        src: slot.iconUrl,
        alt: `${slot.description} at ${slot.timeLabel}`,
        size: 46,
        lazy: true,
      });

      const tempEl = document.createElement('div');
      tempEl.className = 'hourly-temp';
      tempEl.textContent = formatTemperature(slot.tempC, unit);

      card.append(timeEl, dayEl, iconImg, tempEl);

      if (typeof slot.rainChancePct === 'number') {
        const popEl = document.createElement('span');
        popEl.className = 'precip-pill';
        popEl.textContent = `${slot.rainChancePct}% rain`;
        card.appendChild(popEl);
      }

      strip.appendChild(card);
    }

    elements.hourlySection.append(header, strip);
    elements.hourlySection.hidden = false;
  }

  function renderForecast({ forecast, unit }) {
    if (!forecast || !Array.isArray(forecast.days) || forecast.days.length === 0) {
      elements.forecastSection.hidden = true;
      return;
    }

    elements.forecastSection.replaceChildren();

    const header = document.createElement('div');
    header.className = 'section-header';

    const title = document.createElement('h2');
    title.className = 'section-title';
    title.textContent = '5-Day Weather Forecast';

    const subtitle = document.createElement('p');
    subtitle.className = 'section-subtitle';
    subtitle.textContent = 'Daily min, max, and average temperatures grouped from 3-hour forecasts';

    header.append(title, subtitle);

    const grid = document.createElement('div');
    grid.className = 'forecast-grid';

    for (const day of forecast.days) {
      const card = document.createElement('article');
      card.className = 'forecast-card';

      const dayBlock = document.createElement('div');
      dayBlock.className = 'forecast-day-block';

      const dayNameEl = document.createElement('div');
      dayNameEl.className = 'forecast-day';
      dayNameEl.textContent = day.dayName;

      const dateEl = document.createElement('div');
      dateEl.className = 'forecast-date';
      dateEl.textContent = day.formattedDate;

      dayBlock.append(dayNameEl, dateEl);

      const iconWrap = document.createElement('div');
      iconWrap.className = 'forecast-icon-wrap';
      const iconImg = createWeatherIconImg({
        src: day.iconUrl,
        alt: `${day.description} icon for ${day.dayName}`,
        size: 62,
        lazy: true,
      });
      iconWrap.appendChild(iconImg);

      const descEl = document.createElement('div');
      descEl.className = 'forecast-desc';
      descEl.textContent = day.description;

      const avgEl = document.createElement('div');
      avgEl.className = 'forecast-avg';
      const avgLabel = document.createElement('span');
      avgLabel.textContent = 'Avg';
      const avgVal = document.createElement('strong');
      avgVal.textContent = formatTemperature(day.avgTempC, unit);
      avgEl.append(avgLabel, avgVal);

      const minmax = document.createElement('div');
      minmax.className = 'forecast-minmax';

      const minItem = document.createElement('div');
      minItem.className = 'minmax-item';
      const minLabel = document.createElement('span');
      minLabel.className = 'minmax-label';
      minLabel.textContent = 'Min';
      const minVal = document.createElement('span');
      minVal.className = 'minmax-val is-min';
      minVal.textContent = formatTemperature(day.minTempC, unit);
      minItem.append(minLabel, minVal);

      const maxItem = document.createElement('div');
      maxItem.className = 'minmax-item';
      const maxLabel = document.createElement('span');
      maxLabel.className = 'minmax-label';
      maxLabel.textContent = 'Max';
      const maxVal = document.createElement('span');
      maxVal.className = 'minmax-val is-max';
      maxVal.textContent = formatTemperature(day.maxTempC, unit);
      maxItem.append(maxLabel, maxVal);

      minmax.append(minItem, maxItem);

      card.append(dayBlock, iconWrap, descEl, avgEl);

      if (typeof day.rainChancePct === 'number') {
        const popBadge = document.createElement('span');
        popBadge.className = 'precip-pill';
        popBadge.textContent = `Rain chance: ${day.rainChancePct}%`;
        card.appendChild(popBadge);
      }

      card.appendChild(minmax);
      grid.appendChild(card);
    }

    elements.forecastSection.append(header, grid);
    elements.forecastSection.hidden = false;
  }

  function applyDynamicTheme(weather) {
    const theme = resolveWeatherTheme(weather?.conditionMain, weather?.iconCode);
    elements.body.setAttribute('data-weather-theme', theme);
  }

  function syncUnitButtons(unit) {
    const isMetric = unit === 'metric';
    elements.unitCBtn.classList.toggle('is-active', isMetric);
    elements.unitCBtn.setAttribute('aria-pressed', String(isMetric));
    elements.unitFBtn.classList.toggle('is-active', !isMetric);
    elements.unitFBtn.setAttribute('aria-pressed', String(!isMetric));
  }

  function renderDashboard(state) {
    renderCurrentWeather({
      weather: state.currentWeather,
      airQuality: state.airQuality,
      unit: state.unit,
      lastQuery: state.lastQuery,
    });
    renderHourlyForecast({
      forecast: state.forecast,
      unit: state.unit,
    });
    renderForecast({
      forecast: state.forecast,
      unit: state.unit,
    });
    renderRecentSearches(state.recentSearches, state.currentWeather);
    if (state.currentWeather) {
      applyDynamicTheme(state.currentWeather);
      elements.welcomeState.hidden = true;
    }
  }

  return {
    clearWeatherDisplay,
    setLoadingState,
    hideStatusBanner,
    showStatusBanner,
    renderRecentSearches,
    renderCurrentWeather,
    renderHourlyForecast,
    renderForecast,
    applyDynamicTheme,
    syncUnitButtons,
    renderDashboard,
  };
}
