/**
 * SkyCast Express Weather API Routes
 *
 * Exposes `/api/health`, `/api/weather`, `/api/forecast`, and `/api/air-quality`
 * while keeping the OpenWeather API key strictly on the server.
 */

import express from 'express';
import {
  validateCoordsQuery,
  validateWeatherQuery,
} from '../middleware/validateQuery.js';
import {
  fetchOpenWeatherUpstream,
  isApiKeyConfigured,
} from '../services/weatherService.js';

/**
 * Create an Express router for SkyCast weather endpoints.
 * @param {object} [options]
 * @param {() => string | undefined} [options.getApiKey]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {number} [options.timeoutMs]
 * @param {string} [options.baseUrl]
 * @returns {import('express').Router}
 */
export function createWeatherRouter({
  getApiKey = () => process.env.OPENWEATHER_API_KEY,
  fetchImpl = globalThis.fetch,
  timeoutMs,
  baseUrl,
} = {}) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      proxyConfigured: isApiKeyConfigured(getApiKey()),
    });
  });

  async function proxyEndpoint(endpoint, req, res, next) {
    try {
      const { status, body } = await fetchOpenWeatherUpstream(
        endpoint,
        req.weatherQuery,
        {
          apiKey: getApiKey(),
          fetchImpl,
          timeoutMs,
          baseUrl,
        }
      );
      res.status(status).json(body);
    } catch (error) {
      next(error);
    }
  }

  router.get('/weather', validateWeatherQuery, (req, res, next) =>
    proxyEndpoint('weather', req, res, next)
  );

  router.get('/forecast', validateWeatherQuery, (req, res, next) =>
    proxyEndpoint('forecast', req, res, next)
  );

  router.get('/air-quality', validateCoordsQuery, (req, res, next) =>
    proxyEndpoint('air_pollution', req, res, next)
  );

  return router;
}
