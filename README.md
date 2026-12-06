# 🌤️ SkyCast – Live Weather Dashboard

A modern, responsive weather forecasting web application that provides real-time global weather conditions, an upcoming 24-hour outlook, live Air Quality Index (AQI), and an aggregated 5-day weather forecast powered by the **OpenWeather API** and a secure **Express.js** backend proxy.

---

## 📌 Project Overview

**SkyCast** is built with **HTML5**, **CSS3**, **Vanilla JavaScript (ES6+)**, and **Node.js / Express.js**. Users can search any city worldwide or use browser geolocation to inspect current weather telemetry, atmospheric metrics, sunrise/sunset times in the city's local timezone, 3-hour interval hourly forecasts, and daily 5-day temperature summaries.

The frontend uses the native **Fetch API** with **Async/Await**, automatically routing requests through the Express backend proxy (`/api/*`) when `OPENWEATHER_API_KEY` is configured on the server, while supporting an optional client-side development mode (`js/config.local.js` or browser `localStorage`) for static local testing.

---

## 🎯 Project Objectives

- Master asynchronous JavaScript programming using **Fetch API**, **Promises**, and **Async/Await**.
- Integrate multiple real-time **OpenWeather API** endpoints (Current Weather, 5-Day / 3-Hour Forecast, and Air Pollution).
- Aggregate 3-hour forecast intervals accurately by the destination city's local calendar date and timezone offset.
- Perform clean, modular **DOM manipulation** without frontend frameworks.
- Implement strict input validation, HTTP status error handling (`401`, `404`, `429`, `5xx`), timeouts, and offline detection.
- Protect API credentials in production via an **Express.js REST API proxy** and environment variables.
- Deliver a responsive, accessible, light-themed UI with weather-adaptive sky gradients.

---

## ✨ Features

### 1. Live Current Weather & Details Grid
- City name, country badge, coordinates, daytime/nighttime indicator, and city-local date/time.
- Current temperature, weather condition, description, official OpenWeather icon (`@2x.png`) with SVG fallback, feels-like temperature, and min/max range.
- 8-card atmospheric details grid: **Feels Like**, **Min / Max Temp**, **Humidity**, **Wind Speed & 16-point Compass Direction**, **Atmospheric Pressure**, **Visibility**, **Sunrise**, and **Sunset**.
- Live **Air Quality Index (AQI 1–5)** with `PM2.5`, `PM10`, and `O₃` readings when returned by the OpenWeather Air Pollution API.

### 2. Upcoming 24-Hour & 5-Day Forecast
- **Next 24 Hours strip**: Upcoming eight 3-hour forecast intervals in city-local time with precipitation probability (`pop` %).
- **5-Day Weather Forecast**: Groups the 40 three-hour intervals by local calendar date, calculating daily **minimum**, **maximum**, **average** temperature, peak **rain chance**, and midday-representative icon/condition.

### 3. Global City Search, History & Geolocation
- Search via button click or `Enter` key, with clear (`×`) button, `/` keyboard focus shortcut, and duplicate-query prevention.
- Empty and invalid input validation with accessible alert banners.
- **Recent Search History**: Persists the latest 5 unique cities in browser `localStorage` with one-click reload and clear history support.
- **Current Location Weather**: On-demand browser Geolocation API support with permission-denied, unavailable, and timeout error handling.

### 4. Unit Conversion, Loading States & Dynamic Themes
- Instant **Celsius (`°C`) ↔ Fahrenheit (`°F`)** toggle (`F = (C × 9/5) + 32`, `C = (F - 32) × 5/9`) using cached Celsius data with zero extra API calls.
- Animated loading spinner, status message, and shimmer skeleton cards while locking repeated submissions.
- **Dynamic Weather Backgrounds**: Adaptive sky gradients for sunny, cloudy, rainy, stormy, snowy, misty, and night conditions.
- One-click **Refresh** button to re-fetch live weather and forecast data.

---

## 🛠️ Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend Structure | HTML5 | Semantic layout, accessible landmarks, dialog modal |
| Frontend Styling | CSS3 (`styles.css`, `responsive.css`) | Light glassmorphism UI, weather themes, responsive grid |
| Frontend Logic | Vanilla JavaScript (ES6+ Modules) | Fetch API, Async/Await, DOM rendering, LocalStorage |
| Backend Proxy | Node.js + Express.js | Static hosting & secure OpenWeather REST proxy |
| External API | OpenWeatherMap API | Current weather, 5-day/3-hour forecast, Air Pollution |
| Testing | Node Test Runner (`node --test`) | Unit tests & Express proxy integration tests |

---

## 🖼️ UI & Screenshots Overview

- **Desktop View (`>= 1040px`)**: Sticky top navbar with SkyCast logo, `Home / Forecast / About` smooth-scroll links, search bar, `°C/°F` toggle, `My Location`, `Refresh`, and `API Key` controls; two-column hero weather card + 8-metric grid; 8-card 24-hour outlook strip; 5-column daily forecast grid; About section and footer.
- **Tablet & Mobile View (`<= 768px / 540px`)**: Collapsible control drawer, full-width search bar, single-column metric and forecast cards, and overflow-safe responsive layout.
- *(Add screenshots to `assets/images/` after running locally with your OpenWeather API key.)*

---

## 📂 Project Folder Structure

```text
Live Weather Dashboard with Fetch API/
├── assets/
│   └── images/
│       ├── skycast-favicon.svg
│       └── weather-fallback.svg
├── backend/
│   ├── middleware/
│   │   ├── errorHandler.js
│   │   └── validateQuery.js
│   ├── routes/
│   │   └── weatherRoutes.js
│   └── services/
│       └── weatherService.js
├── css/
│   ├── responsive.css
│   └── styles.css
├── js/
│   ├── app.js
│   ├── config.js
│   ├── config.local.example.js
│   ├── forecast.js
│   ├── ui.js
│   └── weather.js
├── tests/
│   ├── backend.test.mjs
│   └── skycast.test.mjs
├── .env.example
├── .gitignore
├── index.html
├── package.json
├── server.js
└── README.md
```

---

## ⚙️ Installation Instructions

1. **Clone the repository**
   ```bash
   git clone https://github.com/preethi1918/Live-Weather-Dashboard-.git
   cd Live-Weather-Dashboard-
   ```

2. **Install dependencies** (requires Node.js 18+ / 20+)
   ```bash
   npm install
   ```

---

## 🔑 API Configuration & Backend Setup

1. Create a free account at [OpenWeatherMap](https://openweathermap.org/) and generate an API key.
2. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
3. Set your key in `.env` (this file is gitignored and never committed):
   ```env
   OPENWEATHER_API_KEY=your_actual_openweather_api_key
   PORT=3000
   ```

> **Optional static-only local dev mode:** If serving static files without `.env`, you can copy `js/config.local.example.js` to `js/config.local.js` or enter a key in the UI **API Key** dialog (`localStorage`). For public deployments, always use the Express backend `.env` proxy so your API key is never exposed to the browser.

---

## ▶️ How to Run Locally

Start the Express server and API proxy:

```bash
npm start
```

Then open your browser at:

```text
http://localhost:3000
```

---

## 🌐 API Integration Details

| Resource | Backend Proxy Route | Upstream OpenWeather Endpoint |
|---|---|---|
| Proxy Health | `GET /api/health` | — |
| Current Weather | `GET /api/weather?q=CITY` or `?lat=..&lon=..` | `https://api.openweathermap.org/data/2.5/weather` |
| 5-Day / 3-Hour Forecast | `GET /api/forecast?q=CITY` or `?lat=..&lon=..` | `https://api.openweathermap.org/data/2.5/forecast` |
| Air Quality Index | `GET /api/air-quality?lat=..&lon=..` | `https://api.openweathermap.org/data/2.5/air_pollution` |
| Weather Icons | Client-side `<img>` | `https://openweathermap.org/img/wn/{icon}@2x.png` |

All upstream requests use `units=metric` internally and enforce a request timeout via `AbortController`.

---

## 💡 JavaScript Concepts Implemented

- **ES6+ Modules** (`config.js`, `weather.js`, `forecast.js`, `ui.js`, `app.js`)
- **Fetch API** with `AbortController` timeouts and `response.ok` checks
- **Async / Await** & `Promise.all` concurrent requests
- **Try / Catch** structured error classes (`WeatherApiError`, `ProxyHttpError`)
- **Map & Array Transformations** (`map`, `filter`, `reduce`, `slice`, `sort`) for calendar-day grouping
- **Dynamic DOM Manipulation** using `document.createElement` & `replaceChildren` (XSS-safe `textContent`)
- **Browser APIs**: `localStorage`, `navigator.geolocation`, `<dialog>`, ARIA live regions
- **Express.js Middleware & Routing** with parameter validation and path-protection guards

---

## 🧪 Testing Details

Run the automated unit and Express backend integration test suite:

```bash
npm test
```

### Automated Coverage (`tests/skycast.test.mjs` & `tests/backend.test.mjs`)
- City input validation (empty, short, invalid characters, Unicode cities, country codes).
- Temperature conversion (`°C ↔ °F`) and formatting (`0`, negative, null, rounding).
- Wind speed/direction, visibility, and city-local timezone formatting.
- 5-day calendar grouping across timezone boundaries (e.g., Tokyo UTC+9 rollover), min/max/avg calculations, peak rain probability, and 24-hour slot extraction.
- HTTP error handling (`401`, `404`, `429`, `5xx`), request timeout (`AbortError`), and malformed/incomplete JSON payloads.
- Recent search deduplication, 5-item cap, and duplicate query suppression.
- Express proxy endpoints (`/api/health`, `/api/weather`, `/api/forecast`, `/api/air-quality`), query validation (`400`), missing API key (`500`), upstream timeout (`504`), malformed URI (`400`), and sensitive file blocking (`403`).

### Manual Live-API Verification Checklist
With a valid `OPENWEATHER_API_KEY` in `.env`, verify live requests in the browser for:
`Chennai`, `Trichy`, `Madurai`, `Bengaluru`, `London`, and `Tokyo`, plus geolocation allow/deny, offline network behavior, and mobile DevTools viewports (`375px` and `768px`).

---

## 🚀 Future Enhancements

- Interactive precipitation and temperature trend charts (Canvas / SVG).
- Severe weather alerts and browser push notifications.
- Saved favorite cities with multi-city comparison view.
- Progressive Web App (PWA) offline shell caching.

---

## 🎓 Learning Outcomes

Building SkyCast demonstrates end-to-end full-stack web engineering with core JavaScript: structuring modular ES6 frontend code, handling asynchronous network lifecycles and timezone-aware time-series data, building a resilient accessible UI, and securing third-party API credentials behind a validated Express.js REST proxy.

---

##🤖Live Link: https://skycast-live-weather-dashboard.vercel.app/
## 👩‍💻 Developer Information

- **Developer:** Preethi R
- **Department:** Artificial Intelligence and Data Science
- **GitHub:** [https://github.com/preethi1918](https://github.com/preethi1918)
- **Repository:** [https://github.com/preethi1918/Live-Weather-Dashboard-](https://github.com/preethi1918/Live-Weather-Dashboard-)

---

## 📄 License

This project is licensed under the **MIT License** — developed for educational, portfolio, and learning purposes.
