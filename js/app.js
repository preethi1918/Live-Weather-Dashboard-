/**
 * SkyCast – Live Weather Dashboard Application Controller
 *
 * Handles input validation, Fetch API orchestration via weather.js & forecast.js,
 * dynamic DOM rendering, recent search history in LocalStorage, C/F conversion,
 * geolocation, dynamic weather backgrounds, loading skeletons, and error states.
 */

import {
  APP_CONFIG,
  STORAGE_KEYS,
  clearSavedApiKey,
  getApiKey,
  saveApiKey,
} from './config.js';
import {
  WeatherApiError,
  fetchCurrentWeather,
  fetchCurrentWeatherByCoords,
} from './weather.js';
import {
  fetchFiveDayForecast,
  fetchFiveDayForecastByCoords,
} from './forecast.js';

// ============================================================================
// Pure Utility & Validation Helpers (Exported for Unit Testing)
// ============================================================================

/**
 * Validate and normalize a city search query.
 * Allows Unicode letters, spaces, hyphens, apostrophes, periods, and an optional
 * comma for country/state codes (e.g. "London, GB", "São Paulo").
 *
 * @param {string} rawInput
 * @returns {{ valid: boolean, query: string, error: string }}
 */
export function validateCityInput(rawInput) {
  const normalized = String(rawInput ?? '')
    .trim()
    .replace(/\s+/g, ' ');

  if (!normalized) {
    return {
      valid: false,
      query: '',
      error: 'Please enter a city name before searching.',
    };
  }

  if (normalized.length < 2) {
    return {
      valid: false,
      query: '',
      error: 'City name must be at least 2 characters long.',
    };
  }

  if (normalized.length > 85) {
    return {
      valid: false,
      query: '',
      error: 'City name is too long. Please enter a shorter location name.',
    };
  }

  // Must contain at least two letters and only valid place-name punctuation
  const validPattern = /^[\p{L}][\p{L}\s.'’-]{0,60}(?:,\s*[\p{L}]{2,}(?:[\p{L}\s.'’-]*))?$/u;
  if (!validPattern.test(normalized)) {
    return {
      valid: false,
      query: '',
      error:
        'Please enter a valid city name using letters only (for example, "Chennai" or "London, GB").',
    };
  }

  return {
    valid: true,
    query: normalized,
    error: '',
  };
}

/**
 * Convert Celsius to Fahrenheit.
 * @param {number} celsius
 * @returns {number}
 */
export function celsiusToFahrenheit(celsius) {
  return (Number(celsius) * 9) / 5 + 32;
}

/**
 * Format a Celsius temperature into the active display unit.
 * @param {number} tempC
 * @param {'metric'|'imperial'} unit
 * @returns {string}
 */
export function formatTemperature(tempC, unit = 'metric') {
  if (!Number.isFinite(Number(tempC))) return '--';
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
  const index = Math.round(((deg % 360) / 22.5)) % 16;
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
  return 'default';
}

/**
 * Add a searched city to a deduplicated recent-search list capped at maxItems.
 * @param {Array<{name: string, country?: string}>} existing
 * @param {{name: string, country?: string}} entry
 * @param {number} [maxItems=APP_CONFIG.MAX_RECENT_SEARCHES]
 * @returns {Array<{name: string, country: string}>}
 */
export function addRecentSearchEntry(existing, entry, maxItems = APP_CONFIG.MAX_RECENT_SEARCHES) {
  const list = Array.isArray(existing) ? existing : [];
  const cleanName = String(entry?.name || '').trim();
  const cleanCountry = String(entry?.country || '').trim();

  if (!cleanName) return list.slice(0, maxItems);

  const entryKey = `${cleanName.toLowerCase()}|${cleanCountry.toLowerCase()}`;
  const filtered = list.filter((item) => {
    const itemName = String(item?.name || '').trim().toLowerCase();
    const itemCountry = String(item?.country || '').trim().toLowerCase();
    // Deduplicate same city+country, or same city name when one lacks country
    if (itemName === cleanName.toLowerCase() && (!itemCountry || !cleanCountry || itemCountry === cleanCountry.toLowerCase())) {
      return false;
    }
    return `${itemName}|${itemCountry}` !== entryKey;
  });

  return [{ name: cleanName, country: cleanCountry }, ...filtered].slice(0, maxItems);
}

// ============================================================================
// Inline SVG Icon Helpers for UI & Metric Cards
// ============================================================================

function createSvgIcon(pathsMarkup) {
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

// ============================================================================
// Application State & DOM Controller
// ============================================================================

export function createSkyCastApp() {
  const elements = {
    body: document.body,
    main: document.getElementById('main-content'),
    navToggleBtn: document.getElementById('nav-toggle-btn'),
    navbarControls: document.getElementById('navbar-controls'),
    searchForm: document.getElementById('search-form'),
    searchInput: document.getElementById('city-search-input'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    searchSubmitBtn: document.getElementById('search-submit-btn'),
    unitCBtn: document.getElementById('unit-c-btn'),
    unitFBtn: document.getElementById('unit-f-btn'),
    geolocateBtn: document.getElementById('geolocate-btn'),
    refreshBtn: document.getElementById('refresh-btn'),
    apiSettingsBtn: document.getElementById('api-settings-btn'),
    welcomeApiKeyBtn: document.getElementById('welcome-api-key-btn'),
    apiSetupCallout: document.getElementById('api-setup-callout'),
    recentSection: document.getElementById('recent-searches-section'),
    statusBanner: document.getElementById('status-banner'),
    loadingSkeleton: document.getElementById('loading-skeleton'),
    welcomeState: document.getElementById('welcome-state'),
    currentSection: document.getElementById('current-weather-section'),
    forecastSection: document.getElementById('forecast-section'),
    apiModal: document.getElementById('api-key-modal'),
    apiKeyForm: document.getElementById('api-key-form'),
    apiKeyInput: document.getElementById('api-key-input'),
    apiKeyFeedback: document.getElementById('api-key-feedback'),
    closeApiModalBtn: document.getElementById('close-api-modal-btn'),
    cancelApiModalBtn: document.getElementById('cancel-api-modal-btn'),
    clearApiKeyBtn: document.getElementById('clear-api-key-btn'),
  };

  const state = {
    unit: loadStoredUnit(),
    recentSearches: loadRecentSearches(),
    currentWeather: null,
    forecast: null,
    lastQuery: null, // { type: 'city', value: string } | { type: 'coords', lat: number, lon: number }
    isLoading: false,
    activeRequestId: 0,
  };

  function loadStoredUnit() {
    try {
      const saved = globalThis.localStorage?.getItem(STORAGE_KEYS.TEMPERATURE_UNIT);
      return saved === 'imperial' ? 'imperial' : APP_CONFIG.DEFAULT_UNIT;
    } catch {
      return APP_CONFIG.DEFAULT_UNIT;
    }
  }

  function saveStoredUnit(unit) {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEYS.TEMPERATURE_UNIT, unit);
    } catch {
      // Ignore storage errors
    }
  }

  function loadRecentSearches() {
    try {
      const raw = globalThis.localStorage?.getItem(STORAGE_KEYS.RECENT_SEARCHES);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, APP_CONFIG.MAX_RECENT_SEARCHES) : [];
    } catch {
      return [];
    }
  }

  function saveRecentSearches(items) {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEYS.RECENT_SEARCHES, JSON.stringify(items));
    } catch {
      // Ignore storage errors
    }
  }

  function updateApiSetupCallout() {
    const hasKey = Boolean(getApiKey());
    if (elements.apiSetupCallout) {
      elements.apiSetupCallout.hidden = hasKey;
    }
  }

  function clearWeatherDisplay() {
    state.currentWeather = null;
    state.forecast = null;
    elements.currentSection.replaceChildren();
    elements.forecastSection.replaceChildren();
    elements.currentSection.hidden = true;
    elements.forecastSection.hidden = true;
    elements.refreshBtn.disabled = true;
    elements.body.setAttribute('data-weather-theme', 'default');
  }

  function setLoadingState(loading) {
    state.isLoading = loading;
    elements.main.setAttribute('aria-busy', String(loading));
    elements.loadingSkeleton.hidden = !loading;
    elements.searchSubmitBtn.disabled = loading;
    elements.geolocateBtn.disabled = loading;
    elements.refreshBtn.disabled = loading || !state.lastQuery;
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

    if (showApiKeyAction) {
      const configBtn = document.createElement('button');
      configBtn.type = 'button';
      configBtn.className = 'btn btn-outline';
      configBtn.textContent = 'Configure API Key';
      configBtn.addEventListener('click', openApiModal);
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

  function renderRecentSearches() {
    elements.recentSection.replaceChildren();

    if (state.recentSearches.length === 0) {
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

    const activeCityName = state.currentWeather?.city?.toLowerCase() || '';

    for (const item of state.recentSearches) {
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

      chip.addEventListener('click', () => {
        elements.searchInput.value = queryText;
        updateClearInputBtn();
        performCitySearch(queryText);
      });

      list.appendChild(chip);
    }

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'clear-history-btn';
    clearBtn.textContent = 'Clear';
    clearBtn.setAttribute('aria-label', 'Clear recent search history');
    clearBtn.addEventListener('click', () => {
      state.recentSearches = [];
      saveRecentSearches([]);
      renderRecentSearches();
    });

    elements.recentSection.append(header, list, clearBtn);
    elements.recentSection.hidden = false;
  }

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

  function renderCurrentWeather() {
    const weather = state.currentWeather;
    if (!weather) {
      elements.currentSection.hidden = true;
      return;
    }

    elements.currentSection.replaceChildren();

    const card = document.createElement('article');
    card.className = 'current-weather-card card-surface';

    // Left Column: Primary Weather Summary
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
    badgeText.textContent = state.lastQuery?.type === 'coords' ? 'Current Location' : 'Live Weather';
    badge.appendChild(badgeText);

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

    titleGroup.append(badge, heading, meta);
    locationRow.appendChild(titleGroup);

    // Temperature + Condition + Icon Stage
    const tempRow = document.createElement('div');
    tempRow.className = 'temp-display-row';

    const tempBlock = document.createElement('div');
    tempBlock.className = 'temp-figure-block';

    const tempValue = document.createElement('div');
    tempValue.className = 'current-temp';
    tempValue.textContent = formatTemperature(weather.tempC, state.unit);

    const condLabel = document.createElement('div');
    condLabel.className = 'condition-label';
    condLabel.textContent = `${weather.conditionMain} · ${weather.conditionDescription}`;

    const rangeSummary = document.createElement('div');
    rangeSummary.className = 'temp-range-summary';
    const feelsSpan = document.createElement('span');
    feelsSpan.textContent = `Feels like ${formatTemperature(weather.feelsLikeC, state.unit)}`;
    const minMaxSpan = document.createElement('span');
    minMaxSpan.textContent = `Low ${formatTemperature(weather.tempMinC, state.unit)} / High ${formatTemperature(weather.tempMaxC, state.unit)}`;
    rangeSummary.append(feelsSpan, minMaxSpan);

    tempBlock.append(tempValue, condLabel, rangeSummary);

    const iconStage = document.createElement('div');
    iconStage.className = 'weather-icon-stage';
    const iconImg = document.createElement('img');
    iconImg.src = weather.iconUrl;
    iconImg.alt = `${weather.conditionDescription} weather icon`;
    iconImg.width = 88;
    iconImg.height = 88;
    iconStage.appendChild(iconImg);

    tempRow.append(tempBlock, iconStage);

    // Last Updated Footer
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

    primary.append(locationRow, tempRow, updatedBar);

    // Right Column: 8 Detailed Metric Cards
    const detailsGrid = document.createElement('div');
    detailsGrid.className = 'weather-details-grid';

    const windFormatted = formatWindSpeed(weather.windSpeedMs, state.unit);
    const windDir = formatWindDirection(weather.windDeg);

    const metrics = [
      {
        iconKey: 'feelsLike',
        label: 'Feels Like',
        value: formatTemperature(weather.feelsLikeC, state.unit),
        sub: `Actual: ${formatTemperature(weather.tempC, state.unit)}`,
      },
      {
        iconKey: 'minMax',
        label: 'Min / Max Temp',
        value: `${formatTemperature(weather.tempMinC, state.unit)} / ${formatTemperature(weather.tempMaxC, state.unit)}`,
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
        value: formatVisibility(weather.visibilityMeters, state.unit),
        sub: weather.visibilityMeters >= 9000 ? 'Clear view' : 'Reduced range',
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

  function renderForecast() {
    const forecast = state.forecast;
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
      const iconImg = document.createElement('img');
      iconImg.src = day.iconUrl;
      iconImg.alt = `${day.description} icon for ${day.dayName}`;
      iconImg.width = 62;
      iconImg.height = 62;
      iconWrap.appendChild(iconImg);

      const descEl = document.createElement('div');
      descEl.className = 'forecast-desc';
      descEl.textContent = day.description;

      const avgEl = document.createElement('div');
      avgEl.className = 'forecast-avg';
      const avgLabel = document.createElement('span');
      avgLabel.textContent = 'Avg';
      const avgVal = document.createElement('strong');
      avgVal.textContent = formatTemperature(day.avgTempC, state.unit);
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
      minVal.textContent = formatTemperature(day.minTempC, state.unit);
      minItem.append(minLabel, minVal);

      const maxItem = document.createElement('div');
      maxItem.className = 'minmax-item';
      const maxLabel = document.createElement('span');
      maxLabel.className = 'minmax-label';
      maxLabel.textContent = 'Max';
      const maxVal = document.createElement('span');
      maxVal.className = 'minmax-val is-max';
      maxVal.textContent = formatTemperature(day.maxTempC, state.unit);
      maxItem.append(maxLabel, maxVal);

      minmax.append(minItem, maxItem);

      card.append(dayBlock, iconWrap, descEl, avgEl, minmax);
      grid.appendChild(card);
    }

    elements.forecastSection.append(header, grid);
    elements.forecastSection.hidden = false;
  }

  function applyDynamicTheme(weather) {
    const theme = resolveWeatherTheme(weather?.conditionMain, weather?.iconCode);
    elements.body.setAttribute('data-weather-theme', theme);
  }

  function renderDashboard() {
    renderCurrentWeather();
    renderForecast();
    renderRecentSearches();
    if (state.currentWeather) {
      applyDynamicTheme(state.currentWeather);
      elements.welcomeState.hidden = true;
    }
  }

  function handleWeatherFetchError(error) {
    // Ensure stale weather from any previous city is never shown after a failed search
    clearWeatherDisplay();

    if (error instanceof WeatherApiError) {
      const showKeyBtn =
        error.code === 'MISSING_API_KEY' || error.code === 'INVALID_API_KEY';
      showStatusBanner({
        title: error.title,
        message: error.userMessage,
        tone: error.code === 'RATE_LIMIT' ? 'warning' : 'error',
        showApiKeyAction: showKeyBtn,
      });
      return;
    }

    showStatusBanner({
      title: 'Unexpected Error',
      message: error?.message || 'Unable to load weather information right now. Please try again.',
      tone: 'error',
    });
  }

  async function executeWeatherQuery(querySpec, { recordHistory = true } = {}) {
    const requestId = ++state.activeRequestId;
    state.lastQuery = querySpec;

    hideStatusBanner();
    clearWeatherDisplay();
    setLoadingState(true);

    try {
      const [currentWeather, forecast] =
        querySpec.type === 'coords'
          ? await Promise.all([
              fetchCurrentWeatherByCoords(querySpec.lat, querySpec.lon),
              fetchFiveDayForecastByCoords(querySpec.lat, querySpec.lon),
            ])
          : await Promise.all([
              fetchCurrentWeather(querySpec.value),
              fetchFiveDayForecast(querySpec.value),
            ]);

      // Ignore out-of-order stale responses if user triggered another search
      if (requestId !== state.activeRequestId) {
        return;
      }

      state.currentWeather = currentWeather;
      state.forecast = forecast;

      if (recordHistory) {
        state.recentSearches = addRecentSearchEntry(state.recentSearches, {
          name: currentWeather.city,
          country: currentWeather.country,
        });
        saveRecentSearches(state.recentSearches);
      }

      setLoadingState(false);
      renderDashboard();
    } catch (error) {
      if (requestId !== state.activeRequestId) {
        return;
      }
      setLoadingState(false);
      handleWeatherFetchError(error);
    }
  }

  async function performCitySearch(rawInput) {
    const validation = validateCityInput(rawInput);
    if (!validation.valid) {
      clearWeatherDisplay();
      showStatusBanner({
        title: 'Invalid Search Input',
        message: validation.error,
        tone: 'warning',
      });
      elements.searchInput.focus();
      return;
    }

    await executeWeatherQuery({ type: 'city', value: validation.query }, { recordHistory: true });
  }

  function handleGeolocationSearch() {
    if (!('geolocation' in navigator)) {
      clearWeatherDisplay();
      showStatusBanner({
        title: 'Geolocation Unsupported',
        message: 'Your browser does not support location detection. Please search by city name instead.',
        tone: 'warning',
      });
      return;
    }

    hideStatusBanner();
    clearWeatherDisplay();
    setLoadingState(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        executeWeatherQuery(
          { type: 'coords', lat: latitude, lon: longitude },
          { recordHistory: true }
        );
      },
      (geoError) => {
        setLoadingState(false);
        clearWeatherDisplay();

        let title = 'Location Unavailable';
        let message = 'Unable to determine your current location.';

        if (geoError.code === geoError.PERMISSION_DENIED) {
          title = 'Location Permission Denied';
          message =
            'Location access was denied. Enable browser location permissions or search for a city manually.';
        } else if (geoError.code === geoError.POSITION_UNAVAILABLE) {
          title = 'Location Unavailable';
          message = 'Your device could not determine a GPS or network location right now.';
        } else if (geoError.code === geoError.TIMEOUT) {
          title = 'Location Request Timed Out';
          message = 'Detecting your location took too long. Please try again or search by city name.';
        }

        showStatusBanner({ title, message, tone: 'warning' });
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 300000,
      }
    );
  }

  function setTemperatureUnit(unit) {
    if (unit !== 'metric' && unit !== 'imperial') return;
    if (state.unit === unit) return;

    state.unit = unit;
    saveStoredUnit(unit);
    syncUnitButtons();

    if (state.currentWeather) {
      renderCurrentWeather();
      renderForecast();
    }
  }

  function syncUnitButtons() {
    const isMetric = state.unit === 'metric';
    elements.unitCBtn.classList.toggle('is-active', isMetric);
    elements.unitCBtn.setAttribute('aria-pressed', String(isMetric));
    elements.unitFBtn.classList.toggle('is-active', !isMetric);
    elements.unitFBtn.setAttribute('aria-pressed', String(!isMetric));
  }

  function updateClearInputBtn() {
    elements.clearSearchBtn.hidden = elements.searchInput.value.length === 0;
  }

  function openApiModal() {
    elements.apiKeyFeedback.textContent = '';
    elements.apiKeyFeedback.classList.remove('is-error');
    const localConfigKey = globalThis.__SKYCAST_LOCAL_CONFIG__?.OPENWEATHER_API_KEY || '';
    const storedKey = globalThis.localStorage?.getItem(STORAGE_KEYS.API_KEY) || '';
    elements.apiKeyInput.value = storedKey;

    if (localConfigKey.trim()) {
      elements.apiKeyFeedback.textContent =
        'A local key is currently loaded from js/config.local.js (saving here overrides nothing unless local config is empty).';
    }

    if (typeof elements.apiModal.showModal === 'function') {
      elements.apiModal.showModal();
    } else {
      elements.apiModal.setAttribute('open', '');
    }
    elements.apiKeyInput.focus();
  }

  function closeApiModal() {
    if (typeof elements.apiModal.close === 'function') {
      elements.apiModal.close();
    } else {
      elements.apiModal.removeAttribute('open');
    }
  }

  function bindEvents() {
    elements.navToggleBtn?.addEventListener('click', () => {
      const isOpen = elements.navbarControls.classList.toggle('is-open');
      elements.navToggleBtn.setAttribute('aria-expanded', String(isOpen));
    });

    elements.searchForm.addEventListener('submit', (event) => {
      event.preventDefault();
      performCitySearch(elements.searchInput.value);
    });

    elements.searchInput.addEventListener('input', updateClearInputBtn);

    elements.clearSearchBtn.addEventListener('click', () => {
      elements.searchInput.value = '';
      updateClearInputBtn();
      elements.searchInput.focus();
    });

    elements.unitCBtn.addEventListener('click', () => setTemperatureUnit('metric'));
    elements.unitFBtn.addEventListener('click', () => setTemperatureUnit('imperial'));

    elements.geolocateBtn.addEventListener('click', handleGeolocationSearch);

    elements.refreshBtn.addEventListener('click', () => {
      if (!state.lastQuery || state.isLoading) return;
      executeWeatherQuery(state.lastQuery, { recordHistory: false });
    });

    // Suggested quick cities in welcome view
    document.querySelectorAll('.quick-city-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const city = btn.getAttribute('data-city') || '';
        elements.searchInput.value = city;
        updateClearInputBtn();
        performCitySearch(city);
      });
    });

    // API Key Modal events
    elements.apiSettingsBtn.addEventListener('click', openApiModal);
    elements.welcomeApiKeyBtn?.addEventListener('click', openApiModal);
    elements.closeApiModalBtn.addEventListener('click', closeApiModal);
    elements.cancelApiModalBtn.addEventListener('click', closeApiModal);

    elements.apiKeyForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const key = elements.apiKeyInput.value.trim();
      if (!key) {
        elements.apiKeyFeedback.textContent = 'Please enter a valid OpenWeather API key.';
        elements.apiKeyFeedback.classList.add('is-error');
        return;
      }

      saveApiKey(key);
      updateApiSetupCallout();
      closeApiModal();
      showStatusBanner({
        title: 'API Key Saved',
        message: 'Your OpenWeather API key has been saved locally. Search for any city to view live weather.',
        tone: 'info',
      });
    });

    elements.clearApiKeyBtn.addEventListener('click', () => {
      clearSavedApiKey();
      elements.apiKeyInput.value = '';
      elements.apiKeyFeedback.classList.remove('is-error');
      elements.apiKeyFeedback.textContent = 'Saved browser API key cleared.';
      updateApiSetupCallout();
    });

    // Close modal on backdrop click
    elements.apiModal.addEventListener('click', (event) => {
      if (event.target === elements.apiModal) {
        closeApiModal();
      }
    });
  }

  function init() {
    syncUnitButtons();
    updateClearInputBtn();
    updateApiSetupCallout();
    renderRecentSearches();
    bindEvents();
  }

  return {
    init,
    performCitySearch,
    setTemperatureUnit,
    handleGeolocationSearch,
  };
}

// Auto-initialize in browser DOM context
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    const app = createSkyCastApp();
    app.init();
  });
}
