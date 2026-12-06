/**
 * SkyCast – Live Weather Dashboard Application Controller
 *
 * Orchestrates input validation, Fetch API calls (weather.js & forecast.js),
 * LocalStorage recent history, C/F unit state, geolocation, refresh,
 * navigation interactions, and delegates DOM rendering to ui.js.
 */

import {
  APP_CONFIG,
  STORAGE_KEYS,
  clearSavedApiKey,
  getApiKey,
  isBackendProxyAvailable,
  saveApiKey,
} from './config.js';
import {
  WeatherApiError,
  fetchAirQualityByCoords,
  fetchCurrentWeather,
  fetchCurrentWeatherByCoords,
} from './weather.js';
import {
  fetchFiveDayForecast,
  fetchFiveDayForecastByCoords,
} from './forecast.js';
import {
  celsiusToFahrenheit,
  convertTemperature,
  createSkyCastUI,
  fahrenheitToCelsius,
  formatCityDateTime,
  formatCityTime,
  formatTemperature,
  formatVisibility,
  formatWindDirection,
  formatWindSpeed,
  resolveWeatherTheme,
} from './ui.js';

export {
  celsiusToFahrenheit,
  convertTemperature,
  fahrenheitToCelsius,
  formatCityDateTime,
  formatCityTime,
  formatTemperature,
  formatVisibility,
  formatWindDirection,
  formatWindSpeed,
  resolveWeatherTheme,
};

// ============================================================================
// Pure Validation & History Helpers (Exported for Unit Testing)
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
 * Determine whether a city search matches the currently displayed city query
 * so unnecessary duplicate API calls are avoided (Refresh still forces re-fetch).
 * @param {object|null} lastQuery
 * @param {object|null} currentWeather
 * @param {string} nextCityQuery
 * @returns {boolean}
 */
export function isDuplicateCityQuery(lastQuery, currentWeather, nextCityQuery) {
  if (!currentWeather || !lastQuery || lastQuery.type !== 'city') {
    return false;
  }
  const normalizedNext = String(nextCityQuery || '').trim().toLowerCase();
  const normalizedLast = String(lastQuery.value || '').trim().toLowerCase();
  if (!normalizedNext) return false;

  if (normalizedNext === normalizedLast) {
    return true;
  }

  const cityCountry = currentWeather.country
    ? `${currentWeather.city}, ${currentWeather.country}`.toLowerCase()
    : currentWeather.city.toLowerCase();
  return normalizedNext === cityCountry;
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
    if (
      itemName === cleanName.toLowerCase() &&
      (!itemCountry || !cleanCountry || itemCountry === cleanCountry.toLowerCase())
    ) {
      return false;
    }
    return `${itemName}|${itemCountry}` !== entryKey;
  });

  return [{ name: cleanName, country: cleanCountry }, ...filtered].slice(0, maxItems);
}

// ============================================================================
// Application State & DOM Controller
// ============================================================================

export function createSkyCastApp() {
  const elements = {
    body: document.body,
    main: document.getElementById('main-content'),
    srAnnouncer: document.getElementById('sr-announcer'),
    navToggleBtn: document.getElementById('nav-toggle-btn'),
    navbarControls: document.getElementById('navbar-controls'),
    navLinks: document.querySelectorAll('.nav-link'),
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
    loadingMessage: document.getElementById('loading-message'),
    welcomeState: document.getElementById('welcome-state'),
    currentSection: document.getElementById('current-weather-section'),
    hourlySection: document.getElementById('hourly-forecast-section'),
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
    airQuality: null,
    lastQuery: null,
    isLoading: false,
    activeRequestId: 0,
    proxyAvailable: false,
  };

  const ui = createSkyCastUI(elements, {
    onOpenApiModal: openApiModal,
    onSelectRecentCity: (queryText) => {
      elements.searchInput.value = queryText;
      updateClearInputBtn();
      performCitySearch(queryText);
    },
    onClearRecentSearches: () => {
      state.recentSearches = [];
      saveRecentSearches([]);
      ui.renderRecentSearches(state.recentSearches, state.currentWeather);
    },
  });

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

  async function updateApiSetupCallout() {
    state.proxyAvailable = await isBackendProxyAvailable();
    const hasAccess = state.proxyAvailable || Boolean(getApiKey());
    if (elements.apiSetupCallout) {
      elements.apiSetupCallout.hidden = hasAccess;
    }
  }

  function clearWeatherState() {
    state.currentWeather = null;
    state.forecast = null;
    state.airQuality = null;
    ui.clearWeatherDisplay();
  }

  function handleWeatherFetchError(error) {
    clearWeatherState();

    if (error instanceof WeatherApiError) {
      const showKeyBtn =
        !state.proxyAvailable &&
        (error.code === 'MISSING_API_KEY' || error.code === 'INVALID_API_KEY');
      ui.showStatusBanner({
        title: error.title,
        message: error.userMessage,
        tone: error.code === 'RATE_LIMIT' ? 'warning' : 'error',
        showApiKeyAction: showKeyBtn,
      });
      return;
    }

    ui.showStatusBanner({
      title: 'Unexpected Error',
      message: error?.message || 'Unable to load weather information right now. Please try again.',
      tone: 'error',
    });
  }

  async function executeWeatherQuery(querySpec, { recordHistory = true } = {}) {
    const requestId = ++state.activeRequestId;
    state.lastQuery = querySpec;

    ui.hideStatusBanner();
    clearWeatherState();
    const loadingLabel =
      querySpec.type === 'coords'
        ? 'Fetching live weather for your coordinates...'
        : `Fetching live weather for ${querySpec.value}...`;
    ui.setLoadingState(true, Boolean(state.lastQuery), loadingLabel);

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

      if (requestId !== state.activeRequestId) {
        return;
      }

      let airQuality = null;
      if (
        typeof currentWeather.coord?.lat === 'number' &&
        typeof currentWeather.coord?.lon === 'number'
      ) {
        try {
          airQuality = await fetchAirQualityByCoords(
            currentWeather.coord.lat,
            currentWeather.coord.lon
          );
        } catch {
          airQuality = null;
        }
      }

      if (requestId !== state.activeRequestId) {
        return;
      }

      state.currentWeather = currentWeather;
      state.forecast = forecast;
      state.airQuality = airQuality;

      if (recordHistory) {
        state.recentSearches = addRecentSearchEntry(state.recentSearches, {
          name: currentWeather.city,
          country: currentWeather.country,
        });
        saveRecentSearches(state.recentSearches);
      }

      ui.setLoadingState(false, Boolean(state.lastQuery));
      state.isLoading = false;
      ui.renderDashboard(state);
      announceStatus(
        `Loaded live weather for ${currentWeather.city}${currentWeather.country ? `, ${currentWeather.country}` : ''}: ${formatTemperature(currentWeather.tempC, state.unit)}, ${currentWeather.conditionDescription}.`
      );
    } catch (error) {
      if (requestId !== state.activeRequestId) {
        return;
      }
      state.isLoading = false;
      ui.setLoadingState(false, Boolean(state.lastQuery));
      handleWeatherFetchError(error);
    }
  }

  async function performCitySearch(rawInput) {
    if (state.isLoading) return;

    const validation = validateCityInput(rawInput);
    if (!validation.valid) {
      clearWeatherState();
      ui.showStatusBanner({
        title: 'Invalid Search Input',
        message: validation.error,
        tone: 'warning',
      });
      elements.searchInput.focus();
      return;
    }

    if (isDuplicateCityQuery(state.lastQuery, state.currentWeather, validation.query)) {
      ui.hideStatusBanner();
      elements.currentSection?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      return;
    }

    state.isLoading = true;
    await executeWeatherQuery({ type: 'city', value: validation.query }, { recordHistory: true });
  }

  function handleGeolocationSearch() {
    if (state.isLoading) return;

    if (!('geolocation' in navigator)) {
      clearWeatherState();
      ui.showStatusBanner({
        title: 'Geolocation Unsupported',
        message: 'Your browser does not support location detection. Please search by city name instead.',
        tone: 'warning',
      });
      return;
    }

    state.isLoading = true;
    ui.hideStatusBanner();
    clearWeatherState();
    ui.setLoadingState(true, Boolean(state.lastQuery), 'Detecting your current location...');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        executeWeatherQuery(
          { type: 'coords', lat: latitude, lon: longitude },
          { recordHistory: true }
        );
      },
      (geoError) => {
        state.isLoading = false;
        ui.setLoadingState(false, Boolean(state.lastQuery));
        clearWeatherState();

        let title = 'Location Unavailable';
        let message = 'Unable to determine your current location.';
        const deniedCode = geoError.PERMISSION_DENIED ?? 1;
        const unavailableCode = geoError.POSITION_UNAVAILABLE ?? 2;
        const timeoutCode = geoError.TIMEOUT ?? 3;

        if (geoError.code === deniedCode) {
          title = 'Location Permission Denied';
          message =
            'Location access was denied. Enable browser location permissions or search for a city manually.';
        } else if (geoError.code === unavailableCode) {
          title = 'Location Unavailable';
          message = 'Your device could not determine a GPS or network location right now.';
        } else if (geoError.code === timeoutCode) {
          title = 'Location Request Timed Out';
          message = 'Detecting your location took too long. Please try again or search by city name.';
        }

        ui.showStatusBanner({ title, message, tone: 'warning' });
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
    ui.syncUnitButtons(unit);

    // Re-render strictly from cached Celsius state without issuing new API calls
    if (state.currentWeather || state.forecast) {
      ui.renderDashboard(state);
      announceStatus(
        `Switched temperature display to ${unit === 'imperial' ? 'Fahrenheit' : 'Celsius'}.`
      );
    }
  }

  function announceStatus(message) {
    if (!elements.srAnnouncer) return;
    elements.srAnnouncer.textContent = '';
    globalThis.requestAnimationFrame?.(() => {
      elements.srAnnouncer.textContent = message;
    });
  }

  function updateClearInputBtn() {
    elements.clearSearchBtn.hidden = elements.searchInput.value.length === 0;
  }

  function openApiModal() {
    elements.apiKeyFeedback.textContent = '';
    elements.apiKeyFeedback.classList.remove('is-error');
    const localConfigKey = globalThis.__SKYCAST_LOCAL_CONFIG__?.OPENWEATHER_API_KEY || '';
    let storedKey = '';
    try {
      storedKey = globalThis.localStorage?.getItem(STORAGE_KEYS.API_KEY) || '';
    } catch {
      storedKey = '';
    }
    elements.apiKeyInput.value = storedKey;

    if (state.proxyAvailable) {
      elements.apiKeyFeedback.textContent =
        'Express backend proxy is active with a server-side API key.';
    } else if (localConfigKey.trim()) {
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

    elements.navLinks?.forEach((link) => {
      link.addEventListener('click', (event) => {
        elements.navLinks.forEach((item) => item.classList.remove('is-active'));
        link.classList.add('is-active');

        if (elements.navbarControls?.classList.contains('is-open')) {
          elements.navbarControls.classList.remove('is-open');
          elements.navToggleBtn?.setAttribute('aria-expanded', 'false');
        }

        const targetId = link.getAttribute('href')?.replace('#', '');
        if (targetId === 'forecast-section' && elements.forecastSection.hidden) {
          event.preventDefault();
          elements.searchInput.focus();
          ui.showStatusBanner({
            title: 'Search a City for Forecast',
            message: 'Enter a city name or click My Location to view the 5-day weather forecast.',
            tone: 'info',
          });
        }
      });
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
      state.isLoading = true;
      executeWeatherQuery(state.lastQuery, { recordHistory: false });
    });

    document.querySelectorAll('.quick-city-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const city = btn.getAttribute('data-city') || '';
        elements.searchInput.value = city;
        updateClearInputBtn();
        performCitySearch(city);
      });
    });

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
      if (elements.apiSetupCallout) {
        elements.apiSetupCallout.hidden = true;
      }
      updateApiSetupCallout();
      closeApiModal();
      ui.showStatusBanner({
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

    elements.apiModal.addEventListener('click', (event) => {
      if (event.target === elements.apiModal) {
        closeApiModal();
      }
    });

    // Global keyboard shortcuts: Escape closes mobile controls; '/' focuses city search
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && elements.navbarControls?.classList.contains('is-open')) {
        elements.navbarControls.classList.remove('is-open');
        elements.navToggleBtn?.setAttribute('aria-expanded', 'false');
        elements.navToggleBtn?.focus();
      }

      if (
        event.key === '/' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        !elements.apiModal?.hasAttribute('open')
      ) {
        event.preventDefault();
        elements.searchInput.focus();
      }
    });
  }

  function init() {
    ui.syncUnitButtons(state.unit);
    updateClearInputBtn();
    updateApiSetupCallout();
    ui.renderRecentSearches(state.recentSearches, state.currentWeather);
    bindEvents();
  }

  return {
    init,
    performCitySearch,
    setTemperatureUnit,
    handleGeolocationSearch,
  };
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    const app = createSkyCastApp();
    app.init();
  });
}
